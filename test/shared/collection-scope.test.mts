import assert from 'node:assert/strict'
import test from 'node:test'
import {
  COLLECTION_SCOPE_KEY,
  LEGACY_COLLECTION_SCOPE_KEY,
  persistCollectionScopePreference,
  readCollectionScopePreferences,
  resolveCollectionScope,
} from '../../src/shared/collection-scope.ts'
import { installStorageMocks } from '../helpers/storage.mts'

test('la preferencia se guarda por colección y no altera a las demás', t => {
  const { local } = installStorageMocks(t)
  const first = persistCollectionScopePreference({}, 'campania', true)
  const second = persistCollectionScopePreference(first, 'series', false)

  assert.deepEqual(JSON.parse(local.getItem(COLLECTION_SCOPE_KEY) ?? '{}'), { campania: true, series: false })
  assert.equal(resolveCollectionScope(second, 'campania'), true)
  assert.equal(resolveCollectionScope(second, 'series'), false)
})

test('una colección sin preferencia usa la opción global heredada', t => {
  const { local } = installStorageMocks(t)
  local.setItem(LEGACY_COLLECTION_SCOPE_KEY, 'true')

  const preferences = persistCollectionScopePreference({}, 'series', false)
  assert.equal(resolveCollectionScope(preferences, 'campania'), true)
  assert.equal(resolveCollectionScope(preferences, 'series'), false)
  assert.equal(resolveCollectionScope(preferences, undefined), false)
})

test('los datos corruptos no rompen el alcance', t => {
  const { local } = installStorageMocks(t)
  local.setItem(COLLECTION_SCOPE_KEY, '{roto')

  assert.deepEqual(readCollectionScopePreferences(), {})
  local.setItem(COLLECTION_SCOPE_KEY, JSON.stringify({ campania: true, series: 'quizá' }))
  assert.deepEqual(readCollectionScopePreferences(), { campania: true })
})
