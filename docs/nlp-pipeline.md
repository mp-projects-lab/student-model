# Pipeline NLP, Modelos Utilizados y Marco Pedagógico

[← Volver al README principal](../README.md)

Este documento detalla cómo `backend/pipeline.py` transforma publicaciones crudas de foros educativos en perfiles multidimensionales (**conductual**, **afectivo** y **cognitivo**), así como los resultados de su validación empírica (`backend/evaluate_models.py`).

---

## 1. Dataset de Origen

- **Fuente:** _Stanford MOOC Forum Posts_ (`backend/stanfordMOOCForumPostsSet.xlsx`).
- **Volumen original:** `29,604` publicaciones en cursos universitarios masivos en línea.
- **Volumen tras limpieza (Etapa 1):** **`28,682` publicaciones** válidas pertenecientes a **`10,924` estudiantes** distribuidos en tres áreas disciplinares:
  - `Education` (Educación)
  - `Humanities` (Humanidades)
  - `Medicine` (Medicina)

> **Integridad experimental:** Aunque el archivo original de Stanford contiene columnas anotadas manualmente (`Sentiment(1-7)`, `Confusion(1-7)`, `Question(1/0)`, `Opinion(1/0)`), **el pipeline nunca las utiliza como entrada**. Esas etiquetas se reservan exclusivamente para la evaluación externa en `backend/evaluate_models.py`, garantizando cero fuga de datos (_data leakage_).

---

## 2. Etapas del Pipeline (`backend/pipeline.py`)

El procesamiento se divide en tres etapas secuenciales con soporte de *checkpoint* intermedio:

### Etapa 1 — Ingesta, Limpieza y Estandarización (`run_stage_1_cleaning`)
1. Filtra registros con valores nulos en `Text`, `forum_uid`, `created_at` o `CourseType`.
2. Convierte `created_at` a formato `datetime` y descarta fechas inválidas.
3. Elimina duplicados exactos por `(forum_uid, Text)`.
4. Aplica `clean_text()`: remueve URLs (`http`/`www`), etiquetas HTML, artefactos de Excel (`_x000D_`, etc.), barras escapadas y espacios repetidos.
5. Calcula `word_count` y conserva publicaciones con al menos **3 palabras** para evitar ruido en los transformers.

### Etapa 2 — Inferencia NLP por Lotes (`run_stage_2_batch_inference`)
- Detecta automáticamente el mejor hardware disponible (`get_optimal_device()`):
  1. **NVIDIA CUDA GPU** (`float16`)
  2. **Apple Silicon MPS** (`float32`)
  3. **CPU Fallback** (`float32`)
- Ejecuta primero el modelo afectivo (lotes de `32`) y libera VRAM (`gc.collect()` + `torch.cuda.empty_cache()`) antes de cargar el modelo cognitivo (lotes de `16`).
- Guarda el resultado publicación por publicación en el *checkpoint* `Processed_forum_posts.csv`. Si el archivo ya existe con la taxonomía CoI actualizada, reutiliza el disco para evitar re-ejecutar horas de inferencia; si existe con etiquetas cognitivas heredadas, reutiliza las puntuaciones afectivas de RoBERTa y re-ejecuta únicamente DeBERTa-v3.

### Etapa 3 — Agregación Multidimensional (`run_stage_3_student_aggregation`)
- Agrupa las 28,682 publicaciones por `forum_uid` ordenadas cronológicamente.
- Calcula métricas conductuales, afectivas y cognitivas, normaliza el compromiso conductual por cohorte (`CourseType`) y construye el historial `timeline`.
- Ordena a los estudiantes por `total_posts` y `avg_distress_pct` descendentes, y exporta `student_profiles.json` (sincronizado en `backend/student_profiles.json`).

---

## 3. Modelos y Fórmulas por Dimensión

### A. Dimensión Afectiva — [`SamLowe/roberta-base-go_emotions`](https://huggingface.co/SamLowe/roberta-base-go_emotions)

- **Arquitectura:** RoBERTa fine-tuned sobre el corpus _GoEmotions_ para clasificación multietiqueta en **28 emociones** (`top_k=None`, `max_length=512`).
- **Emoción predominante (`primary_emotion`):** Etiqueta con mayor probabilidad en cada publicación (y moda a nivel estudiante).
- **Índice de malestar (`distress_pct`, 0–100%):** Suma acotada a `[0, 1]` de las probabilidades de **11 emociones asociadas a fricción o malestar académico**:
  `confusion`, `annoyance`, `disappointment`, `nervousness`, `fear`, `sadness`, `anger`, `embarrassment`, `disapproval`, `remorse` y `grief`.
- **Estabilidad afectiva (`affective_stability_pct`):** `100 - avg_distress_pct`.

#### Umbrales pedagógicos en el dashboard

