import { CATALOG, exerciseFromCatalog, findCatalog, isCardio, withWorkLoad, type CatalogExercise } from '../data/catalog'
import { anatomyOf } from '../data/anatomy'
import type { ActiveSession, ProgramExercise, Session, SessionExercise } from '../data/types'
import { canDo, ownedSet } from './equipment'
import { workSetsOf } from './progress'
import { lastTime } from './session'

/**
 * Chaos de Kranos (1.4.9) : la même séance (mêmes muscles, même effort, même schéma de séries), mais avec
 * d'autres exercices. Les gros exercices de base, ceux des records, ne bougent pas. Pour cette séance seulement.
 */

/** Familles d'effort : on ne remplace un exercice que par un autre de la même famille. */
const FAMILY: Record<string, string> = {
  poly_lourd: 'poly', poly: 'poly', poly_guide: 'poly',
  iso: 'iso', iso_petit: 'iso',
  pdc: 'pdc', pdc_force: 'pdc',
  abdos: 'abdos', abdos_charge: 'abdos', gainage: 'gainage',
  explosif: 'explosif', porte: 'porte',
}

/** Gros exercices de base (ceux des records) : développé couché, squat, soulevé de terre, exercices à la barre… */
export function isMainLift(c: CatalogExercise | undefined): boolean {
  if (!c) return false
  return c.profil === 'poly_lourd' || (c.profil === 'poly' && /^barre$/i.test(c.equipement.trim()))
}

/** Exercice qui peut changer : fiche du catalogue, ni superset, ni AMRAP, ni déplacement, ni cardio, ni gros exercice. */
export function canShuffle(e: Pick<ProgramExercise, 'catalogId' | 'parts' | 'amrap' | 'move' | 'group' | 'sets'>): boolean {
  const c = findCatalog(e.catalogId)
  return !!c && !e.parts && !e.amrap && !e.move && !isCardio(e) && !c.cardio && !c.deplacement && !!c.profil && !isMainLift(c)
}

/** Ressemblance de deux exercices : muscles principaux en commun (×2), secondaires (×0,5), muscles en trop ou manquants pénalisés. */
export function likeness(a: CatalogExercise, b: CatalogExercise): number {
  const A = anatomyOf({ catalogId: a.id, name: a.nom, group: a.groupe_musculaire })
  const B = anatomyOf({ catalogId: b.id, name: b.nom, group: b.groupe_musculaire })
  const common = A.primary.filter((m) => B.primary.includes(m)).length
  if (!common) return -Infinity
  const missing = A.primary.length - common
  const extra = B.primary.length - common
  const sec = A.secondary.filter((m) => B.secondary.includes(m) || B.primary.includes(m)).length
  return common * 2 - missing * 1.5 - extra * 0.5 + sec * 0.5
}

/** Exercices équivalents à c : même famille d'effort, même type de charge, même muscle principal, faisables avec le matériel. */
export function equivalents(c: CatalogExercise, owned?: Set<string>): { ex: CatalogExercise; score: number }[] {
  const fam = FAMILY[c.profil ?? '']
  if (!fam) return []
  const out: { ex: CatalogExercise; score: number }[] = []
  for (const x of CATALOG) {
    if (x.id === c.id || x.cardio || x.deplacement || !x.profil || FAMILY[x.profil] !== fam || x.charge !== c.charge || isMainLift(x)) continue
    if (!!x.pdc !== !!c.pdc && (x.pdc?.mode === 'temps' || c.pdc?.mode === 'temps')) continue
    if (owned && !canDo(x.id, owned)) continue
    const score = likeness(c, x)
    if (score >= 1) out.push({ ex: x, score })
  }
  // Les plus proches seulement : à une marge de la meilleure ressemblance.
  const best = Math.max(...out.map((o) => o.score))
  return out.filter((o) => o.score >= best - 1).sort((a, b) => b.score - a.score)
}

/** Date de la dernière fois où l'exercice a été fait (0 = jamais). */
const lastDoneAt = (sessions: Session[], id: string) => {
  let at = 0
  for (const s of sessions) if (s.startedAt > at && s.exercises.some((e) => e.catalogId === id && e.sets.some((x) => x.done))) at = s.startedAt
  return at
}

/** Charge de travail la dernière fois que cet exercice a été fait (toutes séances confondues). */
function lastWorkLoad(sessions: Session[], c: CatalogExercise): number | undefined {
  const prev = lastTime(sessions, { catalogId: c.id, name: c.nom })
  if (!prev) return undefined
  const w = workSetsOf(prev.sets.filter((x) => x.done)).map((x) => x.weight ?? 0).filter((x) => x > 0)
  return w.length ? Math.max(...w) : undefined
}

/** L'exercice c à la place de e : séries prévues gardées, charge reprise de la dernière fois s'il a déjà été fait. */
function swapIn(e: SessionExercise, c: CatalogExercise, sessions: Session[]): SessionExercise {
  const base = exerciseFromCatalog(c, undefined, e.workLoad ? 'guidee' : 'libre')
  const loaded = (x: Pick<ProgramExercise, 'usesLoad' | 'parts' | 'group' | 'sets'>) => x.usesLoad !== false && !x.parts && !isCardio(x) && x.sets.every((s) => s.durationSec == null)
  const keep = loaded(e) && loaded(base)
  const load = keep ? lastWorkLoad(sessions, c) : undefined
  let sets: ProgramExercise['sets'] = keep ? e.sets.map((x) => ({ ...x, weight: undefined })) : base.sets
  if (keep && load) sets = withWorkLoad({ ...base, sets, workLoad: undefined }, load).sets
  return {
    ...base,
    id: e.id,
    workLoad: keep ? load : base.workLoad,
    restSec: keep ? e.restSec : base.restSec,
    note: e.note,
    sets: sets.map((x) => ({ ...x, done: false })),
    chaosFrom: e.name,
    chaosNew: !lastDoneAt(sessions, c.id) || undefined,
  }
}

/**
 * Tire la séance du jour : chaque exercice qui peut changer prend l'équivalent fait il y a le plus longtemps
 * (un peu de hasard entre ex aequo), jamais un exercice déjà dans la séance.
 */
export function applyChaos(s: ActiveSession, sessions: Session[], equipment?: string[] | null, rand = Math.random): ActiveSession {
  const owned = equipment ? ownedSet(equipment) : undefined
  const taken = new Set(s.exercises.map((e) => e.catalogId).filter(Boolean) as string[])
  const exercises = s.exercises.map((e) => {
    if (e.sets.some((x) => x.done) || !canShuffle(e)) return e
    const c = findCatalog(e.catalogId)!
    const pool = equivalents(c, owned).filter((o) => !taken.has(o.ex.id))
    if (!pool.length) return e
    const ranked = pool.map((o) => ({ ex: o.ex, at: lastDoneAt(sessions, o.ex.id) + rand() * 1000 })).sort((a, b) => a.at - b.at)
    const pick = ranked[0].ex
    taken.add(pick.id)
    return swapIn(e, pick, sessions)
  })
  return { ...s, chaos: true, exercises }
}

/** Nombre d'exercices changés par le chaos. */
export const chaosCount = (s: Pick<Session, 'exercises'>) => s.exercises.filter((e) => e.chaosFrom).length
