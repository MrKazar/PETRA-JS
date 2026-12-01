import { useState } from 'react'
import type { Session, SessionExercise, SessionSet } from '../data/types'
import { bestChrono, formatChrono, formatDistance, setDistanceM } from '../logic/move'
import { tap } from '../logic/native'
import { useNow } from './useNow'
import { IconX } from './icons'

/**
 * Chrono plein écran d'une série en déplacement (1.4.5) : « Départ », puis un appui par aller-retour
 * (arrêt tout seul au dernier) ou « Arrivé » pour une distance. Le temps et les A/R faits sont enregistrés.
 */
export function ChronoView({ ex, set, label, sessions, onDone, onCancel }: {
  ex: SessionExercise
  set: SessionSet
  label: string
  sessions: Session[]
  onDone: (reps: number, sec: number) => void
  onCancel: () => void
}) {
  const [start, setStart] = useState<number>()
  const [laps, setLaps] = useState<number[]>([])
  const now = useNow(100, start != null)
  const ar = set.unit === 'A/R'
  const target = set.reps ?? 0
  const dist = setDistanceM(set, ex.move) ?? 0
  const record = bestChrono(sessions, ex, dist)
  const elapsed = start != null ? (now - start) / 1000 : 0

  const finish = (reps: number, at = Date.now()) => {
    if (start == null) return
    tap()
    onDone(reps, Math.round((at - start) / 100) / 10)
  }
  const lap = () => {
    if (start == null) return
    const t = (Date.now() - start) / 1000
    const next = [...laps, t]
    tap()
    if (next.length >= target) finish(next.length)
    else setLaps(next)
  }
  const lapTimes = laps.map((t, i) => t - (laps[i - 1] ?? 0))

  return (
    <div className="amrap-full chrono-full" role="dialog" aria-label={`Chrono · ${ex.name}`}>
      <div className="amrap-top">
        <span className="ellipsis">{ex.name}</span>
        <span className="grow" style={{ textAlign: 'right' }}>{label}</span>
        <button className="icon-btn" aria-label="Fermer le chrono" onClick={onCancel}><IconX /></button>
      </div>
      <div className="amrap-clock chrono-clock">{formatChrono(elapsed)}</div>
      <div className="amrap-round">
        {ar ? <><span>Aller-retour</span><b>{Math.min(laps.length + 1, target)}</b><span style={{ fontSize: 24 }}>/ {target}</span></> : <><span>Distance</span><b>{formatDistance(dist)}</b></>}
        <span className="amrap-pace">
          {ar ? `${target} A/R de ${ex.move?.legM ?? 20} m = ${formatDistance(dist)}` : ''}
          {record != null ? `${ar ? ' · ' : ''}record : ${formatChrono(record)}` : ar ? '' : 'Premier chrono sur cette distance'}
        </span>
      </div>
      {ar && (
        <div className="amrap-list">
          {Array.from({ length: target }, (_, i) => (
            <div key={i} className={i === laps.length && start != null ? 'chrono-cur' : i < laps.length ? 'chrono-done' : ''}>
              <span className="grow">A/R {i + 1}</span>
              <b>{i < laps.length ? formatChrono(lapTimes[i]) : i === laps.length && start != null ? 'en cours' : ''}</b>
            </div>
          ))}
        </div>
      )}
      {!ar && <div className="grow" />}
      {start == null ? (
        <button className="amrap-go" onClick={() => { tap(); setStart(Date.now()) }}>
          <span>Départ</span>
          <small>{set.weight ? `${String(set.weight).replace('.', ',')} kg · ` : ''}le chrono part à l’appui</small>
        </button>
      ) : ar ? (
        <button className="amrap-go" onClick={lap}>
          <span>+1 aller-retour</span>
          <small>{laps.length + 1 >= target ? 'le chrono s’arrête à cet appui' : `au ${target}ᵉ, le chrono s’arrête tout seul`}</small>
        </button>
      ) : (
        <button className="amrap-go" onClick={() => finish(target)}>
          <span>Arrivé</span>
          <small>{formatDistance(dist)} · arrête le chrono</small>
        </button>
      )}
      {start != null && (
        <div className="row" style={{ gap: 10 }}>
          {ar && <button className="btn big grow" disabled={!laps.length} onClick={() => finish(laps.length)}>Arrêter ici</button>}
          <button className="btn big grow" onClick={() => { setStart(undefined); setLaps([]) }}>Recommencer</button>
        </div>
      )}
    </div>
  )
}
