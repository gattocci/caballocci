import assert from 'node:assert/strict'
import test from 'node:test'
import {
  AUTOSTART_DESKTOP_FILE,
  buildLinuxDesktopEntry,
  createAutostartController,
  linuxAutostartFilePath,
  quoteDesktopExecArg,
  type AutostartFileSystem,
  type AutostartLoginItem,
} from '../../electron/autostart.ts'

function memoryFileSystem() {
  const files = new Map<string, string>()
  const fileSystem: AutostartFileSystem = {
    exists: filePath => files.has(filePath),
    write: (filePath, contents) => { files.set(filePath, contents) },
    remove: filePath => { files.delete(filePath) },
  }
  return { files, fileSystem }
}

function loginItemSpy(initial = false) {
  let enabled = initial
  let legacyCleared = 0
  const loginItem: AutostartLoginItem = {
    isEnabled: () => enabled,
    setEnabled: value => { enabled = value },
    clearLegacy: () => { legacyCleared += 1 },
  }
  return { loginItem, current: () => enabled, legacyCleared: () => legacyCleared }
}

test('linuxAutostartFilePath respeta XDG_CONFIG_HOME absoluto', () => {
  assert.equal(
    linuxAutostartFilePath({ xdgConfigHome: '/custom/config', homeDir: '/home/ana' }),
    `/custom/config/autostart/${AUTOSTART_DESKTOP_FILE}`,
  )
})

test('linuxAutostartFilePath ignora XDG_CONFIG_HOME relativo y usa ~/.config', () => {
  assert.equal(
    linuxAutostartFilePath({ xdgConfigHome: 'config', homeDir: '/home/ana' }),
    `/home/ana/.config/autostart/${AUTOSTART_DESKTOP_FILE}`,
  )
})

test('linuxAutostartFilePath devuelve null sin directorio personal', () => {
  assert.equal(linuxAutostartFilePath({}), null)
})

test('quoteDesktopExecArg cita y escapa caracteres reservados', () => {
  assert.equal(quoteDesktopExecArg('/opt/caballocci'), '"/opt/caballocci"')
  assert.equal(quoteDesktopExecArg('/opt/mi app/caballocci'), '"/opt/mi app/caballocci"')
  assert.equal(quoteDesktopExecArg('/opt/a"b$c`d\\e%f'), '"/opt/a\\"b\\$c\\`d\\\\e%%f"')
})

test('buildLinuxDesktopEntry genera una entrada XDG válida', () => {
  const entry = buildLinuxDesktopEntry('/opt/mi app/caballocci')
  const lines = entry.split('\n')
  assert.equal(lines[0], '[Desktop Entry]')
  assert.ok(lines.includes('Type=Application'))
  assert.ok(lines.includes('Terminal=false'))
  assert.ok(lines.includes('X-GNOME-Autostart-enabled=true'))
  assert.ok(lines.includes('Exec="/opt/mi app/caballocci"'))
})

test('en Windows delega en el elemento de inicio del sistema', () => {
  const spy = loginItemSpy(false)
  const controller = createAutostartController({
    platform: 'win32',
    isPackaged: true,
    execPath: 'C:\\Apps\\caballocci\\caballocci.exe',
    loginItem: spy.loginItem,
  })
  assert.equal(controller.isSupported(), true)
  assert.equal(controller.isEnabled(), false)
  assert.equal(controller.setEnabled(true), true)
  assert.equal(spy.current(), true)
  assert.equal(spy.legacyCleared(), 1)
  assert.equal(controller.setEnabled(false), false)
  assert.equal(spy.current(), false)
  assert.equal(spy.legacyCleared(), 2)
})

test('en Linux escribe y elimina el archivo de autostart', () => {
  const { files, fileSystem } = memoryFileSystem()
  const controller = createAutostartController({
    platform: 'linux',
    isPackaged: true,
    execPath: '/opt/caballocci',
    homeDir: '/home/ana',
    fileSystem,
  })
  const target = `/home/ana/.config/autostart/${AUTOSTART_DESKTOP_FILE}`
  assert.equal(controller.isSupported(), true)
  assert.equal(controller.isEnabled(), false)
  assert.equal(controller.setEnabled(true), true)
  assert.equal(controller.isEnabled(), true)
  assert.equal(files.get(target), buildLinuxDesktopEntry('/opt/caballocci'))
  assert.equal(controller.setEnabled(false), false)
  assert.equal(controller.isEnabled(), false)
  assert.equal(files.has(target), false)
})

test('en macOS delega en el elemento de inicio del sistema', () => {
  const spy = loginItemSpy(true)
  const controller = createAutostartController({
    platform: 'darwin',
    isPackaged: true,
    execPath: '/Applications/caballocci.app/Contents/MacOS/caballocci',
    loginItem: spy.loginItem,
  })
  assert.equal(controller.isSupported(), true)
  assert.equal(controller.isEnabled(), true)
  assert.equal(controller.setEnabled(false), false)
  assert.equal(spy.current(), false)
})

test('no hay soporte en Linux sin directorio personal', () => {
  const controller = createAutostartController({
    platform: 'linux',
    isPackaged: true,
    execPath: '/opt/caballocci',
    loginItem: loginItemSpy(false).loginItem,
  })
  assert.equal(controller.isSupported(), false)
  assert.equal(controller.isEnabled(), false)
  assert.throws(() => controller.setEnabled(true), /no está disponible/)
})

test('no hay soporte si la aplicación no está empaquetada', () => {
  const spy = loginItemSpy(true)
  const controller = createAutostartController({
    platform: 'win32',
    isPackaged: false,
    execPath: 'electron.exe',
    loginItem: spy.loginItem,
  })
  assert.equal(controller.isSupported(), false)
  assert.equal(controller.isEnabled(), false)
  assert.throws(() => controller.setEnabled(true), /no está disponible/)
  assert.equal(spy.current(), true)
})

test('plataformas no soportadas no anuncian soporte', () => {
  const controller = createAutostartController({
    platform: 'freebsd',
    isPackaged: true,
    execPath: '/usr/bin/caballocci',
    loginItem: loginItemSpy(false).loginItem,
  })
  assert.equal(controller.isSupported(), false)
  assert.equal(controller.isEnabled(), false)
})
