# Implementación visual

Guía técnica para mantener y replicar la estética de caballocci. La parte visual está en `docs/GUIA-VISUAL.md`; aquí se recoge **dónde vive cada cosa y cómo verificarla**. No se proponen reescrituras completas.

## Arquitectura

- **Renderer React + TypeScript + Vite.** `src/main.tsx`, `src/app`, `src/components`, `src/features`, `src/shared`, `src/styles*.css`.
- **Electron.** `electron/main.ts`, `electron/preload.ts`, ventana con `contextIsolation:true`, `nodeIntegration:false`, `sandbox:true`, `webSecurity:true`. Estilo no puede pedir APIs Node; usar APIs `window.planner` expuestas.
- **Persistencia.** SQLite sql.js + `app_preferences`, SQLite repositories, preferences sync; media en `Spaces`; no asumir acceso filesystem desde renderer.
- **Companion Android.** `companion-apps/mobile-sync`; Capacitor + React + puente SAF; contrato JSON + media + Syncthing; estilos separados. No reutilizar `window.planner`.
- **Splash.** `electron/splash.ts`; CSS inline oscuro; no añadir recursos externos. `createStartupSplashWindow`.
- **Build.** Vite renderer + TypeScript Electron; electron-builder para Windows; build móvil independiente.

## CSS: entrada, orden e imports

`src/styles.css` importa:

```text
styles-global.css
styles-shell.css
styles-planner.css
styles-editor.css
styles-responsive.css
```

`src/features/planner/planner.css` importa CSS planner. Muchas features importan su propio CSS desde `.tsx`. No asumir que un CSS exista sin verificar import. CSS por feature se añade con pequeños selectores con namespace; no sobreescribir global con `!important`. `styles-responsive.css` viene después y puede ganar por orden; `planner-*` carga con la feature.

Reglas:

- Reset/propiedades base en `styles-global`.
- Tokens reales en `:root`; no crear `--space-*`, `--radius-*`, `--font-*`, `--color-*` sin usarlos y verificar.
- Componente + estado + viewport.
- No estilos inline salvo custom properties (`--post-color`, `--stage-color`, `--collection-color`, posiciones dinámicas, etc.) y condiciones realmente dinámicas.
- Mantener `box-sizing`, `min-width:0`, `overflow`, `text-overflow`, `white-space`, `flex`, `grid`, `sticky` en contexto.
- Revisar conflictos `.board-list-*` con `planner-timeline.css`, `planner-board-lanes.css`, `styles-responsive`, y `td`/`th` globales.
- No documentar clase sin verificar renderización.

## Tokens y paleta

Tokens raíz:

```css
:root {
  color-scheme: dark;
  font-family: 'Manrope Variable', Segoe UI, sans-serif;
  color: #e9ece9;
  background: #0e110f;
  --bg: #0e110f;
  --panel: #141816;
  --panel-2: #191e1b;
  --line: #29302c;
  --muted: #8c9690;
  --text: #e9ece9;
  --accent: #ef6548;
  --accent-soft: #43231c;
  --green: #55bf8b;
}
```

No hay `--font-mono`, `--space`, `--radius`, `--shadow`, `--light`, `--dark`, ni semántica `--success/--warning/--danger` global. `DM Mono` se escribe por vista. Colores hardcoded se documentan por contexto; no renombrar sin screenshot + test. `src/shared/postColors.ts`, `src/shared/constants.ts`, `docs/post-marks.md`, `docs/post-stacks.md`, `docs/nested-collections.md` tienen semántica adicional.

### Tema oscuro

```ts
import { nativeTheme } from 'electron'

nativeTheme.themeSource = 'dark'
```

`nativeTheme.themeSource` en proceso principal controla UI Electron renderizada en Windows/Linux (menús contextuales, etc.) y `prefers-color-scheme`; `color-scheme:dark` controla controles nativos del renderer. Aplicación no tiene light theme. No usar `nativeTheme.themeSource='system'` para heredar claro.

CSS renderer no controla menú nativo de bandeja ni menú sistema de barra de tareas renderizado por Windows.

### Botones/forms

Primitivas existentes: `.settings-button`, `.save-button`, `.ghost-button`, `.icon-button`, `.new-button`, `.primary`, `.danger`, `.optional-integration-*`, `.board-*`, `.space-dialog*`. Inputs/select/textarea heredan fuente, tienen fondo/color explícitos, `min-width`, `max-width`, border, radius, `color-scheme`. No añadir placeholders como sustituto de labels. Botones dentro de `<form>` requieren `type="button"` o `type="submit"`. Campos con `maxLength`, validación, `aria-label`, `aria-invalid`, `aria-describedby`, `role="alert"` donde corresponda.

