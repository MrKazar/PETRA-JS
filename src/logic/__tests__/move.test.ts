import { describe, expect, it } from 'vitest'
import type { ActiveSession, ProgramExercise, Session } from '../../data/types'
import { exerciseFromCatalog, findCatalog, migrateExercise } from '../../data/catalog'
import { bestChrono, canMove, describeMove, distanceHistory, formatChrono, formatDistance, moveKind, moveRecords, newMoveRecords, sessionDistance, setDistanceM, withMoveKind } from '../move'
import { describeSet, estimateDuration, finalize, personalRecords, statsOf, toSessionExercise } from '../session'
import { liftsOf } from '../stats'
import { evaluate } from '../achievements'
import { emptyData } from '../../data/store'
import { applyShare, decodeShare, encodeShare, shareProgram } from '../share'

const farmer = () => exerciseFromCatalog(findCatalog('farmer_walk')!, 32)

function done(ex: ProgramExercise, startedAt: number, patch: (i: number) => Partial<Session['exercises'][0]['sets'][0]> = () => ({})): Session {
  const e = toSessionExercise(ex)
  e.sets = e.sets.map((s, i) => ({ ...s, done: true, ...patch(i) }))
  const a: ActiveSession = { id: `s${startedAt}`, programName: 'P', startedAt, exercises: [e] }
  return finalize(a, startedAt + 3_600_000)
}

