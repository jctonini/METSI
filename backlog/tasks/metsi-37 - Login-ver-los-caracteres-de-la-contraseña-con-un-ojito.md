---
id: METSI-37
title: 'Login: ver los caracteres de la contraseña con un ojito'
status: To Do
assignee: []
created_date: '2026-12-06T03:09:17Z'
labels: []
dependencies: []
ordinal: 37000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido del docente 2026-12-06. En la pantalla de ingreso (public/login.html) la contraseña tiene que poder mostrarse con un botón de ojito, como en muchas apps, para ver lo que se escribe. La misma mejora se pide en Examen online (EXAMEN-21).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 El campo de contraseña tiene un botón de ojito que alterna entre ocultar y mostrar los caracteres
- [ ] #2 El botón es accesible: se usa con teclado, tiene nombre claro («Mostrar la contraseña» / «Ocultar la contraseña») y avisa su estado con aria-pressed
- [ ] #3 Al enviar el formulario o recargar, la contraseña vuelve a quedar oculta, y el navegador sigue pudiendo guardarla (autocomplete)
- [ ] #4 Se ve bien en celular y PC, y las cabeceras de seguridad y el CSP siguen sin permitir nada de afuera
- [ ] #5 Las pruebas usan solo datos inventados
<!-- AC:END -->
