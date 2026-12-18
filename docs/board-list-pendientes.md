# Pendientes opcionales de la vista Lista

Estado: checklist base cubierto en **v0.6.0**; los puntos de esta página siguen sin implementar. Revisado el 2026-12-18.

## Estado

El checklist original de la vista **Lista** está cubierto:

- los 4 puntos principales;
- las 10 mejoras originales;
- la corrección de proporción de pills;
- mejoras opcionales implementadas: ordenación avanzada, filtros avanzados, vistas guardadas, accesibilidad/teclado, estados por fila para etapa y color, thumbnails, breakdown de medios y reutilización del undo/redo global.

Esta página recoge solo lo **no implementado**. No forma parte del checklist original; evita perder ideas sin convertirlas en promesas de producto. Las verificaciones finales son `npm run typecheck`, `npm test`, `npm run build`, más una comprobación numérica de la proporción de pills; no se sustituye por revisión visual con datos reales.

## Pendientes realmente restantes

### 1. Ordenación multi-criterio

**Estado:** no implementado.

La vista usa un único `listSort`, una única dirección `listSortDirection` y `BoardListSort`. El orden secundario actual es estable por título, pero el usuario no puede definir varios criterios.

**Cómo abordarlo:**

1. Sustituir `sort + direction` por una lista ordenada `Array<{ sort: BoardListSort; direction: 'asc' | 'desc' }>`, manteniendo migración de preferencias antiguas.
2. Convertir `compareValues` en comparador encadenado: probar criterios en orden y avanzar al siguiente cuando `compareValues` devuelva `0`; aplicar `desc` por criterio; conservar desempate por título.
3. Interacción, por ejemplo, **Shift+clic** en encabezado para añadir/quitar criterio, indicadores con número `1`, `2`, `3`, etc.
4. Ampliar `listFilterKey`, vistas guardadas y snapshots persistidos.
5. Definir qué hace **Ctrl+clic** o un control *“Añadir criterio”*; no asumir que Shift+clic no está ya usado para rangos.

### 2. Actualización optimista con rollback

**Estado:** no implementado. Se añadieron `saving` + `error` por fila para **etapa** y **color**, individual y masivo, pero no se alteró `save`.

El `save` de `src/app/store.ts` obtiene `before`, espera `window.planner.posts.save(...)`, actualiza Zustand con `saved` y después ejecuta pasos posteriores (`setWorkGroupPosts`, `renumberStackMembers`, etc.); no aplica el cambio antes del `await`, ni rollback si `window.planner.posts.save` o pasos posteriores fallan. Si la persistencia posterior falla, el estado local puede contener el `saved` aunque la operación global resulte errónea.

**Cómo abordarlo:**

1. Escribir tests que distingan fallo de persistencia inicial, fallo de pasos posteriores y concurrencia.
2. Si se desea optimismo, insertar `post` / `post + change` en `state.posts` antes del `await`, conservando `before`.
3. En `catch`, restaurar `before` o eliminar una creación optimista, pero sin sobrescribir cambios concurrentes realizados por otro flujo.
4. Revertir o no revertir `undoHistory`, `redoHistory`, pilas, membresías y espacios según el contrato acordado.
5. Decidir si una acción masiva es atómica o permite éxito parcial; hoy color masivo procesa destinos secuencialmente.
6. Reutilizar `runRowsAction`, que marca `saving` / `error`, pero no sirve por sí mismo como rollback.

No hay un `optimistic update` inventado sin verificar este contrato.

### 3. Filtro de autor

**Estado:** no implementado porque `Post` no contiene un campo `author`.

Añadir un `<select>` o una condición local sobre `post.author` no bastaría. Requiere definir producto y persistencia.

**Cómo abordarlo:**

