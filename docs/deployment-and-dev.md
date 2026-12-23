# Guía de Despliegue (Docker), Desarrollo Local y Ejecución del Pipeline

[← Volver al README principal](../README.md)

Esta guía amplía las instrucciones de puesta en marcha del proyecto con Docker Compose, desarrollo local fuera de contenedores y re-ejecución del pipeline NLP y su script de evaluación.

---

## 1. Requisitos Previos

- **Para correr la aplicación completa (recomendado):** [Docker](https://docs.docker.com/get-docker/) y **Docker Compose** (en macOS y Windows basta con abrir Docker Desktop).
- **Solo si deseas desarrollo sin Docker o re-ejecutar el pipeline NLP:**
  - Python `3.10+`
  - Node.js `20+` y `pnpm`
  - Opcional para acelerar `pipeline.py`: GPU NVIDIA con CUDA o equipo Apple Silicon (MPS).

---

## 2. Despliegue con Docker Compose

El archivo [`docker-compose.yml`](../docker-compose.yml) orquesta tres servicios con *hot-reload* montado sobre el código local:

| Servicio | Imagen / Build | Puerto | Descripción |
| :--- | :--- | :---: | :--- |
| `db` | `postgres:15-alpine` | `5432` | Base de datos PostgreSQL con volumen persistente `db_data` y `healthcheck` (`pg_isready`). |
| `api-backend` | `./backend/Dockerfile` (`python:3.10-slim`) | `8000` | API FastAPI + Uvicorn (`--reload`). Espera a que `db` pase su `healthcheck` y ejecuta `seed_database()`. |
| `ui-frontend` | `./frontend/Dockerfile` (`node:20-alpine` + `pnpm`) | `5173` | Servidor Vite conectado a la API en `http://localhost:8000`. |

### Ciclo de arranque automático

1. `db` inicia PostgreSQL (`mydatabase`, usuario `myuser`, contraseña `mypassword`) y valida disponibilidad con `pg_isready`.
2. `api-backend` arranca solo cuando `db` reporta `service_healthy`. Al iniciar, crea la tabla `student_profiles` si no existe y carga los **10,924 perfiles** precalculados desde `backend/student_profiles.json`.
3. `ui-frontend` levanta Vite en `http://localhost:5173`.

### URLs disponibles al levantar

- **Dashboard (Frontend):** http://localhost:5173
- **API Backend:** http://localhost:8000
- **Documentación Swagger / OpenAPI:** http://localhost:8000/docs
- **PostgreSQL:** `localhost:5432` (`DB: mydatabase`, `User: myuser`, `Pass: mypassword`)

### Comandos útiles de Docker

```bash
# Construir imágenes y levantar todos los servicios en primer plano
docker compose up --build

# Levantar en segundo plano (modo daemon)
docker compose up --build -d

# Ver logs en tiempo real de todos los servicios
docker compose logs -f

# Ver únicamente los logs del backend (útil para confirmar el volcado inicial en PostgreSQL)
docker compose logs -f api-backend

# Detener contenedores conservando los datos almacenados en PostgreSQL
docker compose down

# Detener contenedores y eliminar el volumen db_data (fuerza un volcado limpio desde student_profiles.json)
docker compose down -v
```

### Variables de entorno relevantes

| Variable | Servicio | Valor por defecto | Propósito |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | `api-backend` | `postgresql://myuser:mypassword@db:5432/mydatabase` | Cadena de conexión a PostgreSQL (obligatoria). |
| `ALLOWED_ORIGINS` | `api-backend` | `http://localhost:5173,http://127.0.0.1:5173` | Lista separada por comas de orígenes permitidos por CORS. |
| `WATCHFILES_FORCE_POLLING` | `api-backend` | `true` | Asegura detección de cambios en volúmenes montados. |
| `VITE_API_BASE_URL` | `ui-frontend` | `http://localhost:8000` | URL base consumida por `frontend/src/services/api.ts`. |

---

## 3. Re-ejecución del Pipeline NLP (`backend/pipeline.py`)

> **Nota:** No necesitas correr el pipeline para levantar ni probar la aplicación. Los 10,924 perfiles ya están precalculados en `backend/student_profiles.json`.

Si modificas fórmulas, umbrales, categorías pedagógicas o el dataset de entrada (`backend/stanfordMOOCForumPostsSet.xlsx`), sigue estos pasos en tu entorno local:

### 1. Instalar dependencias del pipeline

Las librerías de inferencia pesada (`torch`, `transformers`, `tqdm`) no se instalan en la imagen ligera de la API para mantener rápido el despliegue Docker. Instálalas en un entorno virtual local:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # En Windows: .venv\Scripts\activate
pip install -r req.txt
pip install torch transformers tqdm
```

### 2. Ejecutar el pipeline

```bash
python pipeline.py
```

### Consideraciones técnicas del pipeline

- **Tiempo estimado:** ~12–15 minutos sobre las 28,682 publicaciones en GPU moderna (CUDA o MPS); significativamente más lento en CPU.
- **Pruebas rápidas:** Puedes cambiar temporalmente `MAX_ROWS = None` en `backend/pipeline.py` por un entero pequeño (por ejemplo `MAX_ROWS = 200`) para validar cambios antes de correr el dataset completo.
- **Uso de *checkpoint* (`Processed_forum_posts.csv`):**
  - Si `Processed_forum_posts.csv` existe con etiquetas CoI vigentes, la Etapa 2 se omite y solo se ejecuta la Etapa 3 (agregación y generación de `student_profiles.json`), lo que toma segundos.
  - Para forzar inferencia completa desde cero, elimina `Processed_forum_posts.csv` antes de correr `python pipeline.py`.
- **Recargar cambios en PostgreSQL:** Una vez regenerado `backend/student_profiles.json`, reinicia la base limpia con:
  ```bash
  docker compose down -v
  docker compose up --build
  ```

---

## 4. Ejecución de la Evaluación de Modelos (`backend/evaluate_models.py`)

Para reproducir de manera independiente las métricas de validación contra las etiquetas humanas de Stanford (requiere `backend/stanfordMOOCForumPostsSet.xlsx` y `Processed_forum_posts.csv`):

```bash
python backend/evaluate_models.py
```

El script es de solo lectura sobre los datos y regenera automáticamente:
- `backend/docs/model_evaluation_report.md`
- `backend/docs/model_evaluation_metrics.json`

---

## 5. Desarrollo Local del Frontend (sin Docker)

Si deseas trabajar solo en la interfaz web apuntando a un backend ya levantado en `http://localhost:8000`:

```bash
cd frontend
pnpm install
pnpm dev
```

Comandos adicionales de verificación del frontend:

```bash
# Compilación TypeScript + bundle de producción
pnpm build

# Revisión de reglas ESLint
pnpm lint
```

---

## Documentación Relacionada

- [Arquitectura del Sistema](architecture.md)
- [Esquema de Base de Datos](database.md)
- [Pipeline NLP y Modelos Utilizados](nlp-pipeline.md)
- [Referencia de la API REST](api-reference.md)
