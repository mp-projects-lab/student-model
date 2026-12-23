# System Architecture and Tech Stack

[← Back to main README](../README.md)

This document describes the architecture of **Student Model — Learning Analytics Dashboard**, its end-to-end data flow, and the responsibilities of each technology layer.

---

## 1. End-to-End Data Flow

The system decouples **offline batch NLP processing** from **real-time interactive querying (API + Dashboard)** to deliver fast response times without requiring a GPU in production:

```mermaid
flowchart LR
    A["Stanford MOOC Dataset<br/>(stanfordMOOCForumPostsSet.xlsx)"] --> B["Offline NLP Pipeline<br/>(backend/pipeline.py)"]
    B --> C["CSV Checkpoint<br/>(Processed_forum_posts.csv)"]
    B --> D["Precomputed Profiles<br/>(backend/student_profiles.json)"]
    D -->|"seed_database() on startup"| E[("PostgreSQL 15<br/>student_profiles table<br/>Relational + JSONB")]
    E <-->|"SQLAlchemy 2.0"| F["REST API<br/>(FastAPI + Uvicorn)"]
    F <-->|"JSON over HTTP (GET)"| G["Instructor Dashboard<br/>(React 19 + TypeScript + Vite)"]
```

1. **Ingestion & NLP (Offline):** `backend/pipeline.py` cleans the 29,604 raw posts from the _Stanford MOOC Forum Posts_ dataset into 28,682 valid posts across 10,924 students, runs batch inference with RoBERTa and DeBERTa-v3, and aggregates profiles into `backend/student_profiles.json`.
2. **Automatic Seeding (`seed_database`):** When `api-backend` starts, FastAPI's `lifespan` hook creates the `student_profiles` table in PostgreSQL 15 and bulk-inserts all profiles if the table is empty or if a newer JSON payload is detected on disk.
3. **Analytical Querying (Online):** FastAPI queries PostgreSQL directly (combining indexed scalar columns, `JSONB` SQL expressions, and deferred loading of `timeline`) and serves read-only endpoints validated with Pydantic v2.
4. **Pedagogical Visualization:** The React frontend consumes the API and translates technical scores into actionable indicators for instructors and tutors.

---

## 2. Detailed Tech Stack

### Frontend (`frontend/`)

| Technology | Version / Detail | Role in the Project |
| :--- | :--- | :--- |
| **React** | `19.2.x` | Modular, reactive user interface for the instructor dashboard. |
| **TypeScript** | `~6.0` | Strict typing synchronized with the backend Pydantic contracts (`src/types/student.ts`). |
| **Vite** | `8.2.x` | Development server with HMR and production bundler. |
| **Tailwind CSS** | `4.3.x` (`@tailwindcss/vite`) | Utility-first styling and semantic design tokens (`risk`, `caution`, `safe`, `surface`, `ink`). |
| **Lucide React** | `1.76.x` | Consistent iconography across KPI cards, filters, modals, and the built-in guide. |
| **Custom SVG Visualizations** | No heavy charting library | Interactive chronological chart (`TimelineChart`), multidimensional profile bars, and course-average comparison bars. |
| **pnpm** | Corepack (Node 20) | Fast, deterministic package management. |

### Backend (`backend/`)

| Technology | Version / Detail | Role in the Project |
| :--- | :--- | :--- |
| **Python** | `3.10` (`python:3.10-slim`) | Runtime for the API and data/evaluation scripts. |
| **FastAPI** | — | Async web framework with automatic request validation and OpenAPI/Swagger docs (`/docs`). |
| **Uvicorn** | — | ASGI server running with `--reload` for Docker development. |
| **SQLAlchemy** | `2.0` (`DeclarativeBase`) | ORM, schema creation, `JSONB` expressions, and deferred column loading (`defer`). |
| **Pydantic** | `v2` | Request/response contracts and query parameter validation (`backend/schemas.py`). |
| **psycopg2-binary** | — | PostgreSQL driver used by SQLAlchemy. |

### Database & Infrastructure

| Technology | Version / Detail | Role in the Project |
| :--- | :--- | :--- |
| **PostgreSQL** | `15` (`postgres:15-alpine`) | Relational + `JSONB` persistence with named volume `db_data` and a `healthcheck`. |
| **Docker & Docker Compose** | 3 orchestrated services | Isolated, reproducible multi-service runtime (`db`, `api-backend`, `ui-frontend`). |

