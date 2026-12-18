# Guía visual

Estado: guía de referencia de la interfaz implementada, vigente para **v0.6.0**; revisada el 2026-12-18.

Esta guía recoge el estilo **realmente implementado** en caballocci y las reglas necesarias para replicarlo en companion apps o integraciones. No sustituye una revisión píxel a píxel: el checklist de la sección 8 y `docs/board-list-pendientes.md` siguen pidiendo verificación visual con datos reales.

## 1. Principios

- **Oscuro siempre.** No hay tema claro en la app. `nativeTheme.themeSource` se fija a `dark`, `color-scheme` es `dark`, el fondo de ventana es `#101311` y el renderer usa `#0e110f`. La opción clara del sistema operativo no debe convertir una vista de Caballocci en clara.
- **Densidad contenida.** La interfaz prioriza tablero, calendario, editor y listas densas; textos auxiliares suelen ser pequeños (8–12 px), sin sacrificar `focus-visible`, contraste o acciones táctiles. Una companion móvil necesita objetivos de 44 px y safe areas, no copiar la densidad desktop.
- **Contenido primero.** La publicación, su media, su etapa y sus acciones pesan más que la decoración. Los accentos marcan selección, progreso, destacados o estado; no son fondos indiscriminados.
- **Color semántico.** Separar **color global**, **etapa**, **color de publicación**, **color de colección** y **estado de error/success**. No reutilizar un accento porque sea el más cercano.
- **Jerarquía sobria.** Paneles planos, bordes finos, radios reducidos y sombras solo en menús, diálogos, kanban y overlays. No añadir degradados, imágenes externas ni tarjetas ornamentales.
- **Truncado con escape.** Textos largos se truncan en la celda/card, pero title, tooltip, popover o vista detalle permite recuperarlos. `+N` muestra elementos ocultos y no sustituye un accesible listado completo.
- **Estados siempre explícitos.** `hover`, `focus-visible`, `selected`, `picked`, `saving`, `error`, `disabled`, `archived`, `running`, `failed`, `empty`, `loading`, `overdue`, `muted`, `is-custom`, etc. No depender solo del color; añadir texto, icono, `aria-*` o contraste.
- **Español y terminología estable.** Interfaz, documentación y notas de release en español. Nombres técnicos y clases CSS en inglés. Etapas y formatos usan `src/shared/constants.ts`.
- **No inventar tokens.** Cuando un color/medida esté hardcoded, documentar su contexto; no presentarlo como token global si no lo es.

## 2. Tokens base

### Variables definidas en `src/styles-global.css`

| Token | Valor actual | Uso principal |
|---|---|---|
| `--bg` | `#0e110f` | Fondo app |
| `--panel` | `#141816` | Panel |
| `--panel-2` | `#191e1b` | Panel secundario |
| `--line` | `#29302c` | Borde/línea |
| `--muted` | `#8c9690` | Texto secundario |
| `--text` | `#e9ece9` | Texto principal |
| `--accent` | `#ef6548` | Acento global |
| `--accent-soft` | `#43231c` | Fondo acento sutil |
| `--green` | `#55bf8b` | Verde funcional |

El `:root` define además `color`, `background`, `font-family`, `font-synthesis`, `color-scheme`. `box-sizing:border-box` se aplica globalmente. `html,body,#root` ocupan el viewport y desactivan overflow exterior; scroll ocurre en contenedores internos.

### Colores adicionales reales que aún no son tokens globales

Las vistas usan valores como `#101311`, `#131815`, `#171d19`, `#1a201c`, `#202722`, `#354139`, `#aab4ad`, `#d0a64b`, `#e76042`, `#59a9e8`, `#d5a03c`, `#8fbf4a`, `#e99a8d`. No asumir que son aliases de `--accent` o `--green`; hay acercamientos históricos (`#ef6548`, `#e76042`, `#d0a64b`) con contextos distintos. Una futura tokenización debe preservar screenshots y tests, no “unificar” colores sin decisión.

### `src/shared/postColors.ts`

- `postColors`: Rojo `#d9534f`, Ámbar `#e9a34b`, Mostaza `#d8c45b`, Verde `#67b987`, Turquesa `#55b9ad`, Azul `#5e9ed2`, Índigo `#8a83d6`, Rosa `#ca79ae`, Gris `#a3aaa5`.
- `DEFAULT_POST_COLOR = '#e76042'`: valor histórico persistido para “sin color”; no se ofrece como color elegido.
- `NEUTRAL_POST_COLOR = '#6b756e'`.
- `postAccentColor()` devuelve neutral para ausente/default; `isDefaultPostColor()` controla si hay color propio.