No eliminar `focus-visible`, `Escape`, `aria-expanded`, `aria-pressed`, `aria-selected`, `aria-busy`, `aria-live`, `title`, `alt`, keyboard handlers para reducir CSS.

## Layout Electron

- `BrowserWindow`: width 1500, height 940, `minWidth:1120`, `minHeight:720`, `titleBarStyle:'hidden'`, `titleBarOverlay` `#101311`, `symbolColor` `#c9d0ca`, height 64, `backgroundColor` `#101311`.
- `.app`: grid sidebar `224px`, responsive `194`, `64`; `main`, `.content`, `.workspace` con `min-width`, `min-height`, scroll interno.
- `html,body,#root { width/height:100%; overflow:hidden; }`.
- Breakpoints base `560`, `820`, `900`, `1200`; no convertir minWidth Electron en responsive móvil.
- Feature breakpoints deben revisarse por especificidad.
- Fixed/portales: `BoardContextMenu`, `BoardContextSubmenu`, `AreaSelectionSurface`, `UpdateDialog`, `SpaceDialog`, `GlobalErrorCenter`; clamping, `ResizeObserver`, z-index, scroll, focus.
- Scrollbars son parte del estilo; `scrollbar-width`, `scrollbar-color`, `overscroll-behavior`, `scroll-snap` aparecen en features; no añadir scroll exterior si hay contenedor interno.

## Vista Lista — implementación concreta

Componente `BoardListView`; orquestación `PlannerViews`; filtros `BoardListFilters`, `BoardListSavedViews`, `BoardListSavedViews`; ordenación/filtrado `useBoardList`; selección `AreaSelectionSurface`, `useSelection`, `useBoardSelection`; acciones `BoardBulkActions`, `BoardContextMenu`; render `BoardListView`.

```text
.board-list-view
  .board-list-scroll
    table role=grid
      thead ...
      tbody tr[data-area-select-id]
        td.board-list-title-cell
          .board-list-select
            checkbox
            img.board-list-thumbnail
            .board-list-title-main
              button
              .board-list-title-meta
              .board-list-row-saving / .board-list-row-error
            button.board-list-row-menu
        td .board-list-stage select
        td .board-list-format
        td.board-list-collections
          .board-list-collections-content
            .board-list-collection
            .board-list-collection-more
        td.board-list-date
        td.board-list-destinations
          .board-list-destinations-content
            .board-list-destination
            .board-list-destination-more
  .board-list-pagination
```

Contrato `BoardListViewProps`, `BoardListSort`; `listPosts`, `visibleListPosts`, `selected`, `toggle`, `setSelected`, `onColor`, `onStatus`, `onSchedule`, `onFormat`, `onArchive`, `onDelete`, etc. `savingIds`, `rowErrors`, `runRowsAction`. `localStorage` key `caballocci.board-list-density`. No añadir campos `author`, `publishedAt`, `matchMode`, `multi-sort`, etc. sin leer `docs/board-list-pendientes.md`.

CSS `planner-board.css`, `planner-board-cards.css`, `planner-board-lanes.css`. **`td` sigue siendo `table-cell`; flex/grid se aplica a hijos**, no directamente a celdas salvo necesidad verificada. `.board-list-pagination` envuelve; `.board-list-pagination > div` envuelve. Lista tiene `min-width`, no responsive móvil total. `.board-list-stage::after`, `option`, `select` y `color-scheme` requieren check nativo.

## Context menu nativo de bandeja

```ts
tray = new Tray(icon)
tray.setContextMenu(Menu.buildFromTemplate([
  { label: 'Abrir caballocci', click: ... },
  { label: 'Nueva nota rápida', click: ... },
  { type: 'separator' },
  { label: 'Salir', click: ... },
]))
```

CSS no aplica. `nativeTheme.themeSource='dark'`. Si un usuario ve menú claro, verificar que es menú Electron de `Tray` y no `taskbar`, menú sistema de Windows o app externa. Un custom `BrowserWindow` + `tray.popUpContextMenu` solo es justificable si `nativeTheme` no basta y hay presupuesto; no añadir sin test Windows real + tema OS claro + tema OS oscuro + minimizado.

## Accesos rápidos opcionales — implementación

