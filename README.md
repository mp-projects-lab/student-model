# Student Model — Learning Analytics Dashboard

A learning analytics platform built as a **university capstone and professional internship project**. It transforms educational forum posts into multidimensional student profiles (**behavioral**, **affective**, and **cognitive**) to help instructors and tutors detect early signs of frustration, confusion, or disengagement.

The platform processes the [Stanford MOOCPosts Dataset](https://web.archive.org/web/20220908024430/https://datastage.stanford.edu/StanfordMoocPosts/) (**28,682 cleaned posts** from **10,924 students** across 11 Stanford online courses in _Education_, _Humanities_, and _Medicine_) using pretrained NLP models (RoBERTa and DeBERTa-v3) and exposes the results in an interactive dashboard connected to FastAPI and PostgreSQL.

![Student Model dashboard preview](docs/images/preview.png)

---

## Tech Stack

| Layer | Core Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React, custom SVG charts, `pnpm` |
| **Backend** | Python 3.10, FastAPI, Uvicorn, SQLAlchemy 2.0, Pydantic v2, `psycopg2-binary` |
| **Database** | PostgreSQL 15 (`postgres:15-alpine`) with a hybrid Relational + `JSONB` schema |
| **NLP & Data Pipeline** | PyTorch (CUDA / MPS / CPU), Hugging Face `transformers` (RoBERTa GoEmotions + DeBERTa-v3 CoI), `pandas`, `openpyxl` |
| **Infrastructure** | Docker and Docker Compose (3 orchestrated services) |

> To dive deeper into the data flow, components, and NLP models, see [System Architecture](docs/architecture.md) and [NLP Pipeline & Models](docs/nlp-pipeline.md).

---

## Project Structure

```text
student-model/
├── README.md                       # Executive project overview
├── docker-compose.yml              # PostgreSQL, FastAPI, and Vite orchestration
├── docs/                           # Detailed technical documentation
│   ├── architecture.md             # End-to-end architecture, data flow, and stack
│   ├── database.md                 # Hybrid PostgreSQL + JSONB design and seeding
│   ├── nlp-pipeline.md             # NLP models, CoI framework, formulas, and validation
│   ├── api-reference.md            # Endpoints, parameters, and response schemas
│   ├── deployment-and-dev.md       # Docker deployment, local dev, and pipeline execution
│   └── images/                     # Project screenshots
├── backend/
│   ├── Dockerfile                  # Python 3.10 + Uvicorn image
│   ├── main.py                     # FastAPI API and automatic seeding (seed_database)
│   ├── database.py                 # SQLAlchemy 2.0 engine and session management
│   ├── models.py                   # StudentProfile ORM model (Relational + JSONB)
│   ├── schemas.py                  # Pydantic v2 contracts
│   ├── pipeline.py                 # Offline NLP pipeline (RoBERTa + DeBERTa-v3)
│   ├── evaluate_models.py          # Validation script against human ground-truth labels
│   ├── student_profiles.json       # 10,924 precomputed profiles ready to seed the DB
│   └── docs/                       # DB schema diagram and NLP evaluation report
└── frontend/
    ├── Dockerfile                  # Node 20 + pnpm image
    └── src/
        ├── components/             # KPIs, filters, paginated table, modals, and TimelineChart
        ├── hooks/                  # API data-fetching hooks and debounce
        ├── services/               # FastAPI HTTP client
        ├── types/                  # TypeScript types synchronized with the API
        └── utils/                  # Labels, thresholds, and pedagogical logic
```

---

## Database Schema

The database runs on **PostgreSQL 15** using a **hybrid design (Relational + `JSONB`)** centered on the `student_profiles` table: indexed scalar columns (`student_id`, `course_type`, `high_distress_flag`, `total_posts`) power fast filtering and sorting, while `JSONB` columns (`radar_chart_data`, `dimensions`, `timeline`) store nested profile data so full student records can be served without expensive `JOIN`s.

![Physical schema of the student_profiles table](backend/docs/images/schema_db_1.png)

> For the full column dictionary, JSON examples, architectural rationale, and `seed_database()` behavior, see [Database Schema](docs/database.md).

---

## Quick Start

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and **Docker Compose** installed.

### 1. Clone the repository

```bash
git clone https://github.com/mp-projects-lab/student-model.git
cd student-model
```

### 2. Run the project with Docker

```bash
# Build images and start PostgreSQL, FastAPI, and React
docker compose up --build

# Or run in detached mode
docker compose up --build -d
```

On startup, the backend automatically creates the `student_profiles` table and seeds all **10,924 precomputed profiles** from `backend/student_profiles.json`.

- **Dashboard (Frontend):** http://localhost:5173
- **Backend API:** http://localhost:8000
- **Interactive API Docs (Swagger):** http://localhost:8000/docs

Basic lifecycle commands:

```bash
# Stop containers while preserving PostgreSQL data
docker compose down

# Stop containers and wipe the PostgreSQL volume for a fresh seed
docker compose down -v
```

### 3. (Optional) Re-run the NLP pipeline

You do not need to run the pipeline to use the app, as student profiles come precomputed. If you want to regenerate `student_profiles.json` from the raw dataset (requires `torch`, `transformers`, `tqdm`, `pandas`, and `openpyxl` installed locally):

```bash
cd backend
python pipeline.py
```

> For virtual environment setup, partial test runs (`MAX_ROWS`), local development without Docker, and running `evaluate_models.py`, see [Deployment & Development Guide](docs/deployment-and-dev.md).

---

## Detailed Documentation

To explore any part of the system in depth, check the `docs/` directory:

| Document | Contents |
| :--- | :--- |
| [System Architecture](docs/architecture.md) | End-to-end data flow, full tech stack, and internal frontend/backend architecture. |
| [Database Schema](docs/database.md) | Column dictionary, `JSONB` structure, hybrid design rationale, and automatic seeding. |
| [NLP Pipeline & Pedagogical Framework](docs/nlp-pipeline.md) | Pipeline stages, RoBERTa and DeBERTa-v3 models, CoI taxonomy, behavioral formula, and validation summary. |
| [REST API Reference](docs/api-reference.md) | Endpoints, query parameters, response examples, and error handling. |
| [Deployment & Development](docs/deployment-and-dev.md) | Docker configuration, environment variables, local development, and pipeline/evaluation execution. |
| [NLP Model Evaluation Report](backend/docs/model_evaluation_report.md) | Full validation metrics generated by `evaluate_models.py` against Stanford human annotations. |
