import { describe, expect, it } from 'vitest'
import { DEFAULT_FINISHERS as FINISHERS, drawFinisher, finishersOf, formatItem } from '../../data/finishers'
import { CATALOG, buildCycle, cardioPlanOf, cardioSets, cardioSummary, exerciseFromCatalog, migrateCardio, migrateExercise, parseReps, pdcPlanOf, pdcSets, setLabels, withWorkLoad } from '../../data/catalog'
import { programFor, recursOn, routinesFor, weekLetter } from '../planner'
import { addSet, completeSet, estimateDuration, formatEstimate, extendRest, finalize, lastTime, matchingSet, inPlannedOrder, moveLater, nextPending, personalRecords, replaceExercise, shortenRest, startFrom, startRest, statsOf } from '../session'
import { addDays, weekday } from '../util'
import { isNewer } from '../updates'
import { exerciseHistory, exerciseKey, keepProgramWeights, keepWeights, nextWorkLoad, overloadSuggestion, withOverload, withTimeIncrease } from '../progress'
import { loadKind, roundForEquipment, stepLoad } from '../loads'
import { DEFS } from '../achievements'
import { DEV_CODE_HASH, THEMES, activeTheme, codeHash, isSecret, themeForCode, themeOf, themesFor, themesShown, themesUnlockedBetween } from '../../ui/theme'
import { ZONES, kindOf, muscleOf } from '../../data/muscles'
import type { PlannedSet, Program, Routine } from '../../data/types'
import { DEFAULT_SETTINGS, normalize } from '../../data/store'
import { backupName, backupsToPrune, parseBackup } from '../backup'
import { MAX_QR_CHARS, applyShare, decodeShare, encodeShare, shareProgram, shareWeeksAB } from '../share'
import { emptyData } from '../../data/store'
const DATA0 = () => emptyData()

const program: Program = {
  id: 'p1',
  name: 'Push',
  createdAt: 0,
  exercises: [
    { id: 'e1', name: 'Développé couché', group: 'pectoraux', parCote: false, restSec: 120, sets: [{ phase: 'travail', reps: 5, weight: 80 }, { phase: 'travail', reps: 5 }] },
    { id: 'e2', name: 'Fentes', group: 'quadriceps', parCote: true, restSec: 60, sets: [{ phase: 'hypertrophie', reps: 10, weight: 20 }] },
  ],
}

describe('finishers', () => {
  it('a 4 finishers par type et 3 pour épaules / bras', () => {
    const count = (t: string) => FINISHERS.filter((f) => f.type === t).length
    expect([count('abdos'), count('dos'), count('pecs'), count('jambes'), count('epaules_bras')]).toEqual([4, 4, 4, 4, 3])
  })
  it('ne tire jamais le même que la dernière fois', () => {
    for (let i = 0; i < 200; i++) {
      const f = drawFinisher('pecs', 'pecs_2')!
      expect(f.type).toBe('pecs')
      expect(f.id).not.toBe('pecs_2')
    }
  })
  it('peut tirer chacun des autres', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 300; i++) seen.add(drawFinisher('dos', 'dos_1')!.id)
    expect([...seen].sort()).toEqual(['dos_2', 'dos_3', 'dos_4'])
  })
  it('tire dans les finishers personnalisés', () => {
    const mine = [{ id: 'm1', type: 'abdos' as const, name: 'Perso', items: [{ name: 'crunchs', kind: 'reps' as const, value: 50 }] }]
    expect(drawFinisher('abdos', 'm1', mine)?.id).toBe('m1')
    expect(drawFinisher('dos', undefined, mine)).toBeUndefined()
    expect(finishersOf({})).toBe(FINISHERS)
    expect(finishersOf({ finishers: mine })).toBe(mine)
  })
  it('écrit les exercices en clair', () => {
    expect(formatItem({ name: 'squats', kind: 'reps', value: 20 })).toBe('20 squats')
    expect(formatItem({ name: 'gainage', kind: 'temps', value: 60 })).toBe('Gainage 1 min')
    expect(formatItem({ name: 'chaise contre le mur', kind: 'temps', value: 45 })).toBe('Chaise contre le mur 45 s')
    expect(formatItem({ name: 'suspension à la barre', kind: 'echec' })).toBe('Suspension à la barre jusqu’à l’échec')
  })
})

