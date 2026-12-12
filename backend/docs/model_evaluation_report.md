# Reporte de Validacion de Modelos NLP — Student Model

> Generado el `2026-12-05 20:36:25` por `backend/evaluate_models.py` (solo lectura).

## 1. Trazabilidad y Validez de la Evaluacion
- **Dataset de referencia:** `stanfordMOOCForumPostsSet.xlsx` (`29,604` posts originales -> `28,682` posts limpios de `10,924` estudiantes).
- **Integridad:** Alineacion exacta 1-a-1 verificada (`True`), **0 nulos** en etiquetas humanas y **cero fuga de datos** (los modelos solo procesaron texto, nunca las columnas anotadas por humanos).

## 2. Modelo Afectivo (`SamLowe/roberta-base-go_emotions`)

| Prueba | $N$ | Exactitud | Precision | Recall | Especificidad | Tasa Falsa Alarma | F1 | Cohen's $\kappa$ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Polaridad emocional (Pos vs Neg en `Sent<=3` vs `>=5`) | 4,964 | **92.8%** | 92.6% | 98.9% | 68.9% | 31.1% | 0.957 | **0.753** |
| Umbral de alerta dashboard (`distress_pct >= 30%`) | 6,164 | **88.6%** | **88.2%** | 65.7% | **96.8%** | **3.2%** | 0.753 | 0.680 |

### Validacion por Nivel de Riesgo a Nivel Estudiante ($N = 10,924$)

| Nivel Dashboard | Estudiantes | `Sentiment` medio | `Confusion` media | % Sent. Bajo (<=3.5) | % Conf. Alta (>=4.5) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Estable (<15%)** | 6,477 | 4.45 | 3.77 | **5.2%** | **6.3%** |
| **Atencion (15-29.9%)** | 1,888 | 4.04 | 4.02 | **13.0%** | **19.8%** |
| **Prioritario (>=30%)** | 2,559 | 3.79 | 4.19 | **31.6%** | **30.2%** |

> Los estudiantes en **Prioritario** presentan **6.1x** mas malestar real y **4.8x** mas confusion alta que los **Estables**.

## 3. Modelo Cognitivo (`MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli`, CoI Zero-Shot)

> **Alcance metodologico:** Stanford no etiqueta directamente la taxonomia CoI; `Question(1/0)` y `Opinion(1/0)` se usan como *proxies* humanos verificables.

| Prueba (Proxy Humano) | $N$ | TP / FP / FN / TN | Precision | Recall | F1 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `Triggering (Questioning)` vs `Question(1/0)` | 28,682 | 5,389 / 11,511 / 469 / 11,313 | 31.9% | **92.0%** | 0.474 |
| `Exploration (Discussion)` vs `Opinion(1/0)` | 28,682 | 1,922 / 367 / 14,362 / 12,031 | **84.0%** | 11.8% | 0.207 |

### Calibracion de Confianza en `Triggering (Questioning)`

| Confianza DeBERTa (`intent_score_pct`) | Posts en `Triggering` | % Preguntas Humanas Reales (`Question=1`) |
| :--- | :---: | :---: |
| `<=40%` | 3,293 | **7.2%** |
| `40-55%` | 6,506 | **18.6%** |
| `55-70%` | 3,811 | **43.4%** |
| `70-85%` | 2,537 | **66.9%** |
| `>85%` | 753 | **79.0%** |

> **Limitacion documentada:** En confianza baja (`<=55%`), el modelo *zero-shot* sobrepredice `Triggering` (precision global `31.9%`), mientras que en confianza alta (`>85%`) alcanza **79.0%** de preguntas reales.
