---
id: METSI-42
title: 'Log de actividad: ingresos fallidos confiables (ingreso por el servidor)'
status: To Do
assignee: []
created_date: '2026-12-13T03:29:01Z'
labels: []
dependencies: []
ordinal: 42000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Hoy los intentos de ingreso fallidos los avisa la pantalla de ingreso: sin sesión no se puede comprobar que sean ciertos y quien ataque directo a Supabase no pasa por ahí. Para registrarlos de forma confiable, el ingreso tiene que pasar por nuestro servidor, que le pregunta a Supabase y recibe el ok o el error. Más adelante, si hace falta.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 El login pregunta a Supabase desde el servidor y registra cada intento, fallido o exitoso, con su motivo
- [ ] #2 El navegador no manda la contraseña a ningún lugar que no sea el servidor propio, y hay tope de intentos por conexión
- [ ] #3 Tests y documentación actualizados
<!-- AC:END -->