describe('catalogue', () => {
  it('se charge, sans doublon, avec beaucoup plus d’exercices', () => {
    expect(CATALOG.length).toBeGreaterThanOrEqual(250)
    expect(new Set(CATALOG.map((e) => e.id)).size).toBe(CATALOG.length)
  })
  it('lit les fourchettes de répétitions et les durées', () => {
    expect(parseReps('3-6')).toEqual({ reps: 6 })
    expect(parseReps('15')).toEqual({ reps: 15 })
    expect(parseReps('45 s')).toEqual({ durationSec: 45 })
    expect(parseReps('max')).toEqual({})
  })
  it('suit le cycle 1 chauffe, 2 travail, 1 hypertrophie pour toute la musculation', () => {
    for (const e of CATALOG.filter((x) => !x.cardio && !x.pdc)) {
      expect(buildCycle(e).map((s) => s.phase)).toEqual(['chauffe', 'travail', 'travail', 'hypertrophie'])
      expect(buildCycle(e).every((s) => (s.restSec ?? 0) > 0)).toBe(true)
    }
  })
  it('calcule les charges depuis la charge de travail', () => {
    const bench = CATALOG.find((e) => e.id === 'dev_couche_barre')!
    const ex = exerciseFromCatalog(bench, 81)
    expect(ex.sets.map((s) => s.weight)).toEqual([40, 81, 81, 60]) // barre : chauffe et hypertrophie au cran de 2,5 kg
    expect(ex.sets.map((s) => s.reps)).toEqual([10, 6, 6, 10])
    expect(ex.sets.map((s) => s.restSec)).toEqual([90, 180, 180, 120])
    expect(withWorkLoad(ex, 100).sets.map((s) => s.weight)).toEqual([50, 100, 100, 75])
    expect(setLabels(ex.sets)).toEqual(['Chauffe', 'Travail 1', 'Travail 2', 'Hypertrophie'])
  })
  it('ne met pas de charge sur le poids du corps', () => {
    const pushups = CATALOG.find((e) => e.id === 'pompes')!
    expect(exerciseFromCatalog(pushups, 50).sets.every((s) => s.weight == null)).toBe(true)
  })
  it('fait le poids du corps en séries simples, comme les finishers', () => {
    const pdc = CATALOG.filter((e) => e.pdc)
    expect(pdc.length).toBeGreaterThan(80)
    for (const e of pdc) expect(buildCycle(e).every((s) => s.phase === 'serie')).toBe(true)
    const pull = exerciseFromCatalog(CATALOG.find((e) => e.id === 'traction_pronation')!)
    expect(pull.sets).toHaveLength(4)
    expect(pull.sets[0]).toMatchObject({ reps: 8, restSec: 120 })
    expect(setLabels(pull.sets)).toEqual(['Série 1', 'Série 2', 'Série 3', 'Série 4'])
    expect(buildCycle(CATALOG.find((e) => e.id === 'planche')!)[0]).toMatchObject({ durationSec: 45 })
    expect(buildCycle(CATALOG.find((e) => e.id === 'suspension_barre')!)[0]).toMatchObject({ toFailure: true })
    for (const p of [{ mode: 'reps', series: 4, reps: 12, repos_sec: 60 }, { mode: 'temps', series: 3, duree_sec: 40, repos_sec: 30 }, { mode: 'echec', series: 3, repos_sec: 90 }] as const) {
      expect(pdcPlanOf(pdcSets(p))).toEqual(p)
    }
  })
  it('convertit les anciens exercices au poids du corps', () => {
    const old = { id: 'x', catalogId: 'pompes', name: 'Pompes', group: 'pectoraux', parCote: false, usesLoad: false, restSec: 75, sets: [
      { phase: 'chauffe' as const, reps: 10 }, { phase: 'travail' as const, reps: 15 }, { phase: 'travail' as const, reps: 15 }, { phase: 'hypertrophie' as const, reps: 20 },
    ] }
    expect(migrateExercise(old).sets.every((s) => s.phase === 'serie')).toBe(true)
  })
  it('ne met jamais de chauffe / travail / hypertrophie sur le cardio', () => {
    for (const e of CATALOG.filter((x) => x.cardio)) expect(buildCycle(e).every((s) => s.phase === 'cardio')).toBe(true)
  })
  it('construit un cardio en durée, en fractionné ou en répétitions', () => {
    const run = buildCycle(CATALOG.find((e) => e.id === 'course_exterieur')!)
    expect(run).toEqual([{ phase: 'cardio', durationSec: 30 * 60, restSec: 0 }])
    expect(setLabels(run)).toEqual(['Durée'])
    const hiit = buildCycle(CATALOG.find((e) => e.id === 'air_bike')!)
    expect(hiit).toHaveLength(10)
    expect(hiit[0]).toMatchObject({ durationSec: 20, restSec: 40 })
    const rope = buildCycle(CATALOG.find((e) => e.id === 'corde_a_sauter')!)
    expect(rope[0]).toMatchObject({ reps: 100, unit: 'sauts', restSec: 45 })
    expect(cardioSummary(cardioPlanOf(rope))).toBe('10 × 100 sauts · récup 45 s')
  })
  it('retrouve le réglage d’un cardio depuis ses séries', () => {
    for (const p of [
      { mode: 'duree', duree_min: 25 },
      { mode: 'intervalles', tours: 6, effort_sec: 45, repos_sec: 15 },
      { mode: 'reps', tours: 4, reps: 250, unite: 'm', repos_sec: 60 },
    ] as const) expect(cardioPlanOf(cardioSets(p))).toEqual(p)
  })
  it('convertit les anciens cardios en 3 phases', () => {
    const old = { id: 'x', catalogId: 'course_exterieur', name: 'Course', group: 'cardio', parCote: false, restSec: 0, sets: [
      { phase: 'chauffe' as const, durationSec: 300 }, { phase: 'effort' as const, durationSec: 2400 }, { phase: 'retour' as const, durationSec: 300 },
    ] }
    expect(migrateCardio(old).sets).toEqual([{ phase: 'cardio', durationSec: 2400, restSec: 0 }])
    expect(migrateCardio({ ...old, catalogId: 'air_bike' }).sets).toHaveLength(10)
  })
})

