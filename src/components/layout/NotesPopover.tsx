import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Pencil, Plus, StickyNote, Trash2, X } from 'lucide-react'
import { usePlanner } from '../../app/store'
import { clearLegacyTemporaryNote, ignoreReminderThisSession, markReminderShown, readIgnoredThisSession, readLegacyTemporaryNote, reminderShouldShow } from '../../shared/note-reminder'
import { GLOBAL_NOTES_KEY, type NoteBlocItem } from '../../shared/notes'
import './notes-popover.css'

export type NotesPopoverHandle = { open: () => void }

type NoteScope = string | null

/**
 * Bloc de notas del topbar: notas del espacio activo y notas globales en el mismo
 * lugar, con la nota rápida como una nota más. Se guarda en el store local y se
 * sincroniza con el resto de las preferencias al arrancar.
 */
export const NotesPopover = forwardRef<NotesPopoverHandle>(function NotesPopover(_, ref) {
  const { activeSpace, notes, spaceKey, saveNotes } = usePlanner()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [status, setStatus] = useState('')
  const anchorRef = useRef<HTMLDivElement>(null)
  const draftRef = useRef<HTMLTextAreaElement>(null)
  const migrated = useRef(false)

  const openNotes = useCallback(() => {
    markReminderShown()
    setStatus('')
    setOpen(true)
    requestAnimationFrame(() => draftRef.current?.focus())
  }, [])

  useImperativeHandle(ref, () => ({ open: openNotes }), [openNotes])

  const close = useCallback(() => {
    setOpen(false)
    setEditingId(null)
  }, [])

  // Atajo global (Ctrl+Alt+N) y recordatorio de 24 h: ambos abren el bloc.
  useEffect(() => {
    const unsubscribe = window.planner.lifecycle.onQuickNoteRequested(openNotes)
    const evaluate = () => {
      if (readIgnoredThisSession() || !reminderShouldShow()) return
      openNotes()
    }
    evaluate()
    const timer = window.setInterval(evaluate, 60_000)
    return () => { window.clearInterval(timer); unsubscribe() }
  }, [openNotes])

  // Migra la nota temporal heredada (antes terminaba en Ideas) al bloc global.
  useEffect(() => {
    if (migrated.current) return
    migrated.current = true
    const legacy = readLegacyTemporaryNote()
    const text = legacy.text.trim()
    if (!text) return
    const state = usePlanner.getState()
    const item: NoteBlocItem = { id: crypto.randomUUID(), text }
    state.saveNotes(null, [item, ...(state.notes[GLOBAL_NOTES_KEY] ?? [])])
    clearLegacyTemporaryNote()
  }, [])

  // Click fuera y Esc cierran; Esc no debe llegar al limpiador de selección del tablero.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!anchorRef.current?.contains(event.target as Node)) close()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      event.preventDefault()
      ignoreReminderThisSession()
      close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [close, open])

  const spaceNotes = activeSpace ? notes[spaceKey(activeSpace)] ?? [] : []
  const globalNotes = notes[GLOBAL_NOTES_KEY] ?? []
  const targetSpace = activeSpace ?? null

  const addNote = () => {
    const text = draft.trim()
    if (!text) return
    const item: NoteBlocItem = { id: crypto.randomUUID(), text }
    // Leemos el estado actual para no perder notas si se guardan dos veces seguidas.
    const state = usePlanner.getState()
    const key = targetSpace ? state.spaceKey(targetSpace) : GLOBAL_NOTES_KEY
    state.saveNotes(targetSpace, [item, ...(state.notes[key] ?? [])])
    setDraft('')
    setStatus('Nota guardada.')
  }

  const replaceNote = (space: NoteScope, list: NoteBlocItem[], id: string, patch: Partial<NoteBlocItem>) => {
    saveNotes(space, list.map(note => note.id === id ? { ...note, ...patch } : note))
  }

  const removeNote = (space: NoteScope, list: NoteBlocItem[], id: string) => {
    saveNotes(space, list.filter(note => note.id !== id))
    if (editingId === id) setEditingId(null)
  }

  const renderNote = (note: NoteBlocItem, space: NoteScope, list: NoteBlocItem[]) => {
    if (editingId === note.id) {
      return <div className="notes-popover-note editing" key={note.id}>
        <textarea value={editText} rows={3} onChange={event => setEditText(event.target.value)} aria-label="Texto de la nota" placeholder="Texto de la nota" autoFocus />
        <div className="notes-popover-note-actions">
          <button type="button" className="ghost-button" onClick={() => setEditingId(null)}>Cancelar</button>
          <button
            type="button"
            className="save-button"
            disabled={!editText.trim()}
            onClick={() => {
              replaceNote(space, list, note.id, { text: editText.trim() })
              setEditingId(null)
              setStatus('Nota actualizada.')
            }}
          >Guardar</button>
        </div>
      </div>
    }
    return <div className="notes-popover-note" key={note.id}>
      <div className="notes-popover-note-tools">
        <button type="button" title="Editar nota" aria-label="Editar nota" onClick={() => { setEditingId(note.id); setEditText(note.text) }}><Pencil size={12} /></button>
        <button type="button" className="danger" title="Eliminar nota" aria-label="Eliminar nota" onClick={() => removeNote(space, list, note.id)}><Trash2 size={12} /></button>
      </div>
      <p>{note.text}</p>
    </div>
  }

  const renderSection = (title: string, items: NoteBlocItem[], space: NoteScope) => <section className="notes-popover-section">
    <header><h3>{title}</h3><em>{items.length}</em></header>
    {items.length ? items.map(note => renderNote(note, space, items)) : <p className="notes-popover-empty">Sin notas todavía.</p>}
  </section>

  const title = targetSpace ? `Nota para ${targetSpace}` : 'Nota global'

  return <div className="notes-popover-anchor" ref={anchorRef}>
    <button
      type="button"
      className="icon-button quick-note-trigger"
      title="Notas (Ctrl+Alt+N)"
      aria-label="Notas"
      aria-expanded={open}
      onClick={() => { if (open) close(); else openNotes() }}
    ><StickyNote size={15} /></button>
    {open && <section className="notes-popover" role="dialog" aria-label="Notas">
      <header className="notes-popover-header">
        <div><span>NOTAS</span><h2>{activeSpace || 'Globales'}</h2></div>
        <button type="button" className="icon-button" aria-label="Cerrar notas" title="Cerrar" onClick={close}><X size={16} /></button>
      </header>
      <div className="notes-popover-composer">
        <label>{title}
          <textarea
            ref={draftRef}
            value={draft}
            rows={2}
            placeholder={targetSpace ? 'Un dato, una idea, algo que no querés olvidar…' : 'Escribí una nota global…'}
            onChange={event => { setDraft(event.target.value); setStatus('') }}
            onKeyDown={event => {
              if (event.key === 'Escape') { event.stopPropagation(); close(); return }
              if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); addNote() }
            }}
          />
        </label>
        <div className="notes-popover-composer-actions">
          <span aria-live="polite">{status || 'Ctrl+Enter guarda'}</span>
          <button type="button" className="save-button" disabled={!draft.trim()} onClick={addNote}><Plus size={13} />Añadir nota</button>
        </div>
      </div>
      <div className="notes-popover-body">
        {activeSpace && renderSection(`Notas de ${activeSpace}`, spaceNotes, activeSpace)}
        {renderSection('Notas globales', globalNotes, null)}
      </div>
    </section>}
  </div>
})
