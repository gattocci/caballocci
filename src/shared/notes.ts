/** Bloc de notas de la app: lista de notas por espacio y una lista global. */

export const NOTES_STORAGE_KEY = 'caballocci.notes-bloc'
/** Clave de las notas que no pertenecen a ningún espacio. No puede colisionar con un UUID. */
export const GLOBAL_NOTES_KEY = 'global'

export type NoteBlocItem = { id: string; text: string; /** Heredado: las notas del popover no muestran título. */ title?: string }

export function isNoteBlocItem(value: unknown): value is NoteBlocItem {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return typeof item.id === 'string'
    && typeof item.text === 'string'
    && (item.title === undefined || typeof item.title === 'string')
}

/** Lee el bloc tolerando datos viejos o corruptos: cada lista inválida queda vacía. */
export function readStoredNoteBloc(raw: string | null = null): Record<string, NoteBlocItem[]> {
  try {
    const source = raw ?? (typeof localStorage === 'undefined' ? 'null' : localStorage.getItem(NOTES_STORAGE_KEY))
    const stored = JSON.parse(source || '{}') as Record<string, unknown>
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {}
    return Object.fromEntries(Object.entries(stored).map(([key, value]) => [
      key,
      Array.isArray(value) ? value.filter(isNoteBlocItem) : [],
    ]))
  } catch {
    return {}
  }
}
