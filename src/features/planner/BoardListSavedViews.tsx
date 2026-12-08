import { useState } from 'react'
import { Bookmark, Save, Trash2 } from 'lucide-react'
import type { BoardListSort } from './BoardListView'

export type BoardListSavedViewFilters = {
  status: string
  format: string
  group: string
  from: string
  to: string
  includeArchived: boolean
  color: string
  platform: string
  hashtag: string
  mobileState: string
  scheduledScope: string
  createdFrom: string
  createdTo: string
  updatedFrom: string
  updatedTo: string
  matchMode: 'all' | 'any'
}

export type BoardListSavedView = {
  id: string
  name: string
  space: string
  collection: string
  filters: BoardListSavedViewFilters
  sort: BoardListSort
  direction: 'asc' | 'desc'
  pageSize: number
}

export function BoardListSavedViews({ views, space, collection, onSave, onApply, onDelete }: {
  views: BoardListSavedView[]
  space: string
  collection: string
  onSave(name: string): void
  onApply(view: BoardListSavedView): void
  onDelete(id: string): void
}) {
  const [name, setName] = useState('')
  const scopedViews = views.filter(view => view.space === space && view.collection === collection)

  return <div className="board-list-saved-views" aria-label="Vistas guardadas">
    <div className="board-list-saved-views-title"><Bookmark size={13} /> Vistas guardadas</div>
    {scopedViews.length > 0 && <label>Abrir
      <select value="" onChange={event => { const view = scopedViews.find(item => item.id === event.target.value); if (view) onApply(view); event.target.value = '' }}>
        <option value="">Elegir vista…</option>
        {scopedViews.map(view => <option key={view.id} value={view.id}>{view.name}</option>)}
      </select>
    </label>}
    <label>Guardar actual
      <input value={name} maxLength={80} placeholder="Nombre de la vista" onChange={event => setName(event.target.value)} />
    </label>
    <button type="button" className="settings-button" disabled={!name.trim()} onClick={() => { onSave(name.trim()); setName('') }}><Save size={13} />Guardar</button>
    {scopedViews.length > 0 && <div className="board-list-saved-view-list">
      {scopedViews.map(view => <span key={view.id} title={view.name}>{view.name}<button type="button" aria-label={`Eliminar vista ${view.name}`} onClick={() => onDelete(view.id)}><Trash2 size={11} /></button></span>)}
    </div>}
  </div>
}
