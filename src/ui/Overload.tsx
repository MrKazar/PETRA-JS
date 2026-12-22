import { useState } from 'react'
import { applyOverload, setLoadStep, setTimeStep } from '../logic/actions'
import type { OverloadSuggestion } from '../logic/progress'
import { NumInput, toast } from './kit'
import { IconUp } from './icons'

const kg = (v: number) => `${String(v).replace('.', ',')} kg`

/** Écarts les plus courants entre deux plaques d'une machine ou d'une poulie. */
const STEPS = [1, 2.5, 5, 10]

/** Proposition de surcharge progressive, avec bouton pour l'appliquer au programme. */
const sec = (raw: number) => {
  const v = Math.round(raw)
  return (v >= 60 && v % 60 === 0 ? `${v / 60} min` : v > 60 ? `${Math.floor(v / 60)} min ${v % 60} s` : `${v} s`)
}

/** Pas proposés pour la progression en temps. */
const TIME_STEPS = [5, 10, 15, 30]

/** Progression en temps : « Passer à 50 s » (+5 s par défaut), pas modifiable et retenu pour cet exercice. */
function TimeCard({ programId, s, showName }: { programId: string; s: OverloadSuggestion; showName: boolean }) {
  const [editing, setEditing] = useState(false)
  const [other, setOther] = useState<number>()
  const step = s.to - s.from
  const pick = (raw: number) => {
    const x = Math.max(1, Math.round(raw))
    setTimeStep(programId, s.exerciseId, x)
    setEditing(false)
    toast(`${s.name} : pas de ${sec(x)} retenu`)
  }
  return (
    <div className="overload" style={{ flexWrap: 'wrap' }}>
      <IconUp style={{ width: 20, color: 'var(--success)', flex: 'none' }} />
      <div className="grow small" style={{ flex: '1 1 180px' }}>
        <div style={{ fontWeight: 600 }}>{showName ? `${s.name} : passer` : 'Passer'} à {sec(s.to)} par série</div>
        <div className="muted">
          Séries tenues jusqu’au bout à {sec(s.from)} sur les {s.streak} dernières séances. Pas : +{sec(step)}{' '}
          <button style={{ background: 'none', border: 0, padding: 0, color: 'inherit', font: 'inherit', textDecoration: 'underline', cursor: 'pointer' }} onClick={(ev) => { ev.stopPropagation(); setEditing((v) => !v) }}>changer</button>
        </div>
        {editing && (
          <div className="chips" style={{ marginTop: 6 }} onClick={(ev) => ev.stopPropagation()}>
            {TIME_STEPS.map((x) => (
              <button key={x} className={`chip${x === step ? ' on' : ''}`} onClick={() => pick(x)}>+{sec(x)}</button>
            ))}
            <span className="row" style={{ gap: 4 }}>
              <NumInput value={other} width={56} placeholder="s" onChange={setOther} />
              <button className="btn sm" disabled={!other || other <= 0} onClick={() => other && pick(other)}>OK</button>
            </span>
          </div>
        )}
      </div>
      <button
        className="btn sm primary"
        onClick={(ev) => {
          ev.stopPropagation()
          applyOverload(programId, s)
          toast(`${s.name} : ${sec(s.to)} par série`)
        }}
      >
        Appliquer
      </button>
    </div>
  )
}

export function OverloadCard({ programId, s, showName = false }: { programId: string; s: OverloadSuggestion; showName?: boolean }) {
  const [other, setOther] = useState<number>()
  if (s.kind === 'temps') return <TimeCard programId={programId} s={s} showName={showName} />
  if (s.needsStep) {
    const pick = (step: number) => {
      setLoadStep(programId, s.exerciseId, step)
      toast(`${s.name} : écart de ${kg(step)} retenu`)
    }
    return (
      <div className="overload" style={{ flexWrap: 'wrap' }}>
        <IconUp style={{ width: 20, color: 'var(--success)', flex: 'none' }} />
        <div className="grow small" style={{ flex: '1 1 200px' }}>
          <div style={{ fontWeight: 600 }}>{showName ? `${s.name} : tu peux` : 'Tu peux'} monter au-dessus de {kg(s.from)}</div>
          <div className="muted">Quel écart entre deux plaques sur cet appareil ? Je le retiens pour les prochaines fois.</div>
          <div className="chips" style={{ marginTop: 6 }} onClick={(ev) => ev.stopPropagation()}>
            {STEPS.map((x) => (
              <button key={x} className="chip" onClick={() => pick(x)}>{kg(x)}</button>
            ))}
            <span className="row" style={{ gap: 4 }}>
              <NumInput value={other} width={56} placeholder="autre" onChange={setOther} />
              <button className="btn sm" disabled={!other || other <= 0} onClick={() => other && pick(other)}>OK</button>
            </span>
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="overload">
      <IconUp style={{ width: 20, color: 'var(--success)', flex: 'none' }} />
      <div className="grow small">
        <div style={{ fontWeight: 600 }}>{showName ? `${s.name} : passer` : 'Passer'} à {kg(s.to)}</div>
        <div className="muted">Séries de travail réussies à {kg(s.from)} sur les {s.streak} dernières séances.</div>
      </div>
      <button
        className="btn sm primary"
        onClick={(ev) => {
          ev.stopPropagation()
          applyOverload(programId, s)
          toast(`${s.name} : charge de travail à ${kg(s.to)}`)
        }}
      >
        Appliquer
      </button>
    </div>
  )
}
