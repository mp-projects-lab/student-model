r"""
Validacion concreta y reproducible de los modelos NLP del Student Model.

Script de solo lectura que cruza las predicciones de `Processed_forum_posts.csv`
contra las etiquetas humanas originales de `stanfordMOOCForumPostsSet.xlsx`
(nunca usadas como entrada en el pipeline):

  Modelo Afectivo (RoBERTa GoEmotions):
    1. Exactitud de polaridad emocional (positivo vs. negativo) + Cohen's Kappa.
    2. Control de falsas alarmas del umbral de riesgo del dashboard (>= 30%).
    3. Separacion de riesgo real por nivel de estudiante (Estable / Atencion / Prioritario).

  Modelo Cognitivo (DeBERTa-v3 Zero-Shot CoI):
    4. Captura (Recall) de preguntas humanas reales en Triggering (Questioning).
    5. Precision en discusiones/opiniones reales en Exploration (Discussion).
    6. Calibracion de confianza (intent_score_pct) en Triggering.

Uso:
    .\venv\Scripts\python.exe backend/evaluate_models.py
"""

import json
import os
import re
from datetime import datetime

import numpy as np
import pandas as pd

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(BASE_DIR)

POSITIVE_EMOTIONS = {
    "admiration", "amusement", "approval", "caring", "desire", "excitement",
    "gratitude", "joy", "love", "optimism", "pride", "relief",
}
NEGATIVE_EMOTIONS = {
    "anger", "annoyance", "confusion", "disappointment", "disapproval",
    "disgust", "embarrassment", "fear", "grief", "nervousness", "remorse", "sadness",
}


def resolve_path(*candidates: str) -> str:
    for path in candidates:
        if os.path.exists(path):
            return path
    raise FileNotFoundError(f"Archivo no encontrado en: {candidates}")


def clean_text(text: str) -> str:
    """Replica exacta de clean_text() en pipeline.py para garantizar alineacion 1-a-1."""
    text = re.sub(r"http\S+|www\S+", "", str(text))
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"_x[0-9a-fA-F]+_", " ", text)
    text = text.replace('\\"', '"').replace("\\", "")
    return re.sub(r"\s+", " ", text).strip()


def binary_metrics(y_true: pd.Series, y_pred: pd.Series) -> dict:
    """Calcula matriz de confusion y metricas binarias estandar."""
    yt = np.asarray(y_true, dtype=int)
    yp = np.asarray(y_pred, dtype=int)
    n = int(len(yt))
    tp = int(((yt == 1) & (yp == 1)).sum())
    tn = int(((yt == 0) & (yp == 0)).sum())
    fp = int(((yt == 0) & (yp == 1)).sum())
    fn = int(((yt == 1) & (yp == 0)).sum())

    acc = (tp + tn) / n if n else 0.0
    prec = tp / (tp + fp) if (tp + fp) else 0.0
    rec = tp / (tp + fn) if (tp + fn) else 0.0
    spec = tn / (tn + fp) if (tn + fp) else 0.0
    f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) else 0.0
    pe = ((tp + fp) * (tp + fn) + (fn + tn) * (fp + tn)) / (n * n) if n else 0.0
    kappa = (acc - pe) / (1.0 - pe) if (1.0 - pe) else 0.0

    return {
        "n": n, "tp": tp, "tn": tn, "fp": fp, "fn": fn,
        "accuracy_pct": round(acc * 100, 2),
        "precision_pct": round(prec * 100, 2),
        "recall_pct": round(rec * 100, 2),
        "specificity_pct": round(spec * 100, 2),
        "false_alarm_rate_pct": round((1.0 - spec) * 100, 2),
        "f1": round(f1, 4),
        "kappa": round(kappa, 4),
    }


