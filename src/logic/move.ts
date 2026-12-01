import type { MoveMeasure, PlannedSet, ProgramExercise, Session, SessionExercise } from '../data/types'
import { isCardio } from '../data/catalog'
import { exerciseKey } from './progress'

/**
 * Exercices en déplacement (1.4.5) : une série se mesure en mètres ou en allers-retours au lieu de
 * répétitions ou de secondes. Les séries gardent `reps` (le nombre) et `unit` (« m » ou « A/R ») ;
 * l'exercice porte la mesure (longueur d'un aller, chrono). Une série reste une série pour le
 * mannequin, le volume par muscle et l'XP ; la distance n'entre ni dans le tonnage ni dans le 1RM.
 */

export type MoveKind = 'temps' | 'distance' | 'ar' | 'reps'

export const MOVE_UNIT = { distance: 'm', ar: 'A/R' } as const
export const LEG_CHOICES = [10, 15, 20, 25]
export const DEFAULT_LEG_M = 20

/** Exercices du catalogue où l'on se déplace. */
export const MOVE_IDS = new Set([
  'farmer_walk', 'suitcase_carry', 'poussee_traineau', 'fentes_marchees', 'bear_crawl',
  'monster_walk', 'marche_talons', 'sprints_navette',
])
const MOVE_RE = /march|walk|carry|traîneau|traineau|crawl|navette|sprint|ramper/i

/** Le réglage « Mesurer en » est proposé : exercice simple (pas cardio, superset ni AMRAP) où l'on se déplace. */
export const canMove = (e: Pick<ProgramExercise, 'catalogId' | 'name' | 'group' | 'sets' | 'parts' | 'amrap' | 'move'>) =>
  !!e.move || (!e.parts && !e.amrap && !isCardio(e) && ((!!e.catalogId && MOVE_IDS.has(e.catalogId)) || MOVE_RE.test(e.name)))

export const isMoveUnit = (unit?: string) => unit === 'm' || unit === 'km' || unit === 'A/R'

/** Mesure actuelle d'un exercice. */
export function moveKind(e: Pick<ProgramExercise, 'move' | 'sets'>): MoveKind {
  if (e.move) return e.move.mode
  return e.sets.length > 0 && e.sets.every((s) => s.durationSec != null) ? 'temps' : 'reps'
}

const DEFAULTS: Record<MoveKind, Partial<Record<PlannedSet['phase'], number>> & { other: number }> = {
  temps: { chauffe: 20, hypertrophie: 60, serie: 30, other: 40 },
  distance: { chauffe: 20, hypertrophie: 60, other: 40 },
  ar: { chauffe: 1, hypertrophie: 3, other: 2 },
  reps: { chauffe: 12, hypertrophie: 10, other: 8 },
}
const defaultFor = (kind: MoveKind, phase: PlannedSet['phase']) => DEFAULTS[kind][phase] ?? DEFAULTS[kind].other

/** Change la mesure d'un exercice : les séries gardent leur type, leur charge et leur repos. */
export function withMoveKind(e: ProgramExercise, kind: MoveKind, legM = e.move?.legM ?? DEFAULT_LEG_M): ProgramExercise {
  const sets = e.sets.map((s) => {
    const { reps: _r, durationSec: _d, unit: _u, toFailure: _f, chronoSec: _c, ...keep } = s
    void _r; void _d; void _u; void _f; void _c
    const n = defaultFor(kind, s.phase)
    if (kind === 'temps') return { ...keep, durationSec: n }
    if (kind === 'reps') return { ...keep, reps: n }
    return { ...keep, reps: n, unit: MOVE_UNIT[kind] }
  })
  const { move: _m, ...rest } = e
  void _m
  if (kind === 'temps' || kind === 'reps') return { ...rest, sets }
  return { ...rest, sets, move: { mode: kind, legM: kind === 'ar' ? legM : undefined, chrono: e.move?.chrono } }
}

/** Longueur d'un aller déjà utilisée pour cet exercice dans un autre programme (gardée d'un programme à l'autre). */
export function rememberedLeg(programs: { exercises: ProgramExercise[] }[], e: Pick<ProgramExercise, 'catalogId' | 'name'>): number | undefined {
  const key = exerciseKey(e)
  for (const p of programs) for (const x of p.exercises) if (x.move?.legM && exerciseKey(x) === key) return x.move.legM
  return undefined
}

