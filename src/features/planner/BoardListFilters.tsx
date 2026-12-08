import type { Dispatch, SetStateAction } from 'react'
import { contentLabels, getPlatformMeta, stages, statusMeta } from '../../shared/constants'
import { postColors } from '../../shared/postColors'
import type { Post, WorkGroup } from '../../shared/types'

type BoardListFiltersProps = {
  workGroups: WorkGroup[]
  posts: Post[]
  status: string
  setStatus: Dispatch<SetStateAction<string>>
  format: string
  setFormat: Dispatch<SetStateAction<string>>
  group: string
  setGroup: Dispatch<SetStateAction<string>>
  from: string
  setFrom: Dispatch<SetStateAction<string>>
  to: string
  setTo: Dispatch<SetStateAction<string>>
  archivedCount: number
  includeArchived: boolean
  setIncludeArchived: Dispatch<SetStateAction<boolean>>
  color: string
  setColor: Dispatch<SetStateAction<string>>
  platform: string
  setPlatform: Dispatch<SetStateAction<string>>
  hashtag: string
  setHashtag: Dispatch<SetStateAction<string>>
  mobileState: string
  setMobileState: Dispatch<SetStateAction<string>>
  scheduledScope: string
  setScheduledScope: Dispatch<SetStateAction<string>>
  createdFrom: string
  setCreatedFrom: Dispatch<SetStateAction<string>>
  createdTo: string
  setCreatedTo: Dispatch<SetStateAction<string>>
  updatedFrom: string
  setUpdatedFrom: Dispatch<SetStateAction<string>>
  updatedTo: string
  setUpdatedTo: Dispatch<SetStateAction<string>>
  matchMode: 'all' | 'any'
  setMatchMode: Dispatch<SetStateAction<'all' | 'any'>>
}

export function BoardListFilters({
  workGroups,
  posts,
  status,
  setStatus,
  format,
  setFormat,
  group,
  setGroup,
  from,
  setFrom,
  to,
  setTo,
  archivedCount,
  includeArchived,
  setIncludeArchived,
  color,
  setColor,
  platform,
  setPlatform,
  hashtag,
  setHashtag,
  mobileState,
  setMobileState,
  scheduledScope,
  setScheduledScope,
  createdFrom,
  setCreatedFrom,
  createdTo,
  setCreatedTo,
  updatedFrom,
  setUpdatedFrom,
  updatedTo,
  setUpdatedTo,
  matchMode,
  setMatchMode,
}: BoardListFiltersProps) {
  const archivedForced = status === 'archived'
  const hasFilters = Boolean(
    status || format || group || from || to || includeArchived || color || platform || hashtag || mobileState || scheduledScope || createdFrom || createdTo || updatedFrom || updatedTo,
  )

  const clearFilters = () => {
    setStatus('')
    setFormat('')
    setGroup('')
    setFrom('')
    setTo('')
    setIncludeArchived(false)
    setColor('')
    setPlatform('')
    setHashtag('')
    setMobileState('')
    setScheduledScope('')
    setCreatedFrom('')
    setCreatedTo('')
    setUpdatedFrom('')
    setUpdatedTo('')
    setMatchMode('all')
  }

  const platforms = new Map<string, string>()
  const hashtags = new Set<string>()
  for (const post of posts) {
    for (const item of post.platforms) platforms.set(item, getPlatformMeta(item).label)
    for (const target of post.distribution ?? []) platforms.set(target.id || target.name, target.name)
    for (const tag of post.hashtags) {
      const normalized = tag.trim().replace(/^#/, '')
      if (normalized) hashtags.add(normalized)
    }
  }
  const sortedHashtags = [...hashtags].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }))
  const sortedPlatforms = [...platforms.entries()].sort((a, b) => a[1].localeCompare(b[1], 'es', { sensitivity: 'base' }))

  return <div className="board-list-filters" aria-label="Filtros de publicaciones">
    <label>Etapa<select value={status} onChange={event => setStatus(event.target.value)}><option value="">Todas</option>{[...stages, 'archived' as Post['status']].map(item => <option key={item} value={item}>{statusMeta[item].label}</option>)}</select></label>
    <label>Formato<select value={format} onChange={event => setFormat(event.target.value)}><option value="">Todos</option>{Object.entries(contentLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
    <label>Colección<select value={group} onChange={event => setGroup(event.target.value)}><option value="">Todas</option>{workGroups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <label title="Solo publicaciones con fecha programada">Programadas desde<input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>
    <label title="Solo publicaciones con fecha programada">Programadas hasta<input type="date" value={to} onChange={event => setTo(event.target.value)} /></label>
    <label className="board-list-archived-toggle" title={archivedForced ? 'El filtro de etapa ya muestra las archivadas' : 'Mostrar también las publicaciones archivadas'}>
      <input type="checkbox" checked={archivedForced || includeArchived} disabled={archivedForced} onChange={event => setIncludeArchived(event.target.checked)} />
      Archivadas <span>{archivedCount}</span>
    </label>

    <details className="board-list-advanced-filters">
      <summary>Filtros avanzados</summary>
      <div className="board-list-advanced-filters-grid">
        <label>Programación
          <select value={scheduledScope} onChange={event => setScheduledScope(event.target.value)}>
            <option value="">Todas</option>
            <option value="scheduled">Con fecha</option>
            <option value="none">Sin fecha / sin programar</option>
            <option value="overdue">Vencidas</option>
            <option value="today">Hoy</option>
            <option value="week">Próximos 7 días</option>
            <option value="month">Próximo mes</option>
          </select>
        </label>
        <label>Color
          <select value={color} onChange={event => setColor(event.target.value)}>
            <option value="">Todos</option>
            <option value="default">Sin color</option>
            <option value="custom">Con color</option>
            {postColors.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <label>Destino
          <select value={platform} onChange={event => setPlatform(event.target.value)}>
            <option value="">Todos</option>
            {sortedPlatforms.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label>Etiqueta
          <select value={hashtag} onChange={event => setHashtag(event.target.value)}>
            <option value="">Todas</option>
            {sortedHashtags.map(tag => <option key={tag} value={tag}>#{tag}</option>)}
          </select>
        </label>
        <label>Móvil
          <select value={mobileState} onChange={event => setMobileState(event.target.value)}>
            <option value="">Todos</option>
            <option value="current">En catálogo móvil</option>
            <option value="awaiting">Esperando confirmación</option>
            <option value="retirement-pending">Retiro pendiente</option>
            <option value="previous">Exportada antes</option>
            <option value="never">No exportada</option>
          </select>
        </label>
        <label>Creación desde<input type="date" value={createdFrom} onChange={event => setCreatedFrom(event.target.value)} /></label>
        <label>Creación hasta<input type="date" value={createdTo} onChange={event => setCreatedTo(event.target.value)} /></label>
        <label>Modificación desde<input type="date" value={updatedFrom} onChange={event => setUpdatedFrom(event.target.value)} /></label>
        <label>Modificación hasta<input type="date" value={updatedTo} onChange={event => setUpdatedTo(event.target.value)} /></label>
        <label>Combinar filtros avanzados
          <select value={matchMode} onChange={event => setMatchMode(event.target.value as 'all' | 'any')}>
            <option value="all">Y (todos)</option>
            <option value="any">O (cualquiera)</option>
          </select>
        </label>
      </div>
    </details>

    {hasFilters && <button type="button" className="settings-button" onClick={clearFilters}>Limpiar filtros</button>}
  </div>
}