def load_aligned_data() -> tuple[pd.DataFrame, dict]:
    """Reconstruye el filtrado de Etapa 1 y verifica alineacion 1-a-1 con el CSV procesado."""
    raw_path = resolve_path(
        os.path.join(BASE_DIR, "stanfordMOOCForumPostsSet.xlsx"),
        os.path.join(ROOT_DIR, "stanfordMOOCForumPostsSet.xlsx"),
    )
    proc_path = resolve_path(
        os.path.join(ROOT_DIR, "Processed_forum_posts.csv"),
        os.path.join(BASE_DIR, "Processed_forum_posts.csv"),
    )

    df_raw = pd.read_excel(raw_path)
    df_proc = pd.read_csv(proc_path)

    df_clean = df_raw.dropna(subset=["Text", "forum_uid", "created_at", "CourseType"]).copy()
    df_clean["created_at"] = pd.to_datetime(df_clean["created_at"], errors="coerce")
    df_clean = df_clean.dropna(subset=["created_at"])
    df_clean = df_clean.drop_duplicates(subset=["forum_uid", "Text"], keep="first").copy()
    df_clean["Processed_Text"] = df_clean["Text"].apply(clean_text)
    df_clean["word_count"] = df_clean["Processed_Text"].apply(lambda x: len(x.split()))
    df_clean = df_clean[df_clean["word_count"] >= 3].reset_index(drop=True)

    # Garantia de integridad 1-a-1 entre dataset original y predicciones
    assert len(df_clean) == len(df_proc), "Desajuste en numero de filas."
    assert (df_clean["forum_uid"].astype(str) == df_proc["forum_uid"].astype(str)).all()
    assert (df_clean["word_count"].astype(int) == df_proc["word_count"].astype(int)).all()

    pred_cols = ["primary_emotion", "emotion_score_pct", "distress_pct", "cognitive_intent", "intent_score_pct"]
    df = pd.concat([df_clean, df_proc[pred_cols].reset_index(drop=True)], axis=1)

    gt_cols = ["Sentiment(1-7)", "Confusion(1-7)", "Question(1/0)", "Opinion(1/0)"]
    assert int(df[gt_cols].isna().sum().sum()) == 0, "Existen nulos en ground truth."

    meta = {
        "raw_posts": int(len(df_raw)),
        "evaluated_posts": int(len(df)),
        "unique_students": int(df["forum_uid"].nunique()),
        "exact_1to1_alignment": True,
    }
    return df, meta


def evaluate_affective(df: pd.DataFrame) -> dict:
    """Pruebas 1, 2 y 3: Polaridad, falsas alarmas (>=30%) y riesgo por estudiante."""
    polarized = df[(df["Sentiment(1-7)"] <= 3.0) | (df["Sentiment(1-7)"] >= 5.0)]

    # Prueba 1: Polaridad GoEmotions (excluyendo neutros/ambiguos) vs Sentimiento humano claro
    pol_emotions = polarized[polarized["primary_emotion"].isin(POSITIVE_EMOTIONS | NEGATIVE_EMOTIONS)]
    polarity = binary_metrics(
        y_true=pol_emotions["Sentiment(1-7)"] >= 5.0,
        y_pred=pol_emotions["primary_emotion"].isin(POSITIVE_EMOTIONS),
    )

    # Prueba 2: Regla de alerta del dashboard (distress_pct >= 30%) sobre posts polarizados
    alert_threshold = binary_metrics(
        y_true=polarized["Sentiment(1-7)"] <= 3.0,
        y_pred=polarized["distress_pct"] >= 30.0,
    )

    # Prueba 3: Separacion de riesgo humano real en los 3 niveles del dashboard (por estudiante)
    students = df.groupby("forum_uid").agg(
        avg_distress=("distress_pct", "mean"),
        gt_sentiment=("Sentiment(1-7)", "mean"),
        gt_confusion=("Confusion(1-7)", "mean"),
    )
    students["tier"] = np.where(
        students["avg_distress"] >= 30.0, "Prioritario (>=30%)",
        np.where(students["avg_distress"] >= 15.0, "Atencion (15-29.9%)", "Estable (<15%)"),
    )

    tiers = []
    for label in ["Estable (<15%)", "Atencion (15-29.9%)", "Prioritario (>=30%)"]:
        g = students[students["tier"] == label]
        tiers.append({
            "tier": label,
            "n_students": int(len(g)),
            "mean_sentiment": round(float(g["gt_sentiment"].mean()), 2),
            "mean_confusion": round(float(g["gt_confusion"].mean()), 2),
            "pct_low_sentiment": round(float((g["gt_sentiment"] <= 3.5).mean() * 100), 1),
            "pct_high_confusion": round(float((g["gt_confusion"] >= 4.5).mean() * 100), 1),
        })

    return {
        "polarity_classification": polarity,
        "alert_threshold_30pct": alert_threshold,
        "student_risk_tiers": tiers,
    }


