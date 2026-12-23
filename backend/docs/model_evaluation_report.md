# NLP Model Validation Report — Student Model

> Generated on `2026-12-05 20:36:25` by `backend/evaluate_models.py` (read-only).

## 1. Traceability and Evaluation Validity
- **Reference dataset:** `stanfordMOOCForumPostsSet.xlsx` (`29,604` raw posts -> `28,682` cleaned posts from `10,924` students).
- **Integrity:** Exact 1-to-1 alignment verified (`True`), **0 nulls** in human ground-truth labels, and **zero data leakage** (models only processed raw post text and never saw human-annotated columns).

## 2. Affective Model (`SamLowe/roberta-base-go_emotions`)

| Test | $N$ | Accuracy | Precision | Recall | Specificity | False Alarm Rate | F1 | Cohen's $\kappa$ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Emotional polarity (Pos vs Neg on `Sent<=3` vs `>=5`) | 4,964 | **92.8%** | 92.6% | 98.9% | 68.9% | 31.1% | 0.957 | **0.753** |
| Dashboard alert threshold (`distress_pct >= 30%`) | 6,164 | **88.6%** | **88.2%** | 65.7% | **96.8%** | **3.2%** | 0.753 | 0.680 |

### Student-Level Risk Tier Validation ($N = 10,924$)

| Dashboard Tier | Students | Mean `Sentiment` | Mean `Confusion` | % Low Sent. (<=3.5) | % High Conf. (>=4.5) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Stable (`<15%`)** | 6,477 | 4.45 | 3.77 | **5.2%** | **6.3%** |
| **Caution (`15-29.9%`)** | 1,888 | 4.04 | 4.02 | **13.0%** | **19.8%** |
| **Priority (`>=30%`)** | 2,559 | 3.79 | 4.19 | **31.6%** | **30.2%** |

> Students in **Priority** show **6.1x** higher real low-sentiment rate and **4.8x** higher high-confusion rate than **Stable** students.

## 3. Cognitive Model (`MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli`, CoI Zero-Shot)

> **Methodological scope:** Stanford does not directly annotate the CoI taxonomy; `Question(1/0)` and `Opinion(1/0)` are used as verifiable human *proxies*.

| Test (Human Proxy) | $N$ | TP / FP / FN / TN | Precision | Recall | F1 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `Triggering (Questioning)` vs `Question(1/0)` | 28,682 | 5,389 / 11,511 / 469 / 11,313 | 31.9% | **92.0%** | 0.474 |
| `Exploration (Discussion)` vs `Opinion(1/0)` | 28,682 | 1,922 / 367 / 14,362 / 12,031 | **84.0%** | 11.8% | 0.207 |

### Confidence Calibration on `Triggering (Questioning)`

| DeBERTa Confidence (`intent_score_pct`) | Posts in `Triggering` | % Real Human Questions (`Question=1`) |
| :--- | :---: | :---: |
| `<=40%` | 3,293 | **7.2%** |
| `40-55%` | 6,506 | **18.6%** |
| `55-70%` | 3,811 | **43.4%** |
| `70-85%` | 2,537 | **66.9%** |
| `>85%` | 753 | **79.0%** |

> **Documented limitation:** At low confidence (`<=55%`), the *zero-shot* model over-predicts `Triggering` (overall precision `31.9%`), whereas at high confidence (`>85%`) it reaches **79.0%** real human questions.
