import { Ex3D } from '../ui/Ex3D'
import { FinisherRun } from '../ui/FinisherRun'
import { hasAnim } from '../ui/engine3d'
import { ScreenLoader } from '../ui/Splash'
import { KranosShow, showsWanted } from '../ui/KranosShow'
import type { ShowData, ShowKind } from '../ui/kranosAnim'
import { applyChaos, canShuffle } from '../logic/chaos'
import { showData } from '../logic/showData'
import { useEffect, useRef, useState } from 'react'
import { getData, useData } from '../data/store'
import { useNav } from '../nav'
import type { ActiveSession, FinisherType, PartSet, SessionExercise, SessionMode } from '../data/types'
import { groupLabel, isCardio, setLabels } from '../data/catalog'
import { FINISHER_TYPES, drawFinisher, finishersOf, formatItem, type Finisher } from '../data/finishers'
import { abandonSession, finishSession, setActive } from '../logic/actions'
import { PREP_SEC, addSet, isFocus, startTimerFor, buildIntervals, completeSet, extendRest, lastTime, matchingSet, moveLater, nextPending, replaceExercise, shortenRest, patchSet, pauseTimer, removeSet, repCircuit, resumeTimer, skipStep, startRest, startTimer, statsOf, syncTimer, toSessionExercise, toTimed } from '../logic/session'
import { beep, buzzRestOver, dong, isNative, REST_WARN_MS, tap } from '../logic/native'
import { formatClock, formatDuration } from '../logic/util'
import { IntervalTimerView } from '../ui/IntervalTimer'
import { Kranos } from '../ui/Kranos'
import { SupersetEditor } from '../ui/SupersetEditor'
import { AmrapEditor } from '../ui/AmrapEditor'
import { AmrapCard, AmrapView } from '../ui/Amrap'
import { addRound, cancelAmrap, commitAmrap, pauseAmrap, resumeAmrap, runningAmrap, startAmrap, stopAmrap, undoRound } from '../logic/amrap'
import { saveSettings } from '../logic/actions'
import { ExercisePicker } from '../ui/ExercisePicker'
import { ReplaceSheet } from '../ui/ReplaceSheet'
import { stepLoad } from '../logic/loads'
import { Empty, NumInput, Sheet, Toggle, TopBar, confirmAction, toast } from '../ui/kit'
import { IconCheck, IconChevron, IconFlame, IconTarget, IconUnlock, IconMinus, IconPlay, IconPlus, IconSkip, IconTrash, IconX } from '../ui/icons'
import { useNow } from '../ui/useNow'
import { ChronoView } from '../ui/Chrono'
import { formatChrono, formatDistance, isMoveUnit, setDistanceM } from '../logic/move'

