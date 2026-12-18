# Propuestas futuras: móvil, intercambio y sincronización

**Estado:** documento de propuestas vigente para **v0.6.0**, revisado el 2026-12-18. Ninguna de estas propuestas se ha añadido al código: no hay contratos runtime, migraciones, endpoints, eventos, VPN ni apps nuevas por ellas.

**Base actual:** `docs/MOBILE-SYNC.md`, `docs/PROGRAMACION-AUTOMATICA.md`, `docs/GUIA-VISUAL.md`, `docs/IMPLEMENTACION-VISUAL.md`, `docs/board-list-pendientes.md`.

## Resumen de propuestas

| Propuesta | Estado | Coste | Riesgo | Punto de partida |
| --- | --- | --- | --- | --- |
| Revisión visual completa | Pendiente; la matriz vive en la guía visual | Medio | Bajo si se limita a capturas y correcciones CSS; alto si deriva en un rediseño | [GUIA-VISUAL.md](GUIA-VISUAL.md), sección 8; [board-list-pendientes.md](board-list-pendientes.md) |
| Porteo móvil Android completo | Pendiente de decisión; opciones A–D en la sección 2 | Grande | Alto | [MOBILE-SYNC.md](MOBILE-SYNC.md); sección 2 |
| Crear publicaciones e ideas desde Android y ofrecerlas al PC | Pendiente; primera fase del porteo móvil | Medio | Medio | [PROGRAMACION-AUTOMATICA.md](PROGRAMACION-AUTOMATICA.md); sección 3 |
| Exportar e importar datos entre instancias de caballocci | Pendiente de decisión; incluye intercambio puntual, parcial y sincronización | Grande | Alto | Sección 4 |

---

## 1. Revisión visual completa

**Coste:** medio. **Riesgo:** bajo si se limita a capturas y correcciones CSS; alto si «revisar» implica rediseñar.

**Prerrequisito:** [GUIA-VISUAL.md](GUIA-VISUAL.md) y el checklist de [board-list-pendientes.md](board-list-pendientes.md).

**Objetivo:** recorrer todas las vistas con datos reales, corregir estilos rotos sin rediseñar y completar la verificación visual y de accesibilidad.

**Matriz y checklist:** en [GUIA-VISUAL.md](GUIA-VISUAL.md), sección 8.

**Salida esperada:** inventario con captura, síntoma, causa CSS o de renderer, selector, pasos, viewport y antes/después. No silenciar pruebas ni salir del alcance con un rediseño.

---

## 2. Porteo móvil Android completo

**Coste:** grande. **Riesgo:** alto.

No consiste en añadir Capacitor al renderer actual. El renderer usa `window.planner`; portarlo exige implementar o sustituir las APIs de Electron, la persistencia, los medios, la sincronización, el shell, el updater y el layout.

### Opciones

#### A. App complementaria ampliada (menor; recomendable primero)

El PC sigue siendo la fuente de verdad. Android recibe snapshots, sincroniza por Syncthing y usa eventos versionados. No lleva una base SQLite local completa. La sección 3 describe la versión mínima. Si solo se necesita crear contenido, verlo y confirmar su uso, no hace falta un porteo completo.

#### B. Controlador remoto del móvil

Android controla una instancia de caballocci en el PC accesible por red. Requiere autenticación, emparejamiento, transporte seguro, política offline, latencia, negociación de versiones y permisos. No sirve como app autónoma ni resuelve la sincronización copiando SQLite. No embeber una VPN por defecto.

#### C. App móvil autónoma con sincronización

SQLite nativo y enfoque local-first; esquema y migraciones; backups; identificadores; resolución de conflictos; medios; preferencias; colecciones; programación; event sourcing; offline; segundo plano; servidor de sincronización o carpeta compartida; UI responsive; releases. Puede reutilizar componentes puros del renderer y tipos o lógica de `src/shared`, pero debe implementar `window.planner` y excluir las APIs exclusivas de Electron. Exige pruebas en Android real y un esfuerzo considerable.

#### D. Envoltorio Capacitor completo

Solo es viable después de hacer responsive el renderer y añadir un adaptador de API. No basta con empaquetar el renderer actual en un APK: el renderer exige `minWidth`, shell de escritorio, IPC de Electron, SQLite, sistema de archivos, updater, bandeja, portapapeles, shell, programación y transformers locales.

