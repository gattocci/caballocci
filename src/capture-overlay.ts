import './capture-overlay.css'
import {
  CAPTURE_DELAY_OPTIONS,
  MAX_CAPTURE_DIMENSION,
  MAX_CAPTURE_PIXELS,
  MIN_CAPTURE_FRAME_SIZE,
  type CaptureComposeJob,
  type CaptureDisplay,
  type CaptureOptions,
  type CaptureRect,
} from '../electron/capture-frame'

type DragMode = 'move' | 'new' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

const root = document.getElementById('capture-root')!
root.innerHTML = `
  <div class="capture-displays" id="capture-displays"></div>
  <div class="capture-mask" id="capture-mask" aria-hidden="true">
    <div id="capture-mask-top"></div>
    <div id="capture-mask-right"></div>
    <div id="capture-mask-bottom"></div>
    <div id="capture-mask-left"></div>
  </div>
  <div class="capture-frame" id="capture-frame" role="group" aria-label="Marco de captura">
    <span class="capture-frame-label" id="capture-frame-label"></span>
    ${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(dir => `<span class="capture-handle capture-handle-${dir}" data-dir="${dir}"></span>`).join('')}
  </div>
  <div class="capture-coords" id="capture-coords" aria-live="polite"></div>
  <div class="capture-toolbar" id="capture-toolbar">
    <div class="capture-toolbar-copy">
      <strong>Captura de pantalla</strong>
      <span>Arrastra el marco para moverlo, sus tiradores para cambiar el tamaño o fuera de él para crear uno nuevo. Flechas ajustan 1 px (Mayús 10 px).</span>
    </div>
    <div class="capture-toolbar-fields">
      <label>Formato
        <select id="capture-format">
          <option value="png">PNG (máxima calidad)</option>
          <option value="jpeg">JPEG</option>
          <option value="webp">WebP</option>
        </select>
      </label>
      <label class="capture-quality-field" id="capture-quality-field">Calidad
        <span class="capture-quality-control"><input id="capture-quality" type="range" min="1" max="100" step="1" /><output id="capture-quality-output"></output></span>
      </label>
      <label>Retardo
        <select id="capture-delay">
          <option value="0">Sin retardo</option>
          ${CAPTURE_DELAY_OPTIONS.filter(value => value > 0).map(value => `<option value="${value}">${value / 1000} s</option>`).join('')}
        </select>
      </label>
      <label class="capture-checkbox"><input id="capture-hide-app" type="checkbox" />Ocultar caballocci</label>
    </div>
    <div class="capture-toolbar-actions">
      <button type="button" id="capture-cancel" class="capture-cancel">Cancelar <kbd>Esc</kbd></button>
      <button type="button" id="capture-confirm" class="capture-confirm">Capturar <kbd>Enter</kbd></button>
    </div>
  </div>
  <div class="capture-countdown" id="capture-countdown" hidden></div>
  <div class="capture-error" id="capture-error" role="alert" hidden></div>
`

const displaysLayer = document.getElementById('capture-displays')!
const maskTop = document.getElementById('capture-mask-top') as HTMLElement
const maskRight = document.getElementById('capture-mask-right') as HTMLElement
const maskBottom = document.getElementById('capture-mask-bottom') as HTMLElement
const maskLeft = document.getElementById('capture-mask-left') as HTMLElement
const frameElement = document.getElementById('capture-frame')!
const frameLabel = document.getElementById('capture-frame-label')!
const coordsElement = document.getElementById('capture-coords')!
const toolbarElement = document.getElementById('capture-toolbar')!
const formatSelect = document.getElementById('capture-format') as HTMLSelectElement
const qualityField = document.getElementById('capture-quality-field')!
const qualityInput = document.getElementById('capture-quality') as HTMLInputElement
const qualityOutput = document.getElementById('capture-quality-output') as HTMLOutputElement
const delaySelect = document.getElementById('capture-delay') as HTMLSelectElement
const hideAppInput = document.getElementById('capture-hide-app') as HTMLInputElement
const cancelButton = document.getElementById('capture-cancel') as HTMLButtonElement
const confirmButton = document.getElementById('capture-confirm') as HTMLButtonElement
const countdownElement = document.getElementById('capture-countdown')!
const errorElement = document.getElementById('capture-error')!

let display: CaptureDisplay = { id: 0, bounds: { x: 0, y: 0, width: 1, height: 1 }, scaleFactor: 1 }
let virtualBounds: CaptureRect = { x: 0, y: 0, width: 1, height: 1 }
let rect: CaptureRect = { x: 0, y: 0, width: 1, height: 1 }
let options: CaptureOptions = { format: 'png', quality: 90, delayMs: 0, hideApp: true }
let isCoordinator = true
let drag: { mode: DragMode; startClientX: number; startClientY: number; startX: number; startY: number; startRect: CaptureRect } | null = null
let busy = false
let cancelled = false

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

