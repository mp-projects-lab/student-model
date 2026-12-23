# Referencia de la API REST (FastAPI)

[← Volver al README principal](../README.md)

El backend en [`backend/main.py`](../backend/main.py) expone una API REST de solo lectura (`GET`) validada con **Pydantic v2** ([`backend/schemas.py`](../backend/schemas.py)).

- **URL base local (Docker):** `http://localhost:8000`
- **Documentación interactiva Swagger UI:** `http://localhost:8000/docs`
- **Documentación ReDoc:** `http://localhost:8000/redoc`
- **CORS:** Permite orígenes configurados en la variable de entorno `ALLOWED_ORIGINS` (por defecto `http://localhost:5173,http://127.0.0.1:5173`).

---

## Resumen de Endpoints

| Método | Ruta | Uso principal |
| :--- | :--- | :--- |
| `GET` | `/` | Healthcheck básico de la API. |
| `GET` | `/api/summary` | Conteos globales de estudiantes, alertas altas y desglose por curso. |
| `GET` | `/api/analytics` | Métricas agregadas para las 4 tarjetas KPI del dashboard (global o por curso). |
| `GET` | `/api/students` | Listado paginado con filtros, búsqueda segura y ordenamiento. |
| `GET` | `/api/students/{student_id}` | Expediente completo de un estudiante incluyendo su historial `timeline`. |

---

## 1. `GET /`

Verifica que el servicio FastAPI esté activo.

**Respuesta `200 OK`:**
```json
{
  "mensaje": "API del Student Model funcionando correctamente con PostgreSQL"
}
```

---

## 2. `GET /api/summary`

Devuelve un resumen global de la cohorte en una única consulta SQL agrupada por `course_type`.

**Respuesta `200 OK` (`DashboardSummaryResponse`):**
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

Calcula en PostgreSQL las métricas agregadas para las cuatro tarjetas superiores del panel: distribución por estado, perfil multidimensional promedio, top 5 emociones predominantes, distribución de intenciones CoI y promedios por curso (`course_radars`) para comparativas en el modal del estudiante.

### Query Parameters

| Parámetro | Tipo | Requerido | Descripción |
| :--- | :--- | :---: | :--- |
| `course_type` | `Education \| Medicine \| Humanities` | No | Filtra los agregados a un curso específico. Si se omite, devuelve el consolidado global. |

**Ejemplo:** `GET /api/analytics?course_type=Education`

**Respuesta `200 OK` (`CourseAnalyticsResponse`):**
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

Devuelve la tabla paginada de estudiantes y el conteo total de coincidencias (`total_matching`). Por defecto aplica carga diferida sobre `timeline` (`include_timeline=false`) para mantener respuestas ligeras.

### Query Parameters

| Parámetro | Tipo | Default | Descripción |
| :--- | :--- | :---: | :--- |
| `course_type` | `Education \| Medicine \| Humanities` | `null` | Filtra por área del curso. |
| `status` | `risk \| caution \| safe` | `null` | Filtra por nivel de malestar (`>=30%`, `15–29.9%`, `<15%`). Tiene prioridad sobre `high_distress_only`. |
| `intent` | `string` | `null` | Filtra por intención cognitiva exacta (`dimensions.cognitive.primary_intent`). |
| `high_distress_only` | `boolean` | `false` | Filtra estudiantes con `high_distress_flag = true` (usado cuando `status` no se envía). |
| `min_posts` | `int (>= 0)` | `1` | Número mínimo de publicaciones del estudiante. |
| `search` | `string` | `null` | Búsqueda insensible a mayúsculas sobre `student_id` (`ILIKE` con escape de comodines `\`, `%`, `_`). |
| `sort_by` | `total_posts \| last_updated \| student_id \| avg_distress` | `total_posts` | Campo de ordenamiento principal (desempate determinista por `student_id ASC`). |
| `sort_order` | `asc \| desc` | `desc` | Dirección del ordenamiento. |
| `limit` | `int (1–500)` | `50` | Tamaño de página. |
| `offset` | `int (>= 0)` | `0` | Desplazamiento de registros para paginación. |
| `include_timeline` | `boolean` | `false` | Si es `true`, incluye el arreglo completo `timeline` en cada elemento. |

**Ejemplo:**
`GET /api/students?course_type=Medicine&status=risk&min_posts=2&sort_by=avg_distress&sort_order=desc&limit=10&offset=0`

**Respuesta `200 OK` (`PaginatedStudentsResponse`):**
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

Recupera el expediente completo de un estudiante, incluyendo sus tres dimensiones, `radar_chart_data` y todo el historial cronológico `timeline`. Normaliza el parámetro con `strip().upper()`.

- **Respuesta `200 OK` (`StudentDetailResponse`):** Objeto completo del estudiante con `timeline`.
- **Respuesta `404 Not Found`:**
```json
{
  "detail": "Student not found"
}
```

---

## Documentación Relacionada

- [Arquitectura del Sistema](architecture.md)
- [Esquema de Base de Datos](database.md)
- [Guía de Despliegue y Desarrollo](deployment-and-dev.md)
