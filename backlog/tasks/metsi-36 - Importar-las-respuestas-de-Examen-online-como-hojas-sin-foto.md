---
id: METSI-36
title: Importar las respuestas de Examen online como hojas sin foto
status: Done
assignee: []
created_date: '2026-12-06T02:02:32Z'
updated_date: '2026-12-06T02:52:32Z'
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
- [x] #1 Un botón importa el JSON de respuestas de Examen online y crea una hoja por alumno con nombre, registro y respuestas, sin foto
- [x] #2 Se rechaza con un mensaje claro un archivo mal formado o con otra cantidad de preguntas u opciones que el examen cargado
- [x] #3 Las hojas importadas pasan por las mismas reglas de repetidos, registro y revisión que las de foto
- [x] #4 El puntaje se calcula con la clave de METSI (scoring.js), sin cambiar la regla
- [x] #5 Las pruebas usan solo datos inventados
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-06: js/respuestas.js (lógica pura) + botón 'Importar respuestas de Examen online' en Corregir. Crea una hoja por alumno sin foto (sin crops, scan ni firma; el código ya toleraba hojas así), con nombre y registro del sistema; saltea registros ya cargados; avisa clave distinta; rechaza otra cantidad de preguntas/opciones y texto largo. Verificado: 147 pruebas (1 nueva) y recorrido en Chromium (2 hojas, puntaje 4/6 y 0/6 correctos, segunda importación no duplica, sin errores). Criterio 3 (mismas reglas de repetidos y revisión) sin tildar: las hojas entran en state.sheets como las otras, pero no lo probé con un caso real de repetidos. Falta que el docente lo pruebe con un archivo real.

2026-12-06: el docente verificó el circuito completo en producción (skill → Examen online → alumno de prueba → exportar respuestas → importar en la app de corrección). Queda sin tildar el criterio 3 (reglas de repetidos y revisión sobre hojas importadas) porque no se probó con un caso real.

Criterio 3: registro ya cargado se saltea (recorrido en Chromium: la segunda importación no duplica) y registro repetido dentro del archivo se rechaza (prueba nueva). El docente aclaró que dos alumnos con el mismo registro no deben poder existir.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
La app de corrección importa las respuestas de Examen online como hojas sin foto (nombre y registro del sistema), con la clave y los puntos de la app. Saltea registros ya cargados, rechaza registros repetidos en el archivo, otra cantidad de preguntas u opciones y texto largo, y avisa si la clave no coincide. Verificado por el docente en el circuito completo en producción; 147 pruebas. Pendiente aparte: texto largo (EXAMEN-16).
<!-- SECTION:FINAL_SUMMARY:END -->