function formatSigned(value: number) {
  return value > 0 ? `+${value}` : String(value)
}

function renderDisplays() {
  displaysLayer.innerHTML = ''
  const outline = document.createElement('div')
  outline.className = 'capture-display-outline'
  outline.style.left = '0px'
  outline.style.top = '0px'
  outline.style.width = '100%'
  outline.style.height = '100%'
  displaysLayer.appendChild(outline)
}

function renderMask() {
  const width = display.bounds.width
  const height = display.bounds.height
  const left = clamp(rect.x - display.bounds.x, 0, width)
  const top = clamp(rect.y - display.bounds.y, 0, height)
  const right = clamp(rect.x + rect.width - display.bounds.x, 0, width)
  const bottom = clamp(rect.y + rect.height - display.bounds.y, 0, height)
  if (right <= left || bottom <= top) {
    maskTop.style.cssText = `left:0;top:0;width:${width}px;height:${height}px`
    maskRight.style.cssText = 'left:0;top:0;width:0;height:0'
    maskBottom.style.cssText = 'left:0;top:0;width:0;height:0'
    maskLeft.style.cssText = 'left:0;top:0;width:0;height:0'
    return
  }
  maskTop.style.cssText = `left:0;top:0;width:${width}px;height:${top}px`
  maskBottom.style.cssText = `left:0;top:${bottom}px;width:${width}px;height:${height - bottom}px`
  maskLeft.style.cssText = `left:0;top:${top}px;width:${left}px;height:${bottom - top}px`
  maskRight.style.cssText = `left:${right}px;top:${top}px;width:${width - right}px;height:${bottom - top}px`
}

function renderFrame() {
  const left = rect.x - display.bounds.x
  const top = rect.y - display.bounds.y
  frameElement.style.left = `${left}px`
  frameElement.style.top = `${top}px`
  frameElement.style.width = `${rect.width}px`
  frameElement.style.height = `${rect.height}px`
  frameLabel.textContent = `${rect.width} × ${rect.height} px`
  coordsElement.textContent = `x ${formatSigned(rect.x)} · y ${formatSigned(rect.y)} · ${rect.width} × ${rect.height} px`
  renderMask()
}

function updateOptionsUi() {
  formatSelect.value = options.format
  qualityInput.value = String(options.quality)
  delaySelect.value = CAPTURE_DELAY_OPTIONS.includes(options.delayMs as (typeof CAPTURE_DELAY_OPTIONS)[number]) ? String(options.delayMs) : '0'
  hideAppInput.checked = options.hideApp
  qualityOutput.textContent = String(options.quality)
  qualityField.hidden = options.format === 'png'
}

function syncOptionsFromInputs(broadcast: boolean) {
  if (!isCoordinator) return
  options = {
    format: formatSelect.value as CaptureOptions['format'],
    quality: clamp(Number(qualityInput.value) || 90, 1, 100),
    delayMs: Number(delaySelect.value) || 0,
    hideApp: hideAppInput.checked,
  }
  updateOptionsUi()
  if (broadcast) void window.captureOverlay.updateOptions(options).catch(() => undefined)
}

function publishFrame() {
  void window.captureOverlay.updateFrame(rect).catch(() => undefined)
}

function moveFrame(dx: number, dy: number) {
  if (busy || cancelled) return
  const width = Math.min(rect.width, virtualBounds.width)
  const height = Math.min(rect.height, virtualBounds.height)
  rect = {
    x: clamp(rect.x + dx, virtualBounds.x, virtualBounds.x + virtualBounds.width - width),
    y: clamp(rect.y + dy, virtualBounds.y, virtualBounds.y + virtualBounds.height - height),
    width,
    height,
  }
  renderFrame()
  publishFrame()
}

