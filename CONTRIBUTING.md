# Contribuir

Gracias por mejorar caballocci. Este documento explica cómo preparar un cambio para que pueda revisarse y publicarse sin fricción. Para instrucciones dirigidas a agentes automáticos, ver [AGENTS.md](AGENTS.md).

## Requisitos

- **Node.js 22.12 o posterior** y npm (mínimo requerido por las dependencias de Electron; el test runner usa `--experimental-strip-types`).
- **Windows** si vas a generar el instalador NSIS (`npm run dist:win`) o los assets de marca (`npm run brand:assets`). Para `typecheck`, `test`, `build` y `dev` sirven Windows y Linux con Node.js oficial 22.12 o posterior.
- Para la app Android complementaria: **Java 21** y Android SDK. Las claves de firma (`ANDROID_KEYSTORE_*`) solo existen en GitHub Actions; no las pongas en el repo ni en tu máquina como archivo versionado.

## Puesta en marcha

```bash
git clone https://github.com/gattocci/caballocci.git
cd caballocci
npm ci
npm run dev
```

En Windows, `npm` suele funcionar; si el shim falla por política de ejecución o no resuelve, usa `npm.cmd`. El CI ejecuta `typecheck`, `test` y `build` en Windows y Linux, además del build web de la app móvil.

En desarrollo, **Ajustes → Actualizaciones** indica que el updater no está disponible: `electron-updater` solo se activa en la app empaquetada.

### Linux y otros entornos

El flujo principal está pensado para Windows, pero se puede contribuir desde Linux si tienes Node.js 22.12 o posterior oficial y npm funcionando. Usa `npm` y `npx` (sin `.cmd`). Antes de instalar, comprueba `node -v`, `npm -v` y `uname -m`.

Si `npm ci` falla, no repitas el comando ni reinstales Node/npm a ciegas: guarda el log completo, identifica qué archivo o directorio causa el error y apártalo en lugar de borrarlo. Un fallo de las pruebas con `ERR_NO_TYPESCRIPT` suele indicar un Node sin soporte para `--experimental-strip-types`, no un problema del proyecto.

En entornos poco habituales son frecuentes los errores de enlaces simbólicos (`ELOOP`, `ENOENT`, `ENOTEMPTY`) y los builds de Node no oficiales. La guía de diagnóstico detallada está en la sección "Entorno Linux / Termux / PRoot" de [AGENTS.md](AGENTS.md); aunque esté escrita para agentes automáticos, sirve igual para una persona.

## Flujo de trabajo

1. Trabaja desde una rama con un cambio enfocado; no mezclar features independientes en la misma rama.
2. Escribe commits con [Conventional Commits](https://www.conventionalcommits.org/) en inglés, sujeto en imperativo y minúsculas:

   ```text
   feat(planner): add date marks to board cards
   fix(updater): keep dialog focus on the primary action
   docs: describe the release checklist
   chore: v0.5.1
   ```

3. Si el cambio afecta al usuario, incluye en la descripción del PR qué puede hacer ahora y cómo comprobarlo. Si añade una migración, indícalo explícitamente.
4. No abrir PRs con artefactos de `release/`: la carpeta está ignorada y los instaladores se publican solo desde GitHub Releases.

## Dónde va cada cambio

| Cambio | Archivos habituales |
| --- | --- |
| Interfaz del planner | `src/features/planner/`, `src/shared/` para lógica pura |
| Editor y portapapeles | `src/features/editor/`, `src/shared/clipboard-payload.ts` |
| Mapa conceptual | `src/features/concept-map/`, `electron/database/concept-links-repository.ts` |
| Base de datos | `electron/database.ts`, `electron/database/migrations.ts`, repositorios |
| Comunicación renderer ↔ main | `electron/preload.ts`, `electron/*-ipc-handlers.ts`, `electron/ipc-validation.ts`, `src/shared/types.ts` |
| Actualizaciones y notas | `src/components/UpdateDialog.tsx`, `src/shared/release-notes.ts`, `docs/RELEASE-NOTES.md` |
| App Android | `companion-apps/mobile-sync/`, `docs/MOBILE-SYNC.md` |
| Automatización de publicación | `.github/workflows/`, `scripts/verify-release.mjs`, `docs/RELEASING.md` |

## Pruebas

Añade pruebas para la lógica nueva. Los archivos viven en `test/` y usan el test runner de Node con extensión `.test.mts`.

El script `test` descubre automáticamente todos los archivos `test/**/*.test.mts`; no hace falta registrarlos en `package.json`. Los helpers compartidos van en `test/helpers/` y no se ejecutan como pruebas.

Antes de abrir el PR:

```bash
npm run typecheck
npm test
npm run build
```

En Windows puedes usar `npm.cmd` si `npm` no resuelve. Los tres comandos deben terminar con código 0.

## Migraciones de base de datos

- Añadir la migración al final del array en `electron/database/migrations.ts` con un número de versión nuevo.
- No modificar migraciones ya publicadas: los usuarios pueden tener una base de datos en ese estado.
- `electron/database.ts` crea un backup automático antes de ejecutarlas; no hay que hacerlo a mano.
- Documentar el efecto en la nota de release, con una sección propia si aplica.

## Documentación y changelog

- La documentación se escribe en español y se actualiza cuando cambia el comportamiento descrito.
- `CHANGELOG.md` se regenera con `auto-changelog` **en el momento del release**, no a mano en cada PR. El procedimiento está en [Proceso de release](docs/RELEASING.md).
- Las notas de la release se escriben según [RELEASE-NOTES.md](docs/RELEASE-NOTES.md). No incluir rutas locales absolutas, datos personales ni enlaces que no sean `https`.

## Reportar problemas y sugerencias

Cualquier persona o agente que investigue el repositorio puede abrir un issue con las plantillas de `.github/ISSUE_TEMPLATE/` (error/comportamiento inesperado o propuesta/mejora). Incluye sistema operativo y shell, versión o commit, Node.js/npm si aplica, pasos reproducibles, resultado esperado y actual, y la evidencia disponible.

La evidencia textual o estática (logs, salida de comandos, selectores CSS, DOM, árbol de accesibilidad) es válida aunque no puedas ver imágenes. Si no revisas una captura, indica qué queda pendiente de revisión visual en lugar de afirmar una verificación visual. No adjuntes secretos, rutas locales absolutas ni datos personales.

## Seguridad

No publiques detalles explícitamente explotables en un issue. Sigue el procedimiento privado de [SECURITY.md](SECURITY.md). Antes de cada release se revisan las dependencias con `npm audit` (o `npm.cmd audit` en Windows); no ejecutar `npm audit fix --force` sin revisar los cambios mayores.

## Checklist del PR

- [ ] Commits con mensajes convencionales y en inglés.
- [ ] Pruebas nuevas en `test/**/*.test.mts` y `npm test` en verde.
- [ ] `npm run typecheck` y `npm run build` en verde.
- [ ] Documentación actualizada si el comportamiento cambió.
- [ ] Sin secretos, rutas locales absolutas ni artefactos de `release/` en el diff.
- [ ] Migraciones (si las hay) añadidas al final y explicadas en la descripción.
- [ ] Si no se pudo revisar visualmente un cambio de interfaz, se indicó como pendiente con pasos y evidencia textual.
