---
id: METSI-40
title: 'Log de actividad: paginar, filtrar por usuario y fechas, y exportar a CSV'
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-13T03:19:20Z'
updated_date: '2026-12-13T03:19:24Z'
labels: []
dependencies: []
ordinal: 40000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
El docente necesita recorrer todo el log (no solo las últimas 200), filtrarlo por usuario y rango de fechas, y descargarlo para guardarlo o analizarlo en Excel o Google Sheets.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 La lista se pagina de a 50 con Anterior y Siguiente y un contador «1–50 de N»
- [ ] #2 Se puede filtrar por usuario y por rango de fechas, y el filtro vale para la lista y para el CSV
- [ ] #3 Descargar CSV baja todo lo que cae en el filtro (no solo la página), con Fecha, Usuario, Acción y Detalle, apto para Excel
- [ ] #4 Solo el admin; tests y documentación actualizados
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementado: listar() en server/actividad.js (50 por página, filtros usuario/desde/hasta, todo=1 para exportar con tope de 20.000 filas), GET /api/users?actividad=1&pagina&usuario&desde&hasta&todo, controles en la pestaña Usuarios y CSV con ; y BOM (como Resultados). Test en tests/access.js. No probado en navegador: falta que el docente lo pruebe en producción.
<!-- SECTION:NOTES:END -->