function applyDrag(clientX: number, clientY: number) {
  if (!drag) return
  const start = drag.startRect
  if (drag.mode === 'new') {
    const currentX = clamp(display.bounds.x + Math.round(clientX), virtualBounds.x, virtualBounds.x + virtualBounds.width)
    const currentY = clamp(display.bounds.y + Math.round(clientY), virtualBounds.y, virtualBounds.y + virtualBounds.height)
    const left = Math.min(drag.startX, currentX)
    const top = Math.min(drag.startY, currentY)
    const right = Math.max(drag.startX, currentX)
    const bottom = Math.max(drag.startY, currentY)
    rect = { x: left, y: top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) }
  } else {
    const dx = Math.round(clientX - drag.startClientX)
    const dy = Math.round(clientY - drag.startClientY)
    if (drag.mode === 'move') {
      const width = Math.min(start.width, virtualBounds.width)
      const height = Math.min(start.height, virtualBounds.height)
      rect = {
        x: clamp(start.x + dx, virtualBounds.x, virtualBounds.x + virtualBounds.width - width),
        y: clamp(start.y + dy, virtualBounds.y, virtualBounds.y + virtualBounds.height - height),
        width,
        height,
      }
    } else {
      let left = start.x
      let top = start.y
      let right = start.x + start.width
      let bottom = start.y + start.height
      if (drag.mode.includes('w')) left = clamp(start.x + dx, virtualBounds.x, right - MIN_CAPTURE_FRAME_SIZE)
      if (drag.mode.includes('e')) right = clamp(right + dx, left + MIN_CAPTURE_FRAME_SIZE, virtualBounds.x + virtualBounds.width)
      if (drag.mode.includes('n')) top = clamp(start.y + dy, virtualBounds.y, bottom - MIN_CAPTURE_FRAME_SIZE)
      if (drag.mode.includes('s')) bottom = clamp(bottom + dy, top + MIN_CAPTURE_FRAME_SIZE, virtualBounds.y + virtualBounds.height)
      rect = { x: left, y: top, width: right - left, height: bottom - top }
    }
  }
  renderFrame()
  publishFrame()
}

function setBusy(value: boolean) {
  busy = value
  frameElement.classList.toggle('capture-busy', value)
  formatSelect.disabled = value
  qualityInput.disabled = value
  delaySelect.disabled = value
  hideAppInput.disabled = value
  cancelButton.disabled = value
  confirmButton.disabled = value
}

function showError(message: string) {
  if (!isCoordinator) {
    if (message) console.error(message)
    return
  }
  errorElement.textContent = message
  errorElement.hidden = !message
}

function sleep(milliseconds: number) {
  return new Promise<void>(resolve => setTimeout(resolve, milliseconds))
}

async function confirmCapture() {
  if (busy || cancelled) return
  if (!isCoordinator) {
    try { await window.captureOverlay.requestConfirm() } catch (error) { console.error(error) }
    return
  }
  showError('')
  syncOptionsFromInputs(false)
  setBusy(true)
  void window.captureOverlay.beginConfirm().catch(() => undefined)
  if (options.delayMs > 0) {
    countdownElement.hidden = false
    const seconds = Math.max(1, Math.ceil(options.delayMs / 1_000))
    for (let remaining = seconds; remaining > 0; remaining -= 1) {
      if (cancelled) return
      countdownElement.textContent = `Capturando en ${remaining}…`
      await sleep(1_000)
      if (cancelled) return
    }
    countdownElement.textContent = 'Capturando…'
  } else {
    countdownElement.hidden = false
    countdownElement.textContent = 'Capturando…'
  }
  try {
    await window.captureOverlay.confirm(rect, options)
  } catch (error) {
    setBusy(false)
    countdownElement.hidden = true
    showError(error instanceof Error ? error.message : 'No se pudo iniciar la captura.')
    void window.captureOverlay.unlock().catch(() => undefined)
  }
}

function cancelCapture() {
  cancelled = true
  void window.captureOverlay.cancel().catch(() => undefined)
}

async function compose(job: CaptureComposeJob) {
  try {
    if (job.width < 1 || job.height < 1 || job.width > MAX_CAPTURE_DIMENSION || job.height > MAX_CAPTURE_DIMENSION || job.width * job.height > MAX_CAPTURE_PIXELS) {
      throw new Error('El marco es demasiado grande para una sola imagen.')
    }
    const canvas = document.createElement('canvas')
    canvas.width = job.width
    canvas.height = job.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No se pudo preparar el lienzo de la captura.')
    context.fillStyle = '#000'
    context.fillRect(0, 0, job.width, job.height)
    for (const piece of job.pieces) {
      const image = new Image()
      image.src = piece.dataUrl
      await image.decode()
      const needsScale = image.naturalWidth !== piece.dest.width || image.naturalHeight !== piece.dest.height
      context.imageSmoothingEnabled = needsScale
      context.imageSmoothingQuality = 'high'
      context.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight, piece.dest.x, piece.dest.y, piece.dest.width, piece.dest.height)
    }
    const mime = job.format === 'png' ? 'image/png' : job.format === 'jpeg' ? 'image/jpeg' : 'image/webp'
    const quality = job.format === 'png' ? undefined : clamp(job.quality / 100, 0.01, 1)
    const dataUrl = canvas.toDataURL(mime, quality)
    if (!dataUrl.startsWith(`data:${mime};`)) throw new Error('El formato de imagen solicitado no está disponible.')
    await window.captureOverlay.composeResult(job.id, dataUrl)
  } catch (error) {
    await window.captureOverlay.composeError(job.id, error instanceof Error ? error.message : 'No se pudo componer la captura.').catch(() => undefined)
  }
}

