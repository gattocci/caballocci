import { BrowserWindow, clipboard, desktopCapturer, ipcMain, nativeImage, screen, type DesktopCapturerSource, type IpcMainInvokeEvent } from 'electron'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { PlannerDatabase } from './database'
import { validateArgumentCount, validateCaptureOptions, validateCaptureRect, validateId, validateProject } from './ipc-validation'
import { validImageData } from './media-ipc-handlers'
import {
  CAPTURE_FRAME_PREFERENCE_KEY,
  CAPTURE_OPTIONS_PREFERENCE_KEY,
  MAX_CAPTURE_DIMENSION,
  MAX_CAPTURE_PIXELS,
  displayPhysicalSize,
  parseCaptureOptions,
  parseCaptureRect,
  planCapture,
  resolveCaptureFrame,
  unionCaptureRects,
  type CaptureComposeJob,
  type CaptureComposePiece,
  type CaptureDisplay,
  type CaptureFormat,
  type CaptureOptions,
  type CaptureRect,
} from './capture-frame'

type ScreenshotIpcDependencies = {
  database: PlannerDatabase
  getMainWindow(): BrowserWindow | null
  ensurePostMediaFolder(project: string, postId: string): string
  handle(channel: string, callback: (args: unknown[], event: IpcMainInvokeEvent) => unknown): void
  devServerUrl?: string
  captureHtmlPath: string
}

type CaptureSelection = { rect: CaptureRect; options: CaptureOptions }

type OverlayWindowEntry = {
  window: BrowserWindow
  display: CaptureDisplay
  coordinator: boolean
  /** true cuando la ventana ignora el ratón y deja pasar los clics al escritorio. */
  ignoreMouse: boolean
  /** Zonas de la ventana que deben recibir el ratón: bordes, tiradores, asa y barra. */
  hotspots: CaptureRect[]
  ready: boolean
}

type OverlaySession = {
  windows: OverlayWindowEntry[]
  displays: CaptureDisplay[]
  virtualBounds: CaptureRect
  frame: CaptureRect
  options: CaptureOptions
  settled: boolean
  preparing: boolean
  drawMode: boolean
  /** Ventana que está arrastrando el marco o un tirador y debe seguir recibiendo el ratón. */
  dragEntry: OverlayWindowEntry | null
  readyResolvers: Array<() => void>
  mainHidden: boolean
  hideMainPromise: Promise<void> | null
  settle(value: CaptureSelection | null): void
  composeResolvers: Map<string, { resolve(dataUrl: string): void; reject(error: Error): void }>
}

let overlaySession: OverlaySession | null = null
/** Ventanas del overlay reutilizables entre capturas, indexadas por monitor. */
const overlayPool = new Map<number, BrowserWindow>()

function delay(milliseconds: number) {
  return new Promise<void>(resolve => setTimeout(resolve, milliseconds))
}

function readDisplays(): CaptureDisplay[] {
  const primary = screen.getPrimaryDisplay()
  return screen.getAllDisplays().map(display => ({
    id: display.id,
    bounds: {
      x: display.bounds.x,
      y: display.bounds.y,
      width: display.bounds.width,
      height: display.bounds.height,
    },
    scaleFactor: display.scaleFactor,
    primary: display.id === primary.id,
  }))
}

/**
 * La barra de captura se queda en el monitor donde está el cursor al abrirla
 * (donde se pulsó el botón), no salta al monitor que ocupe el marco.
 */
function findCoordinatorDisplay(displays: CaptureDisplay[]) {
  try {
    const nearest = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    const match = displays.find(display => display.id === nearest.id)
    if (match) return match
  } catch { /* Si falla la consulta del cursor, se usa el monitor principal. */ }
  return displays.find(display => display.primary) || displays[0]!
}

function fileErrorCode(error: unknown) {
  return error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : ''
}