describe('planning', () => {
  it('calcule le jour de la semaine (lundi = 0)', () => {
    expect(weekday('2026-10-26')).toBe(0)
    expect(weekday('2026-11-01')).toBe(6)
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
  })
  it('gère les récurrences', () => {
    expect(recursOn({ kind: 'weekdays', days: [0, 2] }, '2026-10-28')).toBe(true)
    expect(recursOn({ kind: 'weekdays', days: [0, 2] }, '2026-10-29')).toBe(false)
    expect(recursOn({ kind: 'once', date: '2026-10-29' }, '2026-10-29')).toBe(true)
  })
  it('reporte une routine au lendemain', () => {
    const r: Routine = { id: 'r', name: 'Étirements', recurrence: { kind: 'once', date: '2026-10-27' }, createdAt: 0 }
    const data = { routines: [r], routineLog: { '2026-10-27': { r: 'reporte' as const } } }
    expect(routinesFor(data, '2026-10-28')).toMatchObject([{ carried: true }])
    expect(routinesFor(data, '2026-10-29')).toEqual([])
  })
  it('donne la priorité aux exceptions datées', () => {
    const settings = { ...DEFAULT_SETTINGS, abWeeks: false, weekAAnchor: '2026-10-26' }
    const data = { programs: [program], weekPlan: { 0: 'p1' }, weekPlanB: {}, planOverrides: { '2026-11-02': null }, settings }
    expect(programFor(data, '2026-10-26')?.id).toBe('p1')
    expect(programFor(data, '2026-11-02')).toBeNull()
    expect(programFor(data, '2026-10-27')).toBeNull()
  })
})

describe('semaines A / B', () => {
  const settings = { ...DEFAULT_SETTINGS, abWeeks: true, weekAAnchor: '2026-10-26' }
  it('alterne à partir du lundi de référence', () => {
    expect(weekLetter(settings, '2026-10-26')).toBe('A')
    expect(weekLetter(settings, '2026-11-01')).toBe('A')
    expect(weekLetter(settings, '2026-11-02')).toBe('B')
    expect(weekLetter(settings, '2026-11-09')).toBe('A')
    expect(weekLetter(settings, '2026-10-19')).toBe('B')
    expect(weekLetter({ ...settings, abWeeks: false }, '2026-11-02')).toBe('A')
  })
  it('prend le programme de la bonne semaine', () => {
    const b: Program = { ...program, id: 'p2', name: 'Haut du corps' }
    const data = { programs: [program, b], weekPlan: { 0: 'p1' }, weekPlanB: { 0: 'p2' }, planOverrides: {}, settings }
    expect(programFor(data, '2026-10-26')?.id).toBe('p1')
    expect(programFor(data, '2026-11-02')?.id).toBe('p2')
  })
})

describe('séance', () => {
  it('valide une série, reporte la charge et gère le repos', () => {
    let s = startFrom(program, 0)
    const ex = s.exercises[0]
    s = completeSet(s, ex.id, 0, 1000)
    expect(s.exercises[0].sets[1].weight).toBe(80)
    expect(nextPending(s)?.index).toBe(1)
    s = startRest(s, 120, 'x', 1000)
    expect(s.rest?.endsAt).toBe(121000)
    s = extendRest(s, 15, 2000)
    expect(s.rest?.endsAt).toBe(136000)
  })
  it('calcule les stats et ne garde que les séries faites', () => {
    let s = startFrom(program, 0)
    s = completeSet(s, s.exercises[0].id, 0)
    s = completeSet(s, s.exercises[1].id, 0)
    s = addSet(s, s.exercises[1].id)
    const done = finalize(s, 60_000)
    const st = statsOf(done)
    expect(st.setsDone).toBe(2)
    expect(st.volumeKg).toBe(5 * 80 + 10 * 20 * 2)
    expect(done.exercises[1].sets).toHaveLength(1)
    expect(st.durationSec).toBe(60)
  })
  it('trouve les records', () => {
    let s = startFrom(program, 0)
    s = completeSet(s, s.exercises[0].id, 0)
    const prs = personalRecords([finalize(s)])
    expect(prs[0]).toMatchObject({ name: 'Développé couché', kind: 'charge', bestWeight: 80, repsAtBest: 5 })
  })
})

describe('mises à jour', () => {
  it('compare les versions', () => {
    expect(isNewer('v1.0.1', '1.0.0')).toBe(true)
    expect(isNewer('1.0.0', '1.0.0')).toBe(false)
    expect(isNewer('v1.10.0', '1.9.9')).toBe(true)
    expect(isNewer('v1.2.3.1', '1.2.3')).toBe(true)
    expect(isNewer('v1.2.4', '1.2.3.1')).toBe(true)
    expect(isNewer('v1.2.3', '1.2.3.1')).toBe(false)
  })
})