### `src/shared/constants.ts`

Etapas: `idea`, `draft`, `review`, `approved`, `scheduled`, `published`, `archived`; `stages` incluye todas excepto `archived`, pero no todos los selects ofrecen todas. Labels: Pendiente, Borradores, En revisión, Aprobado, Programado, Publicado, Archivado.

Colores `statusMeta`:

- `idea` `#858d87`
- `draft` `#59a9e8`
- `review` `#d5a03c`
- `approved` `#8fbf4a`
- `scheduled` `#e76042`
- `published` `#1f7a52`
- `archived` `#737d77`

Formatos: Reel, Carrusel, Historia, Publicación, Hilo. Destinos conocidos incluyen Instagram, Facebook, X; `getPlatformMeta()` genera etiqueta y sigla para otros. No afirmar que todas las redes tengan integración externa.

## 3. Tipografía

- **Cuerpo:** `Manrope Variable`, Segoe UI, sans-serif; cargada con `@fontsource-variable/manrope`.
- **Monospace:** `DM Mono`, monospace; cargada con `@fontsource/dm-mono`.
- **Botones/inputs:** heredan `font`; no depender de fuentes externas en runtime.
- **Jerarquía real:** no existe escala tipográfica tokenizada. Los tamaños están repartidos por vista; Lista usa cabeceras 9 px, celdas 10 px, pills 8–9 px; settings, editor, kanban, calendario e Ideas definen sus propios tamaños.
- **Idioma:** `lang="es"`; español con puntuación y acentos; no traducir identificadores de código.
- **Touch:** companion móvil usa `system-ui`, Segoe UI, sans-serif; no exige Manrope. Botones mínimos 44 px, caption móvil legible, safe areas.
- **Line breaking:** `overflow-wrap`, `text-overflow`, `white-space`, `line-clamp` y `title` se usan selectivamente. No aplicar `white-space:nowrap` a contenido largo sin recuperación.

## 4. Spacing, tamaños, responsive

- `* { box-sizing:border-box; }`.
- No existe escala global de spacing; paneles suelen usar 4/6/8/10/12/14/18/24 px y bordes 1 px. No inventar `--space-*` sin migrar consumidores.
- Radios reales varían: 3/4/5/6/8 px en controles; 999px pills; móvil 8/10/12 px. Sombras están contextuales.
- App Electron: `minWidth:1120`, `minHeight:720`; ventana inicial 1500×940; fondo `#101311`; barra superior `#101311`, `titleBarOverlay`, `symbolColor:#c9d0ca`, height 64.
- Breakpoints renderer: `max-width 560`, `820`, `900`, `1200`; algunas features definen otros (`760`, `780`, etc.). `styles-responsive.css` reduce sidebar, editor y controles; `BoardListView` usa scroll interno y `min-width`, no hace responsive móvil completo.
- Lista: tabla `min-width:940px`, `table-layout:fixed`, `overflow:auto`; primera columna `sticky`, header `sticky`; scroll vertical `max-height:calc(100vh - 360px); min-height:220px`. `@media(max-width:900px)` reduce min-width a 860px, pero no reemplaza la `minWidth` de Electron.
- Paginación y filtros pueden envolver; en pantallas estrechas, scroll interno es preferible a perder acciones.
- `@media(hover:none)` revela controles que en desktop aparecen al hover.
- `prefers-color-scheme` no debe usarse para reactivar light; `nativeTheme.themeSource='dark'`. `prefers-reduced-motion`, si se añade animación nueva, debe contemplarse; no afirmar soporte global hoy.
- Mobile safe areas: `env(safe-area-inset-top/right/bottom/left)`, como en `companion-apps/mobile-sync`.

## 5. Componentes

### Botones y acciones

- `.settings-button`, `.save-button`, `.ghost-button`, `.icon-button`, `.new-button`, `.primary`, `.danger`, botones destructivos contextuales.
- Estados `disabled`, `saving`, `busy`, `active`, `selected`, `failed`; evitar `aria-disabled` sin bloquear realmente acción si no se necesita.
- Todo botón usa `type` correcto cuando está dentro de `<form>`. Botón solo icono necesita `aria-label`; `title` no basta.
- Acciones destructivas confirman; indican si pueden deshacerse; no disfrazar `archived`, `removed`, `deleted`, `cleanup` como no destructivos. Consultar las advertencias de cada flujo.
- Hover no es único canal de acceso; `focus-visible` visible; `Escape`, click-out, restauración de foco en menús/diálogos donde está implementado.

### Formularios