function captureTimestamp(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`
}

function findDisplaySource(sources: DesktopCapturerSource[], displays: CaptureDisplay[], displayId: number) {
  const matched = sources.find(candidate => candidate.display_id && String(candidate.display_id) === String(displayId))
  if (matched) return matched
  if (sources.length === 1) return sources[0]
  const index = displays.findIndex(display => display.id === displayId)
  if (index >= 0 && sources.length === displays.length) return sources[index]
  return undefined
}

function decodeCaptureDataUrl(dataUrl: string, format: CaptureFormat) {
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl)
  if (!match) throw new Error('La captura devolvió una imagen no válida.')
  const expectedMime = format === 'png' ? 'png' : format === 'jpeg' ? 'jpeg' : 'webp'
  if (match[1] !== expectedMime) throw new Error('El formato de la captura no coincide con el solicitado.')
  const buffer = Buffer.from(match[2]!.replace(/\s+/g, ''), 'base64')
  const extension = format === 'png' ? '.png' : format === 'jpeg' ? '.jpg' : '.webp'
  if (!buffer.length || !validImageData(extension, buffer)) throw new Error('La captura generada no tiene un formato de imagen válido.')
  return buffer
}

function pointInRect(point: { x: number; y: number }, rect: CaptureRect) {
  return point.x >= rect.x && point.x < rect.x + rect.width && point.y >= rect.y && point.y < rect.y + rect.height
}

/**
 * Convierte las ventanas del overlay en ventanas clicables solo cuando el cursor está
 * sobre una de sus zonas activas (bordes, tiradores, asa de mover o barra). El interior
 * del marco y el resto del escritorio dejan pasar los clics a las aplicaciones de detrás.
 * Durante el modo "nuevo marco", un arrastre activo o la cuenta atrás se fuerza el estado
 * necesario para dibujar, arrastrar o preparar la escena.
 */
function updateOverlayInteractivity(session: OverlaySession) {
  if (overlaySession !== session || session.settled) return
  let cursor: { x: number; y: number } | null = null
  try {
    cursor = screen.getCursorScreenPoint()
  } catch {
    cursor = null
  }
  for (const entry of session.windows) {
    if (entry.window.isDestroyed()) continue
    let ignore = true
    if (session.preparing) ignore = true
    else if (session.drawMode) ignore = false
    else if (session.dragEntry === entry) ignore = false
    else ignore = !(cursor && entry.hotspots.some(rect => pointInRect(cursor, rect)))
    if (entry.ignoreMouse === ignore) continue
    entry.ignoreMouse = ignore
    entry.window.setIgnoreMouseEvents(ignore, { forward: process.platform !== 'linux' })
  }
}

function showOverlayEntry(entry: OverlayWindowEntry, focus: boolean) {
  const win = entry.window
  if (win.isDestroyed()) return
  win.setBounds(entry.display.bounds)
  if (!win.isVisible()) {
    if (focus && entry.coordinator) win.show()
    else win.showInactive()
  }
  if (focus && entry.coordinator) {
    win.focus()
    win.moveTop()
  }
}

function waitForOverlayReady(session: OverlaySession, timeoutMs = 2_500) {
  if (session.windows.every(entry => entry.ready)) return Promise.resolve()
  return new Promise<void>(resolve => {
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(finish, timeoutMs)
    session.readyResolvers.push(finish)
  })
}

function notifyOverlayReady(session: OverlaySession, entry: OverlayWindowEntry) {
  entry.ready = true
  if (!session.windows.every(item => item.ready)) return
  const resolvers = session.readyResolvers.splice(0)
  for (const resolve of resolvers) resolve()
}

/** Oculta una ventana y espera al evento `hide` (con comprobación directa de visibilidad). */
function hideWindowAndWait(win: BrowserWindow | null | undefined) {
  if (!win || win.isDestroyed() || !win.isVisible()) return Promise.resolve()
  return new Promise<void>(resolve => {
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      win.removeListener('hide', finish)
      resolve()
    }
    const timer = setTimeout(finish, 500)
    win.once('hide', finish)
    win.hide()
    if (!win.isVisible()) finish()
  })
}

/** Deja pasar dos fotogramas para que el compositor pinte el escritorio ya sin el overlay. */
async function waitForCompositorFrames() {
  await delay(16)
  await delay(16)
}

function hideMainForSession(session: OverlaySession, mainWindow: BrowserWindow | null) {
  if (session.hideMainPromise) return session.hideMainPromise
  if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.isVisible()) {
    session.hideMainPromise = Promise.resolve()
    return session.hideMainPromise
  }
  session.mainHidden = true
  session.hideMainPromise = hideWindowAndWait(mainWindow)
  return session.hideMainPromise
}

async function restoreMainForSession(session: OverlaySession, mainWindow: BrowserWindow | null, focus = true, ensureVisible = false) {
  if (session.hideMainPromise) {
    try { await session.hideMainPromise } catch { /* La restauración se intenta igualmente. */ }
    session.hideMainPromise = null
  }
  const shouldShow = session.mainHidden || ensureVisible
  session.mainHidden = false
  if (!shouldShow || !mainWindow || mainWindow.isDestroyed()) return
  if (!mainWindow.isVisible()) {
    if (focus) mainWindow.show()
    else mainWindow.showInactive()
  }
  if (focus) mainWindow.focus()
}

function broadcastOverlay(session: OverlaySession, channel: string, payload?: unknown, except?: OverlayWindowEntry) {
  for (const entry of session.windows) {
    if (entry === except || entry.window.isDestroyed()) continue
    if (payload === undefined) entry.window.webContents.send(channel)
    else entry.window.webContents.send(channel, payload)
  }
}

export function destroyScreenshotOverlayPool() {
  for (const win of overlayPool.values()) {
    if (!win.isDestroyed()) win.destroy()
  }
  overlayPool.clear()
}

function pruneOverlayPool(displays: CaptureDisplay[]) {
  const activeIds = new Set(displays.map(display => display.id))
  for (const [displayId, win] of overlayPool) {
    if (activeIds.has(displayId) && !win.isDestroyed()) continue
    overlayPool.delete(displayId)
    if (!win.isDestroyed()) win.destroy()
  }
}

export function registerScreenshotIpcHandlers({ database, getMainWindow, ensurePostMediaFolder, handle, devServerUrl, captureHtmlPath }: ScreenshotIpcDependencies) {
  const assertOverlaySender = (event: IpcMainInvokeEvent) => {
    const session = overlaySession
    if (!session) throw new Error('Solicitud de captura rechazada')
    const entry = session.windows.find(item => (
      !item.window.isDestroyed() &&
      event.sender === item.window.webContents &&
      event.senderFrame === item.window.webContents.mainFrame
    ))
    if (!entry) throw new Error('Solicitud de captura rechazada')
    return { session, entry }
  }

  const createOverlayWindow = (display: CaptureDisplay) => {
    const window = new BrowserWindow({
      x: display.bounds.x,
      y: display.bounds.y,
      width: Math.max(1, display.bounds.width),
      height: Math.max(1, display.bounds.height),
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      hasShadow: false,
      show: false,
      title: 'Captura de pantalla',
      webPreferences: {
        preload: path.join(__dirname, 'capture-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        backgroundThrottling: false,
      },
    })
    window.setAlwaysOnTop(true, 'screen-saver')
    if (process.platform === 'darwin') window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', event => event.preventDefault())
    window.on('closed', () => {
      const session = overlaySession
      if (!session || session.settled) return
      if (session.windows.some(entry => entry.window === window)) session.settle(null)
    })
    window.webContents.on('render-process-gone', () => {
      const session = overlaySession
      if (session && !session.settled && session.windows.some(entry => entry.window === window)) session.settle(null)
    })
    return window
  }

  ipcMain.handle('capture-overlay:context', event => {
    const { session, entry } = assertOverlaySender(event)
    return {
      display: entry.display,
      displays: session.displays,
      virtualBounds: session.virtualBounds,
      frame: { ...session.frame },
      options: { ...session.options },
      coordinator: entry.coordinator,
    }
  })

  ipcMain.handle('capture-overlay:ready', async event => {
    const { session, entry } = assertOverlaySender(event)
    // Si caballocci debe ocultarse, se hace antes de mostrar el overlay para evitar parpadeos.
    if (session.options.hideApp) await hideMainForSession(session, getMainWindow())
    if (session.settled) return
    showOverlayEntry(entry, true)
    notifyOverlayReady(session, entry)
    updateOverlayInteractivity(session)
  })

  ipcMain.handle('capture-overlay:update-frame', (event, rect) => {
    const { session, entry } = assertOverlaySender(event)
    const validated = validateCaptureRect(rect)
    session.frame = validated
    broadcastOverlay(session, 'capture-overlay:frame', validated, entry)
    updateOverlayInteractivity(session)
  })

  ipcMain.handle('capture-overlay:update-options', async (event, options) => {
    const { session, entry } = assertOverlaySender(event)
    const validated = validateCaptureOptions(options)
    const hideChanged = validated.hideApp !== session.options.hideApp
    session.options = validated
    broadcastOverlay(session, 'capture-overlay:options', validated, entry)
    if (!hideChanged || session.preparing || session.settled) return
    if (validated.hideApp) await hideMainForSession(session, getMainWindow())
    else await restoreMainForSession(session, getMainWindow(), false, true)
    updateOverlayInteractivity(session)
  })

  ipcMain.handle('capture-overlay:set-hotspots', (event, rects) => {
    const { session, entry } = assertOverlaySender(event)
    if (!Array.isArray(rects) || rects.length > 64) throw new TypeError('Argumento IPC no valido: capture.hotspots')
    entry.hotspots = rects.map(rect => validateCaptureRect(rect, 'capture.hotspot'))
    updateOverlayInteractivity(session)
  })

  ipcMain.handle('capture-overlay:set-dragging', (event, dragging) => {
    const { session, entry } = assertOverlaySender(event)
    if (typeof dragging !== 'boolean') throw new TypeError('Argumento IPC no valido: capture.dragging')
    if (dragging) session.dragEntry = entry
    else if (session.dragEntry === entry) session.dragEntry = null
    updateOverlayInteractivity(session)
  })

  ipcMain.handle('capture-overlay:set-draw-mode', (event, enabled) => {
    const { session } = assertOverlaySender(event)
    if (typeof enabled !== 'boolean') throw new TypeError('Argumento IPC no valido: capture.drawMode')
    if (session.preparing || session.settled) return
    session.drawMode = enabled
    broadcastOverlay(session, 'capture-overlay:draw-mode', enabled)
    updateOverlayInteractivity(session)
  })

  ipcMain.handle('capture-overlay:begin-confirm', async (event, options) => {
    const { session, entry } = assertOverlaySender(event)
    if (!entry.coordinator) throw new Error('Solicitud de captura rechazada')
    const validated = validateCaptureOptions(options)
    session.options = validated
    if (session.preparing) return
    session.preparing = true
    session.drawMode = false
    session.dragEntry = null
    broadcastOverlay(session, 'capture-overlay:draw-mode', false)
    broadcastOverlay(session, 'capture-overlay:lock')
    updateOverlayInteractivity(session)
    if (validated.hideApp) await hideMainForSession(session, getMainWindow())
    else await restoreMainForSession(session, getMainWindow(), false, true)
  })

  ipcMain.handle('capture-overlay:unlock', event => {
    const { session } = assertOverlaySender(event)
    if (session.settled) return
    session.preparing = false
    broadcastOverlay(session, 'capture-overlay:unlock')
    updateOverlayInteractivity(session)
  })

  ipcMain.handle('capture-overlay:request-confirm', event => {
    const { session } = assertOverlaySender(event)
    const coordinator = session.windows.find(entry => entry.coordinator && !entry.window.isDestroyed())
    if (!coordinator) throw new Error('La ventana de captura ya no está disponible.')
    showOverlayEntry(coordinator, true)
    coordinator.window.webContents.send('capture-overlay:confirm-requested')
  })

  ipcMain.handle('capture-overlay:confirm', (event, rect, options) => {
    const { session } = assertOverlaySender(event)
    const validatedRect = validateCaptureRect(rect)
    const validatedOptions = validateCaptureOptions(options)
    session.frame = validatedRect
    session.options = validatedOptions
    session.drawMode = false
    session.dragEntry = null
    session.settle({ rect: validatedRect, options: validatedOptions })
  })

  ipcMain.handle('capture-overlay:cancel', event => {
    const { session } = assertOverlaySender(event)
    session.settle(null)
  })

  ipcMain.handle('capture-overlay:compose-result', (event, id, dataUrl, errorMessage) => {
    const { session } = assertOverlaySender(event)
    if (typeof id !== 'string' || id.length > 128) throw new TypeError('Argumento IPC no valido: capture.composeResult')
    const pending = session.composeResolvers.get(id)
    if (!pending) return
    session.composeResolvers.delete(id)
    if (typeof errorMessage === 'string' && errorMessage) {
      pending.reject(new Error(errorMessage.slice(0, 500)))
      return
    }
    if (typeof dataUrl !== 'string' || dataUrl.length > 200 * 1024 * 1024 || !dataUrl.startsWith('data:image/')) {
      pending.reject(new Error('La captura devolvió una imagen no válida.'))
      return
    }
    pending.resolve(dataUrl)
  })

  const persistCapture = async (buffer: Buffer, format: CaptureFormat, project: string, postId: string) => {
    const extension = format === 'png' ? '.png' : format === 'jpeg' ? '.jpg' : '.webp'
    const folder = ensurePostMediaFolder(project, postId)
    const stamp = captureTimestamp()
    let filePath = ''
    for (let index = 1; index < 10_000; index += 1) {
      const suffix = index === 1 ? '' : `-${index}`
      const candidate = path.join(folder, `captura-${stamp}${suffix}${extension}`)
      try {
        await fs.promises.writeFile(candidate, buffer, { flag: 'wx' })
        filePath = candidate
        break
      } catch (error) {
        if (fileErrorCode(error) === 'EEXIST') continue
        throw error
      }
    }
    if (!filePath) throw new Error('No se pudo encontrar un nombre disponible para la captura.')
    try {
      const stat = await fs.promises.stat(filePath)
      const asset = {
        id: randomUUID(),
        name: path.basename(filePath),
        path: filePath,
        kind: 'image',
        size: stat.size,
        mode: 'copy',
      }
      database.saveMedia([asset])
      return { id: asset.id, name: asset.name, kind: 'image' as const, size: asset.size, mode: 'copy' as const }
    } catch (error) {
      try { await fs.promises.unlink(filePath) } catch { /* Best-effort cleanup if the database could not register the capture. */ }
      throw error
    }
  }

  const captureAndEncode = async (rect: CaptureRect, options: CaptureOptions, displays: CaptureDisplay[], session: OverlaySession, composeEntry: OverlayWindowEntry) => {
    const plan = planCapture(rect, displays)
    if (!plan.pieces.length) throw new Error('El marco no está sobre ningún monitor.')
    if (plan.width > MAX_CAPTURE_DIMENSION || plan.height > MAX_CAPTURE_DIMENSION || plan.width * plan.height > MAX_CAPTURE_PIXELS) {
      throw new Error('El marco es demasiado grande para una sola imagen.')
    }
    const displayIds = [...new Set(plan.pieces.map(piece => piece.displayId))]
    const captured = new Map<number, { thumbnail: Electron.NativeImage; actual: { width: number; height: number } }>()
    await Promise.all(displayIds.map(async displayId => {
      const display = displays.find(item => item.id === displayId)
      if (!display) throw new Error('No se encontró uno de los monitores del marco.')
      const physical = displayPhysicalSize(display)
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: physical,
        fetchWindowIcons: false,
      })
      const source = findDisplaySource(sources, displays, displayId)
      if (!source || source.thumbnail.isEmpty()) throw new Error('No se pudo capturar uno de los monitores del marco.')
      const actual = source.thumbnail.getSize()
      if (actual.width < 1 || actual.height < 1) throw new Error('No se pudo leer la captura del monitor.')
      captured.set(displayId, { thumbnail: source.thumbnail, actual })
    }))
    const cropCapturedPiece = (piece: (typeof plan.pieces)[number]) => {
      const source = captured.get(piece.displayId)
      if (!source) throw new Error('No se pudo capturar uno de los monitores del marco.')
      const { thumbnail, actual } = source
      const ratioX = actual.width / piece.sourceSize.width
      const ratioY = actual.height / piece.sourceSize.height
      const cropX = Math.max(0, Math.min(actual.width - 1, Math.round(piece.sourceCrop.x * ratioX)))
      const cropY = Math.max(0, Math.min(actual.height - 1, Math.round(piece.sourceCrop.y * ratioY)))
      const cropRight = Math.max(cropX + 1, Math.min(actual.width, Math.round((piece.sourceCrop.x + piece.sourceCrop.width) * ratioX)))
      const cropBottom = Math.max(cropY + 1, Math.min(actual.height, Math.round((piece.sourceCrop.y + piece.sourceCrop.height) * ratioY)))
      const cropped = thumbnail.crop({ x: cropX, y: cropY, width: cropRight - cropX, height: cropBottom - cropY })
      if (cropped.isEmpty()) throw new Error('No se pudo recortar la captura del monitor.')
      return cropped
    }

    // Un solo monitor y PNG/JPEG: se codifica directamente con nativeImage y se evita el viaje al renderer.
    if (plan.pieces.length === 1 && options.format !== 'webp') {
      const piece = plan.pieces[0]!
      let cropped = cropCapturedPiece(piece)
      const size = cropped.getSize()
      if (size.width !== plan.width || size.height !== plan.height) {
        cropped = cropped.resize({ width: plan.width, height: plan.height, quality: 'best' })
      }
      const buffer = options.format === 'png' ? cropped.toPNG() : cropped.toJPEG(Math.min(100, Math.max(1, Math.round(options.quality))))
      const extension = options.format === 'png' ? '.png' : '.jpg'
      if (!buffer.length || !validImageData(extension, buffer)) throw new Error('La captura generada no tiene un formato de imagen válido.')
      return buffer
    }

    const pieces: CaptureComposePiece[] = []
    for (const piece of plan.pieces) {
      pieces.push({ dataUrl: cropCapturedPiece(piece).toDataURL(), dest: piece.dest })
    }
    const dataUrl = await requestCompose(session, composeEntry, {
      id: randomUUID(),
      width: plan.width,
      height: plan.height,
      pieces,
      format: options.format,
      quality: options.quality,
    })
    return decodeCaptureDataUrl(dataUrl, options.format)
  }

  const requestCompose = (session: OverlaySession, entry: OverlayWindowEntry, job: CaptureComposeJob) => {
    const win = entry.window
    if (win.isDestroyed()) return Promise.reject(new Error('La ventana de captura ya no está disponible.'))
    return new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(() => {
        if (!session.composeResolvers.delete(job.id)) return
        reject(new Error('La composición de la captura tardó demasiado.'))
      }, 30_000)
      session.composeResolvers.set(job.id, {
        resolve: dataUrl => {
          clearTimeout(timeout)
          resolve(dataUrl)
        },
        reject: error => {
          clearTimeout(timeout)
          reject(error)
        },
      })
      win.webContents.send('capture-overlay:compose', job)
    })
  }

  const runCapture = async (postId: string, project: string) => {
    if (overlaySession) throw new Error('Ya hay una captura de pantalla en curso.')
    const displays = readDisplays()
    if (!displays.length) throw new Error('No se detectaron monitores.')
    const virtualBounds = unionCaptureRects(displays.map(display => display.bounds))
    if (!virtualBounds) throw new Error('No se pudo calcular el área de los monitores.')
    const preferences = database.listPreferences()
    const frame = resolveCaptureFrame(parseCaptureRect(preferences[CAPTURE_FRAME_PREFERENCE_KEY]), displays, screen.getPrimaryDisplay().id)
    if (!frame) throw new Error('No se pudo preparar el marco de captura.')
    const options = parseCaptureOptions(preferences[CAPTURE_OPTIONS_PREFERENCE_KEY])
    const coordinatorDisplay = findCoordinatorDisplay(displays)
    pruneOverlayPool(displays)

    let resolveSelection!: (value: CaptureSelection | null) => void
    const selectionPromise = new Promise<CaptureSelection | null>(resolve => { resolveSelection = resolve })
    const windows: OverlayWindowEntry[] = []
    const session: OverlaySession = {
      windows,
      displays,
      virtualBounds,
      frame,
      options,
      settled: false,
      preparing: false,
      drawMode: false,
      dragEntry: null,
      readyResolvers: [],
      mainHidden: false,
      hideMainPromise: null,
      settle(value) {
        if (session.settled) return
        session.settled = true
        resolveSelection(value)
      },
      composeResolvers: new Map(),
    }

    const captureUrl = devServerUrl
      ? new URL('capture.html', devServerUrl.endsWith('/') ? devServerUrl : `${devServerUrl}/`).href
      : null
    const loadings: Array<Promise<void>> = []
    const reused: BrowserWindow[] = []
    for (const display of displays) {
      let window = overlayPool.get(display.id)
      if (!window || window.isDestroyed()) {
        window = createOverlayWindow(display)
        overlayPool.set(display.id, window)
        loadings.push(captureUrl ? window.loadURL(captureUrl) : window.loadFile(captureHtmlPath))
      } else {
        reused.push(window)
      }
      const entry: OverlayWindowEntry = { window, display, coordinator: display.id === coordinatorDisplay.id, ignoreMouse: true, hotspots: [], ready: false }
      windows.push(entry)
    }

    overlaySession = session
    for (const entry of windows) {
      if (entry.window.isDestroyed()) continue
      entry.window.setIgnoreMouseEvents(true, { forward: process.platform !== 'linux' })
    }
    const mousePoller = setInterval(() => updateOverlayInteractivity(session), 25)
    try {
      // Las ventanas nuevas se inicializan solas al terminar de cargar; las reutilizadas reciben un reinicio.
      for (const win of reused) win.webContents.send('capture-overlay:reset')
      await Promise.all(loadings)
      await waitForOverlayReady(session)
      // La opción "Ocultar caballocci" actúa ya al abrir la captura, no solo al pulsar Capturar.
      // El botón de la barra permite mostrarla u ocultarla al instante.
      if (session.options.hideApp) await hideMainForSession(session, getMainWindow())
      // Si por algún motivo el renderer no avisó, mostrar las ventanas igualmente.
      for (const entry of windows) {
        if (entry.window.isDestroyed() || entry.window.isVisible()) continue
        showOverlayEntry(entry, true)
      }
      updateOverlayInteractivity(session)
      const selection = await selectionPromise
      if (!selection) return null
      const savedPreferences: Record<string, string> = {
        [CAPTURE_OPTIONS_PREFERENCE_KEY]: JSON.stringify(selection.options),
      }
      if (selection.options.rememberFrame) savedPreferences[CAPTURE_FRAME_PREFERENCE_KEY] = JSON.stringify(selection.rect)
      database.savePreferences(savedPreferences)
      if (!selection.options.rememberFrame) database.removePreference(CAPTURE_FRAME_PREFERENCE_KEY)

      // Ocultar de forma determinista el overlay (y caballocci si corresponde) antes de capturar.
      await Promise.all(windows.map(entry => hideWindowAndWait(entry.window)))
      if (selection.options.hideApp) await hideMainForSession(session, getMainWindow())
      await waitForCompositorFrames()
      const composeEntry = windows.find(entry => entry.coordinator) || windows[0]
      if (!composeEntry) throw new Error('No hay una ventana disponible para componer la captura.')
      const buffer = await captureAndEncode(selection.rect, selection.options, displays, session, composeEntry)
      if (selection.options.copyToClipboard) {
        const image = nativeImage.createFromBuffer(buffer)
        if (image.isEmpty()) throw new Error('No se pudo preparar la captura para copiarla al portapapeles.')
        clipboard.writeImage(image)
      }
      return await persistCapture(buffer, selection.options.format, project, postId)
    } finally {
      clearInterval(mousePoller)
      for (const pending of session.composeResolvers.values()) pending.reject(new Error('La captura se canceló antes de terminar.'))
      session.composeResolvers.clear()
      for (const entry of windows) {
        if (entry.window.isDestroyed() || !entry.window.isVisible()) continue
        entry.window.hide()
      }
      await restoreMainForSession(session, getMainWindow())
      if (overlaySession === session) overlaySession = null
    }
  }

  handle('capture:run', async args => {
    validateArgumentCount(args, 2)
    const postId = validateId(args[0], 'post.id')
    const project = validateProject(args[1], 'project')
    if (!database.getPost(postId)) throw new Error('No se encontró la publicación para guardar la captura.')
    return runCapture(postId, project)
  })

  handle('capture:copy-image', args => {
    validateArgumentCount(args, 1)
    const assetId = validateId(args[0], 'media.id')
    const file = database.getMediaFile(assetId)
    if (!file || file.kind !== 'image') throw new Error('La captura ya no está disponible.')
    if (!path.isAbsolute(file.path) || !fs.existsSync(file.path)) throw new Error('El archivo de la captura ya no existe.')
    const image = nativeImage.createFromPath(file.path)
    if (image.isEmpty()) throw new Error('No se pudo leer la captura para copiarla.')
    clipboard.writeImage(image)
  })
}
