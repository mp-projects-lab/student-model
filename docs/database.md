# Database Schema and Hybrid Design (PostgreSQL + JSONB)

[← Back to main README](../README.md)

The system's persistence layer runs on **PostgreSQL 15** (`postgres:15-alpine`) using a **hybrid Relational + `JSONB` design** centered on a single primary table: `student_profiles` (defined in [`backend/models.py`](../backend/models.py)).

---

## 1. Physical Schema in PostgreSQL

![Physical schema of the student_profiles table](../backend/docs/images/schema_db_1.png)

| Column | PostgreSQL Type | Index / Constraint | Purpose |
| :--- | :--- | :--- | :--- |
| `student_id` | `varchar` | `PRIMARY KEY` (unique B-Tree) | Unique student identifier (normalized `forum_uid`). |
| `course_type` | `varchar` | `INDEX`, `NOT NULL` | Course domain: `Education`, `Medicine`, or `Humanities`. |
| `last_updated` | `varchar` | `NOT NULL` | ISO-8601 timestamp of the student's most recent post. |
| `high_distress_flag` | `bool` | `INDEX`, `NOT NULL` | Fast alert flag (`true` when `avg_distress_pct >= 30.0`). |
| `total_posts` | `int4` | `INDEX`, `NOT NULL` | Total number of cleaned posts (used for activity filtering and sorting). |
| `radar_chart_data` | `jsonb` | `NOT NULL` | Array of 4 normalized axes (0–100%). Retained in the table for schema and API compatibility (the current UI renders horizontal bars and group comparisons instead of a radar chart). |
| `dimensions` | `jsonb` | `NOT NULL` | Aggregated metrics for the `behavioral`, `affective`, and `cognitive` dimensions. |
| `timeline` | `jsonb` | `NOT NULL` | Chronological post-by-post history with full cleaned text and NLP predictions. |

---

## 2. Logical Structure of `JSONB` Columns

### `radar_chart_data`

Array of 4 metrics on a `0–100` scale stored in PostgreSQL for model and API compatibility (`backend/models.py` and `backend/schemas.py`). The current frontend no longer renders a radar/spider chart: course averages (`radar_avg` and `course_radars`) are displayed as horizontal bars and group-delta comparisons, while individual student values are read from `dimensions`.

```json
[
  { "dimension": "Behavioral Engagement", "score": 78.4, "fullMark": 100 },
  { "dimension": "Cognitive Depth", "score": 62.5, "fullMark": 100 },
  { "dimension": "Affective Stability", "score": 68.2, "fullMark": 100 },
  { "dimension": "Distress Risk", "score": 31.8, "fullMark": 100 }
]
```

### `dimensions`

Groups the three analytical dimensions of the student model:

```json
{
  "behavioral": {
    "engagement_score_pct": 78.4,
    "total_posts": 12,
    "avg_word_count": 84.5,
    "total_words": 1014,
    "unique_active_days": 7,
    "active_span_days": 29
  },
  "affective": {
    "avg_distress_pct": 31.8,
    "max_distress_pct": 74.2,
    "affective_stability_pct": 68.2,
    "primary_emotion": "confusion",
    "high_distress_flag": true
  },
  "cognitive": {
    "cognitive_mastery_pct": 62.5,
    "primary_intent": "Triggering (Questioning)",
    "avg_intent_confidence_pct": 64.1
  }
}
```

### `timeline`

Chronologically ordered array (by `created_at`) containing every cleaned post written by the student:

```json
[
  {
    "created_at": "2013-07-15T14:22:10",
    "word_count": 56,
    "primary_emotion": "confusion",
    "distress_pct": 42.15,
    "cognitive_intent": "Triggering (Questioning)",
    "intent_score_pct": 78.9,
    "text_preview": "Full cleaned text of the forum post..."
  }
]
```

---

## 3. Rationale for the Hybrid Design

Two modeling options were considered: fully normalizing across 5–6 tables (`students`, `posts`, `behavioral_metrics`, `affective_metrics`, `cognitive_metrics`) or leveraging PostgreSQL's native `JSONB` alongside indexed scalar columns. The **hybrid approach** was selected for four practical reasons:

1. **Frequent filters and sorts are backed by B-Tree indexes:**
   The most common dashboard operations—filtering by course (`course_type`), searching by student (`student_id`), querying alerts (`high_distress_flag`), and filtering/sorting by activity (`total_posts`)—run on indexed scalar columns with predictable performance.
2. **Full student records without expensive `JOIN`s:**
   The workload is **batch-write, read-heavy**. Keeping `dimensions`, `radar_chart_data`, and `timeline` on the same row lets the API return a complete student profile in a single primary-key lookup.
3. **Lightweight paginated listings via deferred loading (`defer`):**
   `timeline` can grow large for highly active students. In `GET /api/students`, the backend applies `defer(StudentProfile.timeline)` whenever `include_timeline=false` (the default), preventing PostgreSQL from reading or transferring that payload until the instructor opens a specific student (`GET /api/students/{student_id}`).
4. **Direct SQL aggregations over nested fields:**
   PostgreSQL extracts and casts nested `JSONB` attributes directly inside SQL aggregations (`AVG`, `SUM`, `COUNT FILTER`, `GROUP BY`) without loading all 10,924 rows into Python memory. `backend/main.py` defines reusable expressions such as:
   - `dimensions["affective"]["avg_distress_pct"].astext` -> `Float`
   - `dimensions["behavioral"]["engagement_score_pct"].astext` -> `Float`
   - `dimensions["cognitive"]["cognitive_mastery_pct"].astext` -> `Float`
   - `dimensions["affective"]["primary_emotion"].astext`
   - `dimensions["cognitive"]["primary_intent"].astext`

---

## 4. Initialization and Automatic Seeding (`seed_database`)

When `api-backend` boots, `seed_database()` (in `backend/main.py`) handles idempotent PostgreSQL initialization:

1. Calls `Base.metadata.create_all(bind=engine)` to ensure `student_profiles` exists.
2. If the table is empty, reads `student_profiles.json` and bulk-inserts all rows (`db.bulk_save_objects`) inside a transaction with automatic `rollback` on error.
3. If the table already contains rows, inspects a sample to verify two things:
   - `primary_intent` uses the current **Community of Inquiry (CoI)** taxonomy.
   - `timeline` entries are not legacy 140-character truncated previews ending in `...`.
4. If the JSON file on disk has upgraded CoI labels or full post texts, the function clears and re-seeds the table automatically; otherwise, it skips seeding for fast startup.

---

## Related Documentation

- [System Architecture](architecture.md)
- [NLP Pipeline & Profile Generation](nlp-pipeline.md)
- [REST API Reference](api-reference.md)
