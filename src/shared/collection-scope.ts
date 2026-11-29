/** Preferencia de alcance del tablero, por colección en vez de global. */
export const COLLECTION_SCOPE_KEY = 'caballocci.collection-scope'
export const LEGACY_COLLECTION_SCOPE_KEY = 'caballocci.include-subcollections'

export type CollectionScopePreferences = Record<string, boolean>

function cleanPreferences(value: unknown): CollectionScopePreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).filter(([, include]) => typeof include === 'boolean')) as CollectionScopePreferences
}

export function readCollectionScopePreferences(): CollectionScopePreferences {
  try {
    return cleanPreferences(JSON.parse(localStorage.getItem(COLLECTION_SCOPE_KEY) ?? '{}'))
  } catch {
    return {}
  }
}

/** Las colecciones sin preferencia propia siguen la opción global de la fase anterior. */
export function resolveCollectionScope(preferences: CollectionScopePreferences, groupId: string | undefined): boolean {
  if (!groupId) return false
  if (typeof preferences[groupId] === 'boolean') return preferences[groupId]
  try { return localStorage.getItem(LEGACY_COLLECTION_SCOPE_KEY) === 'true' } catch { return false }
}

export function persistCollectionScopePreference(preferences: CollectionScopePreferences, groupId: string, includeSubcollections: boolean): CollectionScopePreferences {
  const next = { ...preferences, [groupId]: includeSubcollections }
  try { localStorage.setItem(COLLECTION_SCOPE_KEY, JSON.stringify(next)) } catch { /* Preferencia opcional. */ }
  return next
}
