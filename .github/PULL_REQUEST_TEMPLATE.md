## Resumen

<!-- Qué cambia y por qué. Si afecta al usuario, indica qué puede hacer ahora y cómo comprobarlo. -->

## Verificación

- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] `npm audit` (solo si prepara release; sin `npm audit fix --force`)
- [ ] `node scripts/verify-release.mjs vX.Y.Z` (solo si prepara release)

## Revisión visual (si aplica)

<!--
Indica qué comprobaste y cómo. La captura es opcional: también sirve evidencia textual/estática
(selectores, CSS computado, DOM, árbol de accesibilidad, pasos y viewport).
Si no puedes revisar imágenes, deja explícito qué queda pendiente de revisión visual;
no afirmes verificación píxel sin haber inspeccionado la imagen.
-->

- Método: revisión visual / evidencia textual-estática / no aplica
- Pendiente de revisión visual:

## Checklist

- [ ] Commits con mensajes convencionales en inglés (`feat`, `fix`, `docs`, `chore`, `merge: release vX.Y.Z`).
- [ ] Pruebas nuevas en `test/**/*.test.mts` si cambia lógica.
- [ ] Documentación actualizada si cambia el comportamiento descrito.
- [ ] Migraciones (si las hay) añadidas al final y explicadas.
- [ ] Sin secretos, rutas locales absolutas ni artefactos de `release/` en el diff.
- [ ] No se ejecutó `npm audit fix --force` ni se publicaron tags/releases sin confirmación.
