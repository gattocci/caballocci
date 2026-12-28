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
    <span class="capture-frame-label" id="capture-frame-label" data-dir="move" title="Arrastra para mover el marco"></span>
    ${['n', 'e', 's', 'w'].map(dir => `<span class="capture-edge capture-edge-${dir}" data-dir="${dir}"></span>`).join('')}
    ${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(dir => `<span class="capture-handle capture-handle-${dir}" data-dir="${dir}"></span>`).join('')}
  </div>
  <div class="capture-coords" id="capture-coords" aria-live="polite"></div>
  <div class="capture-draw-hint" id="capture-draw-hint" role="status">Dibuja un marco nuevo: arrastra sobre el escritorio · Esc para salir</div>
  <div class="capture-toolbar" id="capture-toolbar" role="toolbar" aria-label="Opciones de captura de pantalla">
    <div class="capture-toolbar-copy">
      <strong>Captura de pantalla</strong>
      <span class="capture-toolbar-hint" title="El interior y el exterior del marco dejan pasar los clics al escritorio. Arrastra el asa ✥ para mover el marco, los bordes o tiradores para cambiar el tamaño. Flechas: 1 px (Mayús: 10 px).">Interior y exterior pasan los clics · mueve con el asa ✥ · bordes redimensionan · flechas 1 px (Mayús 10 px)</span>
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
    </div>
    <div class="capture-toolbar-toggles">
      <button type="button" id="capture-hide-app" class="capture-hide-toggle">Ocultar caballocci</button>
      <label class="capture-checkbox" title="Copia la captura al portapapeles al guardarla."><input id="capture-copy" type="checkbox" />Copiar al portapapeles</label>
      <label class="capture-checkbox" title="Reutiliza este marco en la próxima captura. Si lo desactivas, la próxima vez se centrará en el monitor principal."><input id="capture-remember" type="checkbox" />Recordar marco</label>
    </div>
    <div class="capture-toolbar-actions">
      <button type="button" id="capture-new" class="capture-new" aria-pressed="false" title="Dibujar un marco nuevo (N)">Nuevo marco <kbd>N</kbd></button>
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
const hideAppButton = document.getElementById('capture-hide-app') as HTMLButtonElement
const copyInput = document.getElementById('capture-copy') as HTMLInputElement
const rememberInput = document.getElementById('capture-remember') as HTMLInputElement
const newButton = document.getElementById('capture-new') as HTMLButtonElement
const cancelButton = document.getElementById('capture-cancel') as HTMLButtonElement
const confirmButton = document.getElementById('capture-confirm') as HTMLButtonElement
const countdownElement = document.getElementById('capture-countdown')!
const errorElement = document.getElementById('capture-error')!

let display: CaptureDisplay = { id: 0, bounds: { x: 0, y: 0, width: 1, height: 1 }, scaleFactor: 1 }
let virtualBounds: CaptureRect = { x: 0, y: 0, width: 1, height: 1 }
let rect: CaptureRect = { x: 0, y: 0, width: 1, height: 1 }
let options: CaptureOptions = { format: 'png', quality: 90, delayMs: 0, hideApp: true, copyToClipboard: false, rememberFrame: true }
let isCoordinator = true
let initialized = false
let drawMode = false
let drag: { mode: DragMode; pointerId: number; captureTarget: HTMLElement; startClientX: number; startClientY: number; startX: number; startY: number; startRect: CaptureRect } | null = null
let busy = false
let cancelled = false
let hotspotFrame = 0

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
  frameLabel.textContent = `✥ Mover · ${rect.width} × ${rect.height} px`
  coordsElement.textContent = `x ${formatSigned(rect.x)} · y ${formatSigned(rect.y)} · ${rect.width} × ${rect.height} px`
  renderMask()
  scheduleHotspots()
}

function updateOptionsUi() {
  formatSelect.value = options.format
  qualityInput.value = String(options.quality)
  delaySelect.value = CAPTURE_DELAY_OPTIONS.includes(options.delayMs as (typeof CAPTURE_DELAY_OPTIONS)[number]) ? String(options.delayMs) : '0'
  copyInput.checked = options.copyToClipboard
  rememberInput.checked = options.rememberFrame
  hideAppButton.textContent = options.hideApp ? 'Mostrar caballocci' : 'Ocultar caballocci'
  hideAppButton.dataset.hidden = String(options.hideApp)
  hideAppButton.title = options.hideApp
    ? 'Muestra caballocci ahora mismo. Al capturar permanecerá visible si no vuelves a ocultarla.'
    : 'Oculta caballocci ahora mismo y evita que aparezca en la captura.'
  qualityOutput.textContent = String(options.quality)
  qualityField.hidden = options.format === 'png'
  scheduleHotspots()
}

