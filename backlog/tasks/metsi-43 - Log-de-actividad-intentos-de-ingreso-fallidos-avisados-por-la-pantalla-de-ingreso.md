---
id: METSI-43
title: >-
  Log de actividad: intentos de ingreso fallidos avisados por la pantalla de
  ingreso
status: Done
assignee:
  - '@claude'
created_date: '2026-12-13T03:29:02Z'
updated_date: '2026-12-13T03:35:20Z'
labels: []
dependencies: []
ordinal: 43000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
El docente quiere ver en el log los ingresos fallidos. Primera versión simple: la pantalla de ingreso avisa cuando Supabase devuelve error. Es solo una pista (sin sesión no se puede comprobar), con tope y sin guardar contraseñas. La versión confiable queda como tarea aparte.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Al fallar un ingreso, la pantalla avisa y el log muestra «Intento de ingreso fallido» con el email y el motivo
- [x] #2 Solo se acepta un email con forma de email y un motivo de una lista; tope de 30 cada 10 minutos; la respuesta es siempre la misma
- [x] #3 Tests y documentación actualizados
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementado: public/login.js avisa a /api/actividad al fallar el ingreso; api/actividad.js acepta ingreso_fallido sin sesión (email con forma de email, motivo incorrecto o desactivado, tope de 30 cada 10 min, respuesta siempre igual); texto en Actividad reciente. Test en tests/access.js. No probado en navegador. La versión confiable es METSI-42 (pendiente).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Los intentos de ingreso fallidos se registran: la pantalla de ingreso avisa cuando Supabase devuelve error y el log muestra Intento de ingreso fallido con el email y el motivo (visto en producción en el CSV del docente). Solo acepta emails con forma de email y motivos de una lista, con tope de 30 cada 10 minutos y respuesta siempre igual; nunca se guarda la contraseña. Vale como pista, no como prueba. La versión confiable es METSI-42. Verificado: test en tests/access.js (147 de la suite y 19 de acceso) y el CSV real.
<!-- SECTION:FINAL_SUMMARY:END -->
