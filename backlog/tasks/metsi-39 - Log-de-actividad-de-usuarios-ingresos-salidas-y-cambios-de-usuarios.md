---
id: METSI-39
title: Log de actividad de usuarios (ingresos, salidas y cambios de usuarios)
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-13T03:06:20Z'
updated_date: '2026-12-13T03:09:48Z'
labels: []
dependencies: []
ordinal: 39000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
El docente/admin quiere saber quién ingresó y quién cambió usuarios o roles en la app. Log de auditoría escrito solo desde el servidor (no se puede falsificar desde el navegador), en una tabla de Supabase; lo ve solo el admin dentro de la pestaña Usuarios. Sin datos de alumnos. Retención 12 meses. Primera etapa: ingresos/salidas exitosos y altas, bajas, cambios de rol/contraseña y borrado de usuarios. Los intentos fallidos los ve solo el registro de Supabase Auth. Más adelante: actividad dentro de la app, y replicar en Examen online y ejez3d.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Tabla actividad en Supabase (solo service_role) y archivo SQL en el repo
- [ ] #2 Ingreso y salida exitosos y cada cambio de usuarios (alta, activar/desactivar, rol, contraseña, borrado) quedan registrados desde el servidor, con quién y cuándo; nunca contraseñas ni datos de alumnos
- [ ] #3 Si el registro falla, la acción principal sigue andando
- [ ] #4 El admin ve las últimas 200 en la pestaña Usuarios; un docente no puede pedirlas; nada se edita ni borra desde la app; lo de más de 12 meses se purga
- [ ] #5 Tests y documentación actualizados
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementado: supabase/001-actividad.sql, server/actividad.js, registro en api/session.js y api/users.js, GET /api/users?actividad=1 (solo admin, últimas 200, purga de más de 12 meses), sección Actividad reciente en la pestaña Usuarios, test en tests/access.js, README y AGENTS. Decisiones confirmadas por el docente: solo METSI por ahora; ingresos/salidas exitosos y cambios de usuarios; solo admin, sin filtros por ahora; eventos desde el servidor (sin clics ni vistas de página). Falta: correr 001-actividad.sql en Supabase y probar en producción.
<!-- SECTION:NOTES:END -->
