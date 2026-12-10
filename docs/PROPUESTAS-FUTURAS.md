# Propuestas futuras: móvil, intercambio y sincronización

**Estado:** documento de propuesta; nada de esta página describe funcionalidad implementada. No se han añadido contratos runtime, migraciones, endpoints, eventos, VPN ni apps.

**Base actual:** `docs/MOBILE-SYNC.md`, `docs/PROGRAMACION-AUTOMATICA.md`, `docs/GUIA-VISUAL.md`, `docs/IMPLEMENTACION-VISUAL.md`, `docs/board-list-pendientes.md`.

## Cambios ya hechos en el cambio actual

### Pequeños / verificables

- `nativeTheme.themeSource = 'dark'` en Electron.
- `color-scheme: dark` global.
- `flex-wrap` en paginación Lista + acciones.
- Celdas `td` conservan `table-cell`; contenido flex/truncado va en hijos `.board-list-collections-content`, `.board-list-destinations-content`.
- Accesos rápidos: acción **Editar**, formulario **Editar acceso rápido**, cambiar `name` + `note`; `maxLength` 80/240; conservar `id`, `path`, `iconDataUrl`, `customIconDataUrl`, proceso y resto. `note` se presenta como nota/descripción; no se pierde al editar.
- Documentación `docs/GUIA-VISUAL.md`, `docs/IMPLEMENTACION-VISUAL.md`, esta página.
- Verificación typecheck + tests + build + inspección renderer/DOM en sesión aislada. No verificación pixel ni Android real. La imagen no pudo ser inspeccionada por el modelo.

### Medio / grande restante

No se implementan aquí. Las secciones siguientes recogen alcance, arquitectura, preguntas y criterios de aceptación para decidir por separado.

---

# 1. Revisión visual completa

**Coste:** medio. **Riesgo:** bajo si son screenshots + CSS pequeños; alto si “revisar” implica rediseño.

**Prerequisito:** diagnóstico `Publicación 01`, `docs/GUIA-VISUAL`, checklist `docs/board-list-pendientes`.

## Objetivo

Recorrer **todas** las vistas con datos reales, corregir estilos rotos sin rediseñar y completar verificación pixel + accesibilidad.

## Views

Shell/sidebar/topbar; Kanban; Lista; Calendario; Timeline; Library; Ideas; Mapa conceptual; Fuentes; Editor; Ajustes; accesos rápidos; MobileSync; splash; context menus; dialogs; toasts; companion Android. Incluir `board-list-*`, `planner-*`, `styles-responsive`, feature CSS cargado realmente.

## Matriz

- viewport `1120×720`, `1120`, `1200`, `1500`, `1800`, `900`, `560`; ancho/alto; zoom; escalado.
- OS theme light + dark con app `nativeTheme.themeSource='dark'`.
- `hover`, `focus-visible`, `selected`, `picked`, `saving`, `error`, `disabled`, `archived`, `custom color`, `overdue`, `empty`, `loading`, `hover:none`.
- Content: sin título; sin color; imagen/vídeo/documento; colecciones; destinos; tags; `+N`; long names; multi pages; PostMarks; mobile; scheduled; published.
- Native `<select>`, `<option>`, checkbox, scrollbar, tray menu; minimized; Windows real.
- Keyboard; screen reader; contraste; reduced motion; `aria-*`; focus restore.
- `Comfortable/compact`; scroll horizontal/vertical; `sticky`; truncado/tooltip.

## Output

Inventario screenshot + síntoma + causa CSS/renderer + selector + pasos + viewport + antes/después. No silenciar tests; no cambios rediseño fuera scope.

---

# 2. Porteo móvil Android completo

**Coste:** grande. **Riesgo:** alto.

**No es** añadir Capacitor al renderer actual. El renderer usa `window.planner`; un porteo requiere implementar o sustituir APIs Electron, persistencia, media, sync, shell/updater y layout.