### Requisitos técnicos de un porteo completo

- **Datos:** `Post`, `Idea`, `WorkGroup`, `MediaAsset`, `DistributionTarget`, espacios y proyectos, `sourceIdeaId`, pilas, `scheduledAt`, fecha programada por destino, `createdAt`/`updatedAt`, estado, combinaciones, `post-date-marks`, `post-interest`, mapa conceptual, fuentes, preferencias, backups e historial de deshacer. Hay que decidir si el historial se sincroniza (normalmente no).
- **Sincronización:** UUID, `eventId`, vectores de versión o revisión base, tombstones, borrado frente a actualización, fusión por campos, UI de conflictos, CRDT o last-writer-wins, revisión manual, offline, reintentos, reproducción de eventos, duplicados, orden, reloj, `createdAt`/`updatedAt`, no pisar cambios concurrentes y eventos atómicos.
- **Medios:** copia o referencia, original y miniatura, checksum, diapositivas ordenadas, representante/portada/cierre, imágenes, vídeos y documentos, tamaño, MIME, SAF, permisos, carpetas por espacio y publicación, referencias externas, `compressed_media_assets`, `media_compression_archives`, `archivePath`, `entryName`, `sourceId`, reescritura de rutas y transferencia atómica.
- **Rendimiento:** miniaturas perezosas, no cargar todos los medios ni codificar en base64 archivos de 32 MB sin necesidad, caché acotada, streaming, no ejecutar transformers ni embeddings en el teléfono, evitar SQLite + Electron innecesario, cuidar el tamaño del APK, el arranque, RAM/CPU/batería, el arranque en frío y la frecuencia de sincronización.
- **Nativo:** permisos persistentes, acceso a carpetas, medios, notificaciones, teclado y safe areas, reglas de backup de Android, sustituto de `safeStorage`, secretos y recuperación tras fallos.
- **Producto:** roles, solo lectura o edición, publicar frente a programar, no publicar automáticamente en redes externas, revisión, espacios, colección por defecto, programadas, estados, archivo, borrado, formato, distribución y responsive.

### Fases

1. Validar la demanda y el alcance con usuarios; empezar por una app ligera.
2. Definir el contrato v2; pruebas de ida y vuelta, idempotencia, conflictos, offline y migración de esquema.
3. Implementar el modelo puro común, almacenamiento, adaptador de API, sincronización y medios.
4. Portar las vistas por lotes; regresión visual móvil y accesibilidad.
5. Publicar Android por separado; probar en dispositivo físico; updater, documentación y ninguna release sin confirmación.

---

## 3. Android: crear publicaciones e ideas y ofrecerlas al PC

**Coste:** medio. **Riesgo:** medio.

**Relación:** primera versión de la sección 2. No confundir `used` con `published` ni `removed` con borrar una publicación del PC. No usar `used` para implementar programación.

### Objetivo

Desde Android, sin editar directamente la base de datos del PC, crear una **publicación en borrador** o una **idea**; guardarla offline; enviarla al PC cuando se pueda; y que el PC la reciba, la revise y la incorpore. No es un espejo ni publicación automática externa. El PC sigue siendo la fuente de verdad.

### Contrato propuesto (no vigente)

Separado de `caballocci.mobile-sync.usage` v1; por ejemplo, `caballocci.mobile-sync.content` v1/v2. Eventos `content.created`, `kind: 'post' | 'idea'`, `eventId`, `createdAt`, `deviceId`, `payload`. No reutilizar `MobileUsageEvent` ni los eventos `used`/`removed`.

#### Payload mínimo de publicación

- `title`, `caption`, `notes?`, `hashtags[]`, `contentType`, `project?`, `collectionIds[]?`, `scheduledAt?`, `source`. Un `id` local no implica un `id` del PC.
- `contentType` debe ser válido; `scheduledAt` solo si se define programación; no inventar `distribution`. `status: 'draft'`, nunca `published`; `media: []` en v1.
- Si `kind: 'idea'`, separar el payload `IdeaInput` (`title`, `body`, `tags`, `space`, `priority`, `dueDate`, `media`, `sourceName`, `status`) y no forzar campos de `Post`.
- En el código actual el espacio se llama `project` en `Post` y `space` en `Idea`; no mezclarlos.

#### Recepción en el PC

