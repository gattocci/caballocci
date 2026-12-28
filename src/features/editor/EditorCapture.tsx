import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Check, Clipboard, FolderOpen, LoaderCircle, RefreshCw, X } from 'lucide-react'
import { reportAppError } from '../../app/errors'
import type { MediaAsset } from '../../shared/types'
import './editor-capture.css'

export function EditorCapture({ postId, project, onCaptured }: { postId?: string; project: string; onCaptured(asset: MediaAsset): void }) {
  const [busy, setBusy] = useState(false)
  const [asset, setAsset] = useState<MediaAsset | null>(null)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  const capture = async () => {
    if (!postId || busy) return
    setBusy(true)
    setFeedback('')
    setError('')
    try {
      const captured = await window.planner.capture.run(postId, project)
      if (!captured) return
      setAsset(captured)
      onCaptured(captured)
    } catch (captureError) {
      reportAppError(captureError, 'No se pudo guardar la captura de pantalla')
      setError(captureError instanceof Error ? captureError.message : 'No se pudo guardar la captura de pantalla.')
    } finally {
      setBusy(false)
    }
  }

  const copyImage = async () => {
    if (!asset) return
    setFeedback('')
    try {
      await window.planner.capture.copyImage(asset.id)
      setFeedback('Copiada al portapapeles')
    } catch (copyError) {
      reportAppError(copyError, 'No se pudo copiar la captura')
      setFeedback('No se pudo copiar')
    }
  }

  const reveal = async () => {
    if (!asset) return
    try {
      await window.planner.media.reveal(asset.id)
    } catch (revealError) {
      reportAppError(revealError, 'No se pudo abrir la ubicación de la captura')
    }
  }

  const closeToast = () => {
    setAsset(null)
    setFeedback('')
    setError('')
  }

  return <>
    <button
      type="button"
      className="media-capture-button"
      disabled={!postId || busy}
      onClick={() => void capture()}
      aria-label="Capturar pantalla en la carpeta de esta publicación"
      title="Capturar pantalla (marco fijo)"
    >
      {busy ? <LoaderCircle size={18} className="media-capture-spinner" aria-hidden="true" /> : <Camera size={18} aria-hidden="true" />}
    </button>
    {(asset || error) && createPortal(
      <div className={'capture-toast' + (error ? ' error' : '')} role={error ? 'alert' : 'status'} aria-live="polite">
        <div className="capture-toast-heading">
          {error ? <X size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
          <span>
            <strong>{error ? 'No se guardó la captura' : 'Captura guardada'}</strong>
            <small>{error || asset?.name}</small>
          </span>
          <button type="button" className="capture-toast-close" aria-label="Cerrar aviso" onClick={closeToast}><X size={14} /></button>
        </div>
        {!error && asset && <div className="capture-toast-actions">
          <button type="button" onClick={() => void copyImage()}><Clipboard size={13} aria-hidden="true" />Copiar</button>
          <button type="button" onClick={() => void reveal()}><FolderOpen size={13} aria-hidden="true" />Abrir carpeta</button>
          <button type="button" onClick={() => void capture()} disabled={busy}><RefreshCw size={13} aria-hidden="true" />Repetir</button>
        </div>}
        {feedback && <p className="capture-toast-feedback">{feedback}</p>}
      </div>,
      document.body,
    )}
  </>
}
