# Esquema de Base de Datos y Diseño Híbrido (PostgreSQL + JSONB)

[← Volver al README principal](../README.md)

La persistencia del sistema reside en **PostgreSQL 15** (`postgres:15-alpine`) utilizando un **diseño híbrido Relacional + `JSONB`** centrado en una única tabla principal: `student_profiles` (definida en [`backend/models.py`](../backend/models.py)).

---

## 1. Esquema Físico en PostgreSQL

![Esquema físico de la tabla student_profiles](../backend/docs/images/schema_db_1.png)

| Columna | Tipo PostgreSQL | Índice / Restricción | Propósito |
| :--- | :--- | :--- | :--- |
| `student_id` | `varchar` | `PRIMARY KEY` (B-Tree único) | Identificador único del estudiante (`forum_uid` normalizado). |
| `course_type` | `varchar` | `INDEX`, `NOT NULL` | Área del curso: `Education`, `Medicine` o `Humanities`. |
| `last_updated` | `varchar` | `NOT NULL` | Fecha ISO-8601 de la publicación más reciente del estudiante. |
| `high_distress_flag` | `bool` | `INDEX`, `NOT NULL` | Bandera booleana de alerta rápida (`true` cuando `avg_distress_pct >= 30.0`). |
| `total_posts` | `int4` | `INDEX`, `NOT NULL` | Cantidad total de publicaciones limpias (clave para filtrar y ordenar por actividad). |
| `radar_chart_data` | `jsonb` | `NOT NULL` | Arreglo con los 4 ejes normalizados (0–100%). Se conserva en la tabla por compatibilidad de esquema y contratos API (en la interfaz actual el perfil se visualiza con barras horizontales y comparativas contra el curso en lugar de gráfica de radar). |
| `dimensions` | `jsonb` | `NOT NULL` | Objeto con las métricas agregadas de las dimensiones `behavioral`, `affective` y `cognitive`. |
| `timeline` | `jsonb` | `NOT NULL` | Historial cronológico publicación por publicación con texto completo y predicciones NLP. |

---

## 2. Estructura Lógica de las Columnas `JSONB`

### `radar_chart_data`

Lista de 4 métricas en escala `0–100` almacenada en PostgreSQL por compatibilidad del modelo (`backend/models.py` y `backend/schemas.py`). En la versión actual del frontend ya no se renderiza un gráfico tipo radar/araña: los promedios de curso (`radar_avg` y `course_radars`) se muestran como barras horizontales y comparativas por grupo, mientras que las métricas individuales del alumno se leen desde `dimensions`.

```json
[
  { "dimension": "Behavioral Engagement", "score": 78.4, "fullMark": 100 },
  { "dimension": "Cognitive Depth", "score": 62.5, "fullMark": 100 },
  { "dimension": "Affective Stability", "score": 68.2, "fullMark": 100 },
  { "dimension": "Distress Risk", "score": 31.8, "fullMark": 100 }
]
```

### `dimensions`

Agrupa las tres dimensiones del modelo estudiantil:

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

Arreglo ordenado cronológicamente por `created_at` con cada publicación del estudiante:

```json
[
  {
    "created_at": "2013-07-15T14:22:10",
    "word_count": 56,
    "primary_emotion": "confusion",
    "distress_pct": 42.15,
    "cognitive_intent": "Triggering (Questioning)",
    "intent_score_pct": 78.9,
    "text_preview": "Texto completo limpio de la publicación en el foro..."
  }
]
```

---

## 3. Justificación del Diseño Híbrido

Al modelar la base de datos existían dos alternativas: normalizar en 5 o 6 tablas (`students`, `posts`, `behavioral_metrics`, `affective_metrics`, `cognitive_metrics`) o explotar el soporte nativo `JSONB` de PostgreSQL junto con columnas escalares indexadas. Se eligió el **enfoque híbrido** por cuatro razones técnicas:

1. **Filtros y ordenamientos frecuentes respaldados por índices B-Tree:**
   Las consultas más repetidas en el panel —filtrar por curso (`course_type`), buscar por alumno (`student_id`), consultar alertas (`high_distress_flag`) y filtrar/ordenar por actividad (`total_posts`)— operan sobre columnas escalares indexadas con rendimiento predecible.
2. **Lectura del expediente sin `JOIN`s costosos:**
   El patrón de uso es **escritura por lotes (batch)** seguida de **lectura intensiva** desde el dashboard. Mantener `dimensions`, `radar_chart_data` y `timeline` en la misma fila permite devolver la ficha completa de un estudiante en una sola consulta por llave primaria.
3. **Listado paginado ligero mediante carga diferida (`defer`):**
   `timeline` puede contener decenas de publicaciones completas en los estudiantes más activos. En `GET /api/students`, el backend aplica `defer(StudentProfile.timeline)` cuando `include_timeline=false` (valor por defecto), evitando que PostgreSQL lea y serialice ese campo hasta que el usuario abre el modal individual (`GET /api/students/{student_id}`).
4. **Agregaciones SQL directas sobre campos anidados:**
   PostgreSQL permite extraer y convertir atributos `JSONB` directamente en consultas agregadas (`AVG`, `SUM`, `COUNT FILTER`, `GROUP BY`) sin cargar los 10,924 registros en memoria Python. En `backend/main.py` se definen expresiones reutilizables como:
   - `dimensions["affective"]["avg_distress_pct"].astext` -> `Float`
   - `dimensions["behavioral"]["engagement_score_pct"].astext` -> `Float`
   - `dimensions["cognitive"]["cognitive_mastery_pct"].astext` -> `Float`
   - `dimensions["affective"]["primary_emotion"].astext`
   - `dimensions["cognitive"]["primary_intent"].astext`

---

## 4. Ciclo de Inicialización y Volcado Automático (`seed_database`)

Al arrancar `api-backend`, `seed_database()` (en `backend/main.py`) gestiona la inicialización idempotente de PostgreSQL:

1. Ejecuta `Base.metadata.create_all(bind=engine)` para asegurar la existencia de `student_profiles`.
2. Si la tabla está vacía, lee `student_profiles.json` y realiza una inserción masiva (`db.bulk_save_objects`) dentro de una transacción con `rollback` en caso de error.
3. Si la tabla ya contiene registros, inspecciona una muestra para verificar dos condiciones:
   - Que `primary_intent` pertenezca a la taxonomía vigente de **Community of Inquiry (CoI)**.
   - Que los textos en `timeline` no correspondan a versiones heredadas truncadas a 140 caracteres (`...`).
4. Si detecta que el JSON en disco está más actualizado que la base de datos, limpia la tabla y recarga automáticamente los perfiles actualizados; de lo contrario, omite el volcado para agilizar el arranque.

---

## Documentación Relacionada

- [Arquitectura del Sistema](architecture.md)
- [Pipeline NLP y Generación de Perfiles](nlp-pipeline.md)
- [Referencia de la API REST](api-reference.md)
