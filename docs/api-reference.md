# REST API Reference (FastAPI)

[← Back to main README](../README.md)

The backend in [`backend/main.py`](../backend/main.py) exposes a read-only (`GET`) REST API validated with **Pydantic v2** ([`backend/schemas.py`](../backend/schemas.py)).

- **Local base URL (Docker):** `http://localhost:8000`
- **Interactive Swagger UI:** `http://localhost:8000/docs`
- **ReDoc:** `http://localhost:8000/redoc`
- **CORS:** Allows origins defined in `ALLOWED_ORIGINS` (defaults to `http://localhost:5173,http://127.0.0.1:5173`).

---

## Endpoints Summary

| Method | Path | Primary Use |
| :--- | :--- | :--- |
| `GET` | `/` | Basic service healthcheck. |
| `GET` | `/api/summary` | Global student counts, high-distress totals, and course breakdown. |
| `GET` | `/api/analytics` | Aggregated metrics for the 4 dashboard KPI cards (global or per course). |
| `GET` | `/api/students` | Paginated student list with filters, escaped search, and sorting. |
| `GET` | `/api/students/{student_id}` | Full student record including the chronological `timeline`. |

---

## 1. `GET /`

Confirms the FastAPI service is running.

**Response `200 OK`:**
```json
{
  "mensaje": "API del Student Model funcionando correctamente con PostgreSQL"
}
```

---

## 2. `GET /api/summary`

Returns a global cohort summary in a single SQL query grouped by `course_type`.

**Response `200 OK` (`DashboardSummaryResponse`):**
```json
{
  "total_students": 10924,
  "high_distress_count": 2559,
  "high_distress_rate_pct": 23.43,
  "courses_breakdown": {
    "Education": 4120,
    "Humanities": 3890,
    "Medicine": 2914
  }
}
```

---

## 3. `GET /api/analytics`

Computes aggregated metrics directly in PostgreSQL for the four top dashboard cards: risk status distribution, multidimensional averages, top 5 primary emotions, CoI intent distribution, and per-course averages (`course_radars`) used for student-vs-group comparisons.

### Query Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `course_type` | `Education \| Medicine \| Humanities` | No | Filters aggregates to a single course domain. Omit for global totals. |

**Example:** `GET /api/analytics?course_type=Education`

**Response `200 OK` (`CourseAnalyticsResponse`):**
```json
{
  "course_type": "Education",
  "total_students": 4120,
  "total_posts": 11240,
  "status_breakdown": {
    "risk": 910,
    "risk_pct": 22.1,
    "caution": 720,
    "caution_pct": 17.5,
    "safe": 2490,
    "safe_pct": 60.4
  },
  "radar_avg": [
    { "dimension": "Behavioral Engagement", "score": 50.1, "fullMark": 100 },
    { "dimension": "Cognitive Depth", "score": 56.4, "fullMark": 100 },
    { "dimension": "Affective Stability", "score": 81.2, "fullMark": 100 },
    { "dimension": "Distress Risk", "score": 18.8, "fullMark": 100 }
  ],
  "top_emotions": [
    { "emotion": "neutral", "count": 2150, "pct": 52.2 }
  ],
  "intents": [
    { "intent": "Triggering (Questioning)", "count": 1900, "pct": 46.1 }
  ],
  "course_radars": {
    "ALL": [],
    "Education": [],
    "Humanities": [],
    "Medicine": []
  }
}
```

---

## 4. `GET /api/students`

Returns a paginated list of students along with `total_matching`. By default, applies deferred loading on `timeline` (`include_timeline=false`) to keep responses fast and lightweight.

### Query Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :---: | :--- |
| `course_type` | `Education \| Medicine \| Humanities` | `null` | Filters by course domain. |
| `status` | `risk \| caution \| safe` | `null` | Filters by distress tier (`>=30%`, `15–29.9%`, `<15%`). Takes precedence over `high_distress_only`. |
| `intent` | `string` | `null` | Exact filter on `dimensions.cognitive.primary_intent`. |
| `high_distress_only` | `boolean` | `false` | Filters students with `high_distress_flag = true` (used when `status` is not provided). |
| `min_posts` | `int (>= 0)` | `1` | Minimum post count per student. |
| `search` | `string` | `null` | Case-insensitive partial match on `student_id` (`ILIKE` with SQL wildcards `\`, `%`, `_` escaped). |
| `sort_by` | `total_posts \| last_updated \| student_id \| avg_distress` | `total_posts` | Primary sort field (deterministic tie-breaker on `student_id ASC`). |
| `sort_order` | `asc \| desc` | `desc` | Sort direction. |
| `limit` | `int (1–500)` | `50` | Number of students per page. |
| `offset` | `int (>= 0)` | `0` | Pagination offset. |
| `include_timeline` | `boolean` | `false` | When `true`, includes the full `timeline` array for each item. |

**Example:**
`GET /api/students?course_type=Medicine&status=risk&min_posts=2&sort_by=avg_distress&sort_order=desc&limit=10&offset=0`

**Response `200 OK` (`PaginatedStudentsResponse`):**
```json
{
  "total_matching": 142,
  "limit": 10,
  "offset": 0,
  "items": [
    {
      "student_id": "A1B2C3D4",
      "course_type": "Medicine",
      "last_updated": "2014-05-12T18:30:00",
      "high_distress_flag": true,
      "radar_chart_data": [],
      "dimensions": {
        "behavioral": {},
        "affective": {},
        "cognitive": {}
      }
    }
  ]
}
```

---

## 5. `GET /api/students/{student_id}`

Fetches a single student's full profile, including all three dimensions, `radar_chart_data`, and the complete chronological `timeline`. Normalizes `student_id` via `strip().upper()`.

- **Response `200 OK` (`StudentDetailResponse`):** Complete student object including `timeline`.
- **Response `404 Not Found`:**
```json
{
  "detail": "Student not found"
}
```

---

## Related Documentation

- [System Architecture](architecture.md)
- [Database Schema](database.md)
- [Deployment & Development Guide](deployment-and-dev.md)