/** Distance d'une série en mètres (séries en m, km ou allers-retours), sinon undefined. */
export function setDistanceM(set: Pick<PlannedSet, 'reps' | 'unit'>, move?: MoveMeasure): number | undefined {
  if (set.reps == null || !isMoveUnit(set.unit)) return undefined
  if (set.unit === 'm') return set.reps
  if (set.unit === 'km') return set.reps * 1000
  return set.reps * 2 * (move?.legM ?? DEFAULT_LEG_M)
}

/** 80 → « 80 m » ; 1150 → « 1,15 km ». */
export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`
  return `${String(Math.round(m / 10) / 100).replace('.', ',')} km`
}

/** 31.24 → « 0:31,2 ». */
export function formatChrono(sec: number): string {
  const t = Math.max(0, Math.round(sec * 10)) / 10
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1).replace('.', ',')}`
}

/** « 2 A/R (80 m) », « 30 m ». */
export function describeMove(set: Pick<PlannedSet, 'reps' | 'unit'>, move?: MoveMeasure): string {
  if (set.unit === 'A/R') return `${set.reps ?? '—'} A/R (${formatDistance(setDistanceM(set, move) ?? 0)})`
  return formatDistance(setDistanceM(set, move) ?? 0)
}

/** Distance parcourue pendant une séance (séries faites), dont celle faite avec une charge. */
export function sessionDistance(s: Pick<Session, 'exercises'>): { total: number; loaded: number } {
  let total = 0
  let loaded = 0
  for (const e of s.exercises) {
    for (const set of e.sets) {
      if (!set.done) continue
      const d = setDistanceM(set, e.move)
      if (!d) continue
      total += d
      if (set.weight) loaded += d
    }
  }
  return { total, loaded }
}

export interface MoveRecord {
  key: string
  name: string
  group: string
  date: number
  sessions: number
  /** Plus lourd : charge et distance de la série. */
  heaviest?: { weight: number; dist: number }
  /** Plus loin en une série. */
  farthest: { dist: number; weight: number }
  /** Plus rapide (séries chronométrées), pour une distance donnée. */
  fastest?: { sec: number; dist: number; weight: number }
}

type MoveLine = { key: string; name: string; group: string; dist: number; weight: number; sec?: number; sessionId: string; at: number }

function moveLines(s: Session): MoveLine[] {
  const out: MoveLine[] = []
  for (const e of s.exercises) {
    for (const set of e.sets) {
      if (!set.done) continue
      const dist = setDistanceM(set, e.move)
      if (!dist || isCardio(e)) continue
      out.push({ key: exerciseKey(e), name: e.name, group: e.group, dist, weight: set.weight ?? 0, sec: set.chronoSec, sessionId: s.id, at: s.startedAt })
    }
  }
  return out
}

const better = {
  heaviest: (l: MoveLine, r?: MoveRecord['heaviest']) => l.weight > 0 && (!r || l.weight > r.weight || (l.weight === r.weight && l.dist > r.dist)),
  farthest: (l: MoveLine, r?: MoveRecord['farthest']) => !r || l.dist > r.dist || (l.dist === r.dist && l.weight > r.weight),
  // Plus rapide : comparé à distance égale ou plus longue (sinon une série plus courte gagnerait toujours).
  fastest: (l: MoveLine, r?: MoveRecord['fastest']) => l.sec != null && l.sec > 0 && (!r || (l.dist >= r.dist && l.sec * (r.dist / l.dist) < r.sec)),
}

