import { describe, expect, it } from 'vitest'
import { exerciseFromCatalog, CATALOG } from '../../data/catalog'
import type { Program } from '../../data/types'
import { finalize, isFocus, startFrom } from '../session'

const program: Program = { id: 'p', name: 'Haut du corps', createdAt: 0, exercises: [exerciseFromCatalog(CATALOG[0])] }

describe('mode de séance (libre / focus)', () => {
  it('le mode est demandé au départ par défaut', () => {
    const s = startFrom(program, 0)
    expect(s.mode).toBeUndefined()
    expect(isFocus(s)).toBe(false)
  })
  it('le réglage impose le mode', () => {
    expect(startFrom(program, 0, 'focus').mode).toBe('focus')
    expect(isFocus(startFrom(program, 0, 'focus'))).toBe(true)
    expect(startFrom(program, 0, 'libre').mode).toBe('libre')
  })
  it('une séance libre sans exercice est toujours en mode libre', () => {
    expect(startFrom(null, 0).mode).toBe('libre')
    expect(startFrom(null, 0, 'focus').mode).toBe('libre')
  })
  it('le mode est gardé dans l’historique', () => {
    const s = startFrom(program, 0, 'focus')
    const done = { ...s, exercises: s.exercises.map((e) => ({ ...e, sets: e.sets.map((x) => ({ ...x, done: true })) })) }
    expect(finalize(done, 1000).mode).toBe('focus')
  })
})