describe('thèmes', () => {
  it('spartiate par défaut, anciens thèmes militaire / police / gendarmerie / forces retirés', () => {
    expect(THEMES.map((t) => t.id)).toEqual(['spartiate', 'olympe', 'arene', 'acier', 'jade', 'crepuscule', 'abysse', 'givre', 'lave', 'sakura', 'carbone', 'minimal', 'vantablack', 'pompier', 'neon', 'lambda', 'loup', 'phalange', 'phenix', 'nuit', 'miroir', 'citrouille', 'leonidas', 'immortel', 'architecte'])
    expect(themeOf(undefined).id).toBe('spartiate')
    expect(themeOf('militaire' as never).id).toBe('spartiate')
    expect(themesFor({}).some((t) => t.id === 'neon')).toBe(false)
    expect(themesFor({ feats: { codes: ['neon'] } }).some((t) => t.id === 'neon')).toBe(true)
    expect(activeTheme({ theme: 'neon', feats: { codes: ['neon'] } }).id).toBe('neon')
    expect(activeTheme({ theme: 'neon' }).id).toBe('spartiate')
    expect(normalize({ programs: [], settings: { theme: 'police' } } as never).settings.theme).toBe('spartiate')
  })

  it('Lambda caché jusqu’aux 7 appuis sur l’emblème (succès Curiosité)', () => {
    expect(themesFor({}).some((t) => t.id === 'lambda')).toBe(false)
    expect(themesFor({ feats: { logoTaps: 6 } }).some((t) => t.id === 'lambda')).toBe(false)
    expect(themesFor({ feats: { logoTaps: 7 } }).some((t) => t.id === 'lambda')).toBe(true)
    expect(themesFor({ feats: { logoTaps: 7 } }).some((t) => t.id === 'neon')).toBe(false)
    expect(activeTheme({ theme: 'lambda' }).id).toBe('spartiate')
    expect(activeTheme({ theme: 'lambda', feats: { logoTaps: 7 } }).id).toBe('lambda')
  })
})

describe('thèmes par paliers de niveau', () => {
  it('tous les thèmes non secrets sont ouverts au niveau 50, les secrets restent liés à leur secret', () => {
    expect(themesFor({ level: 50 }).map((t) => t.id)).toEqual(THEMES.filter((t) => !isSecret(t)).map((t) => t.id))
    expect(THEMES.filter((t) => !isSecret(t)).every((t) => (t.unlockLevel ?? 1) <= 50)).toBe(true)
    expect(THEMES.filter(isSecret).every((t) => !t.unlockLevel)).toBe(true)
  })
  it('au niveau 1 seuls Spartiate et Minimaliste sont ouverts', () => {
    expect(themesFor({ level: 1 }).map((t) => t.id)).toEqual(['spartiate', 'minimal'])
    expect(themesFor({ level: 12 }).some((t) => t.id === 'jade')).toBe(true)
    expect(themesFor({ level: 11 }).some((t) => t.id === 'jade')).toBe(false)
  })
  it('le thème déjà choisi reste appliqué, les thèmes verrouillés restent visibles', () => {
    expect(activeTheme({ theme: 'vantablack', level: 1 }).id).toBe('vantablack')
    expect(themesFor({ level: 1 }).some((t) => t.id === 'vantablack')).toBe(false)
    expect(themesShown({ level: 1 }).some((t) => t.id === 'vantablack')).toBe(true)
    expect(themesShown({ level: 1 }).some((t) => t.id === 'lambda')).toBe(false)
    expect(themesUnlockedBetween(11, 16).map((t) => t.id)).toEqual(['jade', 'carbone'])
  })
})

describe('thèmes secrets liés aux succès secrets', () => {
  it('chaque thème secret apparaît seulement avec son succès secret', () => {
    expect(themesShown({ level: 100 }).some((t) => t.id === 'loup')).toBe(false)
    expect(themesFor({ level: 1, secrets: ['loup_garou'] }).some((t) => t.id === 'loup')).toBe(true)
    expect(themesFor({ secrets: ['thermopyles'] }).some((t) => t.id === 'phalange')).toBe(true)
    expect(themesFor({ secrets: ['legende'] }).some((t) => t.id === 'immortel')).toBe(true)
    expect(activeTheme({ theme: 'phenix' }).id).toBe('spartiate')
    expect(activeTheme({ theme: 'phenix', secrets: ['retour_flamme'] }).id).toBe('phenix')
    expect(themesFor({ feats: { codes: ['leonidas'] } }).some((t) => t.id === 'leonidas')).toBe(true)
    expect(themesFor({ feats: { codes: ['leonidas'] } }).some((t) => t.id === 'neon')).toBe(false)
  })
  it('codes : thèmes cachés et mode test (le nom d’utilisateur ne débloque plus rien)', () => {
    expect(themeForCode(' neodyme ')?.id).toBe('neon')
    expect(themeForCode('Leonidas')?.id).toBe('leonidas')
    expect(themeForCode('kazar')).toBeUndefined()
    expect(codeHash('sparte300')).toBe(DEV_CODE_HASH)
    expect(themesFor({ devThemes: true }).length).toBe(THEMES.length)
    expect(themesFor({}).some((t) => t.id === 'architecte')).toBe(false)
    expect(themesFor({ feats: { codes: ['architecte'] } }).some((t) => t.id === 'architecte')).toBe(true)
    expect(themeForCode('sparte300')).toBeUndefined() // le code du développeur passe par le mode test
    // Qui avait déjà ce nom garde son thème.
    expect(normalize({ programs: [], settings: { name: 'NéoDyme', theme: 'neon' } } as never).settings.feats?.codes).toEqual(['neon'])
    expect(normalize({ programs: [], settings: { name: 'Kazar' } } as never).settings.feats?.codes).toBeUndefined()
    expect(normalize({ programs: [], settings: { name: 'constructor' } } as never).settings.feats?.codes).toBeUndefined()
    expect(normalize({ programs: [], settings: { name: 42 } } as never).settings.feats?.codes).toBeUndefined()
  })
  it('chaque thème secret a un succès secret qui existe', () => {
    const ids = new Set(DEFS.filter((d) => d.family === 'secrets').map((d) => d.id))
    for (const t of THEMES.filter((x) => x.unlockSecret)) expect(ids.has(t.unlockSecret!)).toBe(true)
  })
})

