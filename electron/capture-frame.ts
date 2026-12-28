export type CaptureFormat = 'png' | 'jpeg' | 'webp'

export interface CaptureRect {
  x: number
  y: number
  width: number
  height: number
}

export interface CaptureDisplay {
  id: number
  bounds: CaptureRect
  scaleFactor: number
  primary?: boolean
}

export interface CaptureOptions {
  format: CaptureFormat
  quality: number
  delayMs: number
  hideApp: boolean
  copyToClipboard: boolean
  rememberFrame: boolean
}

export interface CapturePiece {
  displayId: number
  /** Recorte en píxeles físicos del monitor, relativo a su origen. */
  sourceCrop: CaptureRect
  /** Tamaño físico esperado del monitor antes de posibles miniaturas reducidas. */
  sourceSize: { width: number; height: number }
  /** Destino en la imagen final, en píxeles. */
  dest: CaptureRect
}

export interface CapturePlan {
  width: number
  height: number
  scale: number
  pieces: CapturePiece[]
}

export interface CaptureComposePiece {
  dataUrl: string
  dest: CaptureRect
}

export interface CaptureComposeJob {
  id: string
  width: number
  height: number
  pieces: CaptureComposePiece[]
  format: CaptureFormat
  quality: number
}

export const CAPTURE_FRAME_PREFERENCE_KEY = 'caballocci.capture.frame'
export const CAPTURE_OPTIONS_PREFERENCE_KEY = 'caballocci.capture.options'
export const MAX_CAPTURE_COORD = 1_000_000
export const MAX_CAPTURE_SIZE = 100_000
export const MAX_CAPTURE_DIMENSION = 32_767
export const MAX_CAPTURE_PIXELS = 100_000_000
export const MIN_CAPTURE_FRAME_SIZE = 8
export const CAPTURE_FORMATS: readonly CaptureFormat[] = ['png', 'jpeg', 'webp']
export const CAPTURE_DELAY_OPTIONS = [0, 3_000, 5_000] as const

export const DEFAULT_CAPTURE_OPTIONS: CaptureOptions = {
  format: 'png',
  quality: 90,
  delayMs: 0,
  hideApp: true,
  copyToClipboard: false,
  rememberFrame: true,
}

function isFiniteInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

export function isValidCaptureRect(value: unknown): value is CaptureRect {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const rect = value as Record<string, unknown>
  if (!isFiniteInteger(rect.x) || Math.abs(rect.x) > MAX_CAPTURE_COORD) return false
  if (!isFiniteInteger(rect.y) || Math.abs(rect.y) > MAX_CAPTURE_COORD) return false
  if (!isFiniteInteger(rect.width) || rect.width < 1 || rect.width > MAX_CAPTURE_SIZE) return false
  if (!isFiniteInteger(rect.height) || rect.height < 1 || rect.height > MAX_CAPTURE_SIZE) return false
  return true
}

export function parseCaptureRect(raw: string | null | undefined): CaptureRect | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return isValidCaptureRect(parsed) ? { x: parsed.x, y: parsed.y, width: parsed.width, height: parsed.height } : null
  } catch {
    return null
  }
}

export function parseCaptureOptions(raw: string | null | undefined): CaptureOptions {
  if (!raw) return { ...DEFAULT_CAPTURE_OPTIONS }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ...DEFAULT_CAPTURE_OPTIONS }
    const candidate = parsed as Record<string, unknown>
    return {
      format: typeof candidate.format === 'string' && CAPTURE_FORMATS.includes(candidate.format as CaptureFormat)
        ? candidate.format as CaptureFormat
        : DEFAULT_CAPTURE_OPTIONS.format,
      quality: isFiniteInteger(candidate.quality) && candidate.quality >= 1 && candidate.quality <= 100
        ? candidate.quality
        : DEFAULT_CAPTURE_OPTIONS.quality,
      delayMs: isFiniteInteger(candidate.delayMs) && candidate.delayMs >= 0 && candidate.delayMs <= 10_000
        ? candidate.delayMs
        : DEFAULT_CAPTURE_OPTIONS.delayMs,
      hideApp: typeof candidate.hideApp === 'boolean' ? candidate.hideApp : DEFAULT_CAPTURE_OPTIONS.hideApp,
      copyToClipboard: typeof candidate.copyToClipboard === 'boolean' ? candidate.copyToClipboard : DEFAULT_CAPTURE_OPTIONS.copyToClipboard,
      rememberFrame: typeof candidate.rememberFrame === 'boolean' ? candidate.rememberFrame : DEFAULT_CAPTURE_OPTIONS.rememberFrame,
    }
  } catch {
    return { ...DEFAULT_CAPTURE_OPTIONS }
  }
}

export function intersectCaptureRects(a: CaptureRect, b: CaptureRect): CaptureRect | null {
  const left = Math.max(a.x, b.x)
  const top = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  if (right <= left || bottom <= top) return null
  return { x: left, y: top, width: right - left, height: bottom - top }
}