def evaluate_cognitive(df: pd.DataFrame) -> dict:
    """Pruebas 4, 5 y 6: Preguntas (Triggering), Discusiones (Exploration) y Calibracion."""
    triggering_vs_question = binary_metrics(
        y_true=df["Question(1/0)"],
        y_pred=df["cognitive_intent"] == "Triggering (Questioning)",
    )
    exploration_vs_opinion = binary_metrics(
        y_true=df["Opinion(1/0)"],
        y_pred=df["cognitive_intent"] == "Exploration (Discussion)",
    )

    # Calibracion: demuestra como sube la tasa real de preguntas segun la confianza de DeBERTa
    trig = df[df["cognitive_intent"] == "Triggering (Questioning)"].copy()
    trig["bin"] = pd.cut(
        trig["intent_score_pct"],
        bins=[0, 40, 55, 70, 85, 100],
        labels=["<=40%", "40-55%", "55-70%", "70-85%", ">85%"],
    )
    calibration = [
        {
            "confidence_bin": str(b),
            "n_posts": int(len(g)),
            "real_question_pct": round(float(g["Question(1/0)"].mean() * 100), 1),
        }
        for b, g in trig.groupby("bin", observed=False)
    ]

    return {
        "triggering_vs_question": triggering_vs_question,
        "exploration_vs_opinion": exploration_vs_opinion,
        "triggering_calibration": calibration,
    }


def build_report(results: dict) -> str:
    m = results["metadata"]
    pol = results["affective"]["polarity_classification"]
    thr = results["affective"]["alert_threshold_30pct"]
    tiers = results["affective"]["student_risk_tiers"]
    trig = results["cognitive"]["triggering_vs_question"]
    expl = results["cognitive"]["exploration_vs_opinion"]
    cal = results["cognitive"]["triggering_calibration"]

    sent_ratio = round(tiers[2]["pct_low_sentiment"] / tiers[0]["pct_low_sentiment"], 1)
    conf_ratio = round(tiers[2]["pct_high_confusion"] / tiers[0]["pct_high_confusion"], 1)

    cal_rows = "\n".join(
        f"| `{r['confidence_bin']}` | {r['n_posts']:,} | **{r['real_question_pct']:.1f}%** |"
        for r in cal
    )
    tier_rows = "\n".join(
        f"| **{t['tier']}** | {t['n_students']:,} | {t['mean_sentiment']:.2f} | {t['mean_confusion']:.2f} | **{t['pct_low_sentiment']:.1f}%** | **{t['pct_high_confusion']:.1f}%** |"
        for t in tiers
    )

    return f"""# Reporte de Validacion de Modelos NLP — Student Model

> Generado el `{results['generated_at']}` por `backend/evaluate_models.py` (solo lectura).

## 1. Trazabilidad y Validez de la Evaluacion
- **Dataset de referencia:** `stanfordMOOCForumPostsSet.xlsx` (`{m['raw_posts']:,}` posts originales -> `{m['evaluated_posts']:,}` posts limpios de `{m['unique_students']:,}` estudiantes).
- **Integridad:** Alineacion exacta 1-a-1 verificada (`{m['exact_1to1_alignment']}`), **0 nulos** en etiquetas humanas y **cero fuga de datos** (los modelos solo procesaron texto, nunca las columnas anotadas por humanos).

## 2. Modelo Afectivo (`SamLowe/roberta-base-go_emotions`)

| Prueba | $N$ | Exactitud | Precision | Recall | Especificidad | Tasa Falsa Alarma | F1 | Cohen's $\\kappa$ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Polaridad emocional (Pos vs Neg en `Sent<=3` vs `>=5`) | {pol['n']:,} | **{pol['accuracy_pct']:.1f}%** | {pol['precision_pct']:.1f}% | {pol['recall_pct']:.1f}% | {pol['specificity_pct']:.1f}% | {pol['false_alarm_rate_pct']:.1f}% | {pol['f1']:.3f} | **{pol['kappa']:.3f}** |
| Umbral de alerta dashboard (`distress_pct >= 30%`) | {thr['n']:,} | **{thr['accuracy_pct']:.1f}%** | **{thr['precision_pct']:.1f}%** | {thr['recall_pct']:.1f}% | **{thr['specificity_pct']:.1f}%** | **{thr['false_alarm_rate_pct']:.1f}%** | {thr['f1']:.3f} | {thr['kappa']:.3f} |

### Validacion por Nivel de Riesgo a Nivel Estudiante ($N = {m['unique_students']:,}$)

| Nivel Dashboard | Estudiantes | `Sentiment` medio | `Confusion` media | % Sent. Bajo (<=3.5) | % Conf. Alta (>=4.5) |
| :--- | :---: | :---: | :---: | :---: | :---: |
{tier_rows}

> Los estudiantes en **Prioritario** presentan **{sent_ratio}x** mas malestar real y **{conf_ratio}x** mas confusion alta que los **Estables**.

## 3. Modelo Cognitivo (`MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli`, CoI Zero-Shot)

> **Alcance metodologico:** Stanford no etiqueta directamente la taxonomia CoI; `Question(1/0)` y `Opinion(1/0)` se usan como *proxies* humanos verificables.

| Prueba (Proxy Humano) | $N$ | TP / FP / FN / TN | Precision | Recall | F1 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `Triggering (Questioning)` vs `Question(1/0)` | {trig['n']:,} | {trig['tp']:,} / {trig['fp']:,} / {trig['fn']:,} / {trig['tn']:,} | {trig['precision_pct']:.1f}% | **{trig['recall_pct']:.1f}%** | {trig['f1']:.3f} |
| `Exploration (Discussion)` vs `Opinion(1/0)` | {expl['n']:,} | {expl['tp']:,} / {expl['fp']:,} / {expl['fn']:,} / {expl['tn']:,} | **{expl['precision_pct']:.1f}%** | {expl['recall_pct']:.1f}% | {expl['f1']:.3f} |

### Calibracion de Confianza en `Triggering (Questioning)`

| Confianza DeBERTa (`intent_score_pct`) | Posts en `Triggering` | % Preguntas Humanas Reales (`Question=1`) |
| :--- | :---: | :---: |
{cal_rows}

> **Limitacion documentada:** En confianza baja (`<=55%`), el modelo *zero-shot* sobrepredice `Triggering` (precision global `{trig['precision_pct']:.1f}%`), mientras que en confianza alta (`>85%`) alcanza **{cal[-1]['real_question_pct']:.1f}%** de preguntas reales.
"""