describe('progression', () => {
  const squat = exerciseFromCatalog(CATALOG.find((e) => e.id === 'squat_barre') ?? CATALOG.find((e) => e.profil === 'poly_lourd' && e.groupe_musculaire === 'quadriceps')!, 100)
  const bench = exerciseFromCatalog(CATALOG.find((e) => e.profil === 'poly_lourd' && e.groupe_musculaire === 'pectoraux')!, 80)
  const session = (day: number, ex: typeof squat, weight: number, reps: number, programId = 'p') => ({
    id: `s${day}${ex.name}`, programId, programName: 'A', startedAt: Date.UTC(2026, 9, day), endedAt: Date.UTC(2026, 9, day) + 3600e3,
    exercises: [{ ...ex, id: `e${day}`, sets: ex.sets.map((x) => ({ ...x, done: true, ...(x.phase === 'travail' ? { weight, reps } : {}) })) }],
  })
  it('suit la charge de travail max séance après séance', () => {
    const sessions = [session(3, squat, 105, 6), session(1, squat, 100, 6), session(2, squat, 102.5, 6, 'autre')]
    const h = exerciseHistory(sessions, 'p', exerciseKey(squat))
    expect(h.map((p) => p.weight)).toEqual([100, 105])
    expect(h[0].reps).toBe(12)
  })
  it('propose d’augmenter après 2 séances réussies', () => {
    const target = squat.sets.find((x) => x.phase === 'travail')!.reps!
    expect(overloadSuggestion(squat, [session(1, squat, 100, target)], 'p')).toBeUndefined()
    const s = overloadSuggestion(squat, [session(1, squat, 100, target), session(2, squat, 100, target)], 'p')
    expect(s).toMatchObject({ from: 100, to: 105 })
    expect(overloadSuggestion(squat, [session(1, squat, 100, target), session(2, squat, 100, target - 1)], 'p')).toBeUndefined()
    expect(overloadSuggestion(squat, [session(1, squat, 100, target), session(2, squat, 95, target)], 'p')).toBeUndefined()
  })
  it('augmente de 2,5 kg le haut du corps et 5 kg les jambes à la barre', () => {
    expect(nextWorkLoad(bench, 80)).toBe(82.5)
    expect(nextWorkLoad(squat, 100)).toBe(105)
  })
  it('suit le pas des haltères : 1 kg jusqu’à 10 kg, puis 2 kg', () => {
    const db = exerciseFromCatalog(byId('elevations_frontales'), 8)
    expect(loadKind(db)).toBe('halteres')
    expect(nextWorkLoad(db, 8)).toBe(9)
    expect(nextWorkLoad(db, 10)).toBe(12)
    expect(nextWorkLoad(db, 12)).toBe(14)
    expect(stepLoad(db, 12, -1)).toBe(10)
    expect(stepLoad(db, 10, -1)).toBe(9)
    expect(stepLoad(db, 11, 1)).toBe(12)
    expect(stepLoad(db, 13, -1)).toBe(12)
    expect(roundForEquipment(db, 7.4)).toBe(7)
    expect(roundForEquipment(db, 13)).toBe(14)
  })
  it('arrondit la barre à 2,5 kg (1,25 kg de chaque côté)', () => {
    expect(loadKind(bench)).toBe('barre')
    expect(stepLoad(bench, 80, 1)).toBe(82.5)
    expect(stepLoad(bench, 81, 1)).toBe(82.5)
    expect(stepLoad(bench, 81, -1)).toBe(80)
    expect(roundForEquipment(bench, 41)).toBe(40)
    const w = withWorkLoad(bench, 85).sets.filter((x) => x.pct != null).map((x) => x.weight!)
    for (const x of w) expect((x / 2.5) % 1).toBe(0)
  })
  it('demande l’écart des plaques d’une machine, puis le retient', () => {
    const m = exerciseFromCatalog(byId('leg_extension'), 50)
    expect(loadKind(m)).toBe('machine')
    const target = m.sets.find((x) => x.phase === 'travail')!.reps!
    const hist = [session(1, m, 50, target), session(2, m, 50, target)]
    expect(overloadSuggestion(m, hist, 'p')).toMatchObject({ needsStep: true, from: 50 })
    const stepped = { ...m, loadStep: 7 }
    expect(overloadSuggestion(stepped, hist, 'p')).toMatchObject({ from: 50, to: 56 })
    expect(stepLoad(stepped, 56, -1)).toBe(49)
  })
  it('propose aussi d’augmenter en construction libre', () => {
    const free = exerciseFromCatalog(byId('dev_couche_barre'), 60, 'libre')
    expect(free.sets.every((x) => x.phase === 'serie' && x.weight === 60)).toBe(true)
    expect(free.workLoad).toBeUndefined()
    const reps = free.sets[0].reps!
    const run = (day: number) => ({ id: `f${day}`, programId: 'p', programName: 'A', startedAt: Date.UTC(2026, 9, day), exercises: [{ ...free, sets: free.sets.map((x) => ({ ...x, done: true })) }] })
    const sug = overloadSuggestion(free, [run(1), run(2)], 'p')
    expect(sug).toMatchObject({ from: 60, to: 62.5 })
    const up = withOverload(free, 60, 62.5, withWorkLoad)
    expect(up.sets.map((x) => x.weight)).toEqual([62.5, 62.5, 62.5])
    expect(up.sets[0].reps).toBe(reps)
  })
  it('propose +5 s aux séries au minuteur tenues jusqu’au bout, avec un pas réglable', () => {
    const plank = { id: 'pl', name: 'Gainage', group: 'abdominaux', parCote: false, usesLoad: false, restSec: 30, sets: [0, 1, 2].map(() => ({ phase: 'serie' as const, durationSec: 45, restSec: 30 })) }
    const run = (day: number, sec: number[]) => ({ id: `g${day}`, programId: 'p', programName: 'A', startedAt: Date.UTC(2026, 9, day), exercises: [{ ...plank, sets: sec.map((d) => ({ phase: 'serie' as const, durationSec: d, done: true })) }] })
    expect(overloadSuggestion(plank, [run(1, [45, 45, 45])], 'p')).toBeUndefined()
    expect(overloadSuggestion(plank, [run(1, [45, 45, 45]), run(2, [45, 45, 30])], 'p')).toBeUndefined()
    const sug = overloadSuggestion(plank, [run(1, [45, 45, 45]), run(2, [45, 45, 45])], 'p')
    expect(sug).toMatchObject({ kind: 'temps', from: 45, to: 50 })
    expect(overloadSuggestion({ ...plank, timeStep: 15 }, [run(1, [45, 45, 45]), run(2, [45, 45, 45])], 'p')).toMatchObject({ to: 60 })
    expect(withTimeIncrease(plank, 45, 50).sets.map((x) => x.durationSec)).toEqual([50, 50, 50])
    // Séries de durées différentes (30 s puis 60 s) : chacune tenue suffit.
    const mixed = { ...plank, sets: [30, 60].map((d) => ({ phase: 'serie' as const, durationSec: d, restSec: 30 })) }
    const mrun = (day: number, sec: number[]) => ({ ...run(day, []), exercises: [{ ...mixed, sets: sec.map((d) => ({ phase: 'serie' as const, durationSec: d, done: true })) }] })
    expect(overloadSuggestion(mixed, [mrun(1, [30, 60]), mrun(2, [30, 60])], 'p')).toMatchObject({ from: 60, to: 65 })
    expect(overloadSuggestion(mixed, [mrun(1, [30, 60]), mrun(2, [30, 45])], 'p')).toBeUndefined()
    // Mélange temps / répétitions : pas de proposition en temps.
    const hybrid = { ...plank, sets: [{ phase: 'serie' as const, durationSec: 45, restSec: 30 }, { phase: 'serie' as const, reps: 10, restSec: 30 }] }
    expect(overloadSuggestion(hybrid, [mrun(1, [45]), mrun(2, [45])].map((r) => ({ ...r, exercises: [{ ...hybrid, sets: [{ phase: 'serie' as const, durationSec: 45, done: true }, { phase: 'serie' as const, reps: 5, done: true }] }] })), 'p')).toBeUndefined()
  })
  it('garde pour la séance suivante une charge changée pendant la séance', () => {
    // Mode guidé : la charge de travail suit la plus lourde des séries de travail faites ; chauffe et hypertrophie suivent.
    const done = session(1, squat, 105, 6).exercises[0]
    const kept = keepWeights(squat, done)
    expect(kept.workLoad).toBe(105)
    expect(kept).toEqual(withWorkLoad(squat, 105))
    expect(kept.sets.map((x) => x.reps)).toEqual(squat.sets.map((x) => x.reps))
    // Rien de changé : même objet (pas de modif du programme).
    expect(keepWeights(squat, session(2, squat, 100, 6).exercises[0])).toBe(squat)
    // Séries pas validées : ignorées.
    const undone = { ...done, sets: done.sets.map((x) => ({ ...x, done: false })) }
    expect(keepWeights(squat, undone)).toBe(squat)
    // Construction libre : série par série.
    const free = exerciseFromCatalog(byId('dev_couche_barre'), 60, 'libre')
    const run = { ...free, sets: free.sets.map((x, i) => ({ ...x, done: true, weight: i === 2 ? 62.5 : x.weight, reps: 3 })) }
    const f = keepWeights(free, run)
    expect(f.sets.map((x) => x.weight)).toEqual([60, 60, 62.5])
    expect(f.sets.map((x) => x.reps)).toEqual(free.sets.map((x) => x.reps))
    // Programme entier : retrouvé par fiche, exercices remplacés ou absents laissés tels quels.
    const list = keepProgramWeights([squat, bench], { exercises: [done, { ...bench, name: 'Autre', catalogId: 'autre', sets: bench.sets.map((x) => ({ ...x, done: true, weight: 1 })) }] })
    expect(list[0].workLoad).toBe(105)
    expect(list[1]).toBe(bench)
  })
})