/** Records des exercices en déplacement : plus lourd, plus loin, plus vite. */
export function moveRecords(sessions: Session[]): MoveRecord[] {
  const map = new Map<string, MoveRecord & { seen: Set<string> }>()
  for (const s of [...sessions].sort((a, b) => a.startedAt - b.startedAt)) {
    for (const l of moveLines(s)) {
      let r = map.get(l.key)
      if (!r) map.set(l.key, (r = { key: l.key, name: l.name, group: l.group, date: l.at, sessions: 0, seen: new Set(), farthest: { dist: l.dist, weight: l.weight } }))
      r.seen.add(l.sessionId)
      if (better.heaviest(l, r.heaviest)) { r.heaviest = { weight: l.weight, dist: l.dist }; r.date = l.at }
      if (better.farthest(l, r.farthest)) { r.farthest = { dist: l.dist, weight: l.weight }; r.date = l.at }
      if (better.fastest(l, r.fastest)) { r.fastest = { sec: l.sec!, dist: l.dist, weight: l.weight }; r.date = l.at }
    }
  }
  return [...map.values()].map(({ seen, ...r }) => ({ ...r, sessions: seen.size })).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

/** Records battus pendant cette séance (par rapport aux séances d'avant), en phrases courtes. */
export function newMoveRecords(session: Session, sessions: Session[]): string[] {
  const before = moveRecords(sessions.filter((s) => s.id !== session.id && s.startedAt < session.startedAt))
  const prev = new Map(before.map((r) => [r.key, r]))
  const best = new Map<string, { name: string; lines: string[] }>()
  const kg = (w: number) => (w ? ` à ${String(w).replace('.', ',')} kg` : '')
  for (const r of moveRecords([session])) {
    const p = prev.get(r.key)
    if (!p) continue // première fois : pas de record « battu »
    const lines: string[] = []
    if (r.heaviest && better.heaviest({ ...r.heaviest } as MoveLine, p.heaviest)) lines.push(`${String(r.heaviest.weight).replace('.', ',')} kg sur ${formatDistance(r.heaviest.dist)}`)
    if (better.farthest({ ...r.farthest } as MoveLine, p.farthest)) lines.push(`${formatDistance(r.farthest.dist)} d’affilée${kg(r.farthest.weight)}`)
    if (r.fastest && better.fastest({ ...r.fastest } as MoveLine, p.fastest)) lines.push(`${formatDistance(r.fastest.dist)} en ${formatChrono(r.fastest.sec)}${p.fastest && p.fastest.dist === r.fastest.dist ? ` (−${formatChrono(p.fastest.sec - r.fastest.sec).replace(/^0:0?/, '')} s)` : ''}`)
    if (lines.length) best.set(r.key, { name: r.name, lines })
  }
  return [...best.values()].map((b) => `${b.name} : ${b.lines.join(' · ')}`)
}

/** Meilleur temps déjà fait sur cet exercice pour cette distance (pour le chrono en séance). */
export function bestChrono(sessions: Session[], e: Pick<SessionExercise, 'catalogId' | 'name'>, dist: number): number | undefined {
  const key = exerciseKey(e)
  let best: number | undefined
  for (const s of sessions) for (const l of moveLines(s)) if (l.key === key && l.dist === dist && l.sec && (best == null || l.sec < best)) best = l.sec
  return best
}

export interface DistancePoint { t: number; v: number; sessionId: string }

/** Distance parcourue par séance sur un exercice (ou kg × m), de la plus ancienne à la plus récente. */
export function distanceHistory(sessions: Session[], key: string, loadTimesDist = false): DistancePoint[] {
  const out: DistancePoint[] = []
  for (const s of sessions) {
    const lines = moveLines(s).filter((l) => l.key === key)
    if (!lines.length) continue
    out.push({ t: s.startedAt, sessionId: s.id, v: lines.reduce((n, l) => n + (loadTimesDist ? l.dist * l.weight : l.dist), 0) })
  }
  return out.sort((a, b) => a.t - b.t)
}

/** Exercices en déplacement déjà faits, les plus pratiqués d'abord. */
export function moveOptions(sessions: Session[]): { key: string; name: string; sessions: number }[] {
  return moveRecords(sessions).map((r) => ({ key: r.key, name: r.name, sessions: r.sessions })).sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name, 'fr'))
}

/** Distance totale parcourue en charge, toutes séances (succès « Kilomètre porté »). */
export const loadedDistance = (sessions: Session[]) => sessions.reduce((n, s) => n + sessionDistance(s).loaded, 0)

/** Secondes estimées d'une série en déplacement (≈ 1 m/s en charge, demi-tour compris). */
export const moveSetSec = (set: Pick<PlannedSet, 'reps' | 'unit'>, move?: MoveMeasure) => Math.max(20, setDistanceM(set, move) ?? 0)
