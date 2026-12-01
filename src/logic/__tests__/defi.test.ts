import { describe, expect, it } from 'vitest'
import { emptyData } from '../../data/store'
import type { AppData, DefiDay, DefiLevel, Program, Session } from '../../data/types'
import { DEFI_XP, POOL, achievedLevel, amountFor, defiFor, defiStats, drawDefi, slotsFor } from '../defi'
import { evaluate, gainsOfDefi } from '../achievements'
import { merge, track } from '../sync'
import { computeReminders } from '../reminders'
import { addDays, parseKey } from '../util'

const MON = '2026-11-30' // un lundi

/** Défi réussi le jour `key` à la difficulté `level` (fini à `hour` h). */
function won(key: string, level: DefiLevel = 'normale', hour = 18): DefiDay {
  const d = defiFor(emptyData(), key, level)
  const at = parseKey(key).getTime() + hour * 3600000
  return { ...d, startedAt: at - 600000, doneAt: at, items: d.items.map((it) => ({ ...it, done: it.target, doneAt: at })) }
}

const withDefis = (keys: string[], patch: Partial<AppData> = {}, level: DefiLevel = 'normale'): AppData => ({
  ...emptyData(),
  defis: Object.fromEntries(keys.map((k) => [k, won(k, level)])),
  ...patch,
})

const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i))

describe('défi du jour : tirage', () => {
  it('même défi toute la journée, différent d’un jour à l’autre', () => {
    const d = emptyData()
    const a = drawDefi(d, MON).map((x) => x.id)
    expect(drawDefi(d, MON).map((x) => x.id)).toEqual(a)
    expect(a).toHaveLength(4)
    const week = days(MON, 7).map((k) => drawDefi(d, k).map((x) => x.id).join())
    expect(new Set(week).size).toBeGreaterThan(3)
  })

  it('un exercice par zone : haut, bas, gainage, cardio', () => {
    const ids = drawDefi(emptyData(), MON).map((x) => x.id)
    expect(POOL.haut.some((x) => x.id === ids[0])).toBe(true)
    expect(POOL.bas.some((x) => x.id === ids[1])).toBe(true)
    expect(POOL.tronc.some((x) => x.id === ids[2])).toBe(true)
    expect(POOL.cardio.some((x) => x.id === ids[3])).toBe(true)
  })

  it('évite la zone chargée par la séance du jour (et le réglage le coupe)', () => {
    const legs: Program = {
      id: 'p', name: 'Jambes', createdAt: 0,
      exercises: [{ id: 'e', name: 'Squat', group: 'quadriceps', parCote: false, restSec: 90, sets: Array.from({ length: 8 }, () => ({ phase: 'travail' as const, reps: 5 })) }],
    }
    const d: AppData = { ...emptyData(), programs: [legs], planOverrides: { [MON]: 'p' } }
    expect(slotsFor(d, MON)).toEqual(['haut', 'haut', 'tronc', 'cardio'])
    expect(drawDefi(d, MON).some((x) => POOL.bas.some((b) => b.id === x.id))).toBe(false)
    expect(slotsFor({ ...d, settings: { ...d.settings, defiAvoid: false } }, MON)).toEqual(['haut', 'bas', 'tronc', 'cardio'])
  })

  it('pas les exercices des 7 derniers défis', () => {
    const d = withDefis(days(addDays(MON, -7), 7))
    const recent = new Set(Object.values(d.defis!).flatMap((x) => x.items.map((it) => it.catalogId)))
    const today = drawDefi(d, MON).map((x) => x.id)
    // Le cardio n'a que 4 exercices : il peut revenir ; les autres zones ont de quoi varier.
    expect(today.slice(0, 3).filter((id) => recent.has(id)).length).toBeLessThanOrEqual(1)
  })

  it('respecte « Mon matériel » (pas de barre de traction ni de banc ni de mur)', () => {
    const d: AppData = { ...emptyData(), settings: { ...emptyData().settings, equipment: [] } }
    for (const k of days(MON, 30)) {
      const ids = drawDefi(d, k).map((x) => x.id)
      for (const no of ['traction_pronation', 'dips_banc', 'chaise_murale', 'traction_australienne']) expect(ids).not.toContain(no)
    }
  })

  it('quantités : Simple ×0,6, Difficile ×1,5, arrondies à 5', () => {
    expect([amountFor(20, 'simple'), amountFor(20, 'normale'), amountFor(20, 'difficile')]).toEqual([12, 20, 30])
    expect([amountFor(45, 'simple', true), amountFor(45, 'normale', true), amountFor(45, 'difficile', true)]).toEqual([25, 45, 70])
    expect(amountFor(8, 'simple')).toBe(5)
    expect(amountFor(8, 'difficile')).toBe(12)
  })
})