## Opciones

### A. Companion app ampliada (menor, recomendable primero)

PC sigue source of truth. Android recibe snapshots; sync por Syncthing; eventos versionados. No DB local completa. Ver sección 3 para v1 mínima. Si solo se necesita crear contenido + ver contenido + confirmar uso, no hacer full port.

### B. Mobile remote controller

Android controla una instancia PC accesible. Requiere auth, pairing, transporte seguro, offline policy, latency, version negotiation, permissions. No sirve como app standalone; no resolver sync copiando SQLite. No embeber VPN por defecto.

### C. Mobile standalone + sync

SQLite nativo/local-first; schema/migrations; backups; id; conflict resolution; media; preferences; collections; scheduling; event sourcing; offline; background; sync server/folder; UI responsive; releases. Reutilizar renderer pure components + shared types/pure logic, pero implementar `window.planner`; excluir APIs Electron-only. Requiere pruebas Android real y esfuerzo considerable.

### D. Full Capacitor wrapper

Solo viable tras renderer responsive + API adapter. No asumir que empaquetar APK basta. La app actual exige `minWidth`, shell desktop, Electron IPC, SQLite, filesystem, updater, tray, clipboard, shell, scheduling y local transformers.

## Requisitos técnicos full

- **Datos:** `Post`, `Idea`, `WorkGroup`, `MediaAsset`, `DistributionTarget`, spaces/project, sourceIdeaId, stacks, scheduledAt, distribution scheduledAt, createdAt/updatedAt, status, combos, `post-date-marks`, `post-interest`, concept map, sources, preferences, backups, undo history. Definir si undo history se sincroniza (normalmente no).
- **Sync:** UUID; eventId; version vector / base revision; tombstones; delete vs update; create/update; field-level merge; conflict UI; CRDT/LWW; manual review; offline; retries; replay; duplicate; ordering; clock; last-writer; `createdAt`/`updatedAt`; no pisar cambios concurrentes; atomic events.
- **Media:** copy/reference; original + thumbnail; checksum; ordered slides; representative/cover/closing; images/videos/documents; size; mime; SAF; permissions; `Spaces/Posts`; external references; `compressed_media_assets`, `media_compression_archives`, `archivePath`,`entryName`, `sourceId`, path rewriting; transfer atomic.
- **Performance:** lazy thumbnails; no full base64 32 MB sin necesidad; no cargar todas las imágenes; cache bound; streaming; no transformers/embeddings en phone; no SQLite + Electron bundle innecesario; APK size; startup; RAM/CPU/battery; cold start; sync frequency.
- **Native:** persistent permissions; folder; media; notifications; keyboard/safe areas; Android backup rules; `safeStorage` replacement; secrets; crash recovery.
- **Product:** roles; read-only vs edit; publish vs schedule; external social auto-publish no; review; spaces; default collection; scheduled; status; archive; delete; format; distribution; responsive.

## Fases

1. Validar demanda y scope con usuarios; app lite primero.
2. Definir contract v2; tests round-trip + idempotence + conflicts + offline + schema migration.
3. Implementar core pure model; storage; API adapter; sync; media.
4. Portar views por lotes; visual regression mobile; accessibility.
5. Release Android separado; test physical; updater; docs; no release sin confirmación.

---

# 3. Android crear publicación + crear idea + ofrecer al PC

**Coste:** medio. **Riesgo:** medio.

**Relación:** primera versión de sección 2, inspirada en comentario “Publicación 05”. No confundir `used` con `published`, ni `removed` con borrar publicación PC. No implementar scheduling usando `used`.

## Objetivo

Desde Android, sin editar DB PC directamente, crear una **publicación en borrador** y/o una **idea**; guardar offline; enviar al PC en algún momento; PC recibe, revisa e incorpora. No mirror; no auto-publicación externa. PC sigue source of truth.

## Contrato propuesto (no actual)

