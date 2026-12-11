import { describe, expect, it } from 'vitest'
import { emptyData } from '../../data/store'
import type { AppData, SoloFinisher } from '../../data/types'
import { ACTIVITY_XP, evaluate, gainsOfSolo } from '../achievements'
import { merge, track } from '../sync'
import { xpTimeline } from '../xpTimeline'

const T0 = new Date(2026, 11, 10, 18).getTime()
const solo = (id: string, type: SoloFinisher['type'] = 'abdos', at = T0): SoloFinisher => ({ type, id, name: id, items: ['30 abdos'], startedAt: at, endedAt: at + 240000 })
const value = (d: AppData, id: string) => evaluate(d, T0 + 1e7).list.find((a) => a.def.id === id)!.value

describe('finisher fait seul, hors séance', () => {
  it('compte comme un finisher pour l’XP et les succès', () => {
    const d: AppData = { ...emptyData(), soloFinishers: { a: solo('abdos_1'), b: solo('dos_1', 'dos') } }
    expect(value(d, 'finisher')).toBe(2)
    expect(value(d, 'polyvalent')).toBe(2)
    const g = gainsOfSolo(d, 'b')
    expect(g.xp).toBeGreaterThanOrEqual(ACTIVITY_XP.finisher)
    expect(g.gains.length).toBeGreaterThanOrEqual(0)
  })

  it('ne compte pas pour la série « Jusqu’au bout » (finishers de séances d’affilée)', () => {
    const d: AppData = { ...emptyData(), soloFinishers: { a: solo('abdos_1'), b: solo('abdos_2') } }
    expect(value(d, 'jusquau_bout')).toBe(0)
  })

  it('passe par la synchro téléphone ↔ PC', () => {
    const base = emptyData()
    const phone: AppData = { ...base, soloFinishers: { a: solo('abdos_1') } }
    phone.sync = track(base, phone, T0)
    const out = merge(base, phone, T0 + 1000)
    expect(out.soloFinishers?.a?.id).toBe('abdos_1')
    // Suppression sur un appareil : elle gagne sur l'autre.
    const gone: AppData = { ...phone, soloFinishers: {} }
    gone.sync = track(phone, gone, T0 + 2000)
    expect(merge(phone, gone, T0 + 3000).soloFinishers?.a).toBeUndefined()
  })

  it('la courbe d’XP du PC l’inclut à la fin', () => {
    const d: AppData = { ...emptyData(), soloFinishers: { a: solo('abdos_1') } }
    const tl = xpTimeline(d, T0 + 1e7)
    expect(tl.points[tl.points.length - 1].xp).toBeGreaterThanOrEqual(ACTIVITY_XP.finisher)
  })
})
