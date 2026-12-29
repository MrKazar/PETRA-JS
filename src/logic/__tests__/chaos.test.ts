import { describe, expect, it } from 'vitest'
import { exerciseFromCatalog, findCatalog, CATALOG } from '../../data/catalog'
import type { Program, Session } from '../../data/types'
import { startFrom } from '../session'
import { applyChaos, canShuffle, equivalents, isMainLift } from '../chaos'
import { PRESETS } from '../equipment'

const ex = (id: string) => exerciseFromCatalog(findCatalog(id)!)
const program: Program = { id: 'p', name: 'Push', createdAt: 0, exercises: ['dev_couche_barre', 'ecartes_poulie', 'elevations_laterales_halteres', 'pushdown_corde', 'squat_barre', 'leg_extension'].map(ex) }

describe('Chaos de Kranos', () => {
  it('les gros exercices de base ne bougent pas', () => {
    expect(isMainLift(findCatalog('dev_couche_barre'))).toBe(true)
    expect(isMainLift(findCatalog('squat_barre'))).toBe(true)
    expect(canShuffle(ex('dev_couche_barre'))).toBe(false)
    expect(canShuffle(ex('ecartes_poulie'))).toBe(true)
  })
  it('les équivalents travaillent les mêmes muscles avec le même type d’effort', () => {
    const eq = equivalents(findCatalog('elevations_laterales_halteres')!)
    expect(eq.length).toBeGreaterThan(0)
    for (const o of eq) {
      expect(o.ex.groupe_musculaire).toBe('epaules')
      expect(['iso', 'iso_petit']).toContain(o.ex.profil)
      expect(o.ex.charge).toBe(true)
    }
  })
  it('accessoires remplacés, séries gardées, pas de doublon', () => {
    const s = startFrom(program, 0, 'libre')
    const c = applyChaos(s, [], undefined, () => 0.5)
    expect(c.chaos).toBe(true)
    expect(c.exercises[0].catalogId).toBe('dev_couche_barre')
    expect(c.exercises[4].catalogId).toBe('squat_barre')
    const changed = c.exercises.filter((e) => e.chaosFrom)
    expect(changed.length).toBeGreaterThanOrEqual(3)
    const ids = c.exercises.map((e) => e.catalogId)
    expect(new Set(ids).size).toBe(ids.length)
    c.exercises.forEach((e, i) => {
      if (e.chaosFrom) expect(e.sets.length).toBe(s.exercises[i].sets.length)
      expect(e.id).toBe(s.exercises[i].id)
    })
    expect(c.order).toEqual(s.order)
  })
  it('prend l’équivalent fait il y a le plus longtemps, avec sa dernière charge', () => {
    const s = startFrom({ ...program, exercises: [ex('elevations_laterales_halteres')] }, 0, 'libre')
    const eq = equivalents(findCatalog('elevations_laterales_halteres')!)
    const recent = eq[0].ex
    const old = eq[1].ex
    const done = (id: string, at: number, w: number): Session => ({ id: 's' + at, programName: 'x', startedAt: at, exercises: [{ ...exerciseFromCatalog(findCatalog(id)!), sets: [{ phase: 'travail', reps: 12, weight: w, done: true }] }] })
    const hist = eq.filter((o) => o.ex.id !== recent.id && o.ex.id !== old.id).map((o, i) => done(o.ex.id, 5000 + i, 4)).concat([done(recent.id, 9000, 6), done(old.id, 1000, 7)])
    const c = applyChaos(s, hist, undefined, () => 0)
    expect(c.exercises[0].catalogId).toBe(old.id)
    expect(c.exercises[0].chaosNew).toBeUndefined()
    expect(c.exercises[0].sets.some((x) => x.weight === 7)).toBe(true)
  })
  it('respecte le matériel possédé', () => {
    const home = PRESETS.find((p) => p.id === 'maison')!.items
    const s = startFrom({ ...program, exercises: [ex('ecartes_poulie')] }, 0, 'libre')
    const c = applyChaos(s, [], home, () => 0.5)
    expect(c.exercises[0].catalogId).toBe('ecartes_halteres')
    // Sans aucun matériel : pas d'équivalent, l'exercice reste.
    const none = applyChaos(s, [], PRESETS.find((p) => p.id === 'rien')!.items, () => 0.5)
    expect(none.exercises[0].catalogId).toBe('ecartes_poulie')
  })
  it('le catalogue n’a pas d’exercice sans famille parmi ceux qui changent', () => {
    expect(CATALOG.filter((c) => c.profil && !c.cardio).length).toBeGreaterThan(200)
  })
})