const byId = (id: string) => CATALOG.find((e) => e.id === id)!

describe('confort de séance', () => {
  const s0 = () => startFrom(program, 0)
  it('raccourcit le repos sans passer sous maintenant', () => {
    const s = startRest(s0(), 60, 'x', 0)
    expect(shortenRest(s, 15, 0).rest!.endsAt).toBe(45_000)
    expect(shortenRest(s, 15, 50_000).rest!.endsAt).toBe(50_000)
  })
  it('« Plus tard » place l’exercice juste après le suivant, pas tout en bas', () => {
    const p3: Program = { ...program, exercises: [...program.exercises, { ...program.exercises[1], id: 'e3', name: 'Dips' }, { ...program.exercises[1], id: 'e4', name: 'Gainage' }] }
    const s = startFrom(p3, 0)
    expect(moveLater(s, s.exercises[0].id).exercises.map((e) => e.name)).toEqual(['Fentes', 'Développé couché', 'Dips', 'Gainage'])
    // Les exercices déjà terminés sont sautés.
    const fentesDone = completeSet(s, s.exercises[1].id, 0)
    expect(moveLater(fentesDone, s.exercises[0].id).exercises.map((e) => e.name)).toEqual(['Fentes', 'Dips', 'Développé couché', 'Gainage'])
    // Le dernier reste à la fin.
    expect(moveLater(s, s.exercises[3].id).exercises.map((e) => e.name)).toEqual(['Développé couché', 'Fentes', 'Dips', 'Gainage'])
  })
  it('reconnaît une séance faite pile dans l’ordre du programme', () => {
    const doAll = (s: ReturnType<typeof s0>, ids: string[]) => {
      let t = 1000
      for (const id of ids) for (let i = 0; i < s.exercises.find((e) => e.id === id)!.sets.length; i++) s = completeSet(s, id, i, (t += 1000))
      return finalize(s, t)
    }
    const s = s0()
    const [a, b] = s.exercises.map((e) => e.id)
    expect(inPlannedOrder(doAll(s, [a, b]))).toBe(true)
    expect(inPlannedOrder(doAll(s, [b, a]))).toBe(false)
    // Reporté puis fait plus tard : l'ordre n'est plus respecté.
    expect(inPlannedOrder(doAll(moveLater(s, a), [b, a]))).toBe(false)
    // Exercice remplacé : plus pile le programme.
    expect(inPlannedOrder(doAll(replaceExercise(s, a, exerciseFromCatalog(byId('dev_decline_halteres'), 30)), [a, b]))).toBe(false)
    // Séance incomplète.
    expect(inPlannedOrder(finalize(completeSet(completeSet(s, a, 0, 1), a, 1, 2), 3))).toBe(false)
    // Ancienne séance sans ordre gardé : comparée au programme.
    const { order: _o, ...old } = doAll(s, [a, b])
    void _o
    expect(inPlannedOrder(old, [program])).toBe(true)
    expect(inPlannedOrder(old, [])).toBe(false)
  })
  it('remplace un exercice en gardant les séries et en vidant les charges', () => {
    const s = s0()
    const next = exerciseFromCatalog(byId('dev_decline_halteres'), 30)
    const r = replaceExercise(s, s.exercises[0].id, next)
    const ex = r.exercises[0]
    expect(ex.name).toBe(next.name)
    expect(ex.id).toBe(s.exercises[0].id)
    expect(ex.sets.map((x) => x.reps)).toEqual([5, 5])
    expect(ex.sets.every((x) => x.weight == null)).toBe(true)
    expect(ex.workLoad).toBeUndefined()
  })
  it('retrouve la dernière fois, série par série', () => {
    const done = (day: number, w: number) => {
      let s = startFrom(program, Date.UTC(2026, 9, day))
      s = completeSet(s, s.exercises[0].id, 0)
      s = { ...s, exercises: s.exercises.map((e, i) => (i ? e : { ...e, sets: e.sets.map((x) => ({ ...x, weight: w })) })) }
      return finalize(s)
    }
    const sessions = [done(1, 70), done(3, 80), done(2, 75)]
    const last = lastTime(sessions, program.exercises[0], Date.UTC(2026, 9, 5))!
    expect(last.sets[0].weight).toBe(80)
    expect(lastTime(sessions, program.exercises[0], Date.UTC(2026, 9, 3))!.sets[0].weight).toBe(75)
    expect(matchingSet(last.sets, program.exercises[0].sets, 0)?.weight).toBe(80)
    expect(matchingSet(last.sets, program.exercises[0].sets, 1)).toBeUndefined()
  })
  it('garde les records au poids du corps', () => {
    const pdc = { id: 'x', name: 'Tractions', group: 'dos', parCote: false, usesLoad: false, restSec: 60, sets: [{ phase: 'serie' as const, reps: 8, done: true }, { phase: 'serie' as const, reps: 12, done: true }] }
    const plank = { id: 'y', name: 'Gainage', group: 'abdominaux', parCote: false, usesLoad: false, restSec: 60, sets: [{ phase: 'serie' as const, durationSec: 75, done: true }] }
    const prs = personalRecords([{ id: 's', programName: 'A', startedAt: 0, exercises: [pdc, plank] }])
    expect(prs.find((r) => r.name === 'Tractions')).toMatchObject({ kind: 'reps', bestReps: 12, sessions: 1 })
    expect(prs.find((r) => r.name === 'Gainage')).toMatchObject({ kind: 'temps', bestSec: 75 })
  })
})

