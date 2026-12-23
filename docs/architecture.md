# Arquitectura del Sistema y Stack Tecnológico

[← Volver al README principal](../README.md)

Este documento describe en detalle la arquitectura de **Student Model — Learning Analytics Dashboard**, el flujo de datos de extremo a extremo y las responsabilidades de cada capa tecnológica.

---

## 1. Visión General del Flujo de Datos

El proyecto separa el **procesamiento analítico por lotes (offline NLP)** de la **consulta interactiva en tiempo real (API + Dashboard)** para garantizar tiempos de respuesta rápidos sin requerir GPU en producción:

```mermaid
flowchart LR
    A["Dataset Stanford MOOC<br/>(stanfordMOOCForumPostsSet.xlsx)"] --> B["Pipeline NLP Offline<br/>(backend/pipeline.py)"]
    B --> C["Checkpoint CSV<br/>(Processed_forum_posts.csv)"]
    B --> D["Perfiles Precalculados<br/>(backend/student_profiles.json)"]
    D -->|"seed_database() al iniciar"| E[("PostgreSQL 15<br/>Tabla student_profiles<br/>Relacional + JSONB")]
    E <-->|"SQLAlchemy 2.0"| F["API REST<br/>(FastAPI + Uvicorn)"]
    F <-->|"JSON sobre HTTP (GET)"| G["Dashboard Docente<br/>(React 19 + TypeScript + Vite)"]
```

1. **Ingesta y NLP (Offline):** `backend/pipeline.py` limpia las 29,604 publicaciones originales del dataset _Stanford MOOC Forum Posts_, obtiene 28,682 publicaciones válidas de 10,924 estudiantes, ejecuta inferencia con RoBERTa y DeBERTa-v3 y agrega los resultados en `backend/student_profiles.json`.
2. **Carga automática (`seed_database`):** Al iniciar el contenedor `api-backend`, el ciclo `lifespan` de FastAPI crea la tabla `student_profiles` en PostgreSQL 15 y realiza el volcado masivo si la tabla está vacía o si detecta una versión más reciente del archivo JSON.
3. **Consulta analítica (Online):** FastAPI consulta directamente PostgreSQL (usando columnas escalares indexadas + expresiones `JSONB` + carga diferida de `timeline`) y expone endpoints de solo lectura validados con Pydantic v2.
4. **Visualización pedagógica:** El frontend en React consume la API y traduce los indicadores técnicos en métricas interpretables para docentes y tutores.

---

## 2. Stack Tecnológico Detallado

### Frontend (`frontend/`)

| Tecnología | Versión / Detalle | Rol en el proyecto |
| :--- | :--- | :--- |
| **React** | `19.2.x` | Construcción de la interfaz modular y reactiva del panel docente. |
| **TypeScript** | `~6.0` | Tipado estricto sincronizado con los contratos Pydantic de la API (`src/types/student.ts`). |
| **Vite** | `8.2.x` | Servidor de desarrollo con HMR y empaquetador de producción. |
| **Tailwind CSS** | `4.3.x` (`@tailwindcss/vite`) | Sistema de estilos utilitario y tokens semánticos (`risk`, `caution`, `safe`, `surface`, `ink`). |
| **Lucide React** | `1.76.x` | Iconografía consistente en tarjetas, filtros, modales y guía interactiva. |
| **Visualizaciones SVG propias** | Sin librerías externas pesadas | Gráfica cronológica interactiva (`TimelineChart`), barras de perfil multidimensional y comparativas contra el promedio del curso. |
| **pnpm** | Corepack (Node 20) | Gestión rápida y determinista de dependencias. |

### Backend (`backend/`)

| Tecnología | Versión / Detalle | Rol en el proyecto |
| :--- | :--- | :--- |
| **Python** | `3.10` (`python:3.10-slim`) | Entorno de ejecución de la API y los scripts de datos/evaluación. |
| **FastAPI** | — | Framework web asíncrono con validación automática y documentación OpenAPI/Swagger (`/docs`). |
| **Uvicorn** | — | Servidor ASGI con `--reload` para desarrollo dentro de Docker. |
| **SQLAlchemy** | `2.0` (`DeclarativeBase`) | ORM, generación de esquema, expresiones `JSONB` y carga diferida (`defer`). |
| **Pydantic** | `v2` | Contratos de entrada/salida y validación de query params (`backend/schemas.py`). |
| **psycopg2-binary** | — | Driver de conexión entre SQLAlchemy y PostgreSQL. |

### Base de Datos e Infraestructura

| Tecnología | Versión / Detalle | Rol en el proyecto |
| :--- | :--- | :--- |
| **PostgreSQL** | `15` (`postgres:15-alpine`) | Persistencia relacional + `JSONB` con volumen nombrado `db_data` y `healthcheck`. |
| **Docker & Docker Compose** | 3 servicios orquestados | Aislamiento y despliegue reproducible (`db`, `api-backend`, `ui-frontend`). |

