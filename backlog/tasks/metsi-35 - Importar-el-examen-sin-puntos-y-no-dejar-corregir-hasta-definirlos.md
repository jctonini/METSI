---
id: METSI-35
title: Importar el examen sin puntos y no dejar corregir hasta definirlos
status: Done
assignee: []
created_date: '2026-12-06T02:00:07Z'
updated_date: '2026-12-06T02:50:56Z'
labels: []
dependencies: []
ordinal: 35000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Parte de la integración skill + METSI + Examen online: los puntos por pregunta (y la penalización) se definen solo en METSI al corregir, así que el archivo de examen puede venir sin 'puntos'. Hoy los exige.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 El archivo de examen se importa sin puntos en la clave (la penalización ya era opcional); si vienen, se respetan
- [x] #2 Las preguntas sin puntos se muestran vacías en la pantalla Examen, con un aviso de cuántas faltan
- [x] #3 Mientras falte algún punto no se puede pasar a Corregir ni a Resultados, y se explica por qué
- [x] #4 Exportar el examen sin puntos definidos no escribe el campo puntos
- [x] #5 Las pruebas usan solo datos inventados
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-06: examfile.parse acepta clave sin puntos (points: null); build no escribe puntos nulos; sanitize conserva null; pantalla Examen muestra el campo vacío en rojo con 'falta' y un aviso con la cantidad; showTab bloquea Corregir y Resultados mientras falten puntos. Verificado: 146 pruebas (2 nuevas) y un recorrido en Chromium con un examen sin puntos (aviso, bloqueo, desbloqueo al cargar puntos, sin errores). Falta que el docente lo pruebe en real.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
La app de corrección importa un examen sin puntos y no deja pasar a Corregir ni a Resultados hasta definirlos; exportar no escribe los puntos que faltan. Verificado: 147 pruebas, recorrido en Chromium y el circuito completo del docente con la skill y Examen online.
<!-- SECTION:FINAL_SUMMARY:END -->