function applyDrawMode(value: boolean) {
  drawMode = value
  root.classList.toggle('capture-draw-mode', value)
  newButton.setAttribute('aria-pressed', String(value))
}

function requestDrawMode(value: boolean) {
  if (busy || cancelled) return
  applyDrawMode(value)
  void window.captureOverlay.setDrawMode(value).catch(() => undefined)
}

function collectHotspots() {
  const rects: CaptureRect[] = []
  const addElement = (element: Element) => {
    const bounds = element.getBoundingClientRect()
    const left = Math.max(0, bounds.left)
    const top = Math.max(0, bounds.top)
    const right = Math.min(window.innerWidth, bounds.right)
    const bottom = Math.min(window.innerHeight, bounds.bottom)
    if (right - left < 1 || bottom - top < 1) return
    rects.push({
      x: Math.round(display.bounds.x + left),
      y: Math.round(display.bounds.y + top),
      width: Math.max(1, Math.round(right - left)),
      height: Math.max(1, Math.round(bottom - top)),
    })
  }
  for (const element of frameElement.querySelectorAll('.capture-edge, .capture-handle, .capture-frame-label')) {
    addElement(element)
  }
  if (isCoordinator && !toolbarElement.hidden) addElement(toolbarElement)
  return rects
}

function reportHotspots() {
  if (!initialized) return Promise.resolve()
  return window.captureOverlay.setHotspots(collectHotspots()).catch(() => undefined)
}

function scheduleHotspots() {
  if (!initialized || hotspotFrame) return
  hotspotFrame = requestAnimationFrame(() => {
    hotspotFrame = 0
    void reportHotspots()
  })
}

function syncOptionsFromInputs(broadcast: boolean) {
  if (!isCoordinator) return
  options = {
    format: formatSelect.value as CaptureOptions['format'],
    quality: clamp(Number(qualityInput.value) || 90, 1, 100),
    delayMs: Number(delaySelect.value) || 0,
    hideApp: options.hideApp,
    copyToClipboard: copyInput.checked,
    rememberFrame: rememberInput.checked,
  }
  updateOptionsUi()
  if (broadcast) void window.captureOverlay.updateOptions(options).catch(() => undefined)
}

function toggleHideApp() {
  if (!isCoordinator || busy || cancelled) return
  options = { ...options, hideApp: !options.hideApp }
  updateOptionsUi()
  scheduleHotspots()
  void window.captureOverlay.updateOptions(options).catch(() => undefined)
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
  for (const control of [formatSelect, qualityInput, delaySelect, hideAppButton, copyInput, rememberInput, newButton, cancelButton, confirmButton]) {
    control.disabled = value
  }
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
  applyDrawMode(false)
  setBusy(true)
  root.classList.add('capture-preparing')
  try {
    await window.captureOverlay.beginConfirm(options)
  } catch (error) {
    setBusy(false)
    root.classList.remove('capture-preparing')
    showError(error instanceof Error ? error.message : 'No se pudo iniciar la captura.')
    void window.captureOverlay.unlock().catch(() => undefined)
    return
  }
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
    root.classList.remove('capture-preparing')
    countdownElement.hidden = true
    showError(error instanceof Error ? error.message : 'No se pudo iniciar la captura.')
    void window.captureOverlay.unlock().catch(() => undefined)
  }
}

function cancelCapture() {
  if (cancelled) return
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
  try {
    if (finished.captureTarget.hasPointerCapture(finished.pointerId)) {
      finished.captureTarget.releasePointerCapture(finished.pointerId)
    }
  } catch { /* La captura de puntero pudo liberarse sola al soltar el botón. */ }
  frameElement.classList.remove('capture-dragging')
  let createdNewFrame = false
  if (finished.mode === 'new') {
    if (rect.width < MIN_CAPTURE_FRAME_SIZE || rect.height < MIN_CAPTURE_FRAME_SIZE) {
      rect = finished.startRect
      renderFrame()
    } else {
      createdNewFrame = true
    }
  }
  publishFrame()
  void reportHotspots()
  void window.captureOverlay.setDragging(false).catch(() => undefined)
  if (createdNewFrame && drawMode) requestDrawMode(false)
}

frameElement.addEventListener('pointerdown', event => {
  if (busy || cancelled || drawMode || event.button !== 0) return
  const target = event.target as HTMLElement | null
  const handle = target?.closest<HTMLElement>('[data-dir]')
  if (!handle) return
  const mode = handle.dataset.dir as DragMode
  event.preventDefault()
  event.stopPropagation()
  drag = { mode, pointerId: event.pointerId, captureTarget: frameElement, startClientX: event.clientX, startClientY: event.clientY, startX: rect.x, startY: rect.y, startRect: { ...rect } }
  try { frameElement.setPointerCapture(event.pointerId) } catch { /* Sin captura, los eventos siguen llegando mientras el puntero siga en la ventana. */ }
  frameElement.classList.add('capture-dragging')
  void window.captureOverlay.setDragging(true).catch(() => undefined)
})