Componente `OptionalIntegrations`, registrado en `AboutUpdates`, preferencia `caballocci.optional-integrations`, tipo `OptionalIntegration`, validación `readIntegrations`, persistencia `saveIntegrations`, `window.planner.preferences.sync`, backend `preferences:sync`. Campos `id`, `name`, `path`, `note`, `iconDataUrl`, `customIconDataUrl`.

Límite `name` 80, `note` 240; `note` vacía permitida; name no vacío; icon data URL `data:image/`; id no se reutiliza. `id` no deriva del `name`.

Crear `addIntegration`; editar `updateIntegration` cambia solo `name`,`note`, conserva `id`,`path`,`iconDataUrl`,`customIconDataUrl`, proceso y resto. Botón `Editar`, formulario `Editar acceso rápido`, `Guardar cambios`, `Cancelar`. `removeIntegration`, `revealIntegration`, `chooseOptionalIntegration`, `chooseOptionalIntegrationIcon`, `launchOptionalIntegration`, `stopOptionalIntegration`, `getOptionalIntegrationStatuses`, `onOptionalIntegrationStatusChange`.

No añadir IPC para edición name/note; ya hay canal preferences y validación name/note. No exponer Node al renderer. Probar persistencia tras reinicio y que acciones `launchOptionalIntegration(integration.id, ...)` siguen usando id estable.

## Mobile implementation

`companion-apps/mobile-sync/src/contract.ts`, `native.ts`, `App.tsx`, `style.css`; Capacitor config. Contrato v1 `Catalog`, `Publication`, `UsageEvent`; `catalogSchema`, `usageSchema`, `formatVersion=1`. Eventos `used`,`removed`, no `published`. `eventId`, `deviceId`, `postId`, `targetId`, `usedAt`, safe relative paths. PC `electron/mobile-sync-service.ts`, `MobileSyncRepository`, `mobile-sync-ipc-handlers`, `MobileSyncSettings`.

Syncthing solo transporta `pc-outbox/`, `android-inbox/`; no compartir `caballocci.sqlite`. CSS móvil independiente; safe areas; `nativeTheme` no aplica. No mezclar contrato Android con docs visual desktop sin versionar.

Extensiones móvil, sync entre instancias, backups y porteo completo: `docs/PROPUESTAS-FUTURAS.md`, `docs/MOBILE-SYNC.md`, `docs/PROGRAMACION-AUTOMATICA.md`; no prometerlas como existentes.

## Component library reuse

No hay paquete `@caballocci/ui`, Storybook, Chromatic, tokens JSON publicados ni visual regression actual. Para apps externas, extraer tokens + primitivas + screenshots + licenses + accessibility; no importar CSS de `dist` como API estable. Una guía externa debe indicar versión, qué es actual, qué es propuesta, y qué hay que reimplementar.

## Verificación

### Comandos repo

Windows repo pide `npm.cmd`; en entornos sin `npm.cmd`, `npm` equivalente si funciona.

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Build móvil:

```powershell
Set-Location companion-apps\mobile-sync
npm.cmd run build
npx.cmd cap sync android   # cuando proceda; no publicar ni pushear
```

No ejecutar `npm audit fix --force`. No publicar tags/releases sin confirmación. No incluir rutas locales absolutas, credenciales ni URLs intranet. Docs en español; identificadores/commits en inglés.

### Checks pequeños verificables

- `nativeTheme.themeSource==='dark'`.
- `:root color-scheme:dark`.
- `.board-list-pagination flex-wrap`; `.board-list-pagination > div flex-wrap`.
- Celdas Lista `td`; contenido flex en `.board-list-collections-content`, `.board-list-destinations-content`.
- Editar acceso rápido name/note; `id`,`path`,icons preservados; maxLength; persistencia.
- No screenshot no se afirma verificación pixel. No imagen no se afirma inspección visual.
- `docs/board-list-pendientes.md` conserva pendientes no implementados.

### Visual regression recomendada

Sin añadir dependencia, capturas Electron con datos aislados en `appData` temporal; tema OS claro + dark app; `1120×720`, `900×600`, `1120`, `1500`, `1800`; Kanban/Lista/Calendario; light-system native tray; `<select>`; long content; error/saving. Si se añade Playwright/screenshot testing, elegir dependencia y tolerancia, no inventar que existe.

### Render verification realizada en este cambio

Se ejecutaron typecheck, 183 tests, build. En sesión Electron aislada se comprobó Lista y medidas DOM/CSS; **no se pudo inspeccionar imagen porque el modelo no admite imágenes**, no se afirma verificación pixel. No se probó Android hardware.
