# AGENTS.md

Instrucciones para agentes de código, asistentes y automatizaciones que trabajen en este repositorio. Para contribuir como persona, empieza por [CONTRIBUTING.md](CONTRIBUTING.md).

## Principios

- Documentación, notas de release y texto visible para el usuario van en **español**, con el tono claro y concreto del README. Los identificadores de código (`stackPosts`, `ApplyFieldsDialog`) y los subjects de commits van en **inglés**.
- No prometer funcionalidad que no esté en los commits de la versión: comprobar siempre con `git log vPREV..HEAD`.
- No publicar rutas locales absolutas, credenciales, tokens ni URLs de intranet en changelogs, notas, documentación ni respuestas.
- Preferir cambios pequeños y verificables. No reescribir archivos completos sin necesidad; no borrar trabajo ajeno.
- Si una acción dispara una publicación (push de un tag `v*`), dejarlo explícito antes de ejecutarla.

## Mapa rápido

| Zona | Qué contiene |
| --- | --- |
| `electron/` | Proceso principal, persistencia SQLite (sql.js), controladores IPC y migraciones en `electron/database/migrations.ts`. |
| `src/app/` | Aplicación React y store de Zustand (`src/app/store.ts`). |
| `src/features/` | Planner, editor, mapa conceptual, ideas y ajustes. |
| `src/components/` | Layout y diálogos compartidos, incluido `UpdateDialog.tsx` y `ReleaseNotesMarkdown.tsx`. |
| `src/shared/` | Utilidades puras: notas de release, recordatorio, marcas de post, portapapeles, tipos. |
| `test/` | Pruebas `.mts` ejecutadas por el test runner de Node. |
| `companion-apps/mobile-sync/` | App Android (Capacitor). Tiene su propio `package.json`/lock y comparte versión con el escritorio. |
| `.github/workflows/` | CI de pruebas en Windows y Linux (`test.yml`) y pipeline de release (`release-windows.yml`). |
| `.github/ISSUE_TEMPLATE/` | Plantillas de issue para personas y agentes, con o sin capacidad de ver imágenes. |
| `scripts/verify-release.mjs` | Validación de etiqueta, versión y artefactos. |
| `docs/` | Especificaciones de producto y procesos. |

## Convenciones

- **Commits:** Conventional Commits en inglés, sujeto en imperativo y minúsculas: `feat(planner): ...`, `fix(updater): ...`, `docs: ...`, `chore: ...`. Los merges de release usan `merge: release vX.Y.Z`.
- **Pruebas:** el script `test` descubre automáticamente `test/**/*.test.mts`. Los helpers compartidos van en `test/helpers/` y no se ejecutan como pruebas.
- **Migraciones:** se añaden al final del array en `electron/database/migrations.ts` con versión creciente. No editar migraciones ya publicadas. El backup previo se crea en `electron/database.ts` (`runMigrations`).
- **IPC:** los canales nuevos necesitan validación en `electron/ipc-validation.ts`; el renderer corre con sandbox y `contextIsolation`. No exponer APIs de Node.
- **Markdown:** las notas se renderizan con `react-markdown` + `remark-gfm` y HTML crudo deshabilitado. No introducir HTML en notas ni en la UI de actualizaciones.
- **Dependencias:** cambiar `package.json` con npm y dejar que actualice el lock; no editar manualmente las dependencias del lock.
- **Comandos npm:** en Linux/macOS usar `npm`; en Windows `npm` suele funcionar, y si el shim falla por política de ejecución o no resuelve, usar `npm.cmd` (comprobar con `Get-Command npm*`). En PowerShell 5.1 no existe `&&`: encadenar con `;` y comprobar `$LASTEXITCODE`. Para redirección UTF-8 de `npx`, usar `cmd.exe /c "… > archivo"`.
- **Plataformas:** `dev` funciona en Windows y Linux (lanzador `scripts/start-electron-dev.mjs`). `dist:win` y `brand:assets` son solo Windows. El CI ejecuta typecheck, tests y build en Windows y Linux, y el build web de la app móvil.

## Versiones y releases

- La versión vive en cuatro sitios: `package.json`, `package-lock.json`, `companion-apps/mobile-sync/package.json` y su lock. Siempre se actualizan juntos.
- `release/` está ignorada por git: los instaladores y el archivo de notas de trabajo no se commitean.
- El workflow crea el release con notas autogeneradas; el cuerpo debe sustituirse manualmente siguiendo [RELEASE-NOTES.md](docs/RELEASE-NOTES.md).
- Proceso completo, comandos y verificación final: [Proceso de release](docs/RELEASING.md).