describe('défi du jour : réussite, série et bouclier', () => {
  it('moins que prévu : réussi à la difficulté en dessous', () => {
    const d = won(MON, 'difficile')
    const lower = { ...d, items: d.items.map((it) => ({ ...it, done: amountFor(it.base, 'normale', it.sec) })) }
    expect(achievedLevel(d)).toBe('difficile')
    expect(achievedLevel(lower)).toBe('normale')
    expect(achievedLevel({ ...d, items: d.items.map((it) => ({ ...it, done: 1 })) })).toBeUndefined()
    expect(achievedLevel({ ...d, doneAt: undefined })).toBeUndefined()
  })

  it('série : un jour manqué par semaine est couvert par le bouclier, pas deux', () => {
    // Lundi → dimanche, jeudi manqué : 6 jours de série, bouclier utilisé.
    const keys = days(MON, 7).filter((_, i) => i !== 3)
    const s = defiStats(withDefis(keys), addDays(MON, 6))
    expect(s.streak).toBe(6)
    expect(s.shieldReady).toBe(false)
    expect(s.shielded.has(addDays(MON, 3))).toBe(true)
    // Deux jours manqués la même semaine : la série repart.
    const two = days(MON, 7).filter((_, i) => i !== 2 && i !== 4)
    expect(defiStats(withDefis(two), addDays(MON, 6)).streak).toBe(2)
  })

  it('aujourd’hui pas encore fait ne casse pas la série', () => {
    const s = defiStats(withDefis(days(MON, 3)), addDays(MON, 3))
    expect(s.streak).toBe(3)
    expect(s.shieldReady).toBe(true)
  })

  it('XP du défi et succès « Défi relevé », « Série de victoires », « Semaine pleine »', () => {
    const d = withDefis(days(MON, 7))
    const ev = evaluate(d, parseKey(addDays(MON, 7)).getTime())
    expect(ev.facts.defiXp).toBe(7 * DEFI_XP.normale)
    const get = (id: string) => ev.list.find((a) => a.def.id === id)!
    expect(get('defi_releve').reached).toBe(1)
    expect(get('serie_victoires').reached).toBe(2) // 3 et 7 jours
    expect(get('semaine_pleine').reached).toBe(1)
    expect(get('repos_actif').value).toBe(7) // aucune séance prévue
  })

  it('« Tous terrains », « Sans filet », secrets Juste à temps et Aube spartiate', () => {
    const d: AppData = { ...emptyData(), defis: { [MON]: won(MON, 'simple'), [addDays(MON, 1)]: won(addDays(MON, 1), 'normale', 23.6), [addDays(MON, 2)]: won(addDays(MON, 2), 'difficile', 6) } }
    const ev = evaluate(d, parseKey(addDays(MON, 3)).getTime())
    const get = (id: string) => ev.list.find((a) => a.def.id === id)!
    expect(get('tous_terrains').reached).toBe(1)
    expect(get('sans_filet').value).toBe(1)
    expect(get('juste_a_temps').reached).toBe(1)
    expect(get('aube_spartiate').reached).toBe(1)
  })

  it('« Doublé » : séance et défi le même jour', () => {
    const at = parseKey(MON).getTime() + 10 * 3600000
    const s: Session = { id: 's', programName: 'Libre', startedAt: at, endedAt: at + 3600000, exercises: [] }
    const ev = evaluate(withDefis([MON], { sessions: [s] }), at + 86400000)
    expect(ev.list.find((a) => a.def.id === 'double')!.value).toBe(1)
  })

  it('gains d’un défi : XP du défi et médailles', () => {
    const d = withDefis([MON])
    const g = gainsOfDefi(d, MON)
    expect(g.xp).toBeGreaterThanOrEqual(DEFI_XP.normale)
    expect(g.gains.map((x) => x.achievement.def.id)).toContain('defi_releve')
  })
})

describe('défi du jour : synchro et rappels', () => {
  it('les défis passent par la synchro', () => {
    const a = emptyData()
    const b = withDefis([MON])
    const sync = track(a, b, 1000)
    expect(sync?.stamps[`defi:${MON}`]).toBe(1000)
    const merged = merge(emptyData(), { ...b, sync }, 2000)
    expect(merged.defis?.[MON]?.doneAt).toBeTruthy()
    // Données d'une appli qui ne connaît pas les défis : rien ne casse.
    const old = { ...emptyData() } as AppData
    delete old.defis
    expect(() => merge(old, { ...b, sync })).not.toThrow()
  })

  it('rappel du défi chaque jour, sauf si le défi est fini', () => {
    const now = parseKey(MON).getTime() + 8 * 3600000
    const base = emptyData()
    const d: AppData = { ...base, settings: { ...base.settings, notifDefi: true, notifDefiTime: '19:00' }, defis: { [MON]: won(MON) } }
    const r = computeReminders(d, now)
    expect(r).toHaveLength(6)
    expect(r[0].title).toBe('Défi du jour')
  })
})