describe('recherche par muscle', () => {
  const byName = (n: string) => CATALOG.find((e) => e.nom === n)!
  it('range chaque exercice dans un muscle d’une zone', () => {
    const ids = new Set(ZONES.flatMap((z) => z.muscles.map((m) => m.id)))
    for (const e of CATALOG) expect(ids.has(muscleOf(e) ?? '')).toBe(true)
  })
  it('distingue les parties d’un muscle', () => {
    expect(muscleOf(byName('Développé incliné à la barre'))).toBe('pec_haut')
    expect(muscleOf(byName('Développé couché à la barre'))).toBe('pec_milieu')
    expect(muscleOf(byName('Pompes inclinées (mains surélevées)'))).toBe('pec_bas')
    expect(muscleOf(byName('Tractions pronation'))).toBe('dos_largeur')
    expect(muscleOf(byName('Rowing barre penché'))).toBe('dos_epaisseur')
    expect(muscleOf(byName('Soulevé de terre'))).toBe('dos_chaine')
    expect(muscleOf(byName('Face pull'))).toBe('epaule_arriere')
    expect(muscleOf(byName('Élévations latérales à la poulie'))).toBe('epaule_cote')
    expect(muscleOf(byName('Gainage planche'))).toBe('gainage')
  })
  it('classe le matériel', () => {
    expect(kindOf(byName('Développé couché à la barre'))).toBe('libre')
    expect(kindOf(byName('Presse à cuisses'))).toBe('machine')
    expect(kindOf(byName('Tractions pronation'))).toBe('pdc')
  })
})

