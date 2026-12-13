---
id: METSI-41
title: 'Log de actividad: acciones dentro de la app (exportar, importar, cargar fotos)'
status: Done
assignee:
  - '@claude'
created_date: '2026-12-13T03:24:56Z'
updated_date: '2026-12-13T03:40:53Z'
labels: []
dependencies: []
ordinal: 41000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
El docente quiere ver en el log también lo que se hace dentro del corrector: exportar resultados, importar exámenes y respuestas, sincronizar con Drive y cargar fotos. Un solo evento por lote de fotos, sin datos de alumnos (solo la acción y una cantidad). Lo informa el navegador, así que sirve de registro y no de prueba.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 La app avisa a /api/actividad al descargar el CSV, copiar los resultados, sincronizar con Drive, importar un examen o respuestas de Examen online y cargar fotos (un evento por lote)
- [x] #2 El servidor acepta solo una lista fija de acciones y una cantidad entera, requiere sesión y nunca guarda nombres, registros, fotos ni títulos
- [x] #3 Si el aviso falla, la acción del docente sigue; los eventos se ven en Actividad reciente con su texto y su cantidad
- [x] #4 Tests y documentación actualizados
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementado: api/actividad.js (POST, sesión obligatoria, acciones fijas, cantidad entera 0 a 100000), App.registrar en app-core.js y llamadas en app-scan, app-exam, app-results y app-drive (solo clic manual de sincronizar), textos y unidades en la lista de Actividad reciente. Test en tests/access.js. No probado en navegador.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
La app avisa al registro de actividad al cargar fotos (un evento por lote), descargar el CSV de resultados y sincronizar con Drive (los tres vistos en producción en el CSV del docente), y también al copiar los resultados para Excel e importar un examen o respuestas de Examen online (estos tres cubiertos por el código y el test, sin verlos en producción). El servidor acepta solo una lista fija de acciones y una cantidad entera, exige sesión y nunca guarda nombres, registros, fotos ni títulos; si el aviso falla, la acción del docente sigue. Verificado: test en tests/access.js (147 de la suite, 19 de acceso) y el CSV real. Pendiente menor ya corregido en la rama: singular y plural en las cantidades.
<!-- SECTION:FINAL_SUMMARY:END -->