### Data Science & NLP Pipeline (`backend/pipeline.py`, `backend/evaluate_models.py`)

| Technology | Role in the Project |
| :--- | :--- |
| **PyTorch** | Automatic hardware acceleration on NVIDIA CUDA (`float16`), Apple Silicon MPS, or CPU. |
| **Hugging Face `transformers`** | Batch inference with `SamLowe/roberta-base-go_emotions` and `MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli`. |
| **pandas / numpy / openpyxl** | `.xlsx` ingestion/cleaning, cohort-normalized statistical aggregations, and model evaluation. |
| **tqdm** | Progress bars during batch NLP inference. |

---

## 3. Frontend Architecture

The frontend is organized by responsibility under `frontend/src/`:

```text
frontend/src/
├── App.tsx                  # Root layout (Header, Main, and GuideModal)
├── main.tsx                 # React entry point
├── index.css                # Tailwind v4 configuration and theme tokens
├── types/student.ts         # TypeScript interfaces aligned with backend/schemas.py
├── services/
│   ├── api.ts               # fetch wrapper with AbortSignal, ApiError, and query builder
│   └── studentsService.ts   # API calls to /api/analytics, /api/students, and /api/students/{id}
├── hooks/
│   ├── useCourseAnalytics.ts # Fetches aggregated KPIs for the selected course
│   ├── useStudents.ts        # Fetches paginated student table with filters and request cancellation
│   ├── useStudentDetail.ts   # On-demand fetch for the full student record (including timeline)
│   └── useDebounce.ts        # 300 ms debounce for student_id search input
├── utils/
│   ├── status.ts            # Threshold mapping (<15% Safe, 15–29.9% Caution, >=30% Risk)
│   ├── labels.ts            # Display labels for courses, 28 emotions, and CoI intents
│   ├── pedagogical.ts       # Instructor recommendations, temporal trend, and highlighted posts
│   └── formatters.ts        # Consistent formatting for numbers, percentages, and dates
└── components/
    ├── layout/              # Sticky Header with guide trigger and Main orchestrator
    ├── filters/             # CoursePills, StudentsFilterBar, and accessible FilterSelect
    ├── kpi/                 # CourseOverviewGrid (4 cards: Status, Profile, Emotions, Focus)
    ├── students/            # StudentsTable, StatusBadge, and StudentsPagination
    ├── charts/              # TimelineChart (SVG evolution chart with 30% threshold and clickable points)
    └── modals/              # StudentDetailModal (Summary + Messages), ForumPostCard, and GuideModal
```

### Key Dashboard Interactions

- **Cross-filtering from KPI cards:** Clicking a status segment (`Prioritario`, `Atención`, `Estable`) or a cognitive focus category (CoI) automatically filters the student table below.
- **Student Detail Modal (`StudentDetailModal`):** Selecting a row requests `GET /api/students/{student_id}` to fetch the full `timeline`. It supports previous/next navigation across the current page, point-difference comparison against the course average (`Student − Group`), an interactive timeline chart, and per-post filtering by distress tier.
- **Built-in Guide (`GuideModal`):** Three-tab help modal designed for non-technical instructors explaining table colors, course KPI cards, and individual student records.

---

## 4. Backend Architecture

The backend in `backend/` follows a lightweight, read-optimized structure:

- **`database.py`:** Reads `DATABASE_URL`, initializes the SQLAlchemy engine with `pool_pre_ping=True`, and exposes `SessionLocal` and the `get_db()` dependency.
- **`models.py`:** Defines the `StudentProfile` ORM model mapped to `student_profiles` with 5 scalar columns and 3 `JSONB` columns.
- **`schemas.py`:** Defines literal types (`CourseType`, `DistressStatus`, `SortField`, `SortOrder`) and Pydantic response models enforcing the frontend API contract.
- **`main.py`:**
  - Configures `lifespan` to run `seed_database()` on startup and call `engine.dispose()` on shutdown.
  - Configures CORS via `ALLOWED_ORIGINS`, restricted to `GET` requests.
  - Executes SQL aggregations directly over `JSONB` fields for `/api/analytics` and applies `defer(StudentProfile.timeline)` in `/api/students`.

---

## Related Documentation

- [Database Schema & Hybrid Design](database.md)
- [NLP Pipeline, Models & Pedagogical Framework](nlp-pipeline.md)
- [REST API Reference](api-reference.md)
- [Deployment & Development Guide](deployment-and-dev.md)
