import assert from 'node:assert/strict'
import test from 'node:test'
import { readStoredNoteBloc } from '../../src/shared/notes.ts'

test('el bloc acepta notas sin título y descarta elementos corruptos', () => {
  const bloc = readStoredNoteBloc(JSON.stringify({
    global: [
      { id: 'a', text: 'Texto sin título' },
      { id: 'b', title: 'Heredado', text: 'Texto con título viejo' },
      { id: 'c', title: 3, text: 'Título inválido' },
      { id: 'd' },
      null,
    ],
    'espacio-1': 'no es una lista',
  }))

  assert.deepEqual(bloc, {
    global: [
      { id: 'a', text: 'Texto sin título' },
      { id: 'b', title: 'Heredado', text: 'Texto con título viejo' },
    ],
    'espacio-1': [],
  })
})

test('un bloc vacío, roto o con forma inesperada no rompe la lectura', () => {
  assert.deepEqual(readStoredNoteBloc(null), {})
  assert.deepEqual(readStoredNoteBloc('no es json'), {})
  assert.deepEqual(readStoredNoteBloc('[]'), {})
})