1. Leer solo archivos `.json` completos; ignorar temporales; validar esquema y versión, límites, UTF-8, UUID, directorio por `deviceId` y rutas relativas.
2. Usar `android-inbox/<deviceId>/<eventId>.json` o un inbox separado. Android nunca escribe en `pc-outbox`.
3. `eventId` único: reimportar no duplica y los reintentos son idempotentes. `eventId` no resuelve conflictos.
4. Cola offline persistente en Android; reintentos al recuperar conexión, al abrir la app y por intervalo; no borrar sin confirmación del PC salvo política explícita.
5. El emparejamiento por id, contenido o título no se activa por defecto: crear uno nuevo es lo predeterminado. `create`, `update` y `merge` deben ser explícitos; el emparejamiento por id de `PastePostsDialog` no basta.
6. Revisión en el PC con estados `received`/`accepted`/`rejected`/`conflict`; el PC responde el estado y nunca reemplaza automáticamente. Hay que definir errores por espacio o colección desconocidos, sugerencias frente a requisitos y reasignación de ids de colección.
7. Auditoría e historial; sin filtrar secretos; los logs de `eventId` no deben incluir contenido privado innecesario; sin credenciales.
8. Retención; no mezclar `removed` con borrado de contenido; distinguir reintentos de reproducción de eventos y conflictos creados tras estar offline.

#### Relación con la programación automática pendiente

[PROGRAMACION-AUTOMATICA.md](PROGRAMACION-AUTOMATICA.md) no está implementado. Propone un contrato v2 con eventos `scheduled` y `published`, `publishedAt`, notificaciones y reparto aleatorio; no reutiliza `used`. `publishedAt` no existe hoy. Si se añade, hay que definir programada frente a publicada, por publicación o por destino, republicación, edición y restauración, y precedencia de conflictos; una notificación local no confirma `published`.

### Fase mínima

Crear `post.draft` e `idea.draft` offline; inbox en el PC y revisión; reasignación de ids; sin medios y sin programación; informe de conflictos. Si se permiten adjuntos, fase aparte con contrato de medios. Si se permite editar, evento separado `content.updated` con revisión base; no implementar un espejo completo.

---

## 4. Exportar e importar datos entre instancias de caballocci

**Coste:** grande. **Riesgo:** alto (datos, ids, medios, secretos, conflictos y backups).

**Relación:** independiente de la sincronización móvil. No asumir que un backup, CSV, snapshot móvil o el portapapeles resuelven esto. No implementar solo copiar y pegar sin un paquete.

### Piezas existentes reutilizables

#### Backup local

- `DatabasePersistence.createBackup`, `PlannerDatabase.createBackup`, `system.createBackup`, `system.openBackups`, `Backups`.
- Motivos `before-migration`, `before-update` y `manual`; automático o manual; copia SQLite con `COPYFILE_EXCL`; `flush`.
- Backups automáticos antes de migraciones o actualizaciones cuando corresponde. No hay una API de restauración actualmente.

#### Portapapeles selectivo

- `src/shared/clipboard-payload.ts`; marca `CABALLOCCI-CLIPBOARD`; `app: 'caballocci'`; versión 1; HTML incrustado; texto como respaldo.
- `ClipboardPostField`: `title`, `caption`, `notes`, `hashtags`.
- `PostCopyDialog`, `PastePostsDialog`, `ApplyFieldsDialog`, `BoardListView`, `BoardLanes`, `PlannerViews`.
- Copiar publicaciones, diapositivas, variables, `includeId`, `id`, emparejamiento por id, crear o actualizar, selección de campos, añadir o reemplazar diapositivas, `replaceSlides` y deshacer. `PastePostsDialog` crea todo como nuevo; la creación reinicia medios, programación y distribución; la actualización solo toca los campos seleccionados.
- `ClipboardPayload` no incluye binarios. No es sincronización entre PC. `readClipboardPayload` rechaza payloads malformados; `sanitizeItems`; comprobación de UUID en el respaldo; sin inyección de HTML.

#### Otras importaciones y exportaciones

- Ideas `.md`/`.txt`, vista previa, duplicados y `saveIdeasMany`; no existe un JSON nativo completo de ideas.
- Fuentes de integración CSV/NDJSON/JSON y exportación CSV; protocolos externos; no son intercambio entre instancias de caballocci.
- Exportación por publicación y catálogo para el teléfono (`MobileSync`); no es sincronización de la base de datos.
- Secretos de fuentes con `safeStorage`; no son portables copiando SQLite sin más.