root.addEventListener('pointerdown', event => {
  if (busy || cancelled || event.button !== 0 || drag || !drawMode) return
  const target = event.target as HTMLElement | null
  if (!target || frameElement.contains(target) || target.closest('.capture-toolbar, .capture-coords, .capture-countdown, .capture-error, button, select, input, label')) return
  event.preventDefault()
  drag = {
    mode: 'new',
    pointerId: event.pointerId,
    captureTarget: root,
    startClientX: event.clientX,
    startClientY: event.clientY,
    startX: clamp(display.bounds.x + Math.round(event.clientX), virtualBounds.x, virtualBounds.x + virtualBounds.width),
    startY: clamp(display.bounds.y + Math.round(event.clientY), virtualBounds.y, virtualBounds.y + virtualBounds.height),
    startRect: { ...rect },
  }
  try { root.setPointerCapture(event.pointerId) } catch { /* Sin captura, los eventos siguen llegando mientras el puntero siga en la ventana. */ }
  void window.captureOverlay.setDragging(true).catch(() => undefined)
})

window.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.pointerId) return
  applyDrag(event.clientX, event.clientY)
})
window.addEventListener('pointerup', event => {
  if (!drag || event.pointerId !== drag.pointerId) return
  endDrag()
})
window.addEventListener('pointercancel', event => {
  if (!drag || event.pointerId !== drag.pointerId) return
  endDrag()
})
window.addEventListener('lostpointercapture', event => {
  if (drag && event.pointerId === drag.pointerId) endDrag()
})
window.addEventListener('blur', () => {
  if (drag) endDrag()
})

window.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault()
    if (drawMode && !busy) {
      requestDrawMode(false)
      return
    }
    cancelCapture()
    return
  }
  if (busy) return
  const target = event.target as HTMLElement | null
  const tag = target?.tagName || ''
  if (event.key.toLowerCase() === 'n' && !event.ctrlKey && !event.metaKey && !event.altKey && !['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) {
    event.preventDefault()
    requestDrawMode(!drawMode)
    return
  }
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
copyInput.addEventListener('change', handleOptionChange)
rememberInput.addEventListener('change', handleOptionChange)
hideAppButton.addEventListener('click', toggleHideApp)
newButton.addEventListener('click', () => requestDrawMode(!drawMode))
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
window.captureOverlay.onLock(() => {
  applyDrawMode(false)
  root.classList.add('capture-preparing')
  setBusy(true)
})
window.captureOverlay.onUnlock(() => {
  setBusy(false)
  root.classList.remove('capture-preparing')
  countdownElement.hidden = true
})
window.captureOverlay.onDrawMode(enabled => { applyDrawMode(enabled) })
window.captureOverlay.onReset(() => { void startInit() })
window.captureOverlay.onConfirmRequested(() => {
  if (isCoordinator) void confirmCapture()
})
window.captureOverlay.onComposeRequest(job => { void compose(job) })

if (typeof ResizeObserver !== 'undefined') {
  const toolbarObserver = new ResizeObserver(() => scheduleHotspots())
  toolbarObserver.observe(toolbarElement)
}
window.addEventListener('resize', () => scheduleHotspots())

async function startInit() {
  initialized = false
  if (hotspotFrame) {
    cancelAnimationFrame(hotspotFrame)
    hotspotFrame = 0
  }
  drag = null
  busy = false
  cancelled = false
  root.classList.remove('capture-preparing', 'capture-draw-mode')
  frameElement.classList.remove('capture-busy', 'capture-dragging')
  applyDrawMode(false)
  setBusy(false)
  countdownElement.hidden = true
  errorElement.textContent = ''
  errorElement.hidden = true
  const context = await window.captureOverlay.context()
  display = context.display
  virtualBounds = context.virtualBounds
  rect = { ...context.frame }
  options = { ...context.options }
  isCoordinator = context.coordinator
  toolbarElement.hidden = !isCoordinator
  coordsElement.hidden = !isCoordinator
  updateOptionsUi()
  renderDisplays()
  renderFrame()
  initialized = true
  await reportHotspots()
  void window.captureOverlay.setDragging(false).catch(() => undefined)
  await window.captureOverlay.ready()
}

void startInit().catch(error => {
  showError(error instanceof Error ? error.message : 'No se pudo preparar la captura.')
})