export function WorkoutScreen() {
  const data = useData()
  const nav = useNav()
  const s = data.active
  const now = useNow(250, !!s)
  const [picking, setPicking] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [setupTimer, setSetupTimer] = useState(false)
  const [addingSuperset, setAddingSuperset] = useState(false)
  const [addingAmrap, setAddingAmrap] = useState(false)
  const [replacing, setReplacing] = useState<SessionExercise>()
  const [chrono, setChrono] = useState<{ exId: string; index: number }>()
  const [modeOpen, setModeOpen] = useState(false)
  const [shows, setShows] = useState<{ kind: ShowKind; data: ShowData }[]>([])
  const [undo, setUndo] = useState<{ label: string; prev: ActiveSession }>()
  const undoTimer = useRef<number | undefined>(undefined)
  const cards = useRef(new Map<string, HTMLDivElement>())
  const amrapRun = s ? runningAmrap(s) : undefined
  const upId = s && !s.timer && !amrapRun ? nextPending(s)?.exercise.id : undefined
  // Après chaque série validée, l'exercice en cours remonte en haut de l'écran.
  useEffect(() => {
    if (upId) cards.current.get(upId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [upId])
  // Minuteur d'intervalles : les séries dont le temps est passé sont validées au fil de l'eau.
  useEffect(() => {
    const cur = getData().active
    if (!cur?.timer) return
    const next = syncTimer(cur, now)
    if (next !== cur) setActive(next, cur)
  }, [now])

  if (!s) {
    return (
      <div className="screen">
        <div className="screen-inner">
          <TopBar title="Séance" onBack={nav.pop} />
          <Empty>Aucune séance en cours.</Empty>
        </div>
      </div>
    )
  }

  /** Applique une transformation sur la séance la plus récente (évite d'écraser une saisie concurrente). */
  const apply = (fn: (a: ActiveSession) => ActiveSession) => {
    const cur = getData().active
    if (cur) setActive(fn(cur), cur)
  }

  /** Suppression sans confirmation : un bouton Annuler reste affiché quelques secondes. */
  const removeWithUndo = (label: string, fn: (a: ActiveSession) => ActiveSession) => {
    const prev = getData().active
    if (!prev) return
    apply(fn)
    setUndo({ label, prev })
    window.clearTimeout(undoTimer.current)
    undoTimer.current = window.setTimeout(() => setUndo(undefined), 6000)
  }
  const restore = () => {
    if (!undo) return
    const cur = getData().active
    if (cur) setActive({ ...undo.prev, rest: cur.rest }, cur)
    setUndo(undefined)
  }

  const onCheck = (ex: SessionExercise, i: number) => {
    const set = ex.sets[i]
    if (set.done) {
      apply((a) => patchSet(a, ex.id, i, { done: false, doneAt: undefined }))
      return
    }
    tap()
    apply((a) => {
      let next = completeSet(a, ex.id, i)
      const up = nextPending(next)
      if (up) {
        const sameEx = up.exercise.id === ex.id
        // Repos préconisé après cette série ; entre deux exercices, au moins le repos par défaut.
        const base = set.restSec ?? ex.restSec
        const secs = sameEx ? base : Math.max(base, getData().settings.defaultRestSec)
        next = startRest(next, secs, `${up.exercise.name} · série ${up.index + 1}`)
      } else next = { ...next, rest: undefined }
      return next
    })
  }

  const st = statsOf(s, now)
  const up = nextPending(s)
  const circuit = s.timer ? [] : buildIntervals(s).filter((x) => x.kind !== 'prep')
  const circuitWork = circuit.filter((x) => x.kind === 'work')
  const circuitSec = circuit.reduce((a, x) => a + x.sec, 0)
  // Exercices chronométrés qui suivent : proposés en option pour un circuit.
  const chained = s.timer || !circuitWork.length ? [] : buildIntervals(s, true).filter((x) => x.kind === 'work')
  const nextNames = [...new Set(chained.slice(circuitWork.length).map((x) => x.name))]

  const askFinish = () => {
    if (st.setsDone === 0 && !confirmAction('Aucune série validée. Terminer quand même ?')) return
    if (data.settings.finishersEnabled) setFinishing(true)
    else complete()
  }
  const complete = (f?: Finisher) => {
    const id = finishSession(f ? { type: f.type, id: f.id, name: f.name, items: f.items.map(formatItem) } : undefined)
    if (id) nav.replace({ name: 'session', id })
  }
  const abandon = () => {
    if (!confirmAction('Abandonner la séance ? Rien ne sera enregistré.')) return
    abandonSession()
    nav.pop()
  }

  const startAmrapNow = (exId: string) => {
    tap()
    apply((a) => startAmrap(a, exId))
  }
  const stopRun = () => {
    const id = runningAmrap(getData().active ?? { exercises: [] })?.id
    if (id) apply((a) => stopAmrap(a, id))
  }

  const focus = isFocus(s)
  // Choix du mode au départ (mode absent), ou changement en cours de route.
  const askMode = !s.mode || modeOpen
  // Chaos de Kranos : seulement avant la première série, et s'il y a au moins un exercice qui peut changer.
  const chaosOk = !s.chaos && !s.exercises.some((e) => e.sets.some((x) => x.done)) && s.exercises.some(canShuffle)
  const chooseMode = (m: SessionMode, chaos = false) => {
    tap()
    setModeOpen(false)
    const before = getData().active
    if (!before) return
    let next: ActiveSession = m !== before.mode ? { ...before, mode: m } : before
    if (chaos && chaosOk) next = applyChaos(next, data.sessions, data.settings.equipment)
    if (next !== before) setActive(next, before)
    const queue: { kind: ShowKind; data: ShowData }[] = []
    if (showsWanted(data.settings.kranosShows)) {
      if (next.chaos && !before.chaos) queue.push({ kind: 'chaos', data: showData(before, next) })
      if (m !== before.mode) queue.push({ kind: m, data: showData(next) })
    }
    setShows(queue)
    if (before.mode && m !== before.mode && !queue.length) toast(m === 'focus' ? 'Mode focus : seules les charges se règlent' : 'Mode libre : tout est modifiable')
  }

  const curEx = up?.exercise
  const curSet = up ? up.exercise.sets[up.index] : undefined
  const step = (patch: { reps?: number; weight?: number; durationSec?: number }) => up && apply((a) => patchSet(a, up.exercise.id, up.index, patch))

  return (
    <>
    <div className="screen">
      {data.settings.anim3d !== false && <ScreenLoader ids={s.exercises.flatMap((e) => [e.catalogId, ...(e.parts ?? []).map((x) => x.catalogId)])} label={s.programName} />}
      <div className="screen-inner">
        <TopBar
          title={s.programName}
          onBack={nav.pop}
          right={<span className="badge gold" style={{ fontSize: 14, padding: '4px 10px', fontVariantNumeric: 'tabular-nums' }}>{formatClock((now - s.startedAt) / 1000)}</span>}
        />

        {s.rest && <RestPanel anim={data.settings.anim3d !== false} next={up ? { id: up.exercise.catalogId, name: up.exercise.name, set: setLabels(up.exercise.sets)[up.index] } : undefined} rest={s.rest} now={now} onAdd={() => apply((a) => extendRest(a, 15))} onLess={() => apply((a) => shortenRest(a, 15))} onSkip={() => apply((a) => ({ ...a, rest: undefined }))} />}

        <div className="row small muted between">
          <span className="row" style={{ gap: 8, whiteSpace: 'nowrap', flex: 'none' }}>
            {st.setsDone}/{st.setsTotal} séries
            {s.mode && s.exercises.length > 0 && (
              <button className={`mode-chip${focus ? ' on' : ''}`} onClick={() => setModeOpen(true)} aria-label={`Mode ${focus ? 'focus' : 'libre'}, changer`}>
                {focus && <IconTarget style={{ width: 12 }} />}{focus ? 'Focus' : 'Libre'}
              </button>
            )}
          </span>
          {up && !s.rest && <span className="ellipsis" style={{ maxWidth: '65%' }}>À faire : {up.exercise.name}</span>}
        </div>
        <div className="progress">
          <div style={{ width: `${st.setsTotal ? (st.setsDone / st.setsTotal) * 100 : 0}%` }} />
        </div>

        {s.exercises.map((ex) => ex.amrap ? (
          <AmrapCard
            key={ex.id}
            ex={ex}
            sessions={data.sessions}
            before={s.startedAt}
            current={up?.exercise.id === ex.id}
            cardRef={(el) => (el ? cards.current.set(ex.id, el) : cards.current.delete(ex.id))}
            onStart={() => startAmrapNow(ex.id)}
            onRemove={focus ? undefined : () => removeWithUndo(`${ex.name} retiré`, (a) => ({ ...a, exercises: a.exercises.filter((e) => e.id !== ex.id) }))}
          />
        ) : focus ? (
          <FocusCard
            key={ex.id}
            anim={data.settings.anim3d !== false}
            cardRef={(el) => (el ? cards.current.set(ex.id, el) : cards.current.delete(ex.id))}
            ex={ex}
            last={lastTime(data.sessions, ex, s.startedAt)}
            current={up?.exercise.id === ex.id}
            onReplace={() => setReplacing(ex)}
            onCheck={(i) => onCheck(ex, i)}
            onPatch={(i, patch) => apply((a) => patchSet(a, ex.id, i, patch))}
            onTimer={() => { tap(); apply((a) => startTimerFor(a, ex.id)) }}
            onChrono={(i) => { tap(); setChrono({ exId: ex.id, index: i }) }}
          />
        ) : (
          <ExerciseCard
            key={ex.id}
            anim={data.settings.anim3d !== false}
            focus={focus}
            cardRef={(el) => (el ? cards.current.set(ex.id, el) : cards.current.delete(ex.id))}
            ex={ex}
            last={lastTime(data.sessions, ex, s.startedAt)}
            onLater={() => { apply((a) => moveLater(a, ex.id)); toast(`${ex.name} : après le prochain exercice`) }}
            onReplace={() => setReplacing(ex)}
            current={up?.exercise.id === ex.id ? up.index : -1}
            onCheck={(i) => onCheck(ex, i)}
            onPatch={(i, patch) => apply((a) => patchSet(a, ex.id, i, patch))}
            onAddSet={() => apply((a) => addSet(a, ex.id))}
            onRemoveSet={(i) => removeWithUndo('Série retirée', (a) => removeSet(a, ex.id, i))}
            onRemove={() => removeWithUndo(`${ex.name} retiré`, (a) => ({ ...a, exercises: a.exercises.filter((e) => e.id !== ex.id) }))}
          />
        ))}

        {!s.exercises.length && <Empty>Séance libre : ajoute les exercices au fur et à mesure.</Empty>}

        {!focus && <div className="row add-row">
          <button className="btn grow" onClick={() => setPicking(true)}>
            <IconPlus /> Exercice
          </button>
          <button className="btn grow" onClick={() => setAddingSuperset(true)}>
            <IconPlus /> Superset
          </button>
          <button className="btn grow" onClick={() => setAddingAmrap(true)}>
            <IconPlus /> AMRAP
          </button>
        </div>}

        <label className="field">
          <span>Notes de séance</span>
          <textarea className="input" placeholder="Sensations, douleurs, records…" value={s.notes ?? ''} onChange={(e) => apply((a) => ({ ...a, notes: e.target.value }))} />
        </label>

        <button className="btn primary block big" onClick={askFinish}>
          <IconCheck /> Terminer la séance
        </button>
        <button className="btn ghost block" onClick={abandon}>Abandonner</button>
      </div>

      {replacing && (
        <ReplaceSheet
          ex={replacing}
          mode={data.settings.exerciseMode ?? 'guidee'}
          similarOnly={focus}
          defaultRest={data.settings.defaultRestSec}
          onClose={() => setReplacing(undefined)}
          onPick={(next) => {
            apply((a) => replaceExercise(a, replacing.id, next))
            toast(`${replacing.name} remplacé par ${next.name}`)
            setReplacing(undefined)
          }}
        />
      )}

      <ExercisePicker
        mode={data.settings.exerciseMode}
        open={picking}
        onClose={() => setPicking(false)}
        defaultRest={data.settings.defaultRestSec}
        onPick={(ex) => {
          apply((a) => ({ ...a, exercises: [...a.exercises, toSessionExercise(ex)] }))
          setPicking(false)
        }}
      />

      {addingSuperset && (
        <SupersetEditor
          defaultRest={data.settings.defaultRestSec}
          onClose={() => setAddingSuperset(false)}
          onSave={(ex) => {
            apply((a) => ({ ...a, exercises: [...a.exercises, toSessionExercise(ex)] }))
            setAddingSuperset(false)
          }}
        />
      )}

      {addingAmrap && (
        <AmrapEditor
          defaultRest={data.settings.defaultRestSec}
          onClose={() => setAddingAmrap(false)}
          onSave={(ex) => {
            apply((a) => ({ ...a, exercises: [...a.exercises, toSessionExercise(ex)] }))
            setAddingAmrap(false)
          }}
        />
      )}

      {setupTimer && (
        <TimerSetupSheet
          session={s}
          onClose={() => setSetupTimer(false)}
          onStart={(ids, work, rest) => {
            setSetupTimer(false)
            tap()
            apply((a) => startTimer(toTimed(a, ids, work, rest), Date.now(), ids.length > 1))
          }}
        />
      )}

      {askMode && s.exercises.length > 0 && <ModeSheet current={s.mode} chaosOk={chaosOk} onPick={chooseMode} onClose={() => (s.mode ? setModeOpen(false) : chooseMode('libre'))} />}
      {shows[0] && <KranosShow key={shows.length + shows[0].kind} kind={shows[0].kind} data={shows[0].data} onDone={() => setShows((q) => q.slice(1))} />}

      {finishing && <FinisherSheet anim={data.settings.anim3d !== false} finishers={finishersOf(data)} lastByType={data.lastFinisher} onClose={() => setFinishing(false)} onDone={complete} />}
    </div>

    {s.timer && (
      <IntervalTimerView
        timer={s.timer}
        now={now}
        sound={data.settings.timerSound}
        vibrate={data.settings.vibrate}
        onPause={() => apply((a) => pauseTimer(a))}
        onResume={() => apply((a) => resumeTimer(a))}
        onSkip={() => apply((a) => skipStep(a))}
        onStop={() => apply((a) => ({ ...syncTimer(a), timer: undefined }))}
      />
    )}

    {amrapRun && (
      <AmrapView
        ex={amrapRun}
        sessions={data.sessions}
        before={s.startedAt}
        now={now}
        sound={data.settings.timerSound}
        vibrate={data.settings.vibrate}
        showTip={data.settings.guide !== false && !(data.settings.guideSeen ?? []).includes('amrap')}
        onTipSeen={() => saveSettings({ guideSeen: [...(getData().settings.guideSeen ?? []), 'amrap'] })}
        onRound={() => apply((a) => addRound(a, amrapRun.id))}
        onUndo={() => apply((a) => undoRound(a, amrapRun.id))}
        onPause={() => apply((a) => pauseAmrap(a, amrapRun.id))}
        onResume={() => apply((a) => resumeAmrap(a, amrapRun.id))}
        onStop={stopRun}
        onCancel={() => {
          if (amrapRun.amrap?.run?.marks.length && !confirmAction('Ne pas compter cet AMRAP ? Les tours faits seront perdus.')) return
          apply((a) => cancelAmrap(a, amrapRun.id))
        }}
        onSave={(partial) => apply((a) => commitAmrap(a, amrapRun.id, partial))}
      />
    )}

    {chrono && (() => {
      const ex = s.exercises.find((x) => x.id === chrono.exId)
      const set = ex?.sets[chrono.index]
      if (!ex || !set || set.done) return null
      return (
        <ChronoView
          ex={ex}
          set={set}
          label={setLabels(ex.sets)[chrono.index]}
          sessions={data.sessions}
          onCancel={() => setChrono(undefined)}
          onDone={(reps, sec) => {
            setChrono(undefined)
            apply((a) => patchSet(a, ex.id, chrono.index, { reps, chronoSec: sec }))
            onCheck({ ...ex, sets: ex.sets.map((x, i) => (i === chrono.index ? { ...x, reps, chronoSec: sec } : x)) }, chrono.index)
            toast(`${formatDistance(setDistanceM({ reps, unit: set.unit }, ex.move) ?? 0)} en ${formatChrono(sec)}`)
          }}
        />
      )
    })()}

    {!amrapRun && !chrono && (undo || (curEx && curSet && (!focus || curEx.amrap))) && (
      <div className="dock">
        {undo && (
          <div className="undo">
            <span className="grow ellipsis">{undo.label}</span>
            <button className="btn sm" onClick={restore}>Annuler</button>
          </div>
        )}
        {curEx && curSet && up && (
          <>
            {!curEx.parts && !focus && <div className="dock-steppers">
              {curSet.durationSec != null ? (
                <Stepper label="durée" value={curSet.durationSec} unit="s" step={curSet.durationSec >= 180 ? 60 : 5} onChange={(v) => step({ durationSec: v })} />
              ) : (
                isMoveUnit(curSet.unit) ? (
                  curSet.unit === 'A/R'
                    ? <Stepper label={`A/R = ${formatDistance(setDistanceM(curSet, curEx.move) ?? 0)}`} value={curSet.reps} step={1} onChange={(v) => step({ reps: v })} />
                    : <Stepper label="mètres" value={curSet.reps} unit="m" step={5} next={(v, dir) => Math.max(0, v + dir * (v + (dir < 0 ? -1 : 0) >= 100 ? 10 : 5))} onChange={(v) => step({ reps: v })} />
                ) : <Stepper label={curSet.unit ?? (curEx.parCote ? 'rép. / côté' : 'rép.')} value={curSet.reps} step={1} onChange={(v) => step({ reps: v })} />
              )}
              {curEx.usesLoad !== false && !isCardio(curEx) && <Stepper label="kg" value={curSet.weight} step={2.5} next={(v, dir) => stepLoad(curEx, v, dir)} onChange={(v) => step({ weight: v })} />}
            </div>}
            {!focus && circuitWork.length < 2 && repCircuit(s, false).length > 0 && (
              <button className="btn block big" onClick={() => setSetupTimer(true)}>
                <IconPlay /> <span className="ellipsis">Faire au minuteur</span>
              </button>
            )}
            {!focus && circuitWork.length >= 2 && (
              <button className="btn block big" onClick={() => { tap(); apply((a) => startTimer(a)) }}>
                <IconPlay /> <span className="ellipsis">Minuteur · {circuitWork.length} tours · {formatDuration(circuitSec)}</span>
              </button>
            )}
            {!focus && circuitWork.length >= 1 && nextNames.length > 0 && (
              <button className="btn sm ghost block" onClick={() => { tap(); apply((a) => startTimer(a, Date.now(), true)) }}>
                <span className="ellipsis">Minuteur en circuit avec {nextNames.join(', ')} ({chained.length} tours)</span>
              </button>
            )}
            {!focus && curEx.move?.chrono && !curEx.parts && (
              <button className="btn block big" onClick={() => { tap(); setChrono({ exId: curEx.id, index: up.index }) }}>
                <IconPlay /> <span className="ellipsis">Lancer le chrono · {setLabels(curEx.sets)[up.index]}</span>
              </button>
            )}
            {curEx.amrap ? (
              <button className="btn primary block big" onClick={() => startAmrapNow(curEx.id)}>
                <IconPlay /> <span className="ellipsis">Lancer l’AMRAP · {formatDuration(curEx.amrap.capSec)}</span>
              </button>
            ) : focus ? null : (
            <button className="btn primary block big" onClick={() => onCheck(curEx, up.index)}>
              <IconCheck /> <span className="ellipsis">Valider · {curEx.parts ? `superset · tour ${up.index + 1}/${curEx.sets.length}` : setLabels(curEx.sets)[up.index]}</span>
            </button>
            )}
          </>
        )}
      </div>
    )}
    </>
  )
}

/** Réglage façon HIIT ME pour des séries en répétitions : temps de travail, de repos, et circuit sur les exercices suivants. */
function TimerSetupSheet({ session, onClose, onStart }: { session: ActiveSession; onClose: () => void; onStart: (ids: string[], work: number, rest: number) => void }) {
  const [work, setWork] = useState(30)
  const [rest, setRest] = useState(15)
  const [chain, setChain] = useState(true)
  const all = repCircuit(session, true)
  const picked = chain ? all : all.slice(0, 1)
  const rounds = picked.reduce((a, e) => a + e.sets.filter((x) => !x.done).length, 0)
  const total = rounds * work + Math.max(0, rounds - 1) * rest + PREP_SEC
  return (
    <Sheet open onClose={onClose} title="Minuteur">
      <div className="stack">
        <p className="muted small" style={{ margin: 0 }}>Les séries restantes passent en temps : travail puis repos, enchaînés tout seuls.</p>
        <div className="dock-steppers">
          <Stepper label="travail" value={work} unit="s" step={5} onChange={(v) => setWork(Math.max(5, v))} />
          <Stepper label="repos" value={rest} unit="s" step={5} onChange={setRest} />
        </div>
        {all.length > 1 && (
          <div className="row">
            <div className="grow">
              <div style={{ fontWeight: 600 }}>Enchaîner les exercices suivants</div>
              <div className="small muted ellipsis">{all.map((e) => e.name).join(' · ')}</div>
            </div>
            <Toggle on={chain} onChange={setChain} label="Enchaîner" />
          </div>
        )}
        <div className="small muted">{picked.map((e) => `${e.name} × ${e.sets.filter((x) => !x.done).length}`).join(' · ')}</div>
        <button className="btn primary block big" onClick={() => onStart(picked.map((e) => e.id), work, rest)}>
          <IconPlay /> Lancer · {rounds} tours · {formatDuration(total)}
        </button>
      </div>
    </Sheet>
  )
}

/** Série de la dernière fois en court : « 6 × 77,5 kg », « 45 s », « 12 ». */
function shortSet(x: { reps?: number; weight?: number; durationSec?: number; unit?: string; chronoSec?: number }): string {
  if (x.durationSec != null) return formatDuration(x.durationSec)
  if (isMoveUnit(x.unit)) {
    const what = `${x.reps ?? '—'} ${x.unit}${x.chronoSec ? ` en ${formatChrono(x.chronoSec)}` : ''}`
    return x.weight ? `${what} · ${String(x.weight).replace('.', ',')} kg` : what
  }
  const reps = x.reps != null ? String(x.reps) : '—'
  return x.weight ? `${reps} × ${String(x.weight).replace('.', ',')} kg` : reps
}

/** Réglage au pouce : − valeur + (sans ouvrir le clavier). */
function Stepper({ label, value, unit, step, next, onChange }: { label: string; value?: number; unit?: string; step: number; next?: (v: number, dir: 1 | -1) => number; onChange: (v: number) => void }) {
  const v = value ?? 0
  const set = (n: number) => onChange(Math.max(0, Math.round(n * 100) / 100))
  const move = (dir: 1 | -1) => set(next ? next(v, dir) : v + dir * step)
  return (
    <div className="stepper">
      <button className="icon-btn" aria-label={`Moins (${label})`} onClick={() => move(-1)}><IconMinus /></button>
      <div className="val">
        <b>{value == null ? '—' : v}{unit ? ` ${unit}` : ''}</b>
        <span>{label}</span>
      </div>
      <button className="icon-btn" aria-label={`Plus (${label})`} onClick={() => move(1)}><IconPlus /></button>
    </div>
  )
}

function RestPanel({ anim, next, rest, now, onAdd, onLess, onSkip }: { anim: boolean; next?: { id?: string; name: string; set: string }; rest: NonNullable<ActiveSession['rest']>; now: number; onAdd: () => void; onLess: () => void; onSkip: () => void }) {
  const left = (rest.endsAt - now) / 1000
  const total = (rest.endsAt - rest.startedAt) / 1000
  const over = left <= 0
  const buzzed = useRef<number | null>(null)
  const warned = useRef<number | null>(null)
  const warnAt = REST_WARN_MS / 1000
  const warnNow = left <= warnAt && left > warnAt - 2 && total > warnAt + 0.5
  // Dong grave à 10 s de la fin : se mettre en position (sur téléphone, il est joué par l'appli native).
  useEffect(() => {
    if (warnNow && warned.current !== rest.endsAt) {
      warned.current = rest.endsAt
      if (!isNative && getData().settings.timerSound) dong()
    }
  }, [warnNow, rest.endsAt])
  useEffect(() => {
    if (over && buzzed.current !== rest.endsAt) {
      buzzed.current = rest.endsAt
      if (getData().settings.vibrate) buzzRestOver()
      // Sur téléphone, la notification « Repos terminé » joue déjà le double ding ; ailleurs, on le joue ici.
      if (!isNative && getData().settings.timerSound) beep(true, 2)
    }
  }, [over, rest.endsAt])

  return (
    <div className={`rest${over ? ' over' : ''}`}>
      <div className="row">
        <div className="grow">
          <div className="eyebrow" style={{ color: over ? 'var(--success)' : undefined }}>{over ? 'C’est reparti !' : 'Repos'}</div>
          <div className="clock">{over ? `+${formatClock(-left)}` : formatClock(Math.ceil(left))}</div>
          <div className="small muted ellipsis" style={{ marginTop: 4 }}>{rest.label}</div>
        </div>
        <div className="stack" style={{ gap: 6 }}>
          {!over && (
            <div className="row" style={{ gap: 6 }}>
              <button className="btn sm" onClick={onLess} aria-label="Retirer 15 secondes">−15 s</button>
              <button className="btn sm" onClick={onAdd} aria-label="Ajouter 15 secondes">+15 s</button>
            </div>
          )}
          <button className={`btn sm${over ? ' primary' : ''}`} onClick={onSkip}>
            {over ? 'OK' : <><IconSkip style={{ width: 16 }} /> Passer</>}
          </button>
        </div>
      </div>
      {!over && (
        <div className="progress" style={{ marginTop: 10 }}>
          <div style={{ width: `${Math.min(100, (1 - left / total) * 100)}%` }} />
        </div>
      )}
      {next && (
        <div className="row rest-next">
          {anim && <Ex3D id={next.id} size="mini" />}
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="eyebrow">Ensuite · {next.set}</div>
            <div className="ellipsis" style={{ fontWeight: 600 }}>{next.name}</div>
            {anim && hasAnim(next.id) && <div className="small muted">Regarde le geste pendant que tu récupères</div>}
          </div>
        </div>
      )}
    </div>
  )
}

function ExerciseCard({
  anim,
  focus,
  cardRef,
  ex,
  last,
  onLater,
  onReplace,
  current,
  onCheck,
  onPatch,
  onAddSet,
  onRemoveSet,
  onRemove,
}: {
  anim: boolean
  /** Mode focus : séries figées, seules les charges se règlent. */
  focus: boolean
  cardRef: (el: HTMLDivElement | null) => void
  ex: SessionExercise
  /** Le même exercice la dernière fois. */
  last?: SessionExercise
  onLater: () => void
  onReplace: () => void
  current: number
  onCheck: (i: number) => void
  onPatch: (i: number, p: { reps?: number; weight?: number; durationSec?: number; parts?: PartSet[] }) => void
  onAddSet: () => void
  onRemoveSet: (i: number) => void
  onRemove: () => void
}) {
  const allDone = ex.sets.length > 0 && ex.sets.every((x) => x.done)
  const [editState, setEditing] = useState(false)
  const editing = editState && !focus
  const [open, setOpen] = useState(false)
  const labels = setLabels(ex.sets)
  const started = ex.sets.some((x) => x.done)
  if (ex.parts && !(allDone && !open && !editing)) {
    return <SupersetCard focus={focus} cardRef={cardRef} ex={ex} current={current} editing={editing} setEditing={setEditing} onCheck={onCheck} onPatch={onPatch} onAddSet={onAddSet} onRemoveSet={onRemoveSet} onRemove={onRemove} allDone={allDone} />
  }
  // Exercice terminé : replié sur une ligne, un appui le rouvre.
  if (allDone && !open && !editing) {
    return (
      <div ref={cardRef} className="card tight clickable row" style={{ opacity: 0.75 }} onClick={() => setOpen(true)}>
        <IconCheck style={{ width: 18, color: 'var(--success)', flex: 'none' }} />
        <span className="grow ellipsis" style={{ fontWeight: 600 }}>{ex.name}</span>
        <span className="small muted">{ex.sets.length} {ex.parts ? 'tour' : 'série'}{ex.sets.length > 1 ? 's' : ''}</span>
        <IconChevron style={{ width: 18, color: 'var(--faint)' }} />
      </div>
    )
  }
  return (
    <div ref={cardRef} className={`card${current >= 0 ? ' accent' : ''}`} style={{ opacity: allDone ? 0.75 : 1, scrollMarginTop: 120 }}>
      <div className="row" style={{ marginBottom: 6 }}>
        {anim && current < 0 && <Ex3D id={ex.catalogId} size="mini" />}
        <div className="grow">
          <h3>
            {ex.name} {allDone && <IconCheck style={{ width: 16, color: 'var(--success)', verticalAlign: -2 }} />}
          </h3>
          <div className="small muted">
            {groupLabel(ex.group)}
            {ex.parCote && !ex.move ? ' · par côté' : ''}
            {ex.move?.mode === 'ar' ? ` · A/R de ${ex.move.legM ?? 20} m` : ex.move ? ' · en mètres' : ''}
            {ex.usesLoad === false ? ' · poids du corps' : ex.workLoad ? ` · travail ${ex.workLoad} kg` : ''}
          </div>
          {ex.chaosFrom && <ChaosLine ex={ex} />}
        </div>
        {!focus && <button className={`btn sm${editing ? ' primary' : ' ghost'}`} onClick={() => setEditing(!editing)}>{editing ? 'OK' : 'Modifier'}</button>}
      </div>
      {anim && current >= 0 && <Ex3D id={ex.catalogId} size="live" views />}
      {ex.note && <div className="small faint" style={{ marginBottom: 6 }}>{ex.note}</div>}
      {ex.sets.map((set, i) => {
        const timed = set.durationSec != null
        const inSeconds = timed && set.durationSec! < 180
        const rest = set.restSec ?? ex.restSec
        return (
          <div key={i} className={`set-row${set.done ? ' done' : ''}${i === current ? ' current' : ''}`}>
            <div style={{ minWidth: 0 }}>
              <div className="lbl ellipsis">{labels[i]}</div>
              <div className="hint ellipsis">
                {set.pct != null && ex.usesLoad !== false ? `${set.pct} % · ` : ''}
                {set.toFailure ? 'jusqu’à l’échec · ' : ''}
                {set.unit === 'A/R' ? `= ${formatDistance(setDistanceM(set, ex.move) ?? 0)} · ` : ''}
                {set.chronoSec ? `en ${formatChrono(set.chronoSec)} · ` : ''}
                {rest ? `repos ${formatDuration(rest)}` : ''}
              </div>
              {(() => {
                const prev = last && matchingSet(last.sets, ex.sets, i)
                return prev ? <div className="hint" style={{ whiteSpace: 'normal', color: 'var(--khaki)' }}>Avant : {shortSet(prev)}</div> : null
              })()}
            </div>
            {focus && !set.toFailure ? (
              <span className="row fixed-val" style={{ gap: 2 }}>
                <b>{timed ? (inSeconds ? set.durationSec : set.durationSec! / 60) : (set.reps ?? '—')}</b>
                <span className="unit">{timed ? (inSeconds ? 's' : 'min') : set.unit ?? (ex.parCote ? '/côté' : 'rép.')}</span>
              </span>
            ) : timed ? (
              <span className="row" style={{ gap: 2 }}>
                <NumInput
                  value={inSeconds ? set.durationSec : set.durationSec! / 60}
                  width={56}
                  label={`Durée en ${inSeconds ? 'secondes' : 'minutes'}, ${labels[i]}`}
                  onChange={(v) => onPatch(i, { durationSec: Math.round((v ?? 0) * (inSeconds ? 1 : 60)) })}
                />
                <span className="unit">{inSeconds ? 's' : 'min'}</span>
              </span>
            ) : (
              <span className="row" style={{ gap: 2 }}>
                <NumInput value={set.reps} width={48} label={`Répétitions, ${labels[i]}`} placeholder={set.toFailure ? 'max' : '—'} onChange={(v) => onPatch(i, { reps: v })} />
                <span className="unit">{set.unit ?? (ex.parCote ? '/côté' : 'rép.')}</span>
              </span>
            )}
            {(timed || isCardio(ex)) && ex.usesLoad === false ? (
              <span />
            ) : (
              <span className="row" style={{ gap: 2 }}>
                <NumInput value={set.weight} width={58} label={`Charge en kilos, ${labels[i]}`} placeholder={ex.usesLoad === false ? 'PDC' : '—'} onChange={(v) => onPatch(i, { weight: v })} />
                <span className="unit">kg</span>
              </span>
            )}
            {editing ? (
              <button className="icon-btn" style={{ width: 48, height: 48 }} aria-label="Retirer la série" onClick={() => onRemoveSet(i)}>
                <IconX />
              </button>
            ) : (
              <button className={`check${set.done ? ' on' : ''}`} aria-label={set.done ? 'Annuler la série' : 'Valider la série'} onClick={() => onCheck(i)}>
                <IconCheck />
              </button>
            )}
          </div>
        )
      })}
      <div className="row" style={{ marginTop: 6 }}>
        {!focus && <button className="btn sm ghost" onClick={onAddSet}>
          <IconPlus style={{ width: 16 }} /> Série
        </button>}
        <span className="grow" />
        {!started && !editing && (
          <>
            {!focus && <button className="btn sm ghost" onClick={onLater} aria-label="Faire cet exercice plus tard">Plus tard</button>}
            <button className="btn sm ghost" onClick={onReplace} aria-label="Remplacer cet exercice">Remplacer</button>
          </>
        )}
        {editing && (
          <button className="btn sm danger" onClick={onRemove}>
            <IconTrash style={{ width: 16 }} /> Retirer
          </button>
        )}
      </div>
    </div>
  )
}

/**
 * Mode focus : une carte réduite par exercice. La série à faire (répétitions figées, charge réglable),
 * les séries faites en une ligne, et un seul bouton pour valider.
 */
function FocusCard({ anim, cardRef, ex, last, current, onReplace, onCheck, onPatch, onTimer, onChrono }: {
  anim: boolean
  cardRef: (el: HTMLDivElement | null) => void
  ex: SessionExercise
  last?: SessionExercise
  current: boolean
  onReplace: () => void
  onCheck: (i: number) => void
  onPatch: (i: number, p: { reps?: number; weight?: number; parts?: PartSet[] }) => void
  /** Exercice en durée : le minuteur enchaîne ses séries et les valide tout seul. */
  onTimer: () => void
  /** Exercice en déplacement chronométré : le chrono de la série. */
  onChrono: (i: number) => void
}) {
  const [open, setOpen] = useState(false)
  const labels = setLabels(ex.sets)
  const i = ex.sets.findIndex((x) => !x.done)
  const doneIdx = ex.sets.map((x, k) => (x.done ? k : -1)).filter((k) => k >= 0)
  const lastDone = doneIdx[doneIdx.length - 1]
  const allDone = i < 0 && ex.sets.length > 0
  const total = ex.sets.length
  const unitOf = (u?: string, parCote?: boolean) => u ?? (parCote ? '/côté' : 'rép.')
  if (allDone && !open) {
    return (
      <div ref={cardRef} className="card tight clickable row" style={{ opacity: 0.75 }} onClick={() => setOpen(true)}>
        <IconCheck style={{ width: 18, color: 'var(--success)', flex: 'none' }} />
        <span className="grow ellipsis" style={{ fontWeight: 600 }}>{ex.name}</span>
        <span className="small muted">{total} {ex.parts ? 'tour' : 'série'}{total > 1 ? 's' : ''}</span>
        <IconChevron style={{ width: 18, color: 'var(--faint)' }} />
      </div>
    )
  }
  const set = i >= 0 ? ex.sets[i] : undefined
  const prev = set && last ? matchingSet(last.sets, ex.sets, i) : undefined
  const loads = ex.usesLoad !== false && !isCardio(ex)
  // Séries en durée qui restent : un seul bouton lance le minuteur, qui valide chaque série à la fin.
  const timed = !ex.parts && set?.durationSec != null ? ex.sets.filter((x) => !x.done && x.durationSec != null) : []
  const timedSec = timed.reduce((a, x, k) => a + x.durationSec! + (k < timed.length - 1 ? x.restSec ?? ex.restSec : 0), 0)
  const sameDur = timed.every((x) => x.durationSec === timed[0]?.durationSec)
  const chrono = !ex.parts && !!ex.move?.chrono && !!set
  return (
    <div ref={cardRef} className={`card focus-card${current ? ' accent' : ''}`} style={{ scrollMarginTop: 120 }}>
      <div className="row" style={{ gap: 10 }}>
        {anim && !current && <Ex3D id={ex.catalogId} size="mini" />}
        <div className="grow" style={{ minWidth: 0 }}>
          <h3 style={{ margin: 0 }}>{ex.parts && <span className="ss-tag">Superset</span>}{ex.name}</h3>
          <div className="small muted">{ex.parts ? `${ex.parts.length} exercices enchaînés` : groupLabel(ex.group)}</div>
          {ex.chaosFrom && <ChaosLine ex={ex} />}
        </div>
        <span className="focus-count">{doneIdx.length}/{total}</span>
      </div>
      {anim && current && !ex.parts && <Ex3D id={ex.catalogId} size="live" views />}
      <div className="focus-dots" aria-hidden>
        {ex.sets.map((x, k) => <span key={k} className={x.done ? 'on' : k === i ? 'cur' : ''} />)}
      </div>
      {set && (
        <div className="focus-next">
          <div className="row between" style={{ gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div className="eyebrow">{ex.parts ? `Tour ${i + 1}/${total}` : labels[i]}</div>
              {!ex.parts && (
                <div className="focus-target">
                  {set.durationSec != null ? (
                    <b>{formatDuration(set.durationSec)}</b>
                  ) : set.toFailure ? (
                    <span className="row" style={{ gap: 4 }}>
                      <NumInput value={set.reps} width={52} label={`Répétitions, ${labels[i]}`} placeholder="max" onChange={(v) => onPatch(i, { reps: v })} />
                      <span className="unit">{unitOf(set.unit, ex.parCote)} · échec</span>
                    </span>
                  ) : (
                    <><b>{set.reps ?? '—'}</b> <span className="unit">{unitOf(set.unit, ex.parCote)}</span></>
                  )}
                </div>
              )}
              {timed.length > 1 && <div className="hint">{timed.length} séries enchaînées · repos {formatDuration(set!.restSec ?? ex.restSec)}</div>}
              {prev && <div className="hint" style={{ color: 'var(--khaki)' }}>Avant : {shortSet(prev)}</div>}
            </div>
            {!ex.parts && loads && set.durationSec == null && (
              <span className="row" style={{ gap: 4 }}>
                <NumInput value={set.weight} width={72} label={`Charge en kilos, ${labels[i]}`} placeholder="—" onChange={(v) => onPatch(i, { weight: v })} />
                <span className="unit">kg</span>
              </span>
            )}
          </div>
          {ex.parts && (ex.parts ?? []).map((p, k) => {
            const v = set.parts?.[k] ?? {}
            return (
              <div key={k} className="ss-line">
                <span className="ss-dot" />
                <span className="grow ellipsis small">{p.name}</span>
                <span className="fixed-val"><b>{v.durationSec ?? v.reps ?? '—'}</b> <span className="unit">{v.durationSec != null ? 's' : p.parCote ? '/côté' : 'rép.'}</span></span>
                {p.usesLoad !== false && v.durationSec == null && (
                  <><NumInput value={v.weight} width={56} label={`Charge en kilos, ${p.name ?? ''}`} placeholder="—" onChange={(n) => onPatch(i, { parts: (set.parts ?? []).map((x, j) => (j === k ? { ...x, weight: n } : x)) })} /><span className="unit">kg</span></>
                )}
              </div>
            )
          })}
        </div>
      )}
      {set && (timed.length ? (
        <button className={`btn block big${current ? ' primary' : ''}`} style={{ marginTop: 10 }} onClick={onTimer}>
          <IconPlay /> <span className="ellipsis">Minuteur · {timed.length > 1 && sameDur ? `${timed.length} × ${formatDuration(timed[0].durationSec!)}` : formatDuration(timedSec)}</span>
        </button>
      ) : chrono ? (
        <button className={`btn block big${current ? ' primary' : ''}`} style={{ marginTop: 10 }} onClick={() => onChrono(i)}>
          <IconPlay /> <span className="ellipsis">Chrono · {labels[i]} ({i + 1}/{total})</span>
        </button>
      ) : (
        <button className={`btn block big${current ? ' primary' : ''}`} style={{ marginTop: 10 }} onClick={() => onCheck(i)}>
          <IconCheck /> <span className="ellipsis">Valider · {ex.parts ? `tour ${i + 1}/${total}` : `${labels[i]} (${i + 1}/${total})`}</span>
        </button>
      ))}
      {(lastDone != null || !doneIdx.length) && (
        <div className="row" style={{ marginTop: 6 }}>
          {lastDone != null && <button className="btn sm ghost" onClick={() => onCheck(lastDone)}>Annuler la dernière</button>}
          <span className="grow" />
          {!doneIdx.length && <button className="btn sm ghost" onClick={onReplace} aria-label="Remplacer cet exercice">Remplacer</button>}
        </div>
      )}
    </div>
  )
}

/** Superset : un tour = A, B, C enchaînés, un seul bouton pour valider le tour. */
function SupersetCard({
  focus,
  cardRef,
  ex,
  current,
  editing,
  setEditing,
  onCheck,
  onPatch,
  onAddSet,
  onRemoveSet,
  onRemove,
  allDone,
}: {
  focus: boolean
  cardRef: (el: HTMLDivElement | null) => void
  ex: SessionExercise
  current: number
  editing: boolean
  setEditing: (v: boolean) => void
  onCheck: (i: number) => void
  onPatch: (i: number, p: { parts?: PartSet[] }) => void
  onAddSet: () => void
  onRemoveSet: (i: number) => void
  onRemove: () => void
  allDone: boolean
}) {
  const parts = ex.parts ?? []
  const setPart = (i: number, k: number, p: PartSet) => onPatch(i, { parts: (ex.sets[i].parts ?? []).map((x, j) => (j === k ? { ...x, ...p } : x)) })
  return (
    <div ref={cardRef} className={`card${current >= 0 ? ' accent' : ''}`} style={{ opacity: allDone ? 0.75 : 1, scrollMarginTop: 120 }}>
      <div className="row" style={{ marginBottom: 6 }}>
        <div className="grow">
          <h3><span className="ss-tag">Superset</span>{ex.name} {allDone && <IconCheck style={{ width: 16, color: 'var(--success)', verticalAlign: -2 }} />}</h3>
          <div className="small muted">{parts.length} exercices enchaînés sans pause</div>
        </div>
        {!focus && <button className={`btn sm${editing ? ' primary' : ' ghost'}`} onClick={() => setEditing(!editing)}>{editing ? 'OK' : 'Modifier'}</button>}
      </div>
      {ex.sets.map((set, i) => (
        <div key={i} className={`ss-round${set.done ? ' done' : ''}${i === current ? ' current' : ''}`}>
          <div className="ss-round-head">
            <div className="lbl">Tour {i + 1}/{ex.sets.length}</div>
            <div className="hint">{set.restSec ?? ex.restSec ? `puis repos ${formatDuration(set.restSec ?? ex.restSec)}` : 'sans repos'}</div>
          </div>
          <div className="ss-round-body">
            {parts.map((p, k) => {
              const v = set.parts?.[k] ?? {}
              return (
                <div key={k} className="ss-line">
                  <span className="ss-dot" />
                  <span className="grow ellipsis small">{p.name}</span>
                  {focus ? (
                    <span className="fixed-val"><b>{v.durationSec ?? v.reps ?? '—'}</b> <span className="unit">{v.durationSec != null ? 's' : p.parCote ? '/côté' : 'rép.'}</span></span>
                  ) : v.durationSec != null ? (
                    <><NumInput value={v.durationSec} width={48} label={`Durée en secondes, ${p.name ?? ''}`} onChange={(n) => setPart(i, k, { durationSec: n ?? 0 })} /><span className="unit">s</span></>
                  ) : (
                    <><NumInput value={v.reps} width={44} label={`Répétitions, ${p.name ?? ''}`} onChange={(n) => setPart(i, k, { reps: n })} /><span className="unit">{p.parCote ? '/côté' : 'rép.'}</span></>
                  )}
                  {p.usesLoad !== false && v.durationSec == null && (
                    <><NumInput value={v.weight} width={52} label={`Charge en kilos, ${p.name ?? ''}`} placeholder="—" onChange={(n) => setPart(i, k, { weight: n })} /><span className="unit">kg</span></>
                  )}
                </div>
              )
            })}
          </div>
          {editing ? (
            <button className="icon-btn" style={{ width: 48, height: 48 }} aria-label="Retirer le tour" onClick={() => onRemoveSet(i)}><IconX /></button>
          ) : (
            <button className={`check${set.done ? ' on' : ''}`} aria-label={set.done ? 'Annuler le tour' : 'Valider le tour'} onClick={() => onCheck(i)}><IconCheck /></button>
          )}
        </div>
      ))}
      <div className="row" style={{ marginTop: 6 }}>
        {!focus && <button className="btn sm ghost" onClick={onAddSet}><IconPlus style={{ width: 16 }} /> Tour</button>}
        <span className="grow" />
        {editing && <button className="btn sm danger" onClick={onRemove}><IconTrash style={{ width: 16 }} /> Retirer</button>}
      </div>
    </div>
  )
}

/** Chaos de Kranos : l'exercice qu'il remplace, et « 1re fois » quand la charge est à choisir. */
function ChaosLine({ ex }: { ex: SessionExercise }) {
  return <div className="small" style={{ color: 'var(--khaki)' }}>À la place de {ex.chaosFrom}{ex.chaosNew ? ' · 1re fois, charge à choisir' : ''}</div>
}

/** Début de séance : mode libre (tout modifiable) ou focus (on suit le programme). Rouvrable en cours de route. */
function ModeSheet({ current, chaosOk, onPick, onClose }: { current?: SessionMode; chaosOk: boolean; onPick: (m: SessionMode, chaos?: boolean) => void; onClose: () => void }) {
  const [chaos, setChaos] = useState(false)
  const opt = (m: SessionMode, icon: React.ReactNode, title: string, lines: string[]) => (
    <button className={`mode-opt${current === m && !chaos ? ' on' : ''}`} onClick={() => onPick(m, chaos)}>
      <span className="mode-ico">{icon}</span>
      <span className="grow" style={{ minWidth: 0 }}>
        <b>{title}</b>
        {lines.map((l) => <span key={l} className="small muted">{l}</span>)}
      </span>
      {current === m && <IconCheck style={{ width: 18, color: 'var(--success)', flex: 'none' }} />}
    </button>
  )
  return (
    <Sheet open onClose={onClose} title={current ? 'Changer de mode' : 'Comment tu t’entraînes ?'}>
      <div className="stack">
        {opt('focus', <IconTarget />, 'Mode focus', ['Tu suis le programme, rien ne te distrait.', 'Tu règles les charges, tu valides les séries, tu peux remplacer un exercice par un similaire.'])}
        {opt('libre', <IconUnlock />, 'Mode libre', ['Tout reste modifiable en cours de route :', 'séries, répétitions, ordre, ajout ou retrait d’exercices.'])}
        {chaosOk && (
          <div className={`mode-opt chaos-opt${chaos ? ' on' : ''}`} onClick={() => setChaos(!chaos)}>
            <span className="mode-ico"><Kranos mood={chaos ? 'motive' : 'clin'} size={34} /></span>
            <span className="grow" style={{ minWidth: 0 }}>
              <b>Chaos de Kranos</b>
              <span className="small muted">Même séance, mêmes muscles, même effort, mais d’autres exercices.</span>
              <span className="small muted">Les gros exercices de base ne bougent pas. Pour cette séance seulement.</span>
            </span>
            <span onClick={(e) => e.stopPropagation()}><Toggle on={chaos} onChange={setChaos} label="Chaos de Kranos" /></span>
          </div>
        )}
        {chaosOk && chaos && <p className="small" style={{ margin: 0, color: 'var(--khaki)' }}>Choisis maintenant le mode focus ou libre : Kranos secoue la séance juste après.</p>}
        <p className="small faint" style={{ margin: 0 }}>Tu peux changer de mode à tout moment en touchant l’étiquette du mode, en haut de la séance. Réglage par défaut dans Paramètres &gt; Séances.</p>
      </div>
    </Sheet>
  )
}

function FinisherSheet({ finishers, lastByType, anim, onClose, onDone }: { finishers: Finisher[]; lastByType: Partial<Record<FinisherType, string>>; anim: boolean; onClose: () => void; onDone: (f?: Finisher) => void }) {
  const [drawn, setDrawn] = useState<Finisher>()
  const [running, setRunning] = useState(false)
  if (drawn && running) return <FinisherRun finisher={drawn} anim={anim} onStop={() => setRunning(false)} onDone={() => onDone(drawn)} />
  return (
    <Sheet open onClose={onClose} title={drawn ? drawn.name : 'Un finisher pour finir ?'}>
      {!drawn ? (
        <div className="stack">
          <p className="muted small" style={{ margin: 0 }}>Un seul tour, à fond. Choisis le type, je tire un finisher au hasard (jamais le même que la dernière fois).</p>
          <div className="list">
            {FINISHER_TYPES.filter((t) => drawFinisher(t.type, undefined, finishers)).map((t) => (
              <button key={t.type} className="list-item clickable" style={{ cursor: 'pointer' }} onClick={() => setDrawn(drawFinisher(t.type, lastByType[t.type], finishers))}>
                <IconFlame style={{ width: 22, color: 'var(--khaki)' }} />
                <span className="grow" style={{ textAlign: 'left', fontWeight: 600 }}>{t.label}</span>
              </button>
            ))}
          </div>
          <button className="btn block" onClick={() => onDone()}>Pas de finisher, terminer</button>
        </div>
      ) : (
        <div className="stack">
          <div className="card accent">
            <div className="eyebrow">Un seul tour · à fond · {drawn.items.length} exercices</div>
            <ol className="finisher-list">
              {drawn.items.map((it, i) => <li key={i}>{formatItem(it)}</li>)}
            </ol>
          </div>
          <button className="btn primary block big" onClick={() => setRunning(true)}>
            <IconPlay /> Lancer le finisher
          </button>
          <button className="btn block" onClick={() => onDone(drawn)}>
            <IconCheck /> Déjà fait, terminer
          </button>
          <div className="row">
            <button className="btn grow" onClick={() => setDrawn(undefined)}>Changer de type</button>
            <button className="btn grow" onClick={() => onDone()}>Terminer sans</button>
          </div>
        </div>
      )}
    </Sheet>
  )
}