1. Añadir `author` (o `authorId` + nombre mostrado) a `Post`, `PostInput` y API.
2. Añadir migración **al final** de `electron/database/migrations.ts`, con versión creciente; no modificar migraciones publicadas. Crear backup antes si aplica.
3. Incluir edición/lectura en `Electron`, renderer, store, exportación/importación y, si procede, sincronización móvil.
4. Añadir validación IPC en `electron/ipc-validation.ts` para canales nuevos o campos nuevos.
5. Semántica de publicaciones existentes sin autor: *sin autor*, autor actual, usuario local, etc.
6. Si `author` es texto libre, normalizar búsqueda por acentos/case; si es `authorId`, preparar catálogo de autores.
7. Filtro + opción + `listFilterKey` + vistas guardadas + tests.

### 4. Fecha de publicación real (`publishedAt`)

**Estado:** no implementado.

`Post` tiene `createdAt`, `updatedAt`, `scheduledAt`, no `publishedAt`. La vista puede ordenar/filtrar `created`, `updated`, `date` (programación), `scheduledScope`, pero no una fecha real de publicación. No se debe reutilizar `scheduledAt` ni `updatedAt` haciéndola pasar por `publishedAt`.

**Cómo abordarlo:**

1. Confirmar fuente de verdad: publicación manual, confirmación móvil (`DistributionTarget`, eventos `android-inbox`, conciliación) u otra integración.
2. Si el dato no existe, añadir `publishedAt: string | null`; por destino puede hacer falta `publishedAt` por `DistributionTarget`, no solo por publicación.
3. Migración + API + persistencia + tipos + tests; publicaciones existentes quedan `null` si no hay dato fiable.
4. Registrar la transición a `published`, sin inventar fecha retrospectiva; definir republicaciones, ediciones, restauración y publicaciones multi-destino.
5. Añadir orden `published`, filtro `publishedFrom/publishedTo`, opción en UI, `listFilterKey`, vistas guardadas.
6. Si hay varios destinos con horas distintas, definir si el campo de publicación es primera/última confirmación o un conjunto por destino.

### 5. Combinación `AND` / `OR` con filtros básicos y avanzados

**Estado:** no implementado en su forma general.

Actualmente `matchMode: 'all' | 'any'` combina **solo los checks avanzados**: color, destino, etiqueta, móvil, programación, creación y modificación. Siguen siendo obligatorios con **AND** contra los filtros básicos: etapa, formato, colección, `from`, `to`, `includeArchived`, `status`, `format`, `group`, `query`, etc.

**Cómo abordarlo:**

1. Revisar nombres reales de `query` / filtros antes de prometer cobertura; `query` puede aplicarse antes de `useBoardList`, no siempre en el mismo array.
2. Convertir todas las condiciones en `Array<() => boolean>`, separando invariantes de visibilidad (p. ej. archivadas) de condiciones ordenables por usuario.
3. Definir semántica: `matchMode` global, `matchMode` solo avanzados, grupos, **AND/OR por grupo** o expresiones anidadas.
4. No permitir que `Sin fecha` / `Sin programar` se contradiga con `Programadas desde/hasta` sin avisar.
5. Texto de UI que explique qué combinación se aplica.
6. `listFilterKey`, vistas guardadas, persistencia, reset y tests con varias condiciones verdaderas/falsas.

### 6. Estados por fila para acciones adicionales

**Estado:** `runRowsAction` + `savingIds` + `rowErrors` existen, pero actualmente envuelven **etapa** + **color** (individual y masivo por color; masivo de etapa vive en `BoardBulkActions`).

No están migradas todas las acciones del menú contextual ni `BoardBulkActions`. Quedan, entre otras:

- programar / limpiar programación / `scheduleAt`;
- cambio de formato;
- duplicar;
- archivar (`onArchive`, `bulkMove`);
- eliminar;
- registrar fecha / quitar fecha;
- destacar / quitar destacado;
- añadir/quitar colección;
- mover espacio;
- enviar móvil / exportar;
- copiar / pegar / aplicar contenido;
- abrir explorer / referenciar mapa / abrir editor.

**Cómo abordarlo:**

