import { writeBackup } from './backup'
import { autoSync } from './pcsync'
import { getData, update } from '../data/store'
import { finishersOf, formatItem, type Finisher } from '../data/finishers'
import type { ActiveSession, DefiDay, DoneFinisher, Program, ProgramExercise, Settings, TaskStatus } from '../data/types'
import { cancelIntervalDings, cancelIntervals, cancelRestDing, cancelRestEnd, scheduleIntervalDings, scheduleRestDing, hideOngoing, hideOngoingOnly, hideRestCountdown, onRestAction, scheduleIntervals, scheduleRestEnd, setKeepAwake, showOngoing, showRestCountdown } from './native'
import { describeSet, endsExercise as endsExerciseStep, extendRest, finalize, nextPending, startFrom, statsOf, timerSchedule } from './session'
import { withWorkLoad } from '../data/catalog'
import { keepProgramWeights, withOverload, withTimeIncrease, type OverloadSuggestion } from './progress'
import { dateKey, formatDuration, uid } from './util'

/** Compteurs locaux des succès secrets (appuis sur l'emblème, thèmes essayés, partages). */
export function bumpFeats(fn: (f: NonNullable<Settings['feats']>) => NonNullable<Settings['feats']>) {
  update((d) => ({ ...d, settings: { ...d.settings, feats: fn(d.settings.feats ?? {}) } }))
}

export function saveSettings(patch: Partial<Settings>) {
  update((d) => ({ ...d, settings: { ...d.settings, ...patch } }))
}

/** Enregistre (ou ajoute) un finisher ; la première modification copie la liste par défaut. */
export function saveFinisher(f: Finisher) {
  update((d) => {
    const list = finishersOf(d)
    return { ...d, finishers: list.some((x) => x.id === f.id) ? list.map((x) => (x.id === f.id ? f : x)) : [...list, f] }
  })
}

export function deleteFinisher(id: string) {
  update((d) => ({ ...d, finishers: finishersOf(d).filter((f) => f.id !== id) }))
}

export function resetFinishers() {
  update((d) => ({ ...d, finishers: undefined }))
}

/** Surcharge progressive acceptée : nouvelle charge de travail (chauffe et hypertrophie suivent). */
export function applyOverload(programId: string, s: OverloadSuggestion) {
  const up = (e: ProgramExercise) => (s.kind === 'temps' ? withTimeIncrease(e, s.from, s.to) : withOverload(e, s.from, s.to, withWorkLoad))
  update((d) => ({
    ...d,
    programs: d.programs.map((p) => (p.id !== programId ? p : { ...p, exercises: p.exercises.map((e) => (e.id === s.exerciseId ? up(e) : e)) })),
  }))
}

/** Pas de la progression en temps (secondes) d'un exercice : retenu pour les prochaines fois. */
export function setTimeStep(programId: string, exerciseId: string, step: number) {
  update((d) => ({
    ...d,
    programs: d.programs.map((p) => (p.id !== programId ? p : { ...p, exercises: p.exercises.map((e) => (e.id === exerciseId ? { ...e, timeStep: step >= 1 ? Math.round(step) : undefined } : e)) })),
  }))
}

const stepped = (e: ProgramExercise, step: number | undefined) => {
  const next = { ...e, loadStep: step && step > 0 ? step : undefined }
  return next.workLoad ? withWorkLoad(next, next.workLoad) : next
}

/** Écart entre deux charges d'un exercice (plaques d'une machine) : retenu pour les prochaines fois. */
export function setLoadStep(programId: string, exerciseId: string, step: number | undefined) {
  update((d) => ({
    ...d,
    programs: d.programs.map((p) => (p.id !== programId ? p : { ...p, exercises: p.exercises.map((e) => (e.id === exerciseId ? stepped(e, step) : e)) })),
  }))
}

export function saveProgram(p: Program) {
  update((d) => {
    const exists = d.programs.some((x) => x.id === p.id)
    return { ...d, programs: exists ? d.programs.map((x) => (x.id === p.id ? p : x)) : [...d.programs, p] }
  })
}