### Requisitos de diseño

#### Formato versionado

- Archivo `.cballocci` o `.zip` con `manifest.json`, `schema`, `version`, `appVersion`, `createdAt`, `sourceId`, checksums, contenido y migración de esquema. No confundir nombre con formato verificado ni prometer una extensión actual.
- Espacio completo o parcial; seleccionar `posts`, `ideas`, espacio, colección, `ids`, campos y diapositivas, hijos incluidos, estado, archivadas, programación, distribución, `createdAt`, `updatedAt`, `project`, `contentType`, `color`, `duration`, `mentions`, `platforms`, pila, mapa conceptual, fuentes, preferencias y backups; medios; secretos excluidos o incluidos explícitamente.
- Una exportación parcial debe incluir el **grafo de referencias** necesario o informar de referencias externas o desconocidas: colecciones (`work_groups`, `work_group_posts`), anidamiento (`parentId`), `sourceIdeaId`, `combinedIdeaIds`, `postId`, `combinedPostId`, `postIds`, medios, `stackId`, `stackPosition`, referencias del mapa conceptual, espacios, destinos y mapeo de fuentes.
- Restauración completa: backup actual, prueba, comprobación de versión, reversión atómica, reescritura de rutas e informe de conflictos.

#### Identidad y emparejamiento

- `matching id`, `create` frente a `update`, `merge`, `replace`, `append`, `duplicate`, `rename`, `create-only` y `overwrite`; colisiones de ids; reasignación de ids; emparejamiento opcional por contenido o título; conservar o regenerar ids; remapear referencias; ids de origen entre instancias; no confundir `eventId` con el id de una entidad.
- `createdAt`/`updatedAt`, `scheduledAt`, `archivedAt`, `scheduledAt` por publicación y por destino, estado `published` frente a `publishedAt` real (inexistente); fusión de estado y distribución; reprogramación de `scheduledAt`; `unscheduled`, `not_applicable`, `failed`, `preparing` y `published`; `used` no significa `published`.
- Tombstones para borrados; `removed` frente a `archived`; borrado frente a actualización; membresías de colección borradas; borrados locales y remotos; historial de auditoría.
- Conflictos por campo o registro; LWW, revisión manual y revisión base; `updatedAt` insuficiente; orden de eventos, offline, reintentos, reproducción, ediciones concurrentes, dos instancias con el mismo id, `safeStorage`, atomicidad por elemento o global e informe de éxito parcial.

#### Medios

- `mode: 'copy' | 'reference'`; originales; `Spaces`; copia en `Spaces/<space>/Posts/<postId>`; `reference` externa; originales comprimidos en `media_compression_archives`; `compressed_media_assets`; campos `archivePath`, `entryName`, `path`, `sourceId`, `name`, `kind`, `size`, `mode`, `presentationRole`, `sequence`, `groupName` y `compressed`.
- Copiar originales, checksum, tamaño, formatos imagen/vídeo/documento, sin base64 innecesario y sin filtrar rutas absolutas; `mode: 'reference'` no garantiza que el destino tenga el original; reescritura de rutas, gestión de ids, remapeo de ids de medios, archivos ausentes, directorios temporales, limpieza y finalización atómica.
- Piezas reutilizables: `restoreTargetMedia`, `ensurePostMediaFolder`, `media-export`, `media-compression-repository`, `media-compression`, `MediaRepository` y `PhoneFile`; no constituyen un exportador completo.

#### Transporte y recepción

- **Archivo o carpeta puntual**, **carpeta compartida**, **Syncthing**, **VPN privada**, **servidor remoto**, **P2P directo**, **hub-spoke** y **multi-master**.
- Syncthing puede mover archivos, pero el contrato actual de caballocci prohíbe compartir `caballocci.sqlite`; usa `android-inbox` y `pc-outbox` por dispositivo, con áreas de escritura separadas. La sincronización entre instancias necesita su propio contrato y espacio de nombres.
- **Inbox y outbox por instancia**; evento entrante; el destino decide aceptar; vista previa en seco; emparejamiento; conflictos; id del receptor; aprobación; permisos; pares de confianza; autenticación; cifrado; ninguna instrucción dentro de los datos concede autoridad.
- Offline; entrega eventual; programación de sincronización; tiempo real; alcance; pausa; primera sincronización; snapshot inicial; resincronización completa; eventos perdidos; retención; compactación; reloj; líder; servidor y VPN.
- Syncthing en modo Enviar y recibir; no hay un daemon Syncthing embebido. Una VPN como Hamachi, Tailscale, WireGuard o LAN puede aportar conectividad, pero no define la sincronización. `pytuntap`, Hamachi o TunTap embebidos en caballocci serían infraestructura de sistema operativo aparte; no hay `pytuntap` ni código de Hamachi en el repositorio. Evaluar su necesidad por separado, no como primer alcance.

