# Student Model — Learning Analytics Dashboard

Plataforma de analítica de aprendizaje desarrollada como proyecto de **residencia profesional y titulación universitaria**. Transforma publicaciones de foros educativos en perfiles multidimensionales de estudiantes (**conductual**, **afectivo** y **cognitivo**) para ayudar a docentes y tutores a detectar tempranamente señales de frustración, confusión o rezago.

Procesa el dataset _Stanford MOOC Forum Posts_ (**28,682 publicaciones** limpias de **10,924 estudiantes** en cursos de _Education_, _Humanities_ y _Medicine_) mediante modelos preentrenados de NLP (RoBERTa y DeBERTa-v3) y presenta los resultados en un panel interactivo conectado a FastAPI y PostgreSQL.

![Vista previa del dashboard Student Model](docs/images/preview.png)

---

## Stack Tecnológico

| Capa | Tecnologías principales |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React, gráficos SVG propios, `pnpm` |
| **Backend** | Python 3.10, FastAPI, Uvicorn, SQLAlchemy 2.0, Pydantic v2, `psycopg2-binary` |
| **Base de Datos** | PostgreSQL 15 (`postgres:15-alpine`) con esquema híbrido Relacional + `JSONB` |
| **Pipeline NLP y Datos** | PyTorch (CUDA / MPS / CPU), Hugging Face `transformers` (RoBERTa GoEmotions + DeBERTa-v3 CoI), `pandas`, `openpyxl` |
| **Infraestructura** | Docker y Docker Compose (3 servicios orquestados) |

> Para profundizar en el flujo de datos, componentes y modelos NLP, consulta [Arquitectura del Sistema](docs/architecture.md) y [Pipeline NLP y Modelos](docs/nlp-pipeline.md).

---

## Estructura del Proyecto

```text
student-model/
├── README.md                       # Resumen ejecutivo del proyecto
├── docker-compose.yml              # Orquestación de PostgreSQL, FastAPI y Vite
├── docs/                           # Documentación técnica detallada
│   ├── architecture.md             # Arquitectura, flujo de datos y stack a fondo
│   ├── database.md                 # Diseño híbrido PostgreSQL + JSONB y seed
│   ├── nlp-pipeline.md             # Modelos NLP, marco CoI, fórmulas y validación
│   ├── api-reference.md            # Endpoints, parámetros y esquemas de la API
│   ├── deployment-and-dev.md       # Despliegue Docker, desarrollo local y pipeline
│   └── images/                     # Capturas de pantalla del proyecto
├── backend/
│   ├── Dockerfile                  # Imagen Python 3.10 + Uvicorn
│   ├── main.py                     # API FastAPI y volcado inicial (seed_database)
│   ├── database.py                 # Motor y sesiones SQLAlchemy 2.0
│   ├── models.py                   # Modelo ORM StudentProfile (Relacional + JSONB)
│   ├── schemas.py                  # Contratos Pydantic v2
│   ├── pipeline.py                 # Pipeline NLP offline (RoBERTa + DeBERTa-v3)
│   ├── evaluate_models.py          # Script de validación contra etiquetas humanas
│   ├── student_profiles.json       # 10,924 perfiles precalculados para poblar la BD
│   └── docs/                       # Diagramas de BD y reporte de evaluación NLP
└── frontend/
    ├── Dockerfile                  # Imagen Node 20 + pnpm
    └── src/
        ├── components/             # KPIs, filtros, tabla paginada, modales y TimelineChart
        ├── hooks/                  # Hooks de consumo de API y debounce
        ├── services/               # Cliente HTTP hacia FastAPI
        ├── types/                  # Tipos TypeScript sincronizados con la API
        └── utils/                  # Etiquetas en español, umbrales y lógica pedagógica
```

---

## Esquema de Base de Datos

La base de datos opera en **PostgreSQL 15** con un **diseño híbrido (Relacional + `JSONB`)** centrado en la tabla `student_profiles`: columnas escalares indexadas (`student_id`, `course_type`, `high_distress_flag`, `total_posts`) para filtros y ordenamientos rápidos, combinadas con columnas `JSONB` (`radar_chart_data`, `dimensions`, `timeline`) para servir expedientes completos sin `JOIN`s costosos.

![Esquema físico de la tabla student_profiles](backend/docs/images/schema_db_1.png)

> Para ver el diccionario completo de columnas, ejemplos JSON, decisiones de diseño y el mecanismo de `seed_database()`, consulta [Esquema de Base de Datos](docs/database.md).

---

## Inicio Rápido

### Requisitos previos

- [Docker](https://docs.docker.com/get-docker/) y **Docker Compose** instalados.

### 1. Clonar el repositorio

```bash
git clone https://github.com/mp-projects-lab/student-model.git
cd student-model
```

### 2. Levantar el proyecto con Docker

```bash
# Construir imágenes y levantar PostgreSQL, FastAPI y React
docker compose up --build

# O en segundo plano
docker compose up --build -d
```

Al iniciar, el backend crea la tabla `student_profiles` y carga automáticamente los **10,924 perfiles** precalculados desde `backend/student_profiles.json`.

- **Dashboard (Frontend):** http://localhost:5173
- **API Backend:** http://localhost:8000
- **Documentación API (Swagger):** http://localhost:8000/docs

Comandos básicos de control:

```bash
# Detener servicios conservando los datos de PostgreSQL
docker compose down

# Detener servicios y reiniciar PostgreSQL desde cero
docker compose down -v
```

### 3. (Opcional) Ejecutar el pipeline NLP

No es necesario para correr la aplicación porque los perfiles ya vienen precalculados. Si deseas regenerar `student_profiles.json` desde el dataset original (requiere `torch`, `transformers`, `tqdm`, `pandas` y `openpyxl` en tu entorno local):

```bash
cd backend
python pipeline.py
```

> Para instrucciones detalladas de entorno virtual, pruebas parciales (`MAX_ROWS`), desarrollo local sin Docker y ejecución de `evaluate_models.py`, consulta [Guía de Despliegue y Desarrollo](docs/deployment-and-dev.md).

---

## Documentación Detallada

Para profundizar en cualquier componente del sistema, consulta la carpeta `docs/`:

| Documento | Contenido |
| :--- | :--- |
| [Arquitectura del Sistema](docs/architecture.md) | Flujo de datos end-to-end, stack detallado y estructura interna de frontend y backend. |
| [Esquema de Base de Datos](docs/database.md) | Diccionario de columnas, estructura `JSONB`, justificación del diseño híbrido y volcado automático. |
| [Pipeline NLP y Marco Pedagógico](docs/nlp-pipeline.md) | Etapas del pipeline, modelos RoBERTa y DeBERTa-v3, taxonomía CoI, fórmula conductual y resumen de validación. |
| [Referencia de la API REST](docs/api-reference.md) | Endpoints, parámetros de consulta, ejemplos de respuesta y manejo de errores. |
| [Despliegue y Desarrollo](docs/deployment-and-dev.md) | Configuración de Docker, variables de entorno, desarrollo local y re-ejecución del pipeline/evaluación. |
| [Reporte de Validación NLP](backend/docs/model_evaluation_report.md) | Métricas completas generadas por `evaluate_models.py` contra etiquetas humanas de Stanford. |
