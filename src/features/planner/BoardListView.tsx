import { useEffect, useRef, useState, type CSSProperties, type Dispatch, type KeyboardEvent, type SetStateAction } from 'react'
import { Archive, ArrowDown, ArrowUp, ArrowUpDown, CalendarClock, ChevronsRight, ClipboardCopy, Copy, FolderOpen, Image as ImageIcon, MoreHorizontal, Network, Rows3, Rows4, Trash2 } from 'lucide-react'
import { format, formatDistanceToNow, isPast, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { contentLabels, getPlatformMeta, stages, statusMeta } from '../../shared/constants'
import { DEFAULT_POST_COLOR, isDefaultPostColor, postAccentColor, postColors } from '../../shared/postColors'
import type { ContentType, Post, PostStatus, WorkGroup } from '../../shared/types'
import { interestLevelLabels, interestLevelNames, type PostInterestLevel } from '../../shared/post-marks'
import { withClipboardPayload } from '../../shared/clipboard-payload'
import { AreaSelectionSurface } from './AreaSelectionSurface'
import { MobileCardStatus, PostMarks, type MobilePublicationState } from './BoardCardDecorations'
import { reportAppError, runWithErrorReporting } from '../../app/errors'
import { usePlanner } from '../../app/store'
import { BoardContextMenu, BoardContextSelectionActions, BoardContextSeparator, BoardContextSubmenu } from './BoardContextMenu'
import { PostCopyDialog } from './PostCopyDialog'
import { stackContentIcon } from './BoardStacks'

export type BoardListSort = 'title' | 'status' | 'format' | 'collection' | 'date' | 'destination' | 'created' | 'updated' | 'color' | 'media' | 'destinations'
type BoardListSortDirection = 'asc' | 'desc'
type BoardListDensity = 'compact' | 'comfortable'

type BoardListViewProps = {
  listPosts: Post[]
  visibleListPosts: Post[]
  workGroups: WorkGroup[]
  selected: Set<string>
  toggle(id: string, range?: boolean, order?: string[]): void
  select(id: string | null): void
  onPickPost?(id: string): boolean
  pickedPostIds?: Set<string>
  query: string
  listSort: BoardListSort
  listSortDirection: BoardListSortDirection
  setListSort: Dispatch<SetStateAction<BoardListSort>>
  setListSortDirection: Dispatch<SetStateAction<BoardListSortDirection>>
  listPage: number
  setListPage: Dispatch<SetStateAction<number>>
  listPageCount: number
  listPageSize: number
  setListPageSize: Dispatch<SetStateAction<number>>
  setSelected(ids: string[]): void
  onDuplicate(post: Post): Promise<Post | undefined>
  onDelete(post: Post): void
  onEditSelection(): void
  scheduleAt: string
  scheduleWarning: string
  onArchive(ids: string[]): void
  onScheduleAtChange(value: string): void
  onSchedule(ids: string[]): void
  onClearSchedule(ids: string[]): void
  onFormat(ids: string[], contentType: ContentType): void
  onColor(post: Post, color: string): void | Promise<unknown>
  onStatus(post: Post, status: PostStatus): void | Promise<unknown>
  mobilePublicationState: MobilePublicationState | null
  includeArchived: boolean
  archivedCount: number
  statusFilter: string
}

const readDensity = (): BoardListDensity => {
  try { return localStorage.getItem('caballocci.board-list-density') === 'compact' ? 'compact' : 'comfortable' } catch { return 'comfortable' }
}

export function BoardListView({
  listPosts,
  visibleListPosts,
  workGroups,
  selected,
  toggle,
  select,
  onPickPost,
  pickedPostIds = new Set<string>(),
  query,
  listSort,
  listSortDirection,
  setListSort,
  setListSortDirection,
  listPage,
  setListPage,
  listPageCount,
  listPageSize,
  setListPageSize,
  setSelected,
  onDuplicate,
  onDelete,
  onEditSelection,
  scheduleAt,
  scheduleWarning,
  onArchive,
  onScheduleAtChange,
  onSchedule,
  onClearSchedule,
  onFormat,
  onColor,
  onStatus,
  mobilePublicationState,
  includeArchived,
  archivedCount,
  statusFilter,
}: BoardListViewProps) {
  const [context, setContext] = useState<{ post: Post; x: number; y: number } | null>(null)
  const [showColors, setShowColors] = useState(false)
  const [showStatuses, setShowStatuses] = useState(false)
  const [showInterest, setShowInterest] = useState(false)
  const [copyPosts, setCopyPosts] = useState<Post[]>([])
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set())
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})
  const [density, setDensity] = useState<BoardListDensity>(readDensity)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const dateMarks = usePlanner(state => state.postDateMarks)
  const interestLevels = usePlanner(state => state.postInterestLevels)

  const restoreContextFocus = () => {
    const target = returnFocusRef.current
    returnFocusRef.current = null
    if (target?.isConnected) target.focus()
  }

  const closeContext = () => {
    setContext(null)
    setShowColors(false)
    setShowStatuses(false)
    setShowInterest(false)
    restoreContextFocus()
  }

  const openContext = (post: Post, x: number, y: number, trigger?: HTMLElement) => {
    setShowColors(false)
    setShowStatuses(false)
    setShowInterest(false)
    returnFocusRef.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    setContext({ post, x, y })
  }

  useEffect(() => {
    if (!context) return
    const dismiss = () => setContext(null)
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setContext(null)
      setShowColors(false)
      setShowStatuses(false)
      setShowInterest(false)
      restoreContextFocus()
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', onKeyDown) }
  }, [context])

  // Si los filtros reducen los resultados, la página actual puede quedar fuera
  // de rango: volvemos a la última página válida en lugar de mostrar la tabla vacía.
  useEffect(() => {
    if (listPage > listPageCount - 1) setListPage(Math.max(0, listPageCount - 1))
  }, [listPage, listPageCount, setListPage])

  const changePageSize = (size: number) => { setListPageSize(size); setListPage(0) }

  const changeSort = (sort: BoardListSort) => {
    setListSort(sort)
    setListSortDirection(current => listSort === sort && current === 'asc' ? 'desc' : 'asc')
    setListPage(0)
  }

  const changeDensity = () => setDensity(current => {
    const next = current === 'compact' ? 'comfortable' : 'compact'
    try { localStorage.setItem('caballocci.board-list-density', next) } catch { /* La preferencia es opcional. */ }
    return next
  })

  const runRowsAction = async (ids: string[], action: () => void | Promise<unknown>) => {
    const targets = ids.filter(Boolean)
    if (!targets.length) return
    setSavingIds(current => new Set([...current, ...targets]))
    setRowErrors(current => {
      const next = { ...current }
      targets.forEach(id => { delete next[id] })
      return next
    })
    let failed = false
    try {
      const result = await action()
      failed = result === false
    } catch (error) {
      failed = true
      // Los handlers de aplicación también registran errores globalmente; este
      // aviso conserva el contexto concreto junto a las filas afectadas.
      reportAppError(error, 'No se pudo guardar el cambio de la publicación')
    }
    if (failed) {
      setRowErrors(current => ({ ...current, ...Object.fromEntries(targets.map(id => [id, 'No se pudo guardar; revisa el aviso general.'])) }))
    }
    setSavingIds(current => {
      const next = new Set(current)
      targets.forEach(id => next.delete(id))
      return next
    })
  }

  const ariaSort = (sort: BoardListSort): 'ascending' | 'descending' | 'none' =>
    listSort === sort ? (listSortDirection === 'asc' ? 'ascending' : 'descending') : 'none'

  const sortMark = (sort: BoardListSort) => listSort !== sort
    ? <ArrowUpDown size={11} aria-hidden="true" />
    : listSortDirection === 'asc'
      ? <ArrowUp size={11} aria-hidden="true" />
      : <ArrowDown size={11} aria-hidden="true" />

  const totalListPosts = listPosts.length
  const safeListPage = Math.max(0, Math.min(listPage, listPageCount - 1))
  const rangeStart = totalListPosts ? safeListPage * listPageSize + 1 : 0
  const rangeEnd = Math.min(totalListPosts, (safeListPage + 1) * listPageSize)

  const pageIds = visibleListPosts.map(post => post.id)
  const allPageSelected = pageIds.length > 0 && pageIds.every(id => selected.has(id))
  const somePageSelected = pageIds.some(id => selected.has(id))
  const togglePage = () => {
    const next = new Set(selected)
    pageIds.forEach(id => allPageSelected ? next.delete(id) : next.add(id))
    setSelected([...next])
  }
  const allListSelected = totalListPosts > 0 && listPosts.every(post => selected.has(post.id))
  const selectAllListPosts = () => setSelected(Array.from(new Set([...selected, ...listPosts.map(post => post.id)])))

  const focusRow = (row: HTMLTableRowElement, delta: number) => {
    const rows = Array.from(row.parentElement?.querySelectorAll<HTMLTableRowElement>('tr[data-area-select-id]') ?? [])
    rows[rows.indexOf(row) + delta]?.focus()
  }

  const onRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, post: Post) => {
    // Solo actúa cuando el foco está en la fila: botones, checkbox y select
    // conservan su comportamiento nativo.
    if (event.target !== event.currentTarget) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      focusRow(event.currentTarget, event.key === 'ArrowDown' ? 1 : -1)
      return
    }
    if (event.key === ' ') {
      event.preventDefault()
      toggle(post.id, event.shiftKey, listPosts.map(item => item.id))
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!onPickPost?.(post.id)) select(post.id)
    }
  }

  const stageOptions = (post: Post) => (Object.keys(statusMeta) as PostStatus[]).filter(status =>
    status !== 'scheduled' || Boolean(post.scheduledAt) || post.status === 'scheduled',
  )

  const archivedHint = archivedCount > 0 && !includeArchived && statusFilter !== 'archived'

  return <AreaSelectionSurface className={`board-list-view density-${density}${selected.size ? ' has-selection' : ''}`} selected={selected} setSelected={setSelected} startOnItems>
    {!listPosts.length ? <div className="planner-empty-inline" role="status">
      <strong>{query.trim() ? 'No hay publicaciones que coincidan' : archivedHint ? 'No hay publicaciones activas' : 'No hay publicaciones para estos filtros'}</strong>
      <span>{query.trim() ? 'Ajusta la búsqueda o los filtros para ver resultados.' : archivedHint ? `Hay ${archivedCount} archivadas; actívalas en el filtro para verlas.` : 'Ajusta la búsqueda o los filtros para ver resultados.'}</span>
    </div> : <>
      <span className="board-list-sr-only" aria-live="polite" aria-atomic="true">{totalListPosts} resultados · página {safeListPage + 1} de {listPageCount} · {selected.size} seleccionadas</span>
      <div className="board-list-scroll"><table role="grid" aria-label="Publicaciones en lista" aria-rowcount={totalListPosts + 1} aria-multiselectable="true"><thead><tr role="row">
        <th role="columnheader" className="board-list-title-head" aria-sort={ariaSort('title')}>
          <span className="board-list-page-select">
            <input
              type="checkbox"
              checked={allPageSelected}
              ref={input => { if (input) input.indeterminate = !allPageSelected && somePageSelected }}
              onChange={togglePage}
              aria-label="Seleccionar las publicaciones de esta página"
            />
            <button type="button" onClick={() => changeSort('title')}>Título {sortMark('title')}</button>
          </span>
        </th>
        <th role="columnheader" aria-sort={ariaSort('status')}><button type="button" onClick={() => changeSort('status')}>Etapa {sortMark('status')}</button></th>
        <th role="columnheader" aria-sort={ariaSort('format')}><button type="button" onClick={() => changeSort('format')}>Formato {sortMark('format')}</button></th>
        <th role="columnheader" aria-sort={ariaSort('collection')}><button type="button" onClick={() => changeSort('collection')}>Colección {sortMark('collection')}</button></th>
        <th role="columnheader" aria-sort={ariaSort('date')}><button type="button" onClick={() => changeSort('date')}>Fecha {sortMark('date')}</button></th>
        <th role="columnheader" aria-sort={ariaSort('destination')}><button type="button" onClick={() => changeSort('destination')}>Destinos {sortMark('destination')}</button></th>
      </tr></thead><tbody>{visibleListPosts.map((post, postIndex) => {
        const memberships = workGroups.filter(group => group.postIds.includes(post.id))
        const targets = post.distribution?.length
          ? post.distribution.map(target => target.name)
          : post.platforms.map(platform => getPlatformMeta(platform).label)
        const images = post.media.filter(asset => asset.kind === 'image')
        const videos = post.media.filter(asset => asset.kind === 'video')
        const documents = post.media.filter(asset => asset.kind === 'document')
        const thumbnail = images.find(asset => asset.presentationRole === 'representative' || asset.presentationRole === 'cover') ?? images[0]
        const mediaBreakdown = [
          images.length ? `${images.length} imagen${images.length === 1 ? '' : 'es'}` : '',
          videos.length ? `${videos.length} vídeo${videos.length === 1 ? '' : 's'}` : '',
          documents.length ? `${documents.length} documento${documents.length === 1 ? '' : 's'}` : '',
        ].filter(Boolean).join(' · ')
        const scheduled = post.scheduledAt ? parseISO(post.scheduledAt) : null
        const overdue = Boolean(scheduled && isPast(scheduled) && post.status !== 'published' && post.status !== 'archived')
        const customColor = !isDefaultPostColor(post.color)
        const rowClass = [
          selected.has(post.id) ? 'selected' : '',
          pickedPostIds.has(post.id) ? 'session-picked' : '',
          post.status === 'archived' ? 'is-archived' : '',
          customColor ? 'has-custom-color' : '',
          savingIds.has(post.id) ? 'is-saving' : '',
          rowErrors[post.id] ? 'has-row-error' : '',
        ].filter(Boolean).join(' ')
        return <tr
          data-area-select-id={post.id}
          key={post.id}
          role="row"
          aria-rowindex={safeListPage * listPageSize + postIndex + 2}
          tabIndex={0}
          aria-selected={selected.has(post.id)}
          aria-busy={savingIds.has(post.id)}
          aria-label={`Publicación: ${post.title || 'sin título'}`}
          className={rowClass}
          style={customColor ? { '--post-color': postAccentColor(post.color) } as CSSProperties : undefined}
          onClick={event => {
            if (!event.shiftKey) return
            if ((event.target as HTMLElement).closest('button,input,select,textarea,a,[contenteditable="true"],.board-list-stage')) return
            event.preventDefault()
            event.stopPropagation()
            toggle(post.id, true, listPosts.map(item => item.id))
          }}
          onKeyDown={event => onRowKeyDown(event, post)}
          onContextMenu={event => { event.preventDefault(); event.stopPropagation(); openContext(post, event.clientX, event.clientY, event.currentTarget) }}
        >
          <td role="gridcell" className="board-list-title-cell"><div className="board-list-select">
            <input type="checkbox" checked={selected.has(post.id)} onChange={event => toggle(post.id, event.nativeEvent instanceof MouseEvent && event.nativeEvent.shiftKey, listPosts.map(item => item.id))} aria-label={`Seleccionar ${post.title || 'publicación'}`} />
            {thumbnail && <img className="board-list-thumbnail" src={window.planner.media.imageUrl(thumbnail.id)} alt="" title={thumbnail.name} loading="lazy" />}
            <div className="board-list-title-main">
              <button type="button" title={post.title || 'Publicación sin título'} onClick={() => { if (!onPickPost?.(post.id)) select(post.id) }}>{post.title || 'Publicación sin título'}</button>
              <div className="board-list-title-meta">
                {post.media.length > 0 && <span className="board-list-media" title={mediaBreakdown || `${post.media.length} medio${post.media.length === 1 ? '' : 's'}`}><ImageIcon size={10} />{post.media.length}</span>}
                {post.hashtags.length > 0 && <span className="board-list-tags" title={post.hashtags.map(tag => `#${tag}`).join(' ')}>{post.hashtags.slice(0, 2).map(tag => `#${tag}`).join(' ')}{post.hashtags.length > 2 ? '…' : ''}</span>}
                {(dateMarks[post.id] || interestLevels[post.id]) && <PostMarks dateMark={dateMarks[post.id]} interestLevel={interestLevels[post.id]} />}
                <MobileCardStatus state={mobilePublicationState} postId={post.id} detailLevel="discreet" />
              </div>
              {savingIds.has(post.id) && <span className="board-list-row-saving" aria-live="polite">Guardando…</span>}
              {rowErrors[post.id] && <span className="board-list-row-error" role="alert" title={rowErrors[post.id]}>{rowErrors[post.id]}</span>}
            </div>
            <button
              type="button"
              className="board-list-row-menu"
              aria-label={`Acciones para ${post.title || 'publicación'}`}
              title="Acciones"
              onClick={event => {
                event.stopPropagation()
                const rect = event.currentTarget.getBoundingClientRect()
                openContext(post, rect.right - 8, rect.bottom + 4, event.currentTarget)
              }}
            ><MoreHorizontal size={15} /></button>
          </div></td>
          <td role="gridcell">
            <label className="board-list-stage" style={{ '--stage-color': statusMeta[post.status].color } as CSSProperties} title={`Cambiar etapa de ${post.title || 'la publicación'}`}>
              <select value={post.status} disabled={savingIds.has(post.id)} onChange={event => { void runRowsAction([post.id], () => onStatus(post, event.target.value as PostStatus)) }} aria-label={`Etapa de ${post.title || 'la publicación'}`}>
                {stageOptions(post).map(status => <option key={status} value={status}>{statusMeta[status].label}</option>)}
              </select>
            </label>
          </td>
          <td role="gridcell"><span className="board-list-format">{(() => { const FormatIcon = stackContentIcon(post.contentType); return <><FormatIcon size={12} aria-hidden="true" />{contentLabels[post.contentType]}</> })()}</span></td>
          <td role="gridcell" className="board-list-collections">{memberships.length ? <div className="board-list-collections-content">{memberships.slice(0, 2).map(group => <span className="board-list-collection" key={group.id} title={group.name} style={{ '--collection-color': group.color || '#6b756e' } as CSSProperties}>{group.name}</span>)}{memberships.length > 2 && <span className="board-list-collection board-list-collection-more" title={memberships.slice(2).map(group => group.name).join(', ')}>+{memberships.length - 2}</span>}</div> : '—'}</td>
          <td role="gridcell" className={overdue ? 'board-list-date overdue' : 'board-list-date'}>
            {scheduled ? <span title={format(scheduled, "d 'de' MMMM 'de' yyyy · HH:mm", { locale: es })}>{formatDistanceToNow(scheduled, { addSuffix: true, locale: es })}</span> : '—'}
          </td>
          <td role="gridcell" className="board-list-destinations" title={targets.length ? targets.join(', ') : undefined}>{targets.length ? <div className="board-list-destinations-content">{targets.slice(0, 2).map((name, index) => <span className="board-list-destination" key={`${name}-${index}`} title={name}>{name}</span>)}{targets.length > 2 && <span className="board-list-destination board-list-destination-more" title={targets.slice(2).join(', ')}>+{targets.length - 2}</span>}</div> : '—'}</td>
        </tr>
      })}</tbody></table></div>
      <div className="board-list-pagination">
        <span>{totalListPosts === 0 ? '0' : `${rangeStart}–${rangeEnd}`} de {totalListPosts === 1 ? '1 publicación' : `${totalListPosts} publicaciones`} · página {safeListPage + 1} de {listPageCount}</span>
        <div>
          <label className="board-list-page-size">Orden
            <select value={listSort} onChange={event => changeSort(event.target.value as BoardListSort)} aria-label="Criterio de ordenación">
              <option value="title">Título</option>
              <option value="status">Etapa</option>
              <option value="format">Formato</option>
              <option value="collection">Colección</option>
              <option value="date">Fecha programada</option>
              <option value="created">Fecha de creación</option>
              <option value="updated">Última modificación</option>
              <option value="destination">Destinos</option>
              <option value="destinations">Nº destinos</option>
              <option value="media">Nº medios</option>
              <option value="color">Color</option>
            </select>
          </label>
          <button type="button" className="settings-button" title={listSortDirection === 'asc' ? 'Cambiar a descendente' : 'Cambiar a ascendente'} aria-label={listSortDirection === 'asc' ? 'Ordenar descendente' : 'Ordenar ascendente'} onClick={() => { setListSortDirection(current => current === 'asc' ? 'desc' : 'asc'); setListPage(0) }}>{listSortDirection === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />}</button>
          <label className="board-list-page-size">Por página
            <select value={listPageSize} onChange={event => changePageSize(Number(event.target.value))} aria-label="Publicaciones por página">
              {[25, 50, 75, 100].map(size => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <button type="button" className="settings-button" disabled={allListSelected} title="Seleccionar todo el resultado, no solo esta página" onClick={selectAllListPosts}>Seleccionar todo ({totalListPosts})</button>
          <button type="button" className="settings-button board-list-density-toggle" title={density === 'compact' ? 'Usar filas cómodas' : 'Usar filas compactas'} aria-pressed={density === 'compact'} onClick={changeDensity}>{density === 'compact' ? <Rows4 size={13} /> : <Rows3 size={13} />}{density === 'compact' ? 'Cómoda' : 'Compacta'}</button>
          <button type="button" className="settings-button" disabled={safeListPage === 0} onClick={() => setListPage(Math.max(0, safeListPage - 1))}>Anterior</button>
          <button type="button" className="settings-button" disabled={safeListPage + 1 >= listPageCount} onClick={() => setListPage(Math.min(listPageCount - 1, safeListPage + 1))}>Siguiente</button>
        </div>
      </div>
    </>}
    {context && (() => {
      const actionIds = selected.has(context.post.id) ? [...selected] : [context.post.id]
      const hasScheduledPosts = actionIds.some(id => listPosts.find(post => post.id === id)?.scheduledAt)
      const hasDateMarks = actionIds.some(id => dateMarks[id])
      const canArchive = actionIds.some(id => listPosts.find(post => post.id === id)?.status !== 'archived')
      const close = closeContext
      const applyColor = (color: string) => {
        // `changePostCardColor` ya expande la acción a `actionIds` cuando hay selección.
        const post = context.post
        close()
        void runRowsAction(actionIds, () => onColor(post, color))
      }
      return <BoardContextMenu x={context.x} y={context.y} label={`Acciones para ${context.post.title || 'publicación'}`}>
        <BoardContextSelectionActions
          count={actionIds.length}
          hasScheduledPosts={hasScheduledPosts}
          scheduleAt={scheduleAt}
          scheduleWarning={scheduleWarning}
          onScheduleAtChange={onScheduleAtChange}
          onSchedule={() => { close(); onSchedule(actionIds) }}
          onClearSchedule={() => { close(); onClearSchedule(actionIds) }}
          onFormat={(contentType: ContentType) => { close(); onFormat(actionIds, contentType) }}
        />
        <BoardContextSeparator />
        <button type="button" role="menuitem" onClick={() => { select(context.post.id); close() }}>{actionIds.length > 1 ? 'Editar esta publicación' : 'Abrir / editar publicación'}</button>
        {actionIds.length > 1 && <button type="button" role="menuitem" onClick={() => { onEditSelection(); close() }}>Editar selección en pestañas</button>}
        <button type="button" role="menuitem" onClick={() => { void onDuplicate(context.post); close() }}><Copy size={14} />Duplicar publicación</button>
        <BoardContextSeparator />
        <button type="button" role="menuitem" onClick={() => { usePlanner.getState().markPostsDate(actionIds); close() }}><CalendarClock size={14} />Registrar fecha{actionIds.length > 1 ? ` (${actionIds.length})` : ''}</button>
        {hasDateMarks && <button type="button" role="menuitem" onClick={() => { usePlanner.getState().clearPostsDateMark(actionIds); close() }}><CalendarClock size={14} />Quitar fecha registrada</button>}
        <button type="button" role="menuitem" aria-expanded={showInterest} onClick={() => setShowInterest(value => !value)}><ChevronsRight size={14} />Destacar…</button>
        {showInterest && <div className="board-context-statuses" role="group" aria-label="Destacar">
          {([1, 2, 3] as PostInterestLevel[]).map(level => <button type="button" role="menuitem" key={level} onClick={() => { usePlanner.getState().setPostsInterest(actionIds, level); close() }}>{interestLevelLabels[level]} · {interestLevelNames[level]}</button>)}
          <button type="button" role="menuitem" onClick={() => { usePlanner.getState().setPostsInterest(actionIds, null); close() }}>Sin destacar</button>
        </div>}
        <button type="button" role="menuitem" aria-expanded={showStatuses} onClick={() => setShowStatuses(value => !value)}><MoreHorizontal size={14} />Etapa…</button>
        {showStatuses && <div className="board-context-statuses" role="group" aria-label="Etapa">
          {stages.filter(status => status !== context.post.status && (status !== 'scheduled' || Boolean(context.post.scheduledAt))).map(status => <button type="button" key={status} onClick={() => { const post = context.post; close(); void runRowsAction([post.id], () => onStatus(post, status)) }}>{statusMeta[status].label}</button>)}
        </div>}
        <button type="button" role="menuitem" aria-expanded={showColors} onClick={() => setShowColors(value => !value)}><span className={`board-context-color-icon${isDefaultPostColor(context.post.color) ? ' is-default' : ''}`} style={{ backgroundColor: isDefaultPostColor(context.post.color) ? 'transparent' : context.post.color }} />Color…</button>
        {showColors && <div className="board-context-color-options" role="group" aria-label="Colores de tarjeta">
          {postColors.map(color => <button type="button" key={color.value} aria-label={color.label} title={color.label} aria-pressed={context.post.color === color.value} style={{ backgroundColor: color.value }} onClick={() => applyColor(color.value)} />)}
          <button type="button" className="board-context-color-reset" aria-pressed={isDefaultPostColor(context.post.color)} onClick={() => applyColor(DEFAULT_POST_COLOR)}><i aria-hidden="true" />Sin color</button>
        </div>}
        <BoardContextSeparator />
        <BoardContextSubmenu label="Portapapeles…" icon={<ClipboardCopy size={14} />} ariaLabel="Portapapeles">
          <button type="button" role="menuitem" disabled={!context.post.caption.trim()} onClick={() => { const request = withClipboardPayload(context.post.caption, [{ kind: 'field', field: 'caption', text: context.post.caption, sourceId: context.post.id }]); void runWithErrorReporting(() => window.planner.clipboard.write(request.text, request.html), 'No se pudo copiar el texto'); close() }}>Copiar texto</button>
          <button type="button" role="menuitem" onClick={() => { const posts = actionIds.map(id => listPosts.find(post => post.id === id)).filter((post): post is Post => post !== undefined); setCopyPosts(posts.length ? posts : [context.post]); close() }}>{actionIds.length > 1 ? `Copiar ${actionIds.length} publicaciones…` : 'Copiar publicación…'}</button>
        </BoardContextSubmenu>
        <button type="button" role="menuitem" onClick={() => { usePlanner.getState().requestConceptMapPosts(actionIds); close() }}><Network size={14} />Referenciar en mapa conceptual{actionIds.length > 1 ? ` (${actionIds.length})` : ''}</button>
        <BoardContextSeparator />
        <button type="button" role="menuitem" onClick={() => { void runWithErrorReporting(() => window.planner.media.openFolder(context.post.id, context.post.project), 'No se pudo abrir la carpeta de media'); close() }}><FolderOpen size={14} />Abrir en el Explorador Windows</button>
        <button type="button" role="menuitem" disabled={!canArchive} onClick={() => { close(); onArchive(actionIds) }}><Archive size={14} />Archivar {actionIds.length > 1 ? `selección (${actionIds.length})` : 'publicación'}</button>
        <button type="button" role="menuitem" onClick={() => { onDelete(context.post); close() }}><Trash2 size={14} />Eliminar publicación</button>
      </BoardContextMenu>
    })()}
    {copyPosts.length > 0 && <PostCopyDialog posts={copyPosts.map(post => ({ title: post.title, caption: post.caption, notes: post.notes, hashtags: post.hashtags, ideaBlocks: post.ideaBlocks, sourceId: post.id }))} onClose={() => setCopyPosts([])} />}
  </AreaSelectionSurface>
}
