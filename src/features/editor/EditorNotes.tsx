import { useState } from 'react'
import { Check, ChevronDown, Maximize2, Plus, StickyNote, Trash2 } from 'lucide-react'
import type { UndoableChange } from '../../app/useUndoableState'
import type { NoteItem } from './editor-utils'
import './editor-notes.css'

type Props = {
  items: NoteItem[]
  onChange(items: NoteItem[], change: UndoableChange): void
  /** compact = bloque plegable dentro de la pestaña Contenido. Sin compact = vista en grande. */
  compact?: boolean
  /** Copia una nota individual al bloc de notas del espacio de la publicación. */
  onConvertToSpaceNote?(note: NoteItem): void
  /** En modo compacto, abre la vista en grande de las notas. */
  onExpand?(): void
}

export function EditorNotes({ items, onChange, compact = false, onConvertToSpaceNote, onExpand }: Props) {
  const filled = items.filter(note => note.title.trim() || note.text.trim()).length
  const [open, setOpen] = useState(filled > 0)
  const [converted, setConverted] = useState<Set<string>>(() => new Set())

  const update = (id: string, patch: Partial<NoteItem>, change: UndoableChange) =>
    onChange(items.map(item => (item.id === id ? { ...item, ...patch } : item)), change)

  const list = (
    <div className="notes-list">
      {items.map(note => (
        <div className="note-row" key={note.id}>
          <div className="note-row-head">
            {(!compact || note.title) && (
              <input
                data-undo-control
                className="note-title"
                value={note.title}
                onChange={event => update(note.id, { title: event.target.value }, { label: 'Editar título de nota', groupKey: `note:${note.id}:title` })}
                placeholder="Título (opcional)"
              />
            )}
            <div className="note-row-actions">
              <button
                type="button"
                className={'note-convert' + (converted.has(note.id) ? ' converted' : '')}
                title={converted.has(note.id) ? 'Ya está en las notas del espacio' : 'Convertir en nota del espacio'}
                aria-label="Convertir en nota del espacio"
                disabled={!onConvertToSpaceNote || !note.text.trim() || converted.has(note.id)}
                onClick={() => { onConvertToSpaceNote?.(note); setConverted(current => new Set(current).add(note.id)) }}
              >
                {converted.has(note.id) ? <Check size={13} /> : <StickyNote size={13} />}
              </button>
              <button
                type="button"
                className="note-remove"
                title="Eliminar nota"
                aria-label="Eliminar nota"
                onClick={() => onChange(items.filter(item => item.id !== note.id), { label: 'Eliminar nota' })}
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
          <textarea
            data-undo-control
            className="note-text"
            rows={compact ? 2 : 6}
            value={note.text}
            onChange={event => update(note.id, { text: event.target.value }, { label: 'Editar nota', groupKey: `note:${note.id}:text` })}
            placeholder="Dato, referencia, pendiente o contexto..."
          />
        </div>
      ))}
      <button
        type="button"
        className="note-add"
        onClick={() => onChange([...items, { id: crypto.randomUUID(), title: '', text: '' }], { label: 'Añadir nota' })}
      >
        <Plus size={13} /> Añadir nota
      </button>
    </div>
  )

  if (!compact) return <section className="notes-editor notes-full">{list}</section>

  return (
    <section className={'notes-compact' + (open ? ' open' : '')}>
      <div className="notes-compact-head">
        <button
          type="button"
          className="notes-compact-toggle"
          aria-expanded={open}
          onClick={() => setOpen(value => !value)}
        >
          <StickyNote size={14} />
          <span>Notas internas</span>
          {filled > 0 && <em>{filled}</em>}
          <ChevronDown size={15} className="notes-chevron" />
        </button>
        {onExpand && (
          <button
            type="button"
            className="notes-expand"
            title="Ver notas en grande"
            aria-label="Ver notas en grande"
            onClick={onExpand}
          >
            <Maximize2 size={14} />
          </button>
        )}
      </div>
      {open && list}
    </section>
  )
}
