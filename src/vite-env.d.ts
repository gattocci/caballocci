/// <reference types="vite/client" />
import type { ElectronAPI } from './shared/types'
import type { CaptureComposeJob, CaptureDisplay, CaptureOptions, CaptureRect } from '../electron/capture-frame'
declare global {
  interface Window {
    planner: ElectronAPI
    captureOverlay: {
      context(): Promise<{
        display: CaptureDisplay
        displays: CaptureDisplay[]
        virtualBounds: CaptureRect
        frame: CaptureRect
        options: CaptureOptions
        coordinator: boolean
      }>
      ready(): Promise<void>
      updateFrame(rect: CaptureRect): Promise<void>
      updateOptions(options: CaptureOptions): Promise<void>
      setHotspots(rects: CaptureRect[]): Promise<void>
      setDragging(dragging: boolean): Promise<void>
      setDrawMode(enabled: boolean): Promise<void>
      beginConfirm(options: CaptureOptions): Promise<void>
      unlock(): Promise<void>
      requestConfirm(): Promise<void>
      confirm(rect: CaptureRect, options: CaptureOptions): Promise<void>
      cancel(): Promise<void>
      onFrame(listener: (rect: CaptureRect) => void): () => void
      onOptions(listener: (options: CaptureOptions) => void): () => void
      onLock(listener: () => void): () => void
      onUnlock(listener: () => void): () => void
      onDrawMode(listener: (enabled: boolean) => void): () => void
      onReset(listener: () => void): () => void
      onConfirmRequested(listener: () => void): () => void
      onComposeRequest(listener: (job: CaptureComposeJob) => void): () => void
      composeResult(id: string, dataUrl: string): Promise<void>
      composeError(id: string, message: string): Promise<void>
    }
  }
}
export {}