Separado de `caballocci.mobile-sync.usage` v1, por ejemplo `caballocci.mobile-sync.content` v1/v2. Evento `content.created`, `kind:'post'|'idea'`, `eventId`, `createdAt`, `deviceId`, `payload`. No reutilizar `MobileUsageEvent`. No reutilizar eventos `used/removed`.

### Publication payload mínimo

- `title`, `caption`, `notes?`, `hashtags[]`, `contentType`, `project?`, `collectionIds[]?`, `scheduledAt?`, `source`; `id` local no implica id PC.
- `contentType` válido; `scheduledAt` solo si se define scheduling; `distribution` no inventar. `status='draft'`, no `published`; `media=[]` en v1.
- Si `kind='idea'`, separar payload `IdeaInput`: `title`,`body`,`tags`,`space`,`priority`,`dueDate`,`media`,`sourceName`,`status`, no forzar campos `Post`.
- `space` naming actual `project` en `Post`, `space` en `Idea`; no mezclar.

### Receiver PC

1. Leer solo `.json` terminados; ignorar temporal; validar schema/version; límites; UTF-8; UUID; deviceId directory; no paths absolutos.
2. `android-inbox/<deviceId>/<eventId>.json` o inbox separado; nunca escribir `pc-outbox` desde Android; per-device.
3. `eventId` UNIQUE; reimportar no duplica; eventos reintentados idempotentes; `eventId` no resuelve conflictos.
4. Cola offline en Android persistente; retry; retry on recovery/open/interval; no borrar sin confirmación PC si no existe policy.
5. Matching id / matching content / matching title no se activa por defecto; nuevo por defecto; `create vs update vs merge` explícito. `PastePostsDialog` matching id no basta.
6. Review `received/accepted/rejected/conflict`; PC responde status; no auto replace. Error unknown space/collection; suggested vs required; collections id remapping.
7. Audit/history; no leak secrets; `eventId` logs sin contenido privado si no procede; no credentials.
8. Retention; `removed` no mezclar con content removal; retries vs replay; conflict created after offline.

### Relación con scheduling existente pendiente

`docs/PROGRAMACION-AUTOMATICA.md` no está implementado. Propone eventos contract v2 `scheduled`, `published`, `publishedAt`, notificaciones, scheduling random; no reutilizar `used`. `publishedAt` no existe actualmente. Si se añade, definir scheduled vs published, per post vs per destination, republication/edit/restore, conflict precedence; no confirmar `published` por haber notificación local.

## Fase mínima

Crear `post.draft` + `idea.draft` offline; PC inbox + review; id remap; no media; no scheduled; conflict report. Si se permite attachment, separate phase with media contract. Si se permite edición, separate `content.updated` + base revision; no implementar full mirror.

---

# 4. Exportar/importar datos a otra Caballocci: full + partial + receiving + sync

**Coste:** grande. **Riesgo:** alto (datos, ids, media, secrets, conflicts, backups).

**Relación:** independiente del sync móvil. No asumir que backup, CSV, mobile snapshot o clipboard resuelven esto. No implementar solo `copy/paste` sin paquete.

## Piezas existentes reutilizables

### Backup local

- `DatabasePersistence.createBackup`, `PlannerDatabase.createBackup`, `system.createBackup`, `system.openBackups`, `Backups`.
- `reason: before-migration|before-update|manual`; automático/manual; SQLite copy `COPYFILE_EXCL`; `flush`.
- Automatic backups before migration/update donde procede. No restore API actual.

### Selective clipboard