export function deleteProgram(id: string) {
  update((d) => {
    const weekPlan = { ...d.weekPlan }
    for (const k of Object.keys(weekPlan)) if (weekPlan[+k] === id) delete weekPlan[+k]
    const planOverrides = { ...d.planOverrides }
    for (const k of Object.keys(planOverrides)) if (planOverrides[k] === id) delete planOverrides[k]
    return { ...d, programs: d.programs.filter((p) => p.id !== id), weekPlan, planOverrides }
  })
}

export function setRoutineStatus(date: string, routineId: string, status: TaskStatus | undefined) {
  update((d) => {
    const day = { ...(d.routineLog[date] ?? {}) }
    if (status) day[routineId] = status
    else delete day[routineId]
    return { ...d, routineLog: { ...d.routineLog, [date]: day } }
  })
}

/* ---------- Séance active ---------- */

export function beginSession(program: Program | null) {
  // Les animations de la séance se préparent pendant que l'écran s'ouvre.
  if (program) void import('../ui/engine3d').then((m) => m.preloadAnims(program.exercises.flatMap((e) => [e.catalogId, ...(e.parts ?? []).map((p) => p.catalogId)]))).catch(() => {})
  const s = startFrom(program, Date.now(), getData().settings.sessionMode ?? 'demander')
  update((d) => ({ ...d, active: s }))
  if (getData().settings.keepAwake) setKeepAwake(true)
  refreshOngoing(s)
}

/** Remplace la séance active et synchronise les notifications avec son état. */
export function setActive(next: ActiveSession, prev?: ActiveSession) {
  update((d) => ({ ...d, active: next }))
  const restChanged = prev?.rest?.endsAt !== next.rest?.endsAt
  if (restChanged) {
    // Le double ding de fin de repos ne dépend pas des notifications (volume réglable, 0 = coupé).
    if (next.rest && next.rest.endsAt > Date.now()) scheduleRestDing(next.rest.endsAt)
    else cancelRestDing()
    if (next.rest && next.rest.endsAt > Date.now() && getData().settings.notifRestEnd) {
      const up = nextPending(next)
      const upNext = up ? `À toi : ${up.exercise.name} · ${describeSet(up.exercise.sets[up.index], up.exercise.parCote, up.exercise.move)}` : 'Série suivante !'
      scheduleRestEnd(next.rest.endsAt, upNext)
      // Compte à rebours visible écran verrouillé, avec « +15 s » et « Passer ».
      showRestCountdown(next.rest.endsAt, `Repos · ${next.programName}`, up ? `Ensuite : ${up.exercise.name} · ${describeSet(up.exercise.sets[up.index], up.exercise.parCote, up.exercise.move)}` : 'Ensuite : série suivante')
    } else {
      cancelRestEnd()
      hideRestCountdown()
    }
  }
  const t = next.timer
  const p = prev?.timer
  if (t?.startedAt !== p?.startedAt || t?.pausedMs !== p?.pausedMs || t?.pausedAt !== p?.pausedAt) {
    if (t && !t.pausedAt)
      scheduleIntervalDings(
        timerSchedule(t).slice(1).map(({ at, i }) => ({ at, endsExercise: endsExerciseStep(t.steps, i - 1) }))
          .concat([{ at: timerSchedule(t).at(-1)!.at + t.steps.at(-1)!.sec * 1000, endsExercise: endsExerciseStep(t.steps, t.steps.length - 1) }]),
      )
    else cancelIntervalDings()
    if (t && !t.pausedAt && getData().settings.notifIntervals) {
      scheduleIntervals(
        timerSchedule(t).slice(1).map(({ at, step, i }) => {
          const after = t.steps[i + 1]
          // Le changement d'étape qui suit la dernière série d'un exercice sonne trois fois.
          const endsExercise = endsExerciseStep(t.steps, i - 1)
          if (step.kind === 'work') return { at, endsExercise, title: `GO · ${step.name}`, body: `${formatDuration(step.sec)} de travail${after?.kind === 'rest' ? `, puis ${formatDuration(after.sec)} de repos` : ''}` }
          return { at, endsExercise, title: `Repos · ${formatDuration(step.sec)}`, body: `Ensuite : ${step.name}` }
        }).concat([{ at: timerSchedule(t).at(-1)!.at + t.steps.at(-1)!.sec * 1000, endsExercise: endsExerciseStep(t.steps, t.steps.length - 1), title: 'Minuteur terminé', body: 'Bien joué !' }]),
      )
    } else cancelIntervals()
  }
  refreshOngoing(next)
}

