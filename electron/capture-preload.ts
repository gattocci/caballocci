import { contextBridge, ipcRenderer } from 'electron'
import type { CaptureComposeJob, CaptureOptions, CaptureRect } from './capture-frame'

function subscribe<T>(channel: string, listener: (payload: T) => void) {
  const handler = (_event: Electron.IpcRendererEvent, payload: T) => listener(payload)
  ipcRenderer.on(channel, handler)
  return () => { ipcRenderer.removeListener(channel, handler) }
}

contextBridge.exposeInMainWorld('captureOverlay', {
  context: () => ipcRenderer.invoke('capture-overlay:context'),
  ready: () => ipcRenderer.invoke('capture-overlay:ready'),
  updateFrame: (rect: CaptureRect) => ipcRenderer.invoke('capture-overlay:update-frame', rect),
  updateOptions: (options: CaptureOptions) => ipcRenderer.invoke('capture-overlay:update-options', options),
  setHotspots: (rects: CaptureRect[]) => ipcRenderer.invoke('capture-overlay:set-hotspots', rects),
  setDragging: (dragging: boolean) => ipcRenderer.invoke('capture-overlay:set-dragging', dragging),
  setDrawMode: (enabled: boolean) => ipcRenderer.invoke('capture-overlay:set-draw-mode', enabled),
  beginConfirm: (options: CaptureOptions) => ipcRenderer.invoke('capture-overlay:begin-confirm', options),
  unlock: () => ipcRenderer.invoke('capture-overlay:unlock'),
  requestConfirm: () => ipcRenderer.invoke('capture-overlay:request-confirm'),
  confirm: (rect: CaptureRect, options: CaptureOptions) => ipcRenderer.invoke('capture-overlay:confirm', rect, options),
  cancel: () => ipcRenderer.invoke('capture-overlay:cancel'),
  onFrame: (listener: (rect: CaptureRect) => void) => subscribe('capture-overlay:frame', listener),
  onOptions: (listener: (options: CaptureOptions) => void) => subscribe('capture-overlay:options', listener),
  onLock: (listener: () => void) => subscribe<void>('capture-overlay:lock', listener),
  onUnlock: (listener: () => void) => subscribe<void>('capture-overlay:unlock', listener),
  onDrawMode: (listener: (enabled: boolean) => void) => subscribe('capture-overlay:draw-mode', listener),
  onReset: (listener: () => void) => subscribe<void>('capture-overlay:reset', listener),
  onConfirmRequested: (listener: () => void) => subscribe<void>('capture-overlay:confirm-requested', listener),
  onComposeRequest: (listener: (job: CaptureComposeJob) => void) => subscribe('capture-overlay:compose', listener),
  composeResult: (id: string, dataUrl: string) => ipcRenderer.invoke('capture-overlay:compose-result', id, dataUrl, ''),
  composeError: (id: string, message: string) => ipcRenderer.invoke('capture-overlay:compose-result', id, '', message),
})