- `src/shared/clipboard-payload.ts`; marker `CABALLOCCI-CLIPBOARD`; `app='caballocci'`; version1; HTML embedded; text fallback.
- `ClipboardPostField`: `title`, `caption`, `notes`, `hashtags`.
- `PostCopyDialog`, `PastePostsDialog`, `ApplyFieldsDialog`, `BoardListView`, `BoardLanes`, `PlannerViews`.
- Copiar pubs; slides; vars; `includeId`; `id`; matching id; create/update; field selection; slides append/replace; `replaceSlides`; undo; `PastePostsDialog` all create as new; create resets media/scheduling/distribution etc.; update only selected.
- `ClipboardPayload` no incluye binarios. No cross-PC sync. `readClipboardPayload` rechaza malformed; `sanitizeItems`; UUID id checks en fallback; no inyección HTML.

### Otras import/export

- Ideas `.md/.txt`, preview, duplicates, `saveIdeasMany`; no native Idea full JSON.
- Integration CSV/NDJSON/JSON sources + CSV export; external protocols; no Caballocci exchange.
- Phone export per publication + catalog; `MobileSync`; no DB sync.
- Source secrets `safeStorage`; not portable by simple SQLite copy.

## Requisitos de diseño

### Formato versionado

- `.cballocci` o `.zip` con `manifest.json`, `schema`, `version`, `appVersion`, `createdAt`, `sourceId`, checksums, contents, schema migration; no confundir nombre no verificado. No prometer extensión actual.
- Full workspace + partial; selectable `posts`, `ideas`, `space`, `collection`, `ids`, fields/slides, include children; status; archived; scheduling; distribution; `createdAt`; `updatedAt`; `project`; `contentType`; `color`; `duration`; `mentions`; `platforms`; `stack`; concept map; sources; prefs; backups; media; secrets excluded/included explicitly.
- Partial export debe incluir **grafo de referencias** necesario o reportar referencias externas/unknown; collections `work_groups`,`work_group_posts`; nested `parentId`; `sourceIdeaId`, `combinedIdeaIds`, `postId`, `combinedPostId`, `postIds`, `media`, `stackId`, `stackPosition`, concept references; spaces; destination/target; source mapping.
- Full restore backup current + test + version check + atomic rollback + path rewrite + conflict report.

### Identity and matching

- `matching id`, `create vs update`, `merge`, `replace`, `append`, `duplicate`, `rename`, `create-only`, `overwrite`; id collision; `id remapping`; matching content/title optional; preserve ids vs regenerate; remap references; cross-instance source ids; `eventId` no confundir con entity id.
- `createdAt`/`updatedAt`, `scheduledAt`, `archivedAt`, `post`/`destination` `scheduledAt`, `published` status vs real `publishedAt` no existente; status/distribution merge; scheduledAt reschedule; `unscheduled`; `not_applicable`; `failed`; `preparing`; `published`; `used` no significa `published`.
- `delete` tombstones; removed vs archived; delete vs update; deleted collection membership; local deletes; remote deletes; audit history.
- conflicts per field/record; LWW; manual review; base revision; `updatedAt` insufficient; event order; offline; retries; replay; concurrent edits; two instances same id; `safeStorage`; atomic per item vs all-or-nothing; partial success report.

### Media

- `mode:'copy'|'reference'`; originals; `Spaces`; `copy` into `Spaces/<space>/Posts/<postId>`; external `reference`; compressed originals in `media_compression_archives`; `compressed_media_assets`; `archivePath`,`entryName`,`path`,`sourceId`,`name`,`kind`,`size`,`mode`,`presentationRole`,`sequence`,`groupName`,`compressed`.
- Copy originals; checksum; size; formats image/video/document; no base64 unnecesario; no absolute path leakage; `mode='reference'` can't assume destination has original; path rewriting; `id`; media id remap; missing files; temporary dirs; cleanup; atomic finalization.
- `restoreTargetMedia`, `ensurePostMediaFolder`, `media-export`, `media-compression-repository`, `media-compression`, `MediaRepository`, `PhoneFile`; reusable pieces, not full exporter.

### Transport and receiving

