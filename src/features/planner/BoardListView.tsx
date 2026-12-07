import { useEffect, useState, type CSSProperties, type Dispatch, type KeyboardEvent, type SetStateAction } from 'react'
import { Archive, ArrowDown, ArrowUp, ArrowUpDown, Copy, FolderOpen, Image as ImageIcon, MoreHorizontal, Rows3, Rows4, Trash2 } from 'lucide-react'
import { format, formatDistanceToNow, isPast, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { contentLabels, stages, statusMeta } from '../../shared/constants'
import { DEFAULT_POST_COLOR, isDefaultPostColor, postAccentColor, postColors } from '../../shared/postColors'
import type { ContentType, Post, PostStatus, WorkGroup } from '../../shared/types'
import { AreaSelectionSurface } from './AreaSelectionSurface'
import { MobileCardStatus, PostMarks, type MobilePublicationState } from './BoardCardDecorations'
import { runWithErrorReporting } from '../../app/errors'
import { usePlanner } from '../../app/store'
import { BoardContextMenu, BoardContextSelectionActions, BoardContextSeparator } from './BoardContextMenu'

export type BoardListSort = 'title' | 'status' | 'format' | 'collection' | 'date'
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
  onColor(post: Post, color: string): void
  onStatus(post: Post, status: PostStatus): void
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
  const [density, setDensity] = useState<BoardListDensity>(readDensity)
  const dateMarks = usePlanner(state => state.postDateMarks)
  const interestLevels = usePlanner(state => state.postInterestLevels)

  useEffect(() => {
    if (!context) return
    const dismiss = () => setContext(null)
    const onKeyDown = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') dismiss() }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', onKeyDown) }
  }, [context])

  const closeContext = () => {
    setContext(null)
    setShowColors(false)
    setShowStatuses(false)
  }

  const openContext = (post: Post, x: number, y: number) => {
    setShowColors(false)
    setShowStatuses(false)
    setContext({ post, x, y })
  }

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

  const ariaSort = (sort: BoardListSort): 'ascending' | 'descending' | 'none' =>
    listSort === sort ? (listSortDirection === 'asc' ? 'ascending' : 'descending') : 'none'

  const sortMark = (sort: BoardListSort) => listSort !== sort
    ? <ArrowUpDown size={11} aria-hidden="true" />
    : listSortDirection === 'asc'
      ? <ArrowUp size={11} aria-hidden="true" />
      : <ArrowDown size={11} aria-hidden="true" />

  const pageIds = visibleListPosts.map(post => post.id)
  const allPageSelected = pageIds.length > 0 && pageIds.every(id => selected.has(id))
  const somePageSelected = pageIds.some(id => selected.has(id))
  const togglePage = () => {
    const next = new Set(selected)
    pageIds.forEach(id => allPageSelected ? next.delete(id) : next.add(id))
    setSelected([...next])
  }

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
      <div className="board-list-scroll"><table aria-label="Publicaciones en lista"><thead><tr>
        <th className="board-list-title-head" aria-sort={ariaSort('title')}>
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
        <th aria-sort={ariaSort('status')}><button type="button" onClick={() => changeSort('status')}>Etapa {sortMark('status')}</button></th>
        <th aria-sort={ariaSort('format')}><button type="button" onClick={() => changeSort('format')}>Formato {sortMark('format')}</button></th>
        <th aria-sort={ariaSort('collection')}><button type="button" onClick={() => changeSort('collection')}>Colección {sortMark('collection')}</button></th>
        <th aria-sort={ariaSort('date')}><button type="button" onClick={() => changeSort('date')}>Fecha {sortMark('date')}</button></th>
        <th>Destinos</th>
      </tr></thead><tbody>{visibleListPosts.map(post => {
        const memberships = workGroups.filter(group => group.postIds.includes(post.id))
        const scheduled = post.scheduledAt ? parseISO(post.scheduledAt) : null
        const overdue = Boolean(scheduled && isPast(scheduled) && post.status !== 'published' && post.status !== 'archived')
        const customColor = !isDefaultPostColor(post.color)
        const rowClass = [
          selected.has(post.id) ? 'selected' : '',
          pickedPostIds.has(post.id) ? 'session-picked' : '',
          post.status === 'archived' ? 'is-archived' : '',
          customColor ? 'has-custom-color' : '',
        ].filter(Boolean).join(' ')
        return <tr
          data-area-select-id={post.id}
          key={post.id}
          tabIndex={0}
          aria-selected={selected.has(post.id)}
          aria-label={`Publicación: ${post.title || 'sin título'}`}
          className={rowClass}
          style={customColor ? { '--post-color': postAccentColor(post.color) } as CSSProperties : undefined}
          onKeyDown={event => onRowKeyDown(event, post)}
          onContextMenu={event => { event.preventDefault(); event.stopPropagation(); openContext(post, event.clientX, event.clientY) }}
        >
          <td className="board-list-title-cell"><div className="board-list-select">
            <input type="checkbox" checked={selected.has(post.id)} onChange={event => toggle(post.id, event.nativeEvent instanceof MouseEvent && event.nativeEvent.shiftKey, listPosts.map(item => item.id))} aria-label={`Seleccionar ${post.title || 'publicación'}`} />
            <div className="board-list-title-main">
              <button type="button" title={post.title || 'Publicación sin título'} onClick={() => { if (!onPickPost?.(post.id)) select(post.id) }}>{post.title || 'Publicación sin título'}</button>
              <div className="board-list-title-meta">
                {post.media.length > 0 && <span className="board-list-media" title={`${post.media.length} ${post.media.length === 1 ? 'medio' : 'medios'}`}><ImageIcon size={10} />{post.media.length}</span>}
                {post.hashtags.length > 0 && <span className="board-list-tags" title={post.hashtags.map(tag => `#${tag}`).join(' ')}>{post.hashtags.slice(0, 2).map(tag => `#${tag}`).join(' ')}{post.hashtags.length > 2 ? '…' : ''}</span>}
                {(dateMarks[post.id] || interestLevels[post.id]) && <PostMarks dateMark={dateMarks[post.id]} interestLevel={interestLevels[post.id]} />}
                <MobileCardStatus state={mobilePublicationState} postId={post.id} detailLevel="discreet" />
              </div>
            </div>
            <button
              type="button"
              className="board-list-row-menu"
              aria-label={`Acciones para ${post.title || 'publicación'}`}
              title="Acciones"
              onClick={event => {
                event.stopPropagation()
                const rect = event.currentTarget.getBoundingClientRect()
                openContext(post, rect.right - 8, rect.bottom + 4)
              }}
            ><MoreHorizontal size={15} /></button>
          </div></td>
          <td>
            <label className="board-list-stage" style={{ '--stage-color': statusMeta[post.status].color } as CSSProperties} title={`Cambiar etapa de ${post.title || 'la publicación'}`}>
              <select value={post.status} onChange={event => onStatus(post, event.target.value as PostStatus)} aria-label={`Etapa de ${post.title || 'la publicación'}`}>
                {stageOptions(post).map(status => <option key={status} value={status}>{statusMeta[status].label}</option>)}
              </select>
            </label>
          </td>
          <td>{contentLabels[post.contentType]}</td>
          <td className="board-list-collections">{memberships.length ? <>{memberships.slice(0, 2).map(group => <span className="board-list-collection" key={group.id} title={group.name} style={{ '--collection-color': group.color || '#6b756e' } as CSSProperties}>{group.name}</span>)}{memberships.length > 2 && <span className="board-list-collection board-list-collection-more" title={memberships.slice(2).map(group => group.name).join(', ')}>+{memberships.length - 2}</span>}</> : '—'}</td>
          <td className={overdue ? 'board-list-date overdue' : 'board-list-date'}>
            {scheduled ? <span title={format(scheduled, "d 'de' MMMM 'de' yyyy · HH:mm", { locale: es })}>{formatDistanceToNow(scheduled, { addSuffix: true, locale: es })}</span> : '—'}
          </td>
          <td title={post.distribution?.length ? post.distribution.map(target => target.name).join(', ') : post.platforms.join(', ')}>{post.distribution?.length ? post.distribution.map(target => target.name).join(', ') : post.platforms.join(', ') || '—'}</td>
        </tr>
      })}</tbody></table></div>
      <div className="board-list-pagination">
        <span>{listPosts.length} publicaciones · página {listPage + 1} de {listPageCount}</span>
        <div>
          <button type="button" className="settings-button board-list-density-toggle" title={density === 'compact' ? 'Usar filas cómodas' : 'Usar filas compactas'} aria-pressed={density === 'compact'} onClick={changeDensity}>{density === 'compact' ? <Rows4 size={13} /> : <Rows3 size={13} />}{density === 'compact' ? 'Cómoda' : 'Compacta'}</button>
          <button type="button" className="settings-button" disabled={listPage === 0} onClick={() => setListPage(current => current - 1)}>Anterior</button>
          <button type="button" className="settings-button" disabled={listPage + 1 >= listPageCount} onClick={() => setListPage(current => current + 1)}>Siguiente</button>
        </div>
      </div>
    </>}
    {context && (() => {
      const actionIds = selected.has(context.post.id) ? [...selected] : [context.post.id]
      const hasScheduledPosts = actionIds.some(id => listPosts.find(post => post.id === id)?.scheduledAt)
      const canArchive = actionIds.some(id => listPosts.find(post => post.id === id)?.status !== 'archived')
      const close = closeContext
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
        <button type="button" role="menuitem" aria-expanded={showStatuses} onClick={() => setShowStatuses(value => !value)}><MoreHorizontal size={14} />Etapa…</button>
        {showStatuses && <div className="board-context-statuses" role="group" aria-label="Etapa">
          {stages.filter(status => status !== context.post.status && (status !== 'scheduled' || Boolean(context.post.scheduledAt))).map(status => <button type="button" key={status} onClick={() => { onStatus(context.post, status); close() }}>{statusMeta[status].label}</button>)}
        </div>}
        <button type="button" role="menuitem" aria-expanded={showColors} onClick={() => setShowColors(value => !value)}><span className={`board-context-color-icon${isDefaultPostColor(context.post.color) ? ' is-default' : ''}`} style={{ backgroundColor: isDefaultPostColor(context.post.color) ? 'transparent' : context.post.color }} />Color…</button>
        {showColors && <div className="board-context-color-options" role="group" aria-label="Colores de tarjeta">
          {postColors.map(color => <button type="button" key={color.value} aria-label={color.label} title={color.label} aria-pressed={context.post.color === color.value} style={{ backgroundColor: color.value }} onClick={() => { onColor(context.post, color.value); close() }} />)}
          <button type="button" className="board-context-color-reset" aria-pressed={isDefaultPostColor(context.post.color)} onClick={() => { onColor(context.post, DEFAULT_POST_COLOR); close() }}><i aria-hidden="true" />Sin color</button>
        </div>}
        <BoardContextSeparator />
        <button type="button" role="menuitem" onClick={() => { void runWithErrorReporting(() => window.planner.media.openFolder(context.post.id, context.post.project), 'No se pudo abrir la carpeta de media'); close() }}><FolderOpen size={14} />Abrir en el Explorador Windows</button>
        <button type="button" role="menuitem" disabled={!canArchive} onClick={() => { close(); onArchive(actionIds) }}><Archive size={14} />Archivar {actionIds.length > 1 ? `selección (${actionIds.length})` : 'publicación'}</button>
        <button type="button" role="menuitem" onClick={() => { onDelete(context.post); close() }}><Trash2 size={14} />Eliminar publicación</button>
      </BoardContextMenu>
    })()}
  </AreaSelectionSurface>
}