| Estado (`status`) | Etiqueta en UI | Rango de `avg_distress_pct` | Bandera `high_distress_flag` | Interpretación docente |
| :--- | :--- | :---: | :---: | :--- |
| `safe` | **Estable** (Sin alerta) | `< 15%` | `false` | Participación tranquila sin señales relevantes de fricción. |
| `caution` | **Atención** (Seguimiento preventivo) | `15% – 29.9%` | `false` | Dudas puntuales o malestar moderado; conviene monitorear. |
| `risk` | **Prioritario** (Requiere apoyo) | `>= 30%` | `true` | Señales frecuentes de frustración o confusión; atención prioritaria. |

### B. Dimensión Cognitiva — [`MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli`](https://huggingface.co/MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli)

- **Arquitectura:** DeBERTa-v3 entrenado en tareas NLI (`MNLI`, `FEVER`, `ANLI`) ejecutado en modo **Zero-Shot Classification**.
- **Plantilla de hipótesis:** `"In this course forum post, the student is {}."`
- **Marco pedagógico:** **Presencia Cognitiva de la _Community of Inquiry_ (CoI, Garrison)**, mapeando cada descripción candidata a una categoría y un peso de profundidad cognitiva (`cognitive_mastery_pct`):

| Categoría CoI | Etiqueta en Dashboard | Hipótesis candidata (inglés) | Peso |
| :--- | :--- | :--- | :---: |
| `Course Logistics & Social` | Logística y social | _reporting a technical issue, course deadline, or greeting and thanking peers_ | `30` |
| `Triggering (Questioning)` | Preguntas y dudas | _asking a question, expressing confusion, or requesting help with a problem_ | `45` |
| `Exploration (Discussion)` | Debate y reflexión | _sharing a personal opinion, reflection, or brainstorming ideas about the topic_ | `75` |
| `Integration (Synthesis)` | Explicación y síntesis | _explaining a solution, connecting concepts with evidence, or teaching a peer_ | `100` |

### C. Dimensión Conductual — Índice Normalizado por Cohorte

Mide constancia y volumen de participación (`engagement_score_pct`, `0–100%`) mediante rangos percentiles calculados **exclusivamente dentro del mismo tipo de curso** (`Education`, `Medicine` o `Humanities`), evitando sesgos entre disciplinas con dinámicas de foro distintas:

$$\text{engagement\_score\_pct} = \left(0.45 \cdot P_{\text{total\_posts}} + 0.35 \cdot P_{\text{avg\_word\_count}} + 0.20 \cdot P_{\text{unique\_active\_days}}\right) \times 100$$

Donde $P_x$ es el rango percentil (`rank(pct=True)`) del estudiante dentro de su cohorte.

---

## 4. Validación Empírica de los Modelos

El script de solo lectura [`backend/evaluate_models.py`](../backend/evaluate_models.py) valida las predicciones de los 28,682 posts (alineación exacta 1-a-1) contra las etiquetas humanas originales de Stanford y genera:
- Reporte detallado: [`backend/docs/model_evaluation_report.md`](../backend/docs/model_evaluation_report.md)
- Métricas estructuradas en JSON: [`backend/docs/model_evaluation_metrics.json`](../backend/docs/model_evaluation_metrics.json)

### Resumen de resultados principales

- **Modelo Afectivo (RoBERTa GoEmotions):**
  - **92.8% de exactitud** ($\kappa = 0.753$, $N = 4,964$) en clasificación de polaridad emocional frente a sentimiento humano claro.
  - **96.8% de especificidad** (solo **3.2% de tasa de falsas alarmas** y **88.2% de precisión**) para la regla de alerta del dashboard (`distress_pct >= 30%`).
  - A nivel estudiante ($N = 10,924$), quienes caen en **Prioritario** presentan **6.1x más malestar real** y **4.8x más confusión alta** que los estudiantes en **Estable**.
- **Modelo Cognitivo (DeBERTa-v3 Zero-Shot CoI):**
  - Captura el **92.0% (Recall)** de las preguntas humanas reales (`Question=1`) bajo `Triggering (Questioning)`.
  - Alcanza **84.0% de precisión** en `Exploration (Discussion)` frente a `Opinion=1`.
  - **Limitación documentada:** en confianza baja (`<= 55%`) el enfoque *zero-shot* sobrepredice `Triggering`, mientras que en confianza alta (`> 85%`) alcanza **79.0%** de preguntas humanas reales.

Para consultar las tablas completas, matrices de confusión y calibración por rangos de confianza, consulta el [Reporte de Validación de Modelos NLP](../backend/docs/model_evaluation_report.md).

---

## Documentación Relacionada

- [Esquema de Base de Datos](database.md)
- [Cómo ejecutar el pipeline y la evaluación](deployment-and-dev.md)
- [Referencia de la API REST](api-reference.md)