## Antes de dar por terminado un cambio

```bash
# Linux / macOS
npm run typecheck
npm test
npm run build
```

```powershell
# Windows (si npm.cmd es el disponible)
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Si el cambio prepara una release, añadir `node scripts/verify-release.mjs vX.Y.Z` y `npm audit` (o `npm.cmd audit` en Windows) según [SECURITY.md](SECURITY.md).

## Visión y evidencia

- Pueden contribuir agentes **con o sin capacidad de ver imágenes**. Ninguno debe quedar bloqueado por una tarea visual: la evidencia textual o estática es válida para investigar y reportar.
- **Sin imagen no se afirma inspección visual** y **sin captura revisada no se afirma verificación píxel**. Si no puedes ver imágenes, no describas colores, alineaciones o aspect ratios como hechos observados.
- Evidencia textual útil: selectores y CSS computado, valores de tokens, estructura DOM, árbol de accesibilidad, atributos `aria-*`, salida de tests/typecheck/build, logs, pasos exactos y viewport.
- Si una comprobación requiere juicio visual, deja el ítem como **pendiente de revisión visual** (o asígnaselo a una persona/agente con visión) e indica pasos, viewport, selectores y resultado esperado. Puedes generar una captura con un script aunque no puedas inspeccionarla, pero no afirmes haberla revisado.
- En issues y PRs, las capturas son opcionales. No publiques rutas locales absolutas, credenciales ni datos personales en imágenes o logs.

## Reportar incidencias y feedback

- Cualquier persona o agente puede abrir issues investigando el repositorio. Usa las plantillas de `.github/ISSUE_TEMPLATE/` (web de GitHub o, si está disponible, `gh issue create --template bug_report.yml` / `feature_request.yml`).
- Incluye: quién reporta (persona/agente), sistema operativo y shell, versión o commit, Node.js/npm si aplica, pasos reproducibles, resultado esperado/actual, evidencia y si puedes o no revisar imágenes.
- Si el detalle permite explotar una vulnerabilidad, **no abras un issue público**: sigue el canal privado de [SECURITY.md](SECURITY.md).
- Un issue de investigación no autoriza a pushear tags ni publicar releases.

## Entorno Linux / Termux / PRoot

- Verificar primero `uname -m`, `node -v`, `npm -v`, `which node`, `which npm`, `npm config get prefix` y `npm root -g`. En Linux/macOS usar `npm` y `npx` (sin sufijo `.cmd`).
- Si `npm ci` falla, hacer como máximo un intento de diagnóstico con caché separada y salida visible: `npm --cache "$HOME/.npm-caballocci-tmp" ci --foreground-scripts --loglevel=verbose`.
- No repetir indefinidamente el mismo `npm ci`, no purgar Node/npm ni limpiar cachés globales por primera reacción y no ejecutar `npm audit fix --force`.
- Ante `ELOOP`/`ENOENT` revisar enlaces y cachés de PRoot antes de reinstalar paquetes. Ante `ENOTEMPTY` apartar el directorio con timestamp y conservarlo hasta verificar la reparación.
- El Node de Ubuntu puede carecer de soporte TypeScript integrado. Si aparece `ERR_NO_TYPESCRIPT`, no asumir que las pruebas están rotas: comprobar `node --experimental-strip-types -e "console.log('typescript-ok')"` y usar Node.js 22.12 o posterior oficial compatible.
- Si falla una herramienta global como OpenCode, revisar primero `npm list -g --depth=0`, el enlace en `npm config get prefix/bin` y el postinstall. Apartar una instalación defectuosa antes de reinstalar una sola vez.
- Conservar una copia del log con los datos personales, rutas locales y secretos retirados. No documentar rutas locales absolutas del entorno.

## No hacer

- No inventar rutas, features ni commit IDs; verificarlos con git.
- No dejar el body del release vacío ni con el título duplicado.
- No incluir imágenes externas ni enlaces `javascript:` en notas.
- No ejecutar `npm audit fix --force` sin revisar los cambios mayores.
- No pushear tags ni publicar releases sin confirmación explícita.
- No afirmar verificación visual sin haber inspeccionado la imagen ni exigir capturas como única evidencia válida.
- No asumir que `npm.cmd` existe en Linux ni que `npm` resuelve igual en todos los Windows: comprobar el comando disponible.
