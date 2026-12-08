---
id: METSI-38
title: >-
  Seguridad: dependencias de supabase-js y validación del id en administración
  de usuarios
status: Done
assignee: []
created_date: '2026-12-08T01:54:01Z'
updated_date: '2026-12-08T01:54:02Z'
labels:
  - seguridad
dependencies: []
ordinal: 38000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Revisión de seguridad 2026-12-08. B1: npm audit marcaba @supabase/auth-js <=2.69.1 y ws (alto, DoS por memoria). Se sube @supabase/supabase-js a 2.50.0 exacta, npm audit fix, y se copia public/supabase.js del paquete. B3: api/users.js valida el id (letras, números y guion, hasta 64) antes de usarlo. B2 (cookie de respaldo sin HttpOnly si /api/session falla) queda aceptado por el docente.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 npm audit sin avisos y node tests/run.js pasa
- [x] #2 El id de usuario inválido se rechaza con 400 antes de llamar a Supabase
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
npm audit: 0 vulnerabilidades; tests 147 ok; el bundle del navegador carga y expone createClient/signInWithPassword/getSession (Chromium). Sin probar login real contra Supabase: probar tras el despliegue.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
B1 y B3 de la revisión de seguridad de METSI.
<!-- SECTION:FINAL_SUMMARY:END -->