describe('durée estimée', () => {
  it('additionne séries et repos, sans repos après la dernière série', () => {
    const p = { exercises: [
      { id: 'a', name: 'A', group: 'pectoraux', restSec: 60, sets: [{ phase: 'travail', reps: 10, restSec: 60 }, { phase: 'travail', reps: 10, restSec: 60 }] },
      { id: 'b', name: 'B', group: 'cardio', restSec: 0, sets: [{ phase: 'cardio', durationSec: 600 }] },
    ] } as unknown as Program
    // 40 + 60 + 40 + max(60, 90) + 600
    expect(estimateDuration(p, 90)).toBe(830)
    expect(formatEstimate(830)).toBe('~15 min')
    expect(formatEstimate(4200)).toBe('~1 h 10')
    expect(formatEstimate(3600)).toBe('~1 h')
  })
})

describe('sauvegarde automatique', () => {
  it('nomme les fichiers par date et garde les 10 plus récents', () => {
    expect(backupName(new Date(2026, 9, 28, 20, 41, 5))).toBe('petra-2026-10-28-204105.json')
    const names = Array.from({ length: 12 }, (_, i) => `petra-2026-10-${String(i + 10)}-120000.json`).concat('notes.txt')
    expect(backupsToPrune(names)).toEqual(['petra-2026-10-10-120000.json', 'petra-2026-10-11-120000.json'])
    expect(backupsToPrune(names.slice(0, 5))).toEqual([])
  })
  it('refuse un fichier qui n’est pas une sauvegarde', () => {
    expect(() => parseBackup('{"a":1}')).toThrow()
    expect(parseBackup('{"programs":[]}').programs).toEqual([])
  })
})

describe('partage par QR code', () => {
  const prog = (name: string, from: number): Program => ({
    id: name, name, createdAt: 0,
    exercises: CATALOG.filter((c) => c.charge && !c.cardio).slice(from, from + 8).map((c) => exerciseFromCatalog(c, 60)),
  })
  it('retrouve une séance après encodage', async () => {
    const p = prog('Push', 0)
    const back = await decodeShare(await encodeShare(shareProgram(p)))
    const { data } = applyShare({ ...DATA0(), programs: [] }, back)
    expect(data.programs[0].name).toBe('Push')
    // Les charges ne voyagent pas dans le QR code.
    const noLoad = (sets: PlannedSet[]) => sets.map(({ weight: _w, ...x }) => x)
    expect(data.programs[0].exercises.map((e) => [e.name, noLoad(e.sets)])).toEqual(p.exercises.map((e) => [e.name, noLoad(e.sets)]))
    expect(data.programs[0].exercises.every((e) => e.workLoad == null)).toBe(true)
  })
  it('tient dans un QR code pour 6 séances de 8 exercices en semaines A / B', async () => {
    const programs = [0, 8, 16, 24, 32, 40].map((n, i) => prog(`S${i}`, n))
    const d = { ...DATA0(), programs, weekPlan: { 0: 'S0', 2: 'S1', 4: 'S2' }, weekPlanB: { 0: 'S3', 2: 'S4', 4: 'S5' } }
    const text = await encodeShare(shareWeeksAB(d))
    expect(text.length).toBeLessThan(MAX_QR_CHARS)
    const { data } = applyShare({ ...DATA0(), programs: [] }, await decodeShare(text))
    expect(data.settings.abWeeks).toBe(true)
    expect(data.programs.find((x) => x.id === data.weekPlanB[2])?.name).toBe('S4')
    expect(data.weekPlan[1]).toBeUndefined()
  })
  it('refuse un QR code étranger', async () => {
    await expect(decodeShare('https://exemple.fr')).rejects.toThrow()
  })
})
