import { describe, expect, it } from 'vitest'
import { exerciseFromCatalog, CATALOG } from '../../data/catalog'
import type { Program } from '../../data/types'
import { finalize, isFocus, startFrom, startTimerFor } from '../session'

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

describe('mode focus : minuteur sur un exercice', () => {
  it('enchaîne seulement les séries en durée de cet exercice, repos compris', () => {
    const plank = { ...exerciseFromCatalog(CATALOG[0]), id: 'g', name: 'Gainage', sets: [1, 2, 3].map(() => ({ phase: 'travail' as const, durationSec: 45, restSec: 30 })) }
    const s = startFrom({ id: 'p', name: 'P', createdAt: 0, exercises: [program.exercises[0], plank] }, 0, 'focus')
    const id = s.exercises[1].id
    const t = startTimerFor(s, id, 0).timer!
    expect(t.steps.map((x) => x.kind)).toEqual(['prep', 'work', 'rest', 'work', 'rest', 'work'])
    expect(t.steps.filter((x) => x.kind === 'work').every((x) => x.exId === id)).toBe(true)
    expect(startTimerFor(s, s.exercises[0].id, 0).timer).toBeUndefined()
  })
})