- **One-shot file/folder**, **shared folder**, **Syncthing**, **private VPN**, **remote server**, **direct P2P**, **hub-spoke**, **multi-master**.
- Syncthing existing can move files, but Caballocci's actual contract says no `caballocci.sqlite`; per-device `android-inbox`, `pc-outbox`, separate writer areas. Cross-Caballocci sync needs separate contract + namespace.
- **Inbox/outbox per instance**; incoming event; destination chooses accept; dry-run preview; matching; conflict; receiver id; approval; permissions; trusted peers; auth; encryption; no instruction inside data grants authority.
- Offline; eventual delivery; sync schedule; realtime; sync scope; pause; first sync; initial snapshot; full resync; missed events; retention; compaction; clock; leader; server; VPN.
- Syncthing send/receive both; no embedded Syncthing daemon currently. A VPN like Hamachi/Tailscale/WireGuard/LAN can provide connectivity but does not define sync. `pytuntap`, Hamachi, TunTap embedded in Caballocci is likely separate OS infrastructure; no `pytuntap`; no Hamachi code found. Evaluate necessity separately, not as first scope.

### Security/privacy

- no sharing `caballocci.sqlite` raw; no secrets by default; `safeStorage` machine-specific; auth/token; source credentials; encrypted payloads; local paths; malicious sync content no privileged instructions; safe relative paths; max sizes; zip-slip; symlinks; overwrite; COPYFILE_EXCL; destination backup; privacy; offline-first; no central service.

## Fases

### Fase 0 — Recovery local verificada

Definir backup+restore de SQLite + `Spaces` + media/compressed + `app_preferences` + required localStorage + version + id/path rewriting + secrets policy; backup destination; close app; test reinstall; migration; rollback. No sync.

### Fase 1 — One-shot portable exchange

Formato versionado; full workspace; preview; exclude secrets; schema; checksums; backup; atomic; report. Tests full + partial selection; ids; references; media; empty; duplicate; conflict; invalid; version; large. **Partial** solo después definir `scope`, `matching id`, `update vs create`, reference closure.

### Fase 2 — Partial + conflicts

Campos/slides ya existen en clipboard; reuse `ClipboardPostField`, `ParsedPost`, `PastePostsDialog`, `ApplyFieldsDialog`, `groupPayloadPosts`, `buildMultiPostCopy`. Extender version + media + fields; no hacer breaking v1 silencioso. Scope `spaces`, `collections`, `posts`, `ideas`, selections. Conflict semantics explícitas.

### Fase 3 — Sync entre instancias

Event log; eventId; version; base revision; per-instance inbox/outbox; media; tombstones; conflict resolution; retry; retention; tests offline + two instances + concurrent + delete + rename + move + reinstall + partial scope. Syncthing/VPN como transporte, no contrato propio.

---

# Decisiones pendientes

1. **Objetivo exacto:** backup restore, reinstall, one-shot export/import, partial, cloning, sync, multi-master. No confundir comentario ambiguo con implementación automática.
2. **Scope full/partial:** space/collection/post/idea/field/slide/media; children; archived; preferences; concept; source; history; backups.
3. **Matching/id:** preserve id, regenerate id, match id, match content, matching title, update/create, merge/replace/append; remap refs.
4. **Conflicts:** per field/record; created vs updated; scheduled/status; deletes; renames; local vs remote; manual/LWW/CRDT; version.
5. **Receiving:** button vs inbox; auto vs review; destination; backup; rollback; atomicity; report; trust.
6. **Media/secrets:** include copy + reference; originals + compressed; checksum; external originals; `safeStorage`; secrets opt-in; path rewriting.
7. **Transport:** file/folder; Syncthing + VPN; server; remote API; P2P; sync schedule; offline; retention.
8. **Mobile relation:** reuse protocol or separate; v1 `content.created`; scheduled/published; mobile full port.
9. **Schema:** version; migration; unknown fields; backward/forward compatibility.
10. **Validation:** typecheck + tests; two instances; reinstall; real Android; backup restore; screenshots; no release without explicit confirmation.