function endDrag() {
  if (!drag) return
  const finished = drag
  drag = null
  frameElement.classList.remove('capture-dragging')
  if (finished.mode === 'new' && (rect.width < MIN_CAPTURE_FRAME_SIZE || rect.height < MIN_CAPTURE_FRAME_SIZE)) {
    rect = finished.startRect
    renderFrame()
  }
  publishFrame()
}

frameElement.addEventListener('pointerdown', event => {
  if (busy || event.button !== 0) return
  const target = event.target as HTMLElement | null
  const handle = target?.closest<HTMLElement>('[data-dir]')
  const mode = (handle?.dataset.dir || 'move') as DragMode
  event.preventDefault()
  event.stopPropagation()
  drag = { mode, startClientX: event.clientX, startClientY: event.clientY, startX: rect.x, startY: rect.y, startRect: { ...rect } }
  frameElement.classList.add('capture-dragging')
})

root.addEventListener('pointerdown', event => {
  if (busy || event.button !== 0 || drag) return
  const target = event.target as HTMLElement | null
  if (!target || frameElement.contains(target) || target.closest('.capture-toolbar, .capture-coords, .capture-countdown, .capture-error, button, select, input, label')) return
  event.preventDefault()
  drag = {
    mode: 'new',
    startClientX: event.clientX,
    startClientY: event.clientY,
    startX: clamp(display.bounds.x + Math.round(event.clientX), virtualBounds.x, virtualBounds.x + virtualBounds.width),
    startY: clamp(display.bounds.y + Math.round(event.clientY), virtualBounds.y, virtualBounds.y + virtualBounds.height),
    startRect: { ...rect },
  }
})

window.addEventListener('pointermove', event => {
  if (!drag) return
  applyDrag(event.clientX, event.clientY)
})
window.addEventListener('pointerup', endDrag)
window.addEventListener('pointercancel', endDrag)

window.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault()
    cancelCapture()
    return
  }
  if (busy) return
  const target = event.target as HTMLElement | null
  const tag = target?.tagName || ''
  if (event.key === 'Enter') {
    if (tag === 'BUTTON' || tag === 'SELECT' || tag === 'INPUT') return
    event.preventDefault()
    void confirmCapture()
    return
  }
  if (event.key.startsWith('Arrow') && !['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) {
    event.preventDefault()
    const step = event.shiftKey ? 10 : 1
    if (event.key === 'ArrowLeft') moveFrame(-step, 0)
    else if (event.key === 'ArrowRight') moveFrame(step, 0)
    else if (event.key === 'ArrowUp') moveFrame(0, -step)
    else if (event.key === 'ArrowDown') moveFrame(0, step)
  }
})

const handleOptionChange = () => syncOptionsFromInputs(true)
formatSelect.addEventListener('change', handleOptionChange)
qualityInput.addEventListener('input', handleOptionChange)
delaySelect.addEventListener('change', handleOptionChange)
hideAppInput.addEventListener('change', handleOptionChange)
cancelButton.addEventListener('click', cancelCapture)
confirmButton.addEventListener('click', () => void confirmCapture())

window.captureOverlay.onFrame(next => {
  if (drag) return
  rect = { ...next }
  renderFrame()
})
window.captureOverlay.onOptions(next => {
  options = { ...next }
  updateOptionsUi()
})
window.captureOverlay.onLock(() => { setBusy(true) })
window.captureOverlay.onUnlock(() => {
  setBusy(false)
  countdownElement.hidden = true
})
window.captureOverlay.onConfirmRequested(() => {
  if (isCoordinator) void confirmCapture()
})
window.captureOverlay.onComposeRequest(job => { void compose(job) })

async function init() {
  const context = await window.captureOverlay.context()
  display = context.display
  virtualBounds = context.virtualBounds
  rect = { ...context.frame }
  options = { ...context.options }
  isCoordinator = context.coordinator
  if (!isCoordinator) {
    toolbarElement.hidden = true
    coordsElement.hidden = true
    countdownElement.hidden = true
    errorElement.hidden = true
  }
  updateOptionsUi()
  renderDisplays()
  renderFrame()
  await window.captureOverlay.ready()
}

void init().catch(error => {
  showError(error instanceof Error ? error.message : 'No se pudo preparar la captura.')
})
