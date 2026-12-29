import type { Session, SessionExercise } from '../data/types'
import type { ShowData, ShowItem } from '../ui/kranosShow'
import { canShuffle } from './chaos'
import { nextPending } from './session'

const fmtKg = (w?: number) => (w != null && w > 0 ? `${String(Math.round(w * 10) / 10).replace('.', ',')} kg` : '')

/** Résumé court d'un exercice pour les animations : « 4 × 8 · 70 kg ». */
export function exerciseLine(e: SessionExercise): string {
  const list = e.sets
  const s = e.sets.find((x) => x.phase === 'travail' || x.phase === 'serie') ?? e.sets[0]
  if (!s) return ''
  const what = s.durationSec != null ? `${s.durationSec} s` : s.toFailure ? 'max' : `${s.reps ?? ''}${s.unit ? ` ${s.unit}` : ''}`
  const kg = fmtKg(s.weight)
  return `${list.length} × ${what}${kg ? ` · ${kg}` : e.chaosNew ? ' · 1re fois' : ''}`
}

const item = (e: SessionExercise, lockable: boolean): ShowItem => ({ name: e.name, sub: exerciseLine(e), from: e.chaosFrom, locked: lockable && !canShuffle(e) })

/** Données d'une animation : la séance avant, et après le Chaos de Kranos s'il y en a un. */
export function showData(before: Pick<Session, 'programName' | 'exercises'>, after?: Pick<Session, 'exercises'>): ShowData {
  const cur = after ?? before
  const up = nextPending(cur)
  const i = up ? cur.exercises.indexOf(up.exercise) : -1
  const set = up?.exercise.sets[up.index]
  return {
    title: before.programName,
    before: before.exercises.map((e) => item(e, !!after)),
    after: after?.exercises.map((e) => item(e, true)),
    focus: up && set ? {
      name: up.exercise.name,
      label: `Exercice ${i + 1} sur ${cur.exercises.length}`,
      dots: up.exercise.sets.length,
      reps: set.durationSec != null ? String(set.durationSec) : set.toFailure ? 'max' : String(set.reps ?? ''),
      unit: set.durationSec != null ? 's' : set.unit ?? 'reps',
      kg: fmtKg(set.weight) || undefined,
      next: cur.exercises[i + 1]?.name,
    } : undefined,
  }
}
