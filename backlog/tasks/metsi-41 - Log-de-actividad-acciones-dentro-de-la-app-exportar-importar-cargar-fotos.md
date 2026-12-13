---
id: METSI-41
title: 'Log de actividad: acciones dentro de la app (exportar, importar, cargar fotos)'
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-13T03:24:56Z'
updated_date: '2026-12-13T03:24:57Z'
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
- [ ] #1 La app avisa a /api/actividad al descargar el CSV, copiar los resultados, sincronizar con Drive, importar un examen o respuestas de Examen online y cargar fotos (un evento por lote)
- [ ] #2 El servidor acepta solo una lista fija de acciones y una cantidad entera, requiere sesión y nunca guarda nombres, registros, fotos ni títulos
- [ ] #3 Si el aviso falla, la acción del docente sigue; los eventos se ven en Actividad reciente con su texto y su cantidad
- [ ] #4 Tests y documentación actualizados
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementado: api/actividad.js (POST, sesión obligatoria, acciones fijas, cantidad entera 0 a 100000), App.registrar en app-core.js y llamadas en app-scan, app-exam, app-results y app-drive (solo clic manual de sincronizar), textos y unidades en la lista de Actividad reciente. Test en tests/access.js. No probado en navegador.
<!-- SECTION:NOTES:END -->
