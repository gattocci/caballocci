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
  intersectCaptureRects,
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
}

type OverlaySession = {
  windows: OverlayWindowEntry[]
  displays: CaptureDisplay[]
  virtualBounds: CaptureRect
  frame: CaptureRect
  options: CaptureOptions
  settled: boolean
  settle(value: CaptureSelection | null): void
  composeResolvers: Map<string, { resolve(dataUrl: string): void; reject(error: Error): void }>
}

let overlaySession: OverlaySession | null = null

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

function findCoordinatorDisplay(frame: CaptureRect, displays: CaptureDisplay[]) {
  let best = displays.find(display => display.primary) || displays[0]!
  let bestArea = -1
  for (const display of displays) {
    const intersection = intersectCaptureRects(frame, display.bounds)
    const area = intersection ? intersection.width * intersection.height : 0
    if (area > bestArea) {
      best = display
      bestArea = area
    }
  }
  return best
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

function requestCompose(session: OverlaySession, entry: OverlayWindowEntry, job: CaptureComposeJob) {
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

function broadcastOverlay(session: OverlaySession, channel: string, payload?: unknown, except?: OverlayWindowEntry) {
  for (const entry of session.windows) {
    if (entry === except || entry.window.isDestroyed()) continue
    if (payload === undefined) entry.window.webContents.send(channel)
    else entry.window.webContents.send(channel, payload)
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

  ipcMain.handle('capture-overlay:ready', event => {
    const { entry } = assertOverlaySender(event)
    const win = entry.window
    if (win.isDestroyed()) return
    win.setBounds(entry.display.bounds)
    if (entry.coordinator) {
      if (!win.isVisible()) win.show()
      win.focus()
      win.moveTop()
    } else if (!win.isVisible()) {
      win.showInactive()
    }
  })

  ipcMain.handle('capture-overlay:update-frame', (event, rect) => {
    const { session, entry } = assertOverlaySender(event)
    const validated = validateCaptureRect(rect)
    session.frame = validated
    broadcastOverlay(session, 'capture-overlay:frame', validated, entry)
  })

  ipcMain.handle('capture-overlay:update-options', (event, options) => {
    const { session, entry } = assertOverlaySender(event)
    const validated = validateCaptureOptions(options)
    session.options = validated
    broadcastOverlay(session, 'capture-overlay:options', validated, entry)
  })

  ipcMain.handle('capture-overlay:begin-confirm', event => {
    const { session, entry } = assertOverlaySender(event)
    broadcastOverlay(session, 'capture-overlay:lock', undefined, entry)
  })

  ipcMain.handle('capture-overlay:unlock', event => {
    const { session } = assertOverlaySender(event)
    broadcastOverlay(session, 'capture-overlay:unlock')
  })

  ipcMain.handle('capture-overlay:request-confirm', event => {
    const { session } = assertOverlaySender(event)
    const coordinator = session.windows.find(entry => entry.coordinator && !entry.window.isDestroyed())
    if (!coordinator) throw new Error('La ventana de captura ya no está disponible.')
    coordinator.window.setBounds(coordinator.display.bounds)
    if (!coordinator.window.isVisible()) coordinator.window.show()
    coordinator.window.moveTop()
    coordinator.window.focus()
    coordinator.window.webContents.send('capture-overlay:confirm-requested')
  })

  ipcMain.handle('capture-overlay:confirm', (event, rect, options) => {
    const { session } = assertOverlaySender(event)
    const validatedRect = validateCaptureRect(rect)
    const validatedOptions = validateCaptureOptions(options)
    session.frame = validatedRect
    session.options = validatedOptions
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

  const persistCapture = (buffer: Buffer, format: CaptureFormat, project: string, postId: string) => {
    const extension = format === 'png' ? '.png' : format === 'jpeg' ? '.jpg' : '.webp'
    const folder = ensurePostMediaFolder(project, postId)
    const stamp = captureTimestamp()
    let filePath = ''
    for (let index = 1; index < 10_000; index += 1) {
      const suffix = index === 1 ? '' : `-${index}`
      const candidate = path.join(folder, `captura-${stamp}${suffix}${extension}`)
      try {
        fs.writeFileSync(candidate, buffer, { flag: 'wx' })
        filePath = candidate
        break
      } catch (error) {
        if (fileErrorCode(error) === 'EEXIST') continue
        throw error
      }
    }
    if (!filePath) throw new Error('No se pudo encontrar un nombre disponible para la captura.')
    try {
      const stat = fs.statSync(filePath)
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
      try { fs.unlinkSync(filePath) } catch { /* Best-effort cleanup if the database could not register the capture. */ }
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
    const pieces: CaptureComposePiece[] = []
    for (const piece of plan.pieces) {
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
      pieces.push({ dataUrl: cropped.toDataURL(), dest: piece.dest })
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
    const coordinatorDisplay = findCoordinatorDisplay(frame, displays)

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
      settle(value) {
        if (session.settled) return
        session.settled = true
        resolveSelection(value)
      },
      composeResolvers: new Map(),
    }

    let fallbackTimer: NodeJS.Timeout | undefined
    try {
      for (const display of displays) {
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
        const entry: OverlayWindowEntry = { window, display, coordinator: display.id === coordinatorDisplay.id }
        windows.push(entry)
        window.on('closed', () => {
          if (!session.settled) session.settle(null)
        })
      }
      overlaySession = session
      const captureUrl = devServerUrl
        ? new URL('capture.html', devServerUrl.endsWith('/') ? devServerUrl : `${devServerUrl}/`).href
        : null
      const loadings = windows.map(entry => (
        captureUrl ? entry.window.loadURL(captureUrl) : entry.window.loadFile(captureHtmlPath)
      ))
      void Promise.all(loadings).then(() => {
        fallbackTimer = setTimeout(() => {
          for (const entry of windows) {
            if (entry.window.isDestroyed() || entry.window.isVisible()) continue
            entry.window.setBounds(entry.display.bounds)
            if (entry.coordinator) {
              entry.window.show()
              entry.window.focus()
              entry.window.moveTop()
            } else {
              entry.window.showInactive()
            }
          }
        }, 2_500)
      }).catch(() => undefined)
      await Promise.all(loadings)
      const selection = await selectionPromise
      if (!selection) return null
      database.savePreferences({
        [CAPTURE_FRAME_PREFERENCE_KEY]: JSON.stringify(selection.rect),
        [CAPTURE_OPTIONS_PREFERENCE_KEY]: JSON.stringify(selection.options),
      })
      for (const entry of windows) {
        if (!entry.window.isDestroyed()) entry.window.hide()
      }
      const mainWindow = getMainWindow()
      const restoreMain = Boolean(selection.options.hideApp && mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible())
      if (restoreMain) mainWindow?.hide()
      try {
        await delay(180)
        const composeEntry = windows.find(entry => entry.coordinator) || windows[0]
        if (!composeEntry) throw new Error('No hay una ventana disponible para componer la captura.')
        const buffer = await captureAndEncode(selection.rect, selection.options, displays, session, composeEntry)
        return persistCapture(buffer, selection.options.format, project, postId)
      } finally {
        if (restoreMain && mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.show()
          mainWindow.focus()
        }
      }
    } finally {
      if (fallbackTimer) clearTimeout(fallbackTimer)
      for (const pending of session.composeResolvers.values()) pending.reject(new Error('La captura se canceló antes de terminar.'))
      session.composeResolvers.clear()
      for (const entry of windows) {
        if (!entry.window.isDestroyed()) entry.window.destroy()
      }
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
