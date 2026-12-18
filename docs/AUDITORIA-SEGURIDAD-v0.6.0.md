# Auditoría de seguridad pendiente — v0.6.0

Estado verificado durante la preparación de la versión **0.6.0**; documentación revisada el 2026-12-18. La remediación de los hallazgos restantes queda aplazada; no se aplicó `npm audit fix --force` ni se cambió `electron-builder` a una versión incompatible.

## Estado de la auditoría

### Verificación local

- Node.js **v22.19.0**, npm **10.9.3**; NVM tiene **22.19.0** como `default`.
- Node satisface el mínimo **>= 22.12.0** de `@electron/asar@4.3.4`.
- `npm audit --omit=dev`: **0 vulnerabilidades**.
- `npm audit`: **8 vulnerabilidades moderadas**, sin vulnerabilidades críticas ni altas.
- `npm run typecheck`: correcto.
- `npm test`: **183/183**.
- `npm run build`: correcto.
- `npm run dist:win`: empaquetado NSIS correcto; `.exe`, `.blockmap` y `latest.yml`; `verify-release.mjs --artifacts` correcto.
- No hay certificado de firma configurado; el empaquetado local omite la firma.

### Verificación de CI y documentación

- `.github/workflows/release-windows.yml` y `.github/workflows/test.yml` usan `node-version: 22`.
- La inconsistencia previa quedó corregida en la documentación y en `package.json`: `CONTRIBUTING.md`, `README.md` y `AGENTS.md` ya exigen Node.js **22.12 o posterior**, y `engines.node` declara `>=22.12.0`, igual que `@electron/asar@4.3.4`, Electron, `@electron/rebuild`, `@electron/get`, `node-abi`, `@electron-internal/extract-zip` y esta auditoría.
- Los workflows siguen indicando `node-version: 22`, que resuelve una versión 22.x reciente; conviene confirmar en CI que sea **22.12 o posterior**.

## Correcciones ya aplicadas

- `npm audit fix` sin `--force`, incluyendo actualizaciones seguras de dependencias transitivas.
- `cross-spawn`: vulnerabilidad crítica corregida; `7.0.6` → `7.1.2`.
- `@electron/asar`: `3.4.1` → `4.3.4`.
- `minimatch`: `overrides.minimatch = 11.0.11`.
- `tar`: `overrides.tar = 8.0.2`; vulnerabilidad alta corregida.
- `@electron/asar` incluye `glob@14.0.8`, reemplazando la cadena `glob@7` propia de `@electron/asar@3`.
- `electron-builder`, `app-builder-lib`, `dmg-builder`, `electron-builder-squirrel-windows`, `electron-publish`, `builder-util`, `@electron/rebuild`: `26.15.3` → `26.18.1` en los paquetes correspondientes.

El `overrides` actual en `package.json` es:

```json
{
  "@electron/asar": "4.3.4",
  "minimatch": "11.0.11",
  "tar": "8.0.2"
}
```

## Hallazgos restantes

Núcleo común: el único hallazgo vulnerable concreto restante señalado por `npm audit` es **`glob`**, instancia **`glob@7.2.3`**, afectada por **`GHSA-c6wh-w8c3-cv3g`**. Los demás paquetes aparecen porque dependen, directa o transitivamente, de esa versión vulnerable.

- **Aviso:** `Glob`: absolute `ignore` pattern silently bypassed when `root`/`cwd` path contains braces.
- **Versión afectada:** `glob <= 14.0.5`.
- **Versión parcheada indicada:** `glob@14.0.6`.
- **Vía actual:** `electron-builder → electron-builder-squirrel-windows → electron-winstaller → temp → rimraf@2 → glob@7`.
- **Referencia:** `https://github.com/advisories/GHSA-c6wh-w8c3-cv3g`.
- **Alcance verificado:** producción `npm audit --omit=dev` limpia; los hallazgos restantes son de desarrollo/empaquetado.
- **Impacto:** no se asume explotación en caballocci; el aviso exige revisar si `glob` recibe rutas con llaves `{}` y patrones `ignore` sensibles. No afirmar un vector de explotación específico en la app sin reproducirlo.

### Paquetes incluidos en el informe