- `input`, `textarea`, `select`, checkbox, radio; `maxLength`, `placeholder`, `aria-label`, `aria-expanded`, `aria-pressed`, `aria-haspopup`, `role="menuitem"`, `role="dialog"` según componente.
- Fondo oscuro, borde `#323a35`/`#38413b`, texto claro, error propio; `color-scheme:dark`.
- `<option>` puede necesitar background/color explícitos; no asumir que CSS del `<select>` pinte popup nativo. `nativeTheme` controla menús Electron, no contenido renderer.
- `SchedulePicker`, `ApplyFieldsDialog`, `PostCopyDialog`, `PastePostsDialog`, `SpaceDialog`, `UpdateDialog`, `GlobalErrorCenter`, `ReleaseNotesMarkdown`, etc. tienen clases propias; reutilizar componente antes que copiar CSS.

### Pills, cards, lista, calendario

- **Cards:** `.post-card`, `.board-stack`, `.optional-integration-card`, `.setup`, `.publication`, `.idea-card`; border + background + hover + selected + custom color + archived + saving/error varían.
- **Lista:** `BoardListView`, `.board-list-view`, `.board-list-scroll`, `.board-list-stage`, `.board-list-collections`, `.board-list-destinations`, `.board-list-thumbnail`, `.board-list-title-meta`, `.board-list-row-menu`, `.board-list-filters`, `.board-list-saved-views`, `.board-list-pagination`, `.board-list-page-size`, `.board-list-density-toggle`, `.board-list-row-saving`, `.board-list-row-error`.
- `role="grid"`, `role="row"`, `role="columnheader"`, `role="gridcell"`, `aria-sort`, `aria-selected`, `aria-rowcount`, `aria-rowindex`, `aria-busy`, `aria-live`; teclado ↑/↓, Espacio, Enter, Shift rangos, context `⋯`, clic derecho, submenús.
- **Calendario/timeline:** grids, `unscheduled`, `overdue`, `today`, `muted`, `session-picked`, `scheduled`, `published`, `archived`; ver `planner-calendar`, `planner-timeline`, `BoardCalendarView`, `CalendarViews`.
- **Media:** imagen/vídeo/documento, representative/cover/slide/closing/other, ordered slides, placeholders, thumbnails, lazy loading, broken/missing states. `alt=""` se usa cuando la imagen es decorativa; media informativa necesita texto alternativo real.

### Menús, popovers, dialogs

- `BoardContextMenu`, `BoardContextSubmenu`, `BoardContextSelectionActions`, `BoardContextSeparator`; portales a `document.body`; posicionamiento clamped a viewport; `ResizeObserver`; z-index; dark palette.
- `.board-context-menu`, `.board-context-statuses`, `.board-context-color-options`, `.board-context-schedule`, `.board-context-schedule-actions`, `.board-context-submenu`, `.space-dialog`, `.space-dialog-backdrop`, `.app-menu`, `.space-menu`, `.notes-popover`.
- **Menú nativo de bandeja:** no es CSS. `createTray()` usa `Menu.buildFromTemplate`; `nativeTheme.themeSource='dark'`. No intentar estilizarlo con CSS renderer. Un menú de barra de tareas renderizado por Windows puede no ser controlable por Electron.
- **Menú nativo `<select>`:** `nativeTheme` ayuda en Electron, pero `color-scheme`, `option` y compatibilidad Chromium siguen relevantes.

### App shell y vistas

- `App`, `AppShell`, `Sidebar`, `Topbar`, `ViewHeading`, `UpdateDialog`, `GlobalErrorCenter`.
- Vistas: `Board`/Kanban, `BoardListView`, `BoardCalendarView`, `Timeline`, `CalendarView`, `LibraryView`, `IdeasView`, `ConceptMap`, `SourcesView`, `Editor`, `AboutUpdates`, `MobileSyncSettings`, `OptionalIntegrations`, splash.
- **Ajustes > Integraciones opcionales > Accesos rápidos:** card + icon + name + note + status + metrics + path + actions. Nombre máximo 80, nota/descripción máxima 240; `Editar` cambia nombre + nota sin perder `id`, ruta, iconos ni proceso; `Cambiar icono`, `Restaurar icono`, `Abrir ubicación`, `Abrir`, `Detener`, `Quitar`.
- **Companion Android:** header, setup, toolbar, filters, grid thumbnails, publication caption/media, scheduledAt, used/removed, `message`, `message-error`, `catalog-integrity`, `app-version`, safe areas. No reutilizar tokens CSS desktop automáticamente.

## 6. Iconos y branding