def main():
    df, meta = load_aligned_data()
    results = {
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "metadata": meta,
        "affective": evaluate_affective(df),
        "cognitive": evaluate_cognitive(df),
    }

    docs_dir = os.path.join(BASE_DIR, "docs")
    os.makedirs(docs_dir, exist_ok=True)
    json_path = os.path.join(docs_dir, "model_evaluation_metrics.json")
    md_path = os.path.join(docs_dir, "model_evaluation_report.md")

    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2, ensure_ascii=False)
    with open(md_path, "w", encoding="utf-8") as f:
        f.write(build_report(results))

    pol = results["affective"]["polarity_classification"]
    thr = results["affective"]["alert_threshold_30pct"]
    trig = results["cognitive"]["triggering_vs_question"]
    expl = results["cognitive"]["exploration_vs_opinion"]

    print(f"Evaluados: {meta['evaluated_posts']:,} posts | {meta['unique_students']:,} estudiantes (1-a-1 OK)")
    print(f"[Afectivo]  Polaridad Acc={pol['accuracy_pct']}% (Kappa={pol['kappa']}, n={pol['n']:,})")
    print(f"[Afectivo]  Umbral >=30% Especificidad={thr['specificity_pct']}% (Falsa alarma={thr['false_alarm_rate_pct']}%, Prec={thr['precision_pct']}%)")
    print(f"[Cognitivo] Triggering vs Question -> Recall={trig['recall_pct']}% (Prec={trig['precision_pct']}%, TP={trig['tp']:,}/{trig['tp']+trig['fn']:,})")
    print(f"[Cognitivo] Exploration vs Opinion -> Precision={expl['precision_pct']}% (TP={expl['tp']:,}/{expl['tp']+expl['fp']:,})")
    print(f"Guardado -> {md_path} y {json_path}")


if __name__ == "__main__":
    main()