| Paquete | Severidad | Relación |
| --- | --- | --- |
| `glob` | moderada | Paquete vulnerable `glob@7.2.3`. |
| `rimraf` | moderada | `rimraf@2.6.3` depende de `glob`. |
| `temp` | moderada | `temp@0.9.4` depende de `rimraf@2`. |
| `electron-winstaller` | moderada | `electron-winstaller@5.4.0`, fijado por `electron-builder-squirrel-windows@26.18.1`, depende de `temp`. |
| `electron-builder-squirrel-windows` | moderada | Incluye la cadena vulnerable. |
| `app-builder-lib` | moderada | Depende de `electron-builder-squirrel-windows`. |
| `dmg-builder` | moderada | Depende de `app-builder-lib`. |
| `electron-builder` | moderada | Depende de `app-builder-lib`, `dmg-builder` y `electron-builder-squirrel-windows`. |

## Remediación pendiente

### Preferible: corregir aguas arriba

1. Actualizar `electron-winstaller`, preferiblemente con una versión que reemplace `temp` + `rimraf@2` + `glob@7`, sin romper su API actual:
   - `temp` puede sustituirse por `fs.mkdtemp`, `fs.open`, `fs.createWriteStream`, limpieza explícita o `tmp`, conservando la API actual: `dir`, `mkdir`, `mkdirSync`, `open`, `openSync`, `path`, `track`, `createWriteStream`, `cleanup`, `cleanupSync`.
   - `rimraf@2` puede sustituirse por `rimraf@6`, `fs.rm` / `fs.rmSync`, o una API equivalente; **no basta con poner `overrides.rimraf = 6`, porque `temp` usa la API `rimraf.sync`, incompatible con `rimraf@6`.**
   - Si se sustituye `rimraf` por `rimraf@6`, adaptar `rimraf.sync` a `rimrafSync`, `rimraf(..., cb)` a `rimraf(...).then(...)`, y `glob.sync` / `glob(..., cb)` a las APIs de `glob@14`, si procede.
2. Actualizar `electron-builder-squirrel-windows` para que deje de fijar `electron-winstaller@5.4.0` y permita una versión corregida.
3. Actualizar `electron-builder` a una versión estable posterior que incorpore esas correcciones; ejecutar typecheck, pruebas, `npm run dist:win`, `npm audit` y empaquetado Squirrel si ese target debe seguir soportándose.

### Alternativa condicionada

- Si el proyecto solo necesita `nsis` y no `squirrel`, verificar si `electron-builder-squirrel-windows` puede omitirse como peer no opcional o instalarse con `--omit=peer`; no debe retirarse simplemente para ocultar `npm audit` sin comprobar `npm ci`, `npm run dist:win` y otros targets.
- Un `overrides.electron-builder-squirrel-windows = false`, `null` o stub local solo es aceptable si se demuestra que el target Squirrel no se usa; no se aplicó.
- `npm audit fix` sin `--force` ya se ejecutó; no queda remediación segura ofrecida por npm para estos hallazgos.

### No aplicar a ciegas

- `npm audit fix --force`, que puede proponer un `electron-builder` incompatible anterior. Revisar siempre los cambios mayores antes de valorarlo.
- `overrides.glob = 14.0.6` global o scoped para `rimraf`, sin adaptar la API de `rimraf@2`; `glob@14` no conserva la interfaz `callback` / `.sync` que usa `rimraf@2`.
- `overrides.rimraf = 6`, porque `temp` depende de `rimraf.sync`, no de `rimrafSync`.
- `overrides.tar`, `overrides.minimatch`, `overrides.@electron/asar` adicionales sin prueba real de empaquetado; los `overrides` vigentes sí se han verificado.

## Criterios para cerrar

```powershell
npm.cmd install
npm.cmd audit
npm.cmd audit --omit=dev
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run dist:win
node scripts/verify-release.mjs v0.6.0
```

Todos los comandos deben terminar con código 0; `npm audit` no puede pasar con `--force`. Revisar que `npm ci` limpio resuelva el mismo árbol que `npm audit`, que no aumente el mínimo Node inadvertidamente, que el paquete NSIS se genere, y que `electron-builder-squirrel-windows` sea omitido formalmente o incluya sus propias correcciones si su soporte es necesario.