### Pipeline de Ciencia de Datos y NLP (`backend/pipeline.py`, `backend/evaluate_models.py`)

| Tecnología | Rol en el proyecto |
| :--- | :--- |
| **PyTorch** | Aceleración automática en NVIDIA CUDA (`float16`), Apple Silicon MPS o CPU. |
| **Hugging Face `transformers`** | Inferencia por lotes con `SamLowe/roberta-base-go_emotions` y `MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli`. |
| **pandas / numpy / openpyxl** | Limpieza del archivo `.xlsx`, agregaciones estadísticas por cohorte y evaluación de métricas. |
| **tqdm** | Barras de progreso durante la inferencia por lotes. |

---

## 3. Arquitectura del Frontend

El frontend está organizado por responsabilidades dentro de `frontend/src/`:

```text
frontend/src/
├── App.tsx                  # Contenedor principal (Header, Main y GuideModal)
├── main.tsx                 # Punto de entrada React
├── index.css                # Configuración Tailwind v4 y tokens de tema
├── types/student.ts         # Interfaces TypeScript alineadas con backend/schemas.py
├── services/
│   ├── api.ts               # Cliente fetch con AbortSignal, ApiError y query builder
│   └── studentsService.ts   # Llamadas a /api/analytics, /api/students y /api/students/{id}
├── hooks/
│   ├── useCourseAnalytics.ts # Consulta KPIs agregados del curso activo
│   ├── useStudents.ts        # Consulta tabla paginada con filtros y cancelación en vuelo
│   ├── useStudentDetail.ts   # Carga bajo demanda del expediente completo (incluye timeline)
│   └── useDebounce.ts        # Debounce (300 ms) para la búsqueda por student_id
├── utils/
│   ├── status.ts            # Mapeo de umbrales (<15% Estable, 15-29.9% Atención, >=30% Prioritario)
│   ├── labels.ts            # Traducción al español de cursos, 28 emociones y etiquetas CoI
│   ├── pedagogical.ts       # Recomendaciones docentes, tendencia temporal y mensajes destacados
│   └── formatters.ts        # Formateo consistente de números, porcentajes y fechas
└── components/
    ├── layout/              # Header sticky con botón de guía y Main orquestador
    ├── filters/             # CoursePills, StudentsFilterBar y FilterSelect accesible
    ├── kpi/                 # CourseOverviewGrid (4 tarjetas: Estado, Perfil, Emociones, Enfoque)
    ├── students/            # StudentsTable, StatusBadge y StudentsPagination
    ├── charts/              # TimelineChart (evolución SVG con umbral de 30% y puntos clicables)
    └── modals/              # StudentDetailModal (Resumen + Mensajes), ForumPostCard y GuideModal
```

### Interacciones clave en el panel

- **Filtros cruzados desde KPIs:** Hacer clic en un segmento de _Estado de los estudiantes_ (`Prioritario`, `Atención`, `Estable`) o en una categoría de _Enfoque de participación_ (CoI) filtra automáticamente la tabla inferior.
- **Expediente del estudiante (`StudentDetailModal`):** Al seleccionar una fila se solicita `GET /api/students/{student_id}` para traer el historial `timeline` completo. Incluye navegación entre alumnos de la página actual, comparativa en puntos frente al promedio del grupo (`Alumno − Grupo`), línea de tiempo interactiva y filtrado de publicaciones individuales por nivel de malestar.
- **Guía integrada (`GuideModal`):** Modal con 3 pestañas (_Colores y tabla_, _Gráficas del curso_, _Expediente del alumno_) pensada para docentes sin perfil técnico.

---

## 4. Arquitectura del Backend

El backend en `backend/` sigue una separación minimalista orientada a rendimiento de lectura:

- **`database.py`:** Lee `DATABASE_URL`, inicializa el motor SQLAlchemy con `pool_pre_ping=True`, provee `SessionLocal` y la dependencia `get_db()`.
- **`models.py`:** Define el modelo ORM `StudentProfile` sobre la tabla `student_profiles` con 5 columnas escalares indexables y 3 columnas `JSONB`.
- **`schemas.py`:** Define los tipos literales (`CourseType`, `DistressStatus`, `SortField`, `SortOrder`) y los modelos de respuesta Pydantic que garantizan el contrato con el frontend.
- **`main.py`:**
  - Configura `lifespan` para ejecutar `seed_database()` al iniciar y cerrar el pool (`engine.dispose()`) al detener.
  - Configura CORS configurable mediante `ALLOWED_ORIGINS` restringido a métodos `GET`.
  - Expone agregaciones SQL directas sobre `JSONB` para `/api/analytics` y paginación con `defer(StudentProfile.timeline)` en `/api/students`.

---

## Documentación Relacionada

- [Esquema de Base de Datos y Diseño Híbrido](database.md)
- [Pipeline NLP, Modelos y Marco Pedagógico](nlp-pipeline.md)
- [Referencia de la API REST](api-reference.md)
- [Guía de Despliegue y Desarrollo](deployment-and-dev.md)