describe('Exercices en déplacement', () => {
  it('la marche du fermier reste en secondes tant qu’on ne change pas la mesure', () => {
    const f = farmer()
    expect(canMove(f)).toBe(true)
    expect(moveKind(f)).toBe('temps')
    expect(f.move).toBeUndefined()
    expect(canMove(exerciseFromCatalog(findCatalog('dev_couche_barre')!))).toBe(false)
  })

  it('passer en allers-retours garde types, charges et repos ; 1 A/R = 2 allers', () => {
    const f = withMoveKind(farmer(), 'ar', 20)
    expect(f.move).toEqual({ mode: 'ar', legM: 20, chrono: undefined })
    expect(f.sets.map((s) => [s.phase, s.reps, s.unit])).toEqual([['chauffe', 1, 'A/R'], ['travail', 2, 'A/R'], ['travail', 2, 'A/R'], ['hypertrophie', 3, 'A/R']])
    expect(f.sets[1].weight).toBe(32)
    expect(f.sets.every((s) => s.durationSec == null)).toBe(true)
    expect(setDistanceM(f.sets[1], f.move)).toBe(80)
    expect(describeSet(f.sets[1], false, f.move)).toBe('2 A/R (80 m) × 32 kg')
    // Retour au temps : plus de mesure en déplacement.
    const back = withMoveKind(f, 'temps')
    expect(back.move).toBeUndefined()
    expect(back.sets[1].durationSec).toBe(40)
    expect(back.sets[1].unit).toBeUndefined()
  })

  it('fentes marchées en mètres : pas de « par côté », durée estimée sans doubler', () => {
    const f = withMoveKind(exerciseFromCatalog(findCatalog('fentes_marchees')!, 16), 'distance')
    expect(describeSet({ ...f.sets[1], reps: 30 }, f.parCote, f.move)).toBe('30 m × 16 kg')
    expect(estimateDuration({ exercises: [f] }, 0)).toBeGreaterThan(0)
  })

  it('la distance ne compte ni dans le tonnage ni dans le 1RM, mais la série compte', () => {
    const f = withMoveKind(farmer(), 'ar', 20)
    const s = done(f, 1000)
    expect(statsOf(s).volumeKg).toBe(0)
    expect(statsOf(s).setsDone).toBe(4)
    expect(liftsOf(s).every((l) => l.tonnage === 0)).toBe(true)
    expect(personalRecords([s])).toEqual([])
    expect(sessionDistance(s)).toEqual({ total: 40 + 80 + 80 + 120, loaded: 320 })
  })

  it('records : plus lourd, plus loin, plus vite, et records battus dans la séance', () => {
    const f = withMoveKind(farmer(), 'ar', 20)
    const a = done({ ...f, move: { ...f.move!, chrono: true } }, 1000, (i) => ({ chronoSec: [20, 35, 36, 60][i] }))
    const b = done({ ...f, move: { ...f.move!, chrono: true }, sets: f.sets.map((s) => ({ ...s, weight: s.phase === 'travail' ? 36 : s.weight })) }, 2000, (i) => ({ chronoSec: [19, 34, 37, 58][i] }))
    const [r] = moveRecords([a, b])
    expect(r.heaviest).toEqual({ weight: 36, dist: 80 })
    expect(r.farthest.dist).toBe(120)
    expect(r.sessions).toBe(2)
    // Plus vite : la meilleure allure, sur une distance au moins aussi longue.
    expect(r.fastest).toEqual({ sec: 34, dist: 80, weight: 36 })
    expect(bestChrono([a, b], f, 80)).toBe(34)
    const news = newMoveRecords(b, [a, b])
    expect(news).toHaveLength(1)
    expect(news[0]).toContain('36 kg sur 80 m')
    expect(newMoveRecords(a, [a, b])).toEqual([])
    expect(distanceHistory([a, b], 'farmer_walk').map((p) => p.v)).toEqual([320, 320])
  })

  it('fiche du catalogue en déplacement (sprints navette) : allers-retours de 10 m chronométrés', () => {
    // Fiche telle qu'elle entrera au catalogue une fois sa 3D validée (a-venir.json).
    const e = exerciseFromCatalog({ id: 'sprints_navette', nom: 'Sprints navette', groupe_musculaire: 'quadriceps', muscles_secondaires: ['fessiers'], equipement: 'poids du corps', type: 'polyarticulaire', par_cote: false, charge: false, profil: 'pdc', pdc: { mode: 'reps', series: 6, repos_sec: 60, reps: 3 }, deplacement: { mode: 'ar', long_m: 10, chrono: true } })
    expect(e.move).toEqual({ mode: 'ar', legM: 10, chrono: true })
    expect(e.sets).toHaveLength(6)
    expect(e.sets.every((s) => s.reps === 3 && s.unit === 'A/R')).toBe(true)
    // La migration des anciens programmes au poids du corps ne touche pas à un exercice en déplacement.
    const moved = { ...e, sets: e.sets.map((s) => ({ ...s, phase: 'travail' as const })) }
    expect(migrateExercise(moved)).toBe(moved)
  })

  it('le succès « Kilomètre porté » compte la distance faite en charge', () => {
    const f = withMoveKind(farmer(), 'distance')
    const sessions = Array.from({ length: 4 }, (_, i) => done({ ...f, sets: f.sets.map((s) => ({ ...s, reps: 100 })) }, 1000 + i * 86_400_000))
    const data = { ...emptyData(), sessions }
    const a = evaluate(data).list.find((x) => x.def.id === 'km_porte')!
    expect(a.value).toBe(1600)
    expect(a.reached).toBe(1)
    // Pas de faux 1RM ni de record en répétitions à partir des allers-retours ou des mètres.
    const ev = evaluate(data)
    expect(ev.facts.best1RM.farmer_walk).toBeUndefined()
    expect(ev.facts.bestReps.farmer_walk).toBeUndefined()
  })

  it('partage QR : la mesure voyage avec le programme', async () => {
    const f = withMoveKind(farmer(), 'ar', 15)
    const code = await encodeShare(shareProgram({ id: 'p', name: 'Jambes', exercises: [f], createdAt: 0 }))
    const payload = await decodeShare(code)
    const { data } = applyShare(emptyData(), payload!)
    const got = data.programs[data.programs.length - 1].exercises[0]
    expect(got.move).toEqual(f.move)
    expect(got.sets[1].unit).toBe('A/R')
  })

  it('formats', () => {
    expect(formatDistance(80)).toBe('80 m')
    expect(formatDistance(1150)).toBe('1,15 km')
    expect(formatChrono(31.24)).toBe('0:31,2')
    expect(formatChrono(65)).toBe('1:05,0')
    expect(describeMove({ reps: 3, unit: 'A/R' }, { mode: 'ar', legM: 10 })).toBe('3 A/R (60 m)')
  })
})
