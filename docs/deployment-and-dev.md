# Deployment (Docker), Local Development, and Pipeline Execution Guide

[← Back to main README](../README.md)

This guide expands on running the application with Docker Compose, developing locally outside containers, and re-running both the NLP pipeline and the model evaluation script.

---

## 1. Prerequisites

- **To run the full application (recommended):** [Docker](https://docs.docker.com/get-docker/) and **Docker Compose** (on macOS and Windows, simply start Docker Desktop).
- **Only for non-Docker development or re-running the NLP pipeline:**
  - Python `3.10+`
  - Node.js `20+` and `pnpm`
  - Optional to accelerate `pipeline.py`: NVIDIA CUDA GPU or Apple Silicon (MPS).

---

## 2. Docker Compose Deployment

[`docker-compose.yml`](../docker-compose.yml) orchestrates three services with live-reloading volumes mounted to your local code:

| Service | Image / Build | Port | Description |
| :--- | :--- | :---: | :--- |
| `db` | `postgres:15-alpine` | `5432` | PostgreSQL database with persistent volume `db_data` and `pg_isready` healthcheck. |
| `api-backend` | `./backend/Dockerfile` (`python:3.10-slim`) | `8000` | FastAPI + Uvicorn (`--reload`). Waits for `db` to be healthy and executes `seed_database()`. |
| `ui-frontend` | `./frontend/Dockerfile` (`node:20-alpine` + `pnpm`) | `5173` | Vite dev server connected to the API at `http://localhost:8000`. |

### Automatic Startup Sequence

1. `db` initializes PostgreSQL (`mydatabase`, user `myuser`, password `mypassword`) and validates readiness via `pg_isready`.
2. `api-backend` starts once `db` reports `service_healthy`, creates the `student_profiles` table if missing, and loads all **10,924 precomputed profiles** from `backend/student_profiles.json`.
3. `ui-frontend` serves the React dashboard on `http://localhost:5173`.

### Local URLs

- **Dashboard (Frontend):** http://localhost:5173
- **Backend API:** http://localhost:8000
- **Interactive Swagger / OpenAPI Docs:** http://localhost:8000/docs
- **PostgreSQL:** `localhost:5432` (`DB: mydatabase`, `User: myuser`, `Pass: mypassword`)

### Useful Docker Commands

```bash
# Build images and start all services in the foreground
docker compose up --build

# Start in detached (background) mode
docker compose up --build -d

# Follow logs from all services
docker compose logs -f

# Follow only backend logs (useful to confirm PostgreSQL seeding)
docker compose logs -f api-backend

# Stop containers while preserving PostgreSQL data
docker compose down

# Stop containers and remove the db_data volume (forces a clean re-seed from student_profiles.json)
docker compose down -v
```

### Key Environment Variables

| Variable | Service | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | `api-backend` | `postgresql://myuser:mypassword@db:5432/mydatabase` | PostgreSQL connection string (required). |
| `ALLOWED_ORIGINS` | `api-backend` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated list of allowed CORS origins. |
| `WATCHFILES_FORCE_POLLING` | `api-backend` | `true` | Ensures reload file watching works reliably inside mounted volumes. |
| `VITE_API_BASE_URL` | `ui-frontend` | `http://localhost:8000` | Base API URL used by `frontend/src/services/api.ts`. |

---

## 3. Re-running the NLP Pipeline (`backend/pipeline.py`)

> **Note:** Running the pipeline is optional. All 10,924 profiles are already precomputed in `backend/student_profiles.json`.

If you modify formulas, thresholds, CoI categories, or the input dataset (`backend/stanfordMOOCForumPostsSet.xlsx`), run the pipeline locally:

### 1. Install pipeline dependencies

Heavy ML packages (`torch`, `transformers`, `tqdm`) are intentionally excluded from the lightweight API Docker image. Install them in a local virtual environment:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # On Windows: .venv\Scripts\activate
pip install -r req.txt
pip install torch transformers tqdm
```

### 2. Run the pipeline

```bash
python pipeline.py
```

### Technical Notes

- **Estimated runtime:** ~12–15 minutes across all 28,682 posts on a modern GPU (CUDA or MPS); substantially slower on CPU.
- **Quick test runs:** Temporarily set `MAX_ROWS = 200` (instead of `None`) in `backend/pipeline.py` to test changes before running the full dataset.
- **Checkpoint behavior (`Processed_forum_posts.csv`):**
  - If `Processed_forum_posts.csv` already contains current CoI labels, Stage 2 is skipped and only Stage 3 runs (takes seconds).
  - To force fresh transformer inference from scratch, delete `Processed_forum_posts.csv` before running `python pipeline.py`.
- **Reload updated profiles into PostgreSQL:**
  ```bash
  docker compose down -v
  docker compose up --build
  ```

---

## 4. Running Model Evaluation (`backend/evaluate_models.py`)

To independently reproduce the validation metrics against Stanford's human ground-truth labels (requires `backend/stanfordMOOCForumPostsSet.xlsx` and `Processed_forum_posts.csv`):

```bash
python backend/evaluate_models.py
```

The script is read-only over the data and regenerates:
- `backend/docs/model_evaluation_report.md`
- `backend/docs/model_evaluation_metrics.json`

---

## 5. Local Frontend Development (without Docker)

To work directly on the React frontend against a backend running at `http://localhost:8000`:

```bash
cd frontend
pnpm install
pnpm dev
```

Additional frontend verification commands:

```bash
# TypeScript type-check + production bundle
pnpm build

# ESLint check
pnpm lint
```

---

## Related Documentation

- [System Architecture](architecture.md)
- [Database Schema](database.md)
- [NLP Pipeline & Models](nlp-pipeline.md)
- [REST API Reference](api-reference.md)
