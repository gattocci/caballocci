import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CAPTURE_FRAME_PREFERENCE_KEY,
  CAPTURE_OPTIONS_PREFERENCE_KEY,
  clampCaptureRectToBounds,
  defaultCaptureFrame,
  intersectCaptureRects,
  isValidCaptureRect,
  parseCaptureOptions,
  parseCaptureRect,
  planCapture,
  resolveCaptureFrame,
  unionCaptureRects,
  type CaptureDisplay,
} from '../../electron/capture-frame.ts'
import { validateCaptureOptions, validateCaptureRect } from '../../electron/ipc-validation.ts'

const leftDisplay: CaptureDisplay = { id: 1, bounds: { x: -1920, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 }
const rightDisplay: CaptureDisplay = { id: 2, bounds: { x: 0, y: 0, width: 2560, height: 1440 }, scaleFactor: 1, primary: true }

test('un rectángulo firmado acepta coordenadas negativas y rechaza tamaños inválidos', () => {
  assert.equal(isValidCaptureRect({ x: -1920, y: -300, width: 800, height: 600 }), true)
  assert.equal(isValidCaptureRect({ x: 0, y: 0, width: 1, height: 1 }), true)
  assert.equal(isValidCaptureRect({ x: 0.5, y: 0, width: 10, height: 10 }), false)
  assert.equal(isValidCaptureRect({ x: 0, y: 0, width: 0, height: 10 }), false)
  assert.equal(isValidCaptureRect({ x: 0, y: 0, width: 10, height: -10 }), false)
  assert.equal(isValidCaptureRect({ x: 2_000_000, y: 0, width: 10, height: 10 }), false)
  assert.equal(isValidCaptureRect(null), false)
})

test('las preferencias de captura se leen con valores por defecto seguros', () => {
  assert.deepEqual(parseCaptureRect(JSON.stringify({ x: -1500, y: -20, width: 400, height: 300 })), { x: -1500, y: -20, width: 400, height: 300 })
  assert.equal(parseCaptureRect('no es json'), null)
  assert.equal(parseCaptureRect(JSON.stringify({ x: 0, y: 0, width: -5, height: 10 })), null)
  assert.deepEqual(parseCaptureOptions(undefined), { format: 'png', quality: 90, delayMs: 0, hideApp: true, copyToClipboard: false, rememberFrame: true })
  assert.deepEqual(parseCaptureOptions(JSON.stringify({ format: 'webp', quality: 75, delayMs: 3000, hideApp: false, copyToClipboard: true, rememberFrame: false })), { format: 'webp', quality: 75, delayMs: 3000, hideApp: false, copyToClipboard: true, rememberFrame: false })
  assert.deepEqual(parseCaptureOptions(JSON.stringify({ format: 'jpeg', quality: 80, delayMs: 0, hideApp: true })), { format: 'jpeg', quality: 80, delayMs: 0, hideApp: true, copyToClipboard: false, rememberFrame: true })
  assert.deepEqual(parseCaptureOptions(JSON.stringify({ format: 'bmp', quality: 500, delayMs: -1, hideApp: 'sí' })), { format: 'png', quality: 90, delayMs: 0, hideApp: true, copyToClipboard: false, rememberFrame: true })
  assert.notEqual(CAPTURE_FRAME_PREFERENCE_KEY, CAPTURE_OPTIONS_PREFERENCE_KEY)
})

test('intersección y unión funcionan con orígenes negativos', () => {
  assert.deepEqual(intersectCaptureRects({ x: -100, y: 0, width: 200, height: 100 }, leftDisplay.bounds), { x: -100, y: 0, width: 100, height: 100 })
  assert.equal(intersectCaptureRects({ x: -2600, y: 0, width: 100, height: 100 }, leftDisplay.bounds), null)
  assert.equal(intersectCaptureRects({ x: 0, y: 1440, width: 100, height: 100 }, rightDisplay.bounds), null)
  assert.deepEqual(unionCaptureRects([leftDisplay.bounds, rightDisplay.bounds]), { x: -1920, y: 0, width: 4480, height: 1440 })
})

test('clampCaptureRectToBounds mantiene el marco dentro del escritorio virtual', () => {
  assert.deepEqual(
    clampCaptureRectToBounds({ x: -3000, y: -100, width: 500, height: 500 }, { x: -1920, y: 0, width: 4480, height: 1440 }),
    { x: -1920, y: 0, width: 500, height: 500 },
  )
  assert.deepEqual(
    clampCaptureRectToBounds({ x: 100, y: 100, width: 9000, height: 9000 }, { x: -1920, y: 0, width: 4480, height: 1440 }),
    { x: -1920, y: 0, width: 4480, height: 1440 },
  )
})

test('el marco por defecto se centra en el monitor principal y uno inválido se sustituye', () => {
  const frame = defaultCaptureFrame([leftDisplay, rightDisplay], rightDisplay.id)
  assert.equal(frame?.width, Math.round(2560 * 0.6))
  assert.equal(frame?.height, Math.round(1440 * 0.6))
  assert.equal(frame!.x + frame!.width / 2, 2560 / 2)
  assert.equal(resolveCaptureFrame({ x: 9000, y: 9000, width: 100, height: 100 }, [leftDisplay, rightDisplay], rightDisplay.id)?.x, frame?.x)
  assert.deepEqual(resolveCaptureFrame({ x: -200, y: -20, width: 150, height: 120 }, [leftDisplay, rightDisplay], rightDisplay.id), { x: -200, y: 0, width: 150, height: 120 })
  assert.deepEqual(resolveCaptureFrame({ x: -200, y: 20, width: 150, height: 120 }, [leftDisplay, rightDisplay], rightDisplay.id), { x: -200, y: 20, width: 150, height: 120 })
})

test('planCapture calcula un recorte nativo con escala 2x', () => {
  const hd: CaptureDisplay = { id: 3, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 2 }
  const plan = planCapture({ x: 10, y: 20, width: 100, height: 50 }, [hd])
  assert.equal(plan.width, 200)
  assert.equal(plan.height, 100)
  assert.equal(plan.scale, 2)
  assert.equal(plan.pieces.length, 1)
  assert.deepEqual(plan.pieces[0]!.sourceCrop, { x: 20, y: 40, width: 200, height: 100 })
  assert.deepEqual(plan.pieces[0]!.sourceSize, { width: 3840, height: 2160 })
  assert.deepEqual(plan.pieces[0]!.dest, { x: 0, y: 0, width: 200, height: 100 })
})

test('planCapture cruza dos monitores con coordenadas negativas', () => {
  const plan = planCapture({ x: -100, y: 100, width: 200, height: 200 }, [leftDisplay, rightDisplay])
  assert.equal(plan.width, 200)
  assert.equal(plan.height, 200)
  assert.equal(plan.scale, 1)
  const left = plan.pieces.find(piece => piece.displayId === 1)!
  const right = plan.pieces.find(piece => piece.displayId === 2)!
  assert.deepEqual(left.sourceCrop, { x: 1820, y: 100, width: 100, height: 200 })
  assert.deepEqual(left.dest, { x: 0, y: 0, width: 100, height: 200 })
  assert.deepEqual(right.sourceCrop, { x: 0, y: 100, width: 100, height: 200 })
  assert.deepEqual(right.dest, { x: 100, y: 0, width: 100, height: 200 })
})

test('planCapture coloca un monitor con origen vertical negativo', () => {
  const topDisplay: CaptureDisplay = { id: 4, bounds: { x: 0, y: -1080, width: 1920, height: 1080 }, scaleFactor: 1 }
  const plan = planCapture({ x: 100, y: -500, width: 400, height: 400 }, [leftDisplay, topDisplay])
  assert.equal(plan.width, 400)
  assert.equal(plan.height, 400)
  assert.equal(plan.pieces.length, 1)
  const top = plan.pieces.find(piece => piece.displayId === 4)!
  assert.deepEqual(top.sourceCrop, { x: 100, y: 580, width: 400, height: 400 })
  assert.deepEqual(top.dest, { x: 0, y: 0, width: 400, height: 400 })
})

test('planCapture con DPI mixto usa la escala mayor como referencia', () => {
  const hidpi: CaptureDisplay = { id: 5, bounds: { x: 1920, y: 0, width: 1920, height: 1080 }, scaleFactor: 2 }
  const normal: CaptureDisplay = { id: 6, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 }
  const plan = planCapture({ x: 1820, y: 0, width: 200, height: 200 }, [normal, hidpi])
  assert.equal(plan.scale, 2)
  assert.equal(plan.width, 400)
  assert.equal(plan.height, 400)
  const low = plan.pieces.find(piece => piece.displayId === 6)!
  const high = plan.pieces.find(piece => piece.displayId === 5)!
  assert.deepEqual(low.sourceCrop, { x: 1820, y: 0, width: 100, height: 200 })
  assert.deepEqual(low.dest, { x: 0, y: 0, width: 200, height: 400 })
  assert.deepEqual(high.sourceCrop, { x: 0, y: 0, width: 200, height: 400 })
  assert.deepEqual(high.dest, { x: 200, y: 0, width: 200, height: 400 })
})

test('planCapture devuelve un plan vacío si el marco queda fuera de todos los monitores', () => {
  const plan = planCapture({ x: 5000, y: 5000, width: 100, height: 100 }, [leftDisplay, rightDisplay])
  assert.equal(plan.pieces.length, 0)
  assert.equal(plan.width, 0)
  assert.equal(plan.height, 0)
})

test('la validación IPC de captura acepta signos negativos y acota opciones', () => {
  assert.deepEqual(validateCaptureRect({ x: -450, y: -120, width: 640, height: 480 }), { x: -450, y: -120, width: 640, height: 480 })
  assert.throws(() => validateCaptureRect({ x: 0.5, y: 0, width: 10, height: 10 }), /capture\.rect\.x/)
  assert.throws(() => validateCaptureRect({ x: 0, y: 0, width: 0, height: 10 }), /capture\.rect\.width/)
  assert.throws(() => validateCaptureRect({ x: 2_000_000, y: 0, width: 10, height: 10 }), /capture\.rect\.x/)
  assert.throws(() => validateCaptureRect({ x: 0, y: -2_000_000, width: 10, height: 10 }), /capture\.rect\.y/)
  assert.deepEqual(
    validateCaptureOptions({ format: 'jpeg', quality: 82, delayMs: 3000, hideApp: true, copyToClipboard: true, rememberFrame: false }),
    { format: 'jpeg', quality: 82, delayMs: 3000, hideApp: true, copyToClipboard: true, rememberFrame: false },
  )
  assert.throws(() => validateCaptureOptions({ format: 'gif', quality: 90, delayMs: 0, hideApp: false, copyToClipboard: false, rememberFrame: true }), /capture\.options\.format/)
  assert.throws(() => validateCaptureOptions({ format: 'png', quality: 101, delayMs: 0, hideApp: false, copyToClipboard: false, rememberFrame: true }), /capture\.options\.quality/)
  assert.throws(() => validateCaptureOptions({ format: 'png', quality: 90, delayMs: -1, hideApp: false, copyToClipboard: false, rememberFrame: true }), /capture\.options\.delayMs/)
  assert.throws(() => validateCaptureOptions({ format: 'png', quality: 90, delayMs: 0, hideApp: 'no', copyToClipboard: false, rememberFrame: true }), /capture\.options\.hideApp/)
  assert.throws(() => validateCaptureOptions({ format: 'png', quality: 90, delayMs: 0, hideApp: true, copyToClipboard: 'no', rememberFrame: true }), /capture\.options\.copyToClipboard/)
  assert.throws(() => validateCaptureOptions({ format: 'png', quality: 90, delayMs: 0, hideApp: true, copyToClipboard: false, rememberFrame: 'no' }), /capture\.options\.rememberFrame/)
  assert.throws(() => validateCaptureOptions({ format: 'png', quality: 90, delayMs: 0, hideApp: true }), /capture\.options\.copyToClipboard/)
})