export function unionCaptureRects(rects: CaptureRect[]): CaptureRect | null {
  if (!rects.length) return null
  let left = rects[0]!.x
  let top = rects[0]!.y
  let right = left + rects[0]!.width
  let bottom = top + rects[0]!.height
  for (const rect of rects.slice(1)) {
    left = Math.min(left, rect.x)
    top = Math.min(top, rect.y)
    right = Math.max(right, rect.x + rect.width)
    bottom = Math.max(bottom, rect.y + rect.height)
  }
  return { x: left, y: top, width: right - left, height: bottom - top }
}

export function defaultCaptureFrame(displays: CaptureDisplay[], primaryDisplayId?: number): CaptureRect | null {
  const display = displays.find(item => item.id === primaryDisplayId) || displays.find(item => item.primary) || displays[0]
  if (!display) return null
  const width = Math.max(MIN_CAPTURE_FRAME_SIZE, Math.round(display.bounds.width * 0.6))
  const height = Math.max(MIN_CAPTURE_FRAME_SIZE, Math.round(display.bounds.height * 0.6))
  return {
    x: Math.round(display.bounds.x + (display.bounds.width - width) / 2),
    y: Math.round(display.bounds.y + (display.bounds.height - height) / 2),
    width: Math.min(width, display.bounds.width),
    height: Math.min(height, display.bounds.height),
  }
}

export function captureFrameIntersectsDisplays(frame: CaptureRect, displays: CaptureDisplay[]): boolean {
  return displays.some(display => {
    const intersection = intersectCaptureRects(frame, display.bounds)
    return Boolean(intersection && intersection.width >= 1 && intersection.height >= 1)
  })
}

export function clampCaptureRectToBounds(rect: CaptureRect, bounds: CaptureRect, minSize = 1): CaptureRect {
  const width = Math.min(Math.max(minSize, rect.width), bounds.width)
  const height = Math.min(Math.max(minSize, rect.height), bounds.height)
  const x = Math.min(Math.max(rect.x, bounds.x), bounds.x + bounds.width - width)
  const y = Math.min(Math.max(rect.y, bounds.y), bounds.y + bounds.height - height)
  return { x, y, width, height }
}

export function resolveCaptureFrame(stored: CaptureRect | null, displays: CaptureDisplay[], primaryDisplayId?: number): CaptureRect | null {
  const virtualBounds = unionCaptureRects(displays.map(display => display.bounds))
  if (stored && virtualBounds && captureFrameIntersectsDisplays(stored, displays)) {
    return clampCaptureRectToBounds(stored, virtualBounds)
  }
  return defaultCaptureFrame(displays, primaryDisplayId)
}

export function displayPhysicalSize(display: CaptureDisplay): { width: number; height: number } {
  const scale = display.scaleFactor > 0 ? display.scaleFactor : 1
  return {
    width: Math.max(1, Math.round(display.bounds.width * scale)),
    height: Math.max(1, Math.round(display.bounds.height * scale)),
  }
}

export function planCapture(frame: CaptureRect, displays: CaptureDisplay[]): CapturePlan {
  const hits = displays
    .map(display => ({ display, intersection: intersectCaptureRects(frame, display.bounds) }))
    .filter((item): item is { display: CaptureDisplay; intersection: CaptureRect } => Boolean(item.intersection))
  if (!hits.length) return { width: 0, height: 0, scale: 1, pieces: [] }
  const scale = Math.max(...hits.map(item => item.display.scaleFactor > 0 ? item.display.scaleFactor : 1))
  const outX = (value: number) => Math.round((value - frame.x) * scale)
  const outY = (value: number) => Math.round((value - frame.y) * scale)
  const pieces: CapturePiece[] = []
  for (const { display, intersection } of hits) {
    const displayScale = display.scaleFactor > 0 ? display.scaleFactor : 1
    const sourceLeft = Math.round((intersection.x - display.bounds.x) * displayScale)
    const sourceTop = Math.round((intersection.y - display.bounds.y) * displayScale)
    const sourceRight = Math.round((intersection.x + intersection.width - display.bounds.x) * displayScale)
    const sourceBottom = Math.round((intersection.y + intersection.height - display.bounds.y) * displayScale)
    const left = outX(intersection.x)
    const top = outY(intersection.y)
    const right = outX(intersection.x + intersection.width)
    const bottom = outY(intersection.y + intersection.height)
    if (right <= left || bottom <= top || sourceRight <= sourceLeft || sourceBottom <= sourceTop) continue
    const sourceSize = displayPhysicalSize(display)
    pieces.push({
      displayId: display.id,
      sourceCrop: {
        x: Math.max(0, Math.min(sourceSize.width - 1, sourceLeft)),
        y: Math.max(0, Math.min(sourceSize.height - 1, sourceTop)),
        width: Math.max(1, sourceRight - sourceLeft),
        height: Math.max(1, sourceBottom - sourceTop),
      },
      sourceSize,
      dest: { x: left, y: top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) },
    })
  }
  pieces.sort((a, b) => a.dest.y - b.dest.y || a.dest.x - b.dest.x)
  return {
    width: Math.max(1, Math.round(frame.width * scale)),
    height: Math.max(1, Math.round(frame.height * scale)),
    scale,
    pieces,
  }
}
