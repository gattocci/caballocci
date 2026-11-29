import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { reportAppError } from '../../app/errors'
import { clearLegacyTemporaryNote, ignoreReminderThisSession, markReminderShown, readIgnoredThisSession, readLegacyTemporaryNote, reminderShouldShow } from '../../shared/note-reminder'
import type { QuickNoteCaptureResult } from '../../shared/types'
import './note-reminder.css'

export type QuickNoteHandle = { open: () => void }

type NoteReminderProps = { onOpenIdeas?: () => void }

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

/** Aviso inline de 24 h y editor rápido: guarda en la Bandeja de ideas como la ventana flotante. */
export const NoteReminder = forwardRef<QuickNoteHandle, NoteReminderProps>(function NoteReminder({ onOpenIdeas }, ref) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [status, setStatus] = useState<SaveStatus>('idle')
  const [message, setMessage] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const migrated = useRef(false)
  const saving = useRef(false)

  const openComposer = useCallback(() => {
    markReminderShown()
    setText('')
    setStatus('idle')
    setMessage('')
    setOpen(true)
    requestAnimationFrame(() => textareaRef.current?.focus())
  }, [])

  useImperativeHandle(ref, () => ({ open: openComposer }), [openComposer])

  const dismiss = useCallback(() => {
    ignoreReminderThisSession()
    setOpen(false)
  }, [])

  useEffect(() => {
    const evaluate = () => {
      if (readIgnoredThisSession() || !reminderShouldShow()) return
      openComposer()
    }
    evaluate()
    const reminderTimer = window.setInterval(evaluate, 60_000)
    const unsubscribe = window.planner.lifecycle.onQuickNoteRequested(() => openComposer())
    return () => { window.clearInterval(reminderTimer); unsubscribe() }
  }, [openComposer])

  useEffect(() => {
    if (migrated.current) return
    migrated.current = true
    const legacy = readLegacyTemporaryNote()
    if (!legacy.text.trim()) return
    void window.planner.notes.captureQuickNote(legacy.text)
      .then((result: QuickNoteCaptureResult) => { if (result.ok) clearLegacyTemporaryNote() })
      .catch(error => reportAppError(error, 'No se pudo migrar la nota rápida anterior'))
  }, [])

  const save = async () => {
    if (saving.current || !text.trim()) return
    saving.current = true
    setStatus('saving')
    setMessage('')
    try {
      const result = await window.planner.notes.captureQuickNote(text)
      if (result.ok) {
        setText('')
        setStatus('saved')
        setMessage('Guardada en la Bandeja de ideas.')
      } else {
        setStatus('error')
        setMessage(result.message)
      }
    } catch (error) {
      reportAppError(error, 'No se pudo guardar la nota rápida')
      setStatus('error')
      setMessage('No se pudo guardar la nota.')
    } finally {
      saving.current = false
    }
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      dismiss()
      return
    }
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      void save()
    }
  }

  const openIdeas = () => {
    setOpen(false)
    onOpenIdeas?.()
  }

  return <div className="note-reminder-anchor">
    {open && <section className="note-reminder" role="region" aria-label="Nota rápida">
      <header>
        <strong>NOTA RÁPIDA</strong>
        <small>Se guarda en Ideas</small>
        <button type="button" className="icon-button" aria-label="Cerrar nota rápida" title="Cerrar" onClick={dismiss}><X size={14} /></button>
      </header>
      <textarea
        ref={textareaRef}
        value={text}
        onChange={event => { setText(event.target.value); setStatus('idle'); setMessage('') }}
        onKeyDown={onKeyDown}
        placeholder="Escribí lo que no querés olvidar..."
        rows={3}
        aria-label="Nota rápida"
      />
      <p className={`note-reminder-hint${status === 'error' ? ' is-error' : ''}${status === 'saved' ? ' is-saved' : ''}`} aria-live="polite">
        {message || 'Ctrl+Enter guarda · Esc descarta · Se guarda en la Bandeja de ideas'}
      </p>
      <footer>
        <button type="button" className="note-reminder-ignore" onClick={dismiss}>Ignorar por esta sesión</button>
        {status === 'saved'
          ? <button type="button" className="save-button" onClick={openIdeas}>Ver en Ideas</button>
          : <button type="button" className="save-button" disabled={status === 'saving' || !text.trim()} onClick={() => void save()}>Guardar en Ideas</button>}
      </footer>
    </section>}
  </div>
})