function refreshOngoing(s: ActiveSession) {
  if (!getData().settings.notifOngoing) return hideOngoingOnly()
  const st = statsOf(s)
  const up = nextPending(s)
  const body = up ? `Suivant : ${up.exercise.name} (série ${up.index + 1}/${up.exercise.sets.length})` : 'Toutes les séries sont faites'
  showOngoing(`${s.programName} · ${st.setsDone}/${st.setsTotal} séries`, body)
}

/** Boutons de la notification de repos : même effet que ceux de l'écran de séance. */
export function listenRestNotification() {
  onRestAction((kind) => {
    const a = getData().active
    if (!a?.rest) return
    if (kind === 'add') setActive(extendRest(a, 15), a)
    else setActive({ ...a, rest: undefined }, a)
  })
}

export function finishSession(finisher?: DoneFinisher): string | undefined {
  const d = getData()
  if (!d.active) return
  const done = finalize({ ...d.active, finisher })
  update((x) => ({
    ...x,
    active: undefined,
    sessions: [done, ...x.sessions],
    // Charges changées pendant la séance : reprises par le programme pour la prochaine fois.
    programs: done.programId ? x.programs.map((p) => {
      if (p.id !== done.programId) return p
      const exercises = keepProgramWeights(p.exercises, done)
      return exercises === p.exercises ? p : { ...p, exercises }
    }) : x.programs,
    lastFinisher: finisher ? { ...x.lastFinisher, [finisher.type]: finisher.id } : x.lastFinisher,
  }))
  hideOngoing()
  setKeepAwake(false)
  void writeBackup()
  autoSync()
  return done.id
}

/** Les exercices d'un finisher tels qu'ils restent dans l'historique (texte figé). */
export const doneFinisher = (f: Finisher): DoneFinisher => ({ type: f.type, id: f.id, name: f.name, items: f.items.map(formatItem) })

/** Enregistre un finisher fait seul (hors séance) ; il devient le « dernier tiré » de son type. */
export function saveSoloFinisher(f: Finisher, startedAt: number, endedAt = Date.now()): string {
  const key = uid()
  update((d) => ({
    ...d,
    soloFinishers: { ...(d.soloFinishers ?? {}), [key]: { ...doneFinisher(f), startedAt, endedAt } },
    lastFinisher: { ...d.lastFinisher, [f.type]: f.id },
  }))
  void writeBackup()
  autoSync()
  return key
}

export function deleteSoloFinisher(key: string) {
  update((d) => {
    const rest = { ...(d.soloFinishers ?? {}) }
    delete rest[key]
    return { ...d, soloFinishers: rest }
  })
}

export function abandonSession() {
  update((d) => ({ ...d, active: undefined }))
  hideOngoing()
  setKeepAwake(false)
}

export function deleteSession(id: string) {
  update((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== id) }))
}

/* ---------- Défi du jour (1.4.5) ---------- */

/** Commence le défi du jour : le tirage et la difficulté sont figés (enregistrés) à partir de là. */
export function startDefi(day: DefiDay, key = dateKey()) {
  update((d) => (d.defis?.[key] ? d : { ...d, defis: { ...(d.defis ?? {}), [key]: { ...day, startedAt: Date.now() } } }))
}

/** Note un exercice du défi (quantité faite) ; le défi est fini quand tous les exercices sont notés. */
export function markDefiItem(key: string, index: number, done: number) {
  update((d) => {
    const day = d.defis?.[key]
    if (!day) return d
    const now = Date.now()
    const items = day.items.map((it, i) => (i === index ? { ...it, done, doneAt: now } : it))
    const finished = items.every((it) => it.done != null)
    return { ...d, defis: { ...d.defis, [key]: { ...day, items, doneAt: finished ? (day.doneAt ?? now) : undefined } } }
  })
  if (getData().defis?.[key]?.doneAt) {
    void writeBackup()
    autoSync()
  }
}

/** Abandonne un défi pas encore fini : il redevient un tirage libre (difficulté modifiable). */
export function dropDefi(key: string) {
  update((d) => {
    const day = d.defis?.[key]
    if (!day || day.doneAt || day.items.some((it) => it.done != null)) return d
    const defis = { ...d.defis }
    delete defis[key]
    return { ...d, defis }
  })
}
