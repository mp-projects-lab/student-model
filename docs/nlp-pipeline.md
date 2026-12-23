# NLP Pipeline, Models, and Pedagogical Framework

[← Back to main README](../README.md)

This document explains how `backend/pipeline.py` converts raw educational forum posts into multidimensional student profiles (**behavioral**, **affective**, and **cognitive**), along with the empirical validation results produced by `backend/evaluate_models.py`.

---

## 1. Source Dataset

- **Dataset:** [Stanford MOOCPosts Dataset](https://web.archive.org/web/20220908024430/https://datastage.stanford.edu/StanfordMoocPosts/) (`backend/stanfordMOOCForumPostsSet.xlsx`), originally released by Stanford University's DataStage project.
- **Origin & scope:** `29,604` anonymized discussion-forum posts collected across **11 Stanford University public online classes** spanning three academic domains:
  - `Education`
  - `Humanities` (Humanities & Sciences)
  - `Medicine`
- **Volume after cleaning (Stage 1):** **`28,682` valid posts** written by **`10,924` unique students**.
- **Columns used by the pipeline:** Only `Text`, `forum_uid`, `created_at`, and `CourseType`.
- **Human-coded ground-truth columns in the dataset:** `Opinion(1/0)`, `Question(1/0)`, `Answer(1/0)`, `Sentiment(1-7)`, `Confusion(1-7)`, and `Urgency(1-7)`.

> **Experimental integrity:** Although the original Stanford dataset includes human-coded affective and intent annotations, **the pipeline never uses them as inputs**. Those ground-truth columns are reserved strictly for external validation in `backend/evaluate_models.py`, ensuring zero data leakage.

**Dataset citation:**
> Agrawal, A., & Paepcke, A. (2014). *The Stanford MOOCPosts Data Set*. Stanford University. Archived source: https://web.archive.org/web/20220908024430/https://datastage.stanford.edu/StanfordMoocPosts/

---

## 2. Pipeline Stages (`backend/pipeline.py`)

Processing runs in three sequential stages with intermediate checkpointing:

### Stage 1 — Ingestion, Cleaning & Standardization (`run_stage_1_cleaning`)
1. Drops rows missing `Text`, `forum_uid`, `created_at`, or `CourseType`.
2. Parses `created_at` to `datetime` and discards invalid timestamps.
3. Removes exact duplicates by `(forum_uid, Text)`.
4. Applies `clean_text()`: strips URLs (`http`/`www`), HTML tags, Excel artifacts (`_x000D_`, etc.), escaped slashes, and redundant whitespace.
5. Computes `word_count` and keeps posts with at least **3 words** to filter out noise before transformer inference.

### Stage 2 — Batch NLP Inference (`run_stage_2_batch_inference`)
- Automatically selects the optimal compute device (`get_optimal_device()`):
  1. **NVIDIA CUDA GPU** (`float16`)
  2. **Apple Silicon MPS** (`float32`)
  3. **CPU Fallback** (`float32`)
- Runs the affective model first (batch size `32`) and frees VRAM (`gc.collect()` + `torch.cuda.empty_cache()`) before loading the cognitive model (batch size `16`).
- Writes post-level predictions to the checkpoint file `Processed_forum_posts.csv`. If an up-to-date CoI checkpoint already exists on disk, Stage 2 loads it directly; if a legacy checkpoint exists with older cognitive labels, it reuses RoBERTa affective scores and re-runs only DeBERTa-v3.

### Stage 3 — Multidimensional Aggregation (`run_stage_3_student_aggregation`)
- Groups all 28,682 posts by `forum_uid` sorted chronologically.
- Computes behavioral, affective, and cognitive metrics, normalizes behavioral engagement within each course cohort (`CourseType`), and builds each student's `timeline`.
- Sorts profiles by `total_posts` and `avg_distress_pct` descending, then writes `student_profiles.json` (synced to `backend/student_profiles.json`).

---

## 3. Models and Formulas by Dimension

### A. Affective Dimension — [`SamLowe/roberta-base-go_emotions`](https://huggingface.co/SamLowe/roberta-base-go_emotions)

- **Architecture:** RoBERTa fine-tuned on _GoEmotions_ for multi-label classification across **28 emotions** (`top_k=None`, `max_length=512`).
- **Primary emotion (`primary_emotion`):** Highest-scoring emotion per post (aggregated as mode per student).
- **Distress index (`distress_pct`, 0–100%):** Clamped sum (`min(1.0, sum) * 100`) of probabilities across **11 distress/friction emotions**:
  `confusion`, `annoyance`, `disappointment`, `nervousness`, `fear`, `sadness`, `anger`, `embarrassment`, `disapproval`, `remorse`, and `grief`.
- **Affective stability (`affective_stability_pct`):** `100 - avg_distress_pct`.

#### Pedagogical thresholds in the dashboard

| Status (`status`) | UI Label (ES) | `avg_distress_pct` Range | `high_distress_flag` | Pedagogical Interpretation |
| :--- | :--- | :---: | :---: | :--- |
| `safe` | **Estable** (No alert) | `< 15%` | `false` | Steady participation with low signs of emotional friction. |
| `caution` | **Atención** (Preventive monitoring) | `15% – 29.9%` | `false` | Occasional doubts or moderate distress; worth monitoring. |
| `risk` | **Prioritario** (Requires support) | `>= 30%` | `true` | Frequent frustration or confusion signals; prioritize outreach. |

### B. Cognitive Dimension — [`MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli`](https://huggingface.co/MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli)

- **Architecture:** DeBERTa-v3 trained on NLI benchmarks (`MNLI`, `FEVER`, `ANLI`) executed in **Zero-Shot Classification** mode.
- **Hypothesis template:** `"In this course forum post, the student is {}."`
- **Pedagogical framework:** **Cognitive Presence from Garrison's _Community of Inquiry_ (CoI)**, mapping each candidate hypothesis to a CoI category and a cognitive depth weight (`cognitive_mastery_pct`):

| CoI Category | UI Label (ES) | Candidate Hypothesis | Weight |
| :--- | :--- | :--- | :---: |
| `Course Logistics & Social` | Logística y social | _reporting a technical issue, course deadline, or greeting and thanking peers_ | `30` |
| `Triggering (Questioning)` | Preguntas y dudas | _asking a question, expressing confusion, or requesting help with a problem_ | `45` |
| `Exploration (Discussion)` | Debate y reflexión | _sharing a personal opinion, reflection, or brainstorming ideas about the topic_ | `75` |
| `Integration (Synthesis)` | Explicación y síntesis | _explaining a solution, connecting concepts with evidence, or teaching a peer_ | `100` |

### C. Behavioral Dimension — Cohort-Normalized Index

Measures participation volume and consistency (`engagement_score_pct`, `0–100%`) using percentile ranks computed **exclusively within each course type** (`Education`, `Medicine`, or `Humanities`), preventing bias across disciplines with different posting habits:

$$\text{engagement\_score\_pct} = \left(0.45 \cdot P_{\text{total\_posts}} + 0.35 \cdot P_{\text{avg\_word\_count}} + 0.20 \cdot P_{\text{unique\_active\_days}}\right) \times 100$$

Where $P_x$ is the student's within-cohort percentile rank (`rank(pct=True)`).

---

## 4. Empirical Model Validation

The read-only script [`backend/evaluate_models.py`](../backend/evaluate_models.py) cross-checks predictions across all 28,682 posts (exact 1-to-1 alignment verified) against Stanford's original human annotations and writes:
- Full report: [`backend/docs/model_evaluation_report.md`](../backend/docs/model_evaluation_report.md)
- Structured JSON metrics: [`backend/docs/model_evaluation_metrics.json`](../backend/docs/model_evaluation_metrics.json)

### Key Results Summary

- **Affective Model (RoBERTa GoEmotions):**
  - **92.8% accuracy** ($\kappa = 0.753$, $N = 4,964$) on emotional polarity classification against clear human sentiment.
  - **96.8% specificity** (only **3.2% false alarm rate** and **88.2% precision**) for the dashboard alert threshold (`distress_pct >= 30%`).
  - At the student level ($N = 10,924$), students flagged as **Priority (`>= 30%`)** exhibit **6.1x higher real low-sentiment rate** and **4.8x higher high-confusion rate** than **Stable (`< 15%`)** students.
- **Cognitive Model (DeBERTa-v3 Zero-Shot CoI):**
  - Achieves **92.0% recall** capturing real human questions (`Question=1`) under `Triggering (Questioning)`.
  - Achieves **84.0% precision** in `Exploration (Discussion)` against human `Opinion=1` annotations.
  - **Documented limitation:** At low confidence (`<= 55%`), zero-shot classification over-predicts `Triggering`, whereas at high confidence (`> 85%`) it reaches **79.0%** real human questions.

For complete tables, confusion counts, and confidence calibration bins, see the [NLP Model Evaluation Report](../backend/docs/model_evaluation_report.md).

---

## Related Documentation

- [Database Schema](database.md)
- [Running the Pipeline & Evaluation](deployment-and-dev.md)
- [REST API Reference](api-reference.md)