- `lucide-react` en desktop; iconos inline/lucide móvil según componente.
- Brand `brand-symbol`, app `build/icon.png`, tray `icon.png`, `build/icon*`, `build/installer*`, `build/uninstaller*`; no sustituir por imágenes externas.
- Iconos decorativos `aria-hidden="true"`; iconos informativos o botones icono necesitan nombre accesible.
- El icono de acceso rápido puede ser extraído del ejecutable o elegido como imagen; `iconDataUrl`, `customIconDataUrl`; `customIconDataUrl` tiene prioridad. No incrustar URLs `javascript:` ni enlaces externos.

## 7. Motion, sound, content

- No hay tema light. Las transiciones son breves y contextuales; no documentar animaciones como obligatorias. Verificar `reduced motion` antes de añadir animación nueva.
- No hay patrón de sonido establecido.
- Botones verbo+objeto; empty states explican siguiente paso; error states no ocultan si la acción se guardó; `saving`, `Guardando…`, `error`, `unsaved`, `disabled`, `archived` no se usan como sinónimos.
- `Publicación sin título`, `Idea sin título`, `Sin color`, `Sin fecha / sin programar`, `+N`, `Acceso opcional`, `No iniciado en esta sesión`, `Finalizado`, `Error al ejecutar` son ejemplos de wording; verificar texto exacto en cada componente.

## 8. Checklist de verificación

- [ ] **Viewports:** `1120×720`, `1120`, `1200`, `1500`, `1800`, `900` y `560`; ancho y alto, zoom y escalado.
- [ ] **Tema y controles nativos:** sistema claro y oscuro con la app forzada a oscuro (`nativeTheme.themeSource = 'dark'`); menús nativos de bandeja; `<select>`, `<option>`, checkbox, scrollbars, placeholders y estados `disabled`.
- [ ] **Vistas:** shell, sidebar y topbar; Kanban; Lista; Calendario; Timeline; Library; Ideas; Mapa conceptual; Fuentes; Editor; Ajustes; accesos rápidos; `MobileSync`; splash; menús contextuales; diálogos; toasts; companion Android. Revisar el CSS que se carga realmente (`board-list-*`, `planner-*`, `styles-responsive` y CSS de cada feature).
- [ ] **Estados:** `hover`, `focus-visible`, `selected`, `picked`, `saving`, `error`, `disabled`, `archived`, `custom color`, `overdue`, `empty`, `loading`, `hover:none`.
- [ ] **Contenido:** sin título; sin color; imagen, vídeo o documento; colecciones; destinos; etiquetas; `+N`; nombres largos; varias páginas; `PostMarks`; móvil; programadas; publicadas.
- [ ] **Densidad y scroll:** `Comfortable` y `compact`; scroll horizontal y vertical; primeras columnas y cabeceras `sticky`; truncado y tooltip; paginación y filtros en pantallas estrechas.
- [ ] **Teclado y accesibilidad:** teclado; restauración de foco; `Escape`; clic fuera; `aria-*`; contraste; lector de pantalla si procede; `prefers-reduced-motion` al añadir animación nueva; lectura en español.
- [ ] **Salida esperada:** inventario con captura, síntoma, causa CSS o de renderer, selector, pasos, viewport y antes/después. Si quien revisa no puede ver imágenes, basta evidencia textual/estática equivalente (selector, CSS computado, DOM, árbol de accesibilidad, logs) marcando explícitamente los ítems como **pendientes de revisión visual**. No silenciar tests ni convertir la revisión en un rediseño fuera de alcance.
- [ ] **Móvil:** build separado; Android real; permiso SAF; safe areas; offline; reintentos; capturas o evidencia textual equivalente con lo visual pendiente señalado.
- [ ] **Cierre:** no añadir imágenes externas, enlaces `javascript:` ni rutas locales absolutas en documentación o notas; no afirmar verificación píxel sin captura revisada ni inspección visual sin revisar la imagen; no exigir capturas como única evidencia válida.

## 9. Checklist para replicar el estilo

1. Reutilizar tokens base y paletas semánticas, no extraer valores hardcoded como si fueran tokens globales.
2. Aplicar `color-scheme:dark`, `nativeTheme.themeSource='dark'` si se usa Electron.
3. Cargar Manrope + DM Mono o documentar sustituciones; no usar CDN sin revisar política.
4. Reimplementar primitivas con los mismos estados, no solo colores.
5. Mantener copy español, iconografía, truncado, tooltips, accesibilidad y density.
6. Distinguir estilos desktop compactos y móvil touch; no copiar `minWidth` ni grids desktop a Android.
7. Revisar CSS importado realmente, especificidad, selectores `td`, flex/scroll, native vs renderer.
8. Verificar build + screenshots + contraste + teclado + responsive.