1. Revisar qué handler devuelve `Promise<boolean>` o `Promise<unknown>`; hoy `runWithErrorReporting` suele devolver `undefined` tanto en éxito como error.
2. Reutilizar `reportAppError` + `return false` en handlers que deban notificar `rowErrors`, como `changePostCardColor`, `changeBoardPostStatus`.
3. Usar `runRowsAction(actionIds, ...)` o un equivalente en `BoardBulkActions`.
4. Decidir qué filas marcar en acciones masivas; evitar bloquear selección o perder selección antes de saber si la acción fue atómica.
5. No mostrar `Guardando…` para acciones que no persisten, como *abrir*, *copiar* o *referenciar*.
6. `aria-busy`, `aria-live`, `role="alert"`, focus restoration y `aria-disabled` por acción.
7. No duplicar aviso global + por fila si no aporta información.

### 7. Revisión visual final en Electron con datos reales

**Estado:** no completada. La lógica y el build están cubiertos por typecheck, tests y build, más una comprobación numérica de una pill renderizada; falta la revisión visual con datos reales en Electron.

**Cómo abordarlo:**

1. Ejecutar la aplicación Electron con un espacio que tenga publicaciones con/sin título, con/sin color, imagen/vídeo/documento, colecciones, destinos, etiquetas, archivadas, varias páginas y `PostMarks` / móvil.
2. **Comfortable / compact**; hover, focus-within, checkbox página, shift-click, shift rango, teclado ↑/↓ + Espacio + Enter; context `⋯` + derecho-clic; submenús; **Color**; **Etapa**; `role=grid`.
3. Ventana ancha y angosta; scroll horizontal; primera columna sticky; header sticky; pills de **Etapa**, **Colecciones**, **Destinos**; truncado + tooltip; `+N`; proporción vertical; `loading="lazy"`.
4. Filtros avanzados con combinaciones reales; `OR`, `AND`, `Sin fecha`, `Vencidas`, `Hoy`, `7 días`, `Mes`, created/updated, matchMode.
5. Vistas guardadas por espacio/colección; aplicar/borrar/reescribir nombre; persistencia tras reinicio.
6. Estados `saving` / `error` forzando un fallo; per-row + global; restauración de foco; Escape; click-out; submenús.
7. Screen reader / NVDA / VoiceOver si procede; `aria-rowcount`, `aria-rowindex`, `aria-sort`, `aria-selected`, `aria-live`.
8. Táctil `@media (hover: none)`; contraste; reduced motion si se añade; responsive real.

## Aclaraciones de implementación, no pendientes

- **`archiveEntryCount`:** no se reutiliza porque incluye colecciones archivadas; la lista muestra `archivedPosts.length`, justo las publicaciones que el toggle revela.
- **Color:** se reutiliza el submenú contextual, `postColors`, `postAccentColor`, `isDefaultPostColor`, `DEFAULT_POST_COLOR`, no `BoardCardColorPicker`; es una alternativa válida del checklist.
- **`Sin fecha`:** implementado como `scheduledScope=none`; no hace falta otra opción. `Sin fecha / sin programar`.
- **`Sin programar`:** incluido como alias en la etiqueta de `Sin fecha`; no hay valor `unscheduled` separado.
- **Thumbnail:** contador + breakdown + thumbnail, porque eran alternativas permitidas; no hace falta elegir solo una.
- **Título:** tooltip implementado; no hace falta permitir dos líneas.
- **Undo / redo:** ya existía global; no se duplica. Confirmar que `undoSavedChange` / `redoSavedChange` restaura color + etapa con historial intacto.
- **Búsqueda:** `postMatchesQuery` incluye título, caption, notas, proyecto, hashtags y mentions. Una búsqueda más amplia requeriría alcance aparte, no una promesa de esta vista.
- **Media `thumbnail`:** se renderiza `window.planner.media.imageUrl(asset.id)`; vídeo y documento siguen mostrando icono/count si no hay imagen.
