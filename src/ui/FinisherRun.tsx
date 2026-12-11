import { useEffect, useState } from 'react'
import { finisherAnimId, formatItem, type Finisher } from '../data/finishers'
import { buzzRestOver, tap } from '../logic/native'
import { formatClock } from '../logic/util'
import { Ex3D } from './Ex3D'
import { hasAnim } from './engine3d'
import { Sheet } from './kit'
import { IconCheck, IconPlay, IconSkip } from './icons'
import { useNow } from './useNow'

/** Finisher en micro-séance : un exercice à la fois, à la chaîne ; un temps tenu a son compte à rebours. */
const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase())

export function FinisherRun({ finisher, anim, onStop, onDone, doneLabel = 'Fini, terminer la séance', stopLabel = 'Revoir la liste' }: { finisher: Finisher; anim: boolean; onStop: () => void; onDone: () => void; doneLabel?: string; stopLabel?: string }) {
  const [i, setI] = useState(0)
  const [startedAt] = useState(() => Date.now())
  const [holdEnd, setHoldEnd] = useState<number>()
  // Dernier exercice en temps : le chrono s'arrête à zéro, on termine soi-même.
  const [held, setHeld] = useState(false)
  const now = useNow(250)
  const it = finisher.items[i]
  const last = i === finisher.items.length - 1
  const left = holdEnd != null ? Math.max(0, Math.ceil((holdEnd - now) / 1000)) : undefined
  const next = () => {
    tap()
    setHoldEnd(undefined)
    if (last) onDone()
    else setI(i + 1)
  }
  // Fin du temps tenu : vibration, puis exercice suivant.
  useEffect(() => {
    if (holdEnd == null || now < holdEnd) return
    buzzRestOver()
    if (last) { setHoldEnd(undefined); setHeld(true) } else next()
  }, [now, holdEnd]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Sheet open onClose={onStop} title={finisher.name}>
      <div className="stack fin-run">
        <div className="row small muted between">
          <span>Exercice {i + 1}/{finisher.items.length}</span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatClock((now - startedAt) / 1000)}</span>
        </div>
        <div className="progress"><div style={{ width: `${(i / finisher.items.length) * 100}%` }} /></div>
        {anim && hasAnim(finisherAnimId(it)) && <Ex3D key={i} id={finisherAnimId(it)} size="live" />}
        <div className="card accent fin-now">
          <div className="fin-value">{it.kind === 'reps' ? it.value ?? 0 : it.kind === 'temps' ? formatClock(held ? 0 : left ?? it.value ?? 0) : 'Max'}</div>
          <div className="fin-name">{cap(it.kind === 'echec' ? `${it.name} jusqu’à l’échec` : it.name)}</div>
        </div>
        {it.kind === 'temps' && holdEnd == null && !held ? (
          <button className="btn primary block big" onClick={() => { tap(); setHoldEnd(Date.now() + (it.value ?? 0) * 1000) }}>
            <IconPlay /> Démarrer le chrono
          </button>
        ) : (
          <button className="btn primary block big" onClick={next}>
            <IconCheck /> {last ? doneLabel : 'Fait, suivant'}
          </button>
        )}
        {!last && <div className="small muted" style={{ textAlign: 'center' }}>Ensuite : {formatItem(finisher.items[i + 1])}</div>}
        <div className="row">
          {i > 0 && <button className="btn grow" onClick={() => { setHoldEnd(undefined); setHeld(false); setI(i - 1) }}>Précédent</button>}
          {it.kind === 'temps' && holdEnd != null && <button className="btn grow" onClick={next}><IconSkip /> Passer</button>}
          <button className="btn grow" onClick={onStop}>{stopLabel}</button>
        </div>
      </div>
    </Sheet>
  )
}