#### Seguridad y privacidad

- No compartir `caballocci.sqlite` en bruto; no incluir secretos por defecto; `safeStorage` es específico de cada máquina; autenticación y tokens; credenciales de fuentes; payloads cifrados; rutas locales; que el contenido sincronizado malicioso no incluya instrucciones privilegiadas; rutas relativas seguras; tamaños máximos; zip-slip; enlaces simbólicos; sobrescritura; `COPYFILE_EXCL`; backup en destino; privacidad; offline-first y ausencia de servicio central.

### Fases

#### Fase 0 — Recuperación local verificada

Definir backup y restauración de SQLite, `Spaces`, medios y archivos comprimidos, `app_preferences`, `localStorage` necesario, versión, reescritura de ids y rutas y política de secretos; destino del backup; cierre de la app; prueba de reinstalación, migración y reversión. Sin sincronización.

#### Fase 1 — Intercambio puntual portable

Formato versionado; espacio completo; vista previa; exclusión de secretos; esquema; checksums; backup; operación atómica; informe. Pruebas de exportación completa y parcial, selección, ids, referencias, medios, vacío, duplicados, conflictos, entradas inválidas, versión y archivos grandes. La exportación **parcial** solo se aborda después de definir `scope`, `matching id`, `update` frente a `create` y cierre de referencias.

#### Fase 2 — Parcial y conflictos

Los campos y diapositivas ya existen en el portapapeles; reutilizar `ClipboardPostField`, `ParsedPost`, `PastePostsDialog`, `ApplyFieldsDialog`, `groupPayloadPosts` y `buildMultiPostCopy`. Extender versión, medios y campos; no romper la v1 en silencio. Alcance `spaces`, `collections`, `posts`, `ideas` y selecciones. Semántica de conflictos explícita.

#### Fase 3 — Sincronización entre instancias

Registro de eventos; `eventId`; versión; revisión base; inbox y outbox por instancia; medios; tombstones; resolución de conflictos; reintentos; retención; pruebas offline, con dos instancias, cambios concurrentes, borrado, renombrado, movimiento, reinstalación y alcance parcial. Syncthing o una VPN son transporte, no el contrato.

---

## Decisiones pendientes

1. **Objetivo exacto:** backup y restauración, reinstalación, exportación e importación puntual, parcial, clonación, sincronización o multi-master. No convertir una idea genérica en una implementación automática.
2. **Alcance completo o parcial:** espacio, colección, publicación, idea, campo, diapositiva, medios, hijos, archivadas, preferencias, mapa conceptual, fuentes, historial y backups.
3. **Emparejamiento e ids:** conservar id, regenerar id, emparejar por id, por contenido o por título, actualizar o crear, fusionar, reemplazar, añadir y remapear referencias.
4. **Conflictos:** por campo o registro; creado frente a actualizado; programación y estado; borrados; renombrados; local frente a remoto; manual, LWW o CRDT; versión.
5. **Recepción:** botón o inbox; automático o con revisión; destino; backup; reversión; atomicidad; informe; confianza.
6. **Medios y secretos:** incluir copia y referencia; originales y comprimidos; checksum; originales externos; `safeStorage`; secretos opcionales; reescritura de rutas.
7. **Transporte:** archivo o carpeta; Syncthing y VPN; servidor; API remota; P2P; programación; offline; retención.
8. **Relación con móvil:** reutilizar protocolo o separarlo; evento `content.created` v1; programadas y publicadas; porteo móvil completo.
9. **Esquema:** versión; migración; campos desconocidos; compatibilidad hacia atrás y hacia delante.
10. **Validación:** typecheck y pruebas; dos instancias; reinstalación; Android real; restauración de backup; capturas; ninguna release sin confirmación explícita.
