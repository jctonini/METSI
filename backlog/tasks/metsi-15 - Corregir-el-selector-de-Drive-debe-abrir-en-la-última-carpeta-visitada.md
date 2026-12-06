---
id: METSI-15
title: 'Corregir: el selector de Drive debe abrir en la última carpeta visitada'
status: Done
assignee:
  - '@claude'
created_date: '2026-11-18T23:15:00Z'
updated_date: '2026-12-06T19:24:34Z'
labels:
  - drive
  - corregir
dependencies: []
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Al elegir fotos desde Drive en Corregir hojas, el selector siempre vuelve al inicio de Google Drive y no a la última carpeta visitada.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 El selector abre en la última carpeta usada (o en la carpeta del examen)
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementado: pickImages recibe la carpeta inicial y recuerda la carpeta (parentId) de las fotos elegidas en la configuración local (pickFolder). Probado con prueba unitaria de folderOf. SIN PROBAR con el Google Picker real (necesita login y claves): dudas abiertas, por ejemplo si abre bien cuando la carpeta es de Mi unidad o compartida. Criterio sin marcar hasta probarlo.

Revisada 2026-12-06: implementada (js/picker.js setParent(startFolder||'root'), js/app-drive.js recuerda pickFolder con la carpeta de las últimas fotos elegidas; ya en main). Sin probar con Google real desde esta sesión.

Cerrada por pedido del docente 2026-12-06. Criterios pendientes sin tildar a propósito (necesitan más hojas reales o prueba con Google real).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Cierre a pedido del docente; lo implementado está en main y node tests/run.js pasa (147).
<!-- SECTION:FINAL_SUMMARY:END -->
