---
id: METSI-36
title: Importar las respuestas de Examen online como hojas sin foto
status: To Do
assignee: []
created_date: '2026-12-06T02:02:32Z'
labels: []
dependencies: []
ordinal: 36000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Integración: Examen online exporta las respuestas de los alumnos (docs/formato-exportacion.md del repo examen-online, JSON versión 1, respuestas traducidas a la clave original). METSI las importa como hojas corregibles, sin foto, con nombre y registro. Los puntos y la penalización se definen en METSI. Las preguntas de texto largo quedan pendientes (no es prioridad).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Un botón importa el JSON de respuestas de Examen online y crea una hoja por alumno con nombre, registro y respuestas, sin foto
- [ ] #2 Se rechaza con un mensaje claro un archivo mal formado o con otra cantidad de preguntas u opciones que el examen cargado
- [ ] #3 Las hojas importadas pasan por las mismas reglas de repetidos, registro y revisión que las de foto
- [ ] #4 El puntaje se calcula con la clave de METSI (scoring.js), sin cambiar la regla
- [ ] #5 Las pruebas usan solo datos inventados
<!-- AC:END -->
