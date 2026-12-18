import fs from 'node:fs'
import path from 'node:path'

/** Nombre visible de la aplicación en el inicio automático del sistema. */
export const AUTOSTART_APP_NAME = 'caballocci'
/** Nombre del valor que Electron escribe en el registro de Windows. */
export const AUTOSTART_REGISTRY_NAME = 'caballocci'
/** Nombre que usaban versiones anteriores (AppUserModelId) y debe limpiarse al migrar. */
export const LEGACY_AUTOSTART_REGISTRY_NAME = 'com.caballocci.desktop'
/** Archivo XDG que usan los escritorios de Linux para el inicio automático. */
export const AUTOSTART_DESKTOP_FILE = 'caballocci.desktop'

/**
 * Acceso al mecanismo nativo de inicio automático (Windows y macOS).
 * `isEnabled` debe devolver el estado efectivo: en Windows tiene en cuenta
 * si el elemento está habilitado en el Administrador de tareas.
 */
export interface AutostartLoginItem {
  isEnabled(): boolean
  setEnabled(enabled: boolean): void
  /** Limpia entradas de versiones anteriores que usaban otro nombre de registro. */
  clearLegacy?(): void
}

/** Acceso al sistema de archivos, inyectable para poder probar Linux sin tocar el disco. */
export interface AutostartFileSystem {
  exists(filePath: string): boolean
  write(filePath: string, contents: string): void
  remove(filePath: string): void
}

export interface AutostartControllerOptions {
  platform: NodeJS.Platform
  isPackaged: boolean
  execPath: string
  homeDir?: string
  xdgConfigHome?: string
  loginItem?: AutostartLoginItem
  fileSystem?: AutostartFileSystem
}

export interface AutostartController {
  /** Indica si la plataforma permite registrar el inicio automático en esta ejecución. */
  isSupported(): boolean
  /** Estado efectivo según el sistema operativo, no según la preferencia guardada. */
  isEnabled(): boolean
  /** Aplica el estado y devuelve el estado efectivo resultante. */
  setEnabled(enabled: boolean): boolean
}

const nodeFileSystem: AutostartFileSystem = {
  exists: filePath => fs.existsSync(filePath),
  write: (filePath, contents) => {
    fs.mkdirSync(path.posix.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, contents, { encoding: 'utf8', mode: 0o644 })
  },
  remove: filePath => { fs.rmSync(filePath, { force: true }) },
}

/**
 * Ruta del archivo de autostart de Linux según la especificación XDG.
 * `XDG_CONFIG_HOME` debe ser absoluta; si no lo es, se ignora.
 */
export function linuxAutostartFilePath(options: { homeDir?: string; xdgConfigHome?: string }): string | null {
  const xdgConfigHome = options.xdgConfigHome?.trim()
  if (xdgConfigHome && path.posix.isAbsolute(xdgConfigHome)) {
    return path.posix.join(xdgConfigHome, 'autostart', AUTOSTART_DESKTOP_FILE)
  }
  const homeDir = options.homeDir?.trim()
  if (!homeDir) return null
  return path.posix.join(homeDir, '.config', 'autostart', AUTOSTART_DESKTOP_FILE)
}

/**
 * Cita un argumento de `Exec` según la especificación Desktop Entry:
 * se encierra entre comillas dobles y se escapan `"`, `` ` ``, `$` y `\`.
 * Los `%` se duplican para que no se interpreten como códigos de campo.
 */
export function quoteDesktopExecArg(value: string): string {
  const escaped = value.replace(/%/g, '%%').replace(/([\\`"$])/g, '\\$1')
  return `"${escaped}"`
}

export function buildLinuxDesktopEntry(execPath: string): string {
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Version=1.0',
    `Name=${AUTOSTART_APP_NAME}`,
    'Comment=Iniciar caballocci al iniciar sesión',
    `Exec=${quoteDesktopExecArg(execPath)}`,
    'Terminal=false',
    'X-GNOME-Autostart-enabled=true',
    '',
  ].join('\n')
}

export function createAutostartController(options: AutostartControllerOptions): AutostartController {
  const fileSystem = options.fileSystem ?? nodeFileSystem
  const linuxPath = options.platform === 'linux'
    ? linuxAutostartFilePath({ homeDir: options.homeDir, xdgConfigHome: options.xdgConfigHome })
    : null
  const supported = options.isPackaged && (
    options.platform === 'linux'
      ? linuxPath !== null
      : options.platform === 'win32' || options.platform === 'darwin'
        ? options.loginItem !== undefined
        : false
  )

  const isEnabled = () => {
    if (!supported) return false
    if (linuxPath) return fileSystem.exists(linuxPath)
    return options.loginItem!.isEnabled()
  }

  const setEnabled = (enabled: boolean) => {
    if (!supported) throw new Error('El inicio automático no está disponible en esta plataforma.')
    if (linuxPath) {
      if (enabled) fileSystem.write(linuxPath, buildLinuxDesktopEntry(options.execPath))
      else fileSystem.remove(linuxPath)
      return isEnabled()
    }
    options.loginItem!.clearLegacy?.()
    options.loginItem!.setEnabled(enabled)
    return isEnabled()
  }

  return { isSupported: () => supported, isEnabled, setEnabled }
}
