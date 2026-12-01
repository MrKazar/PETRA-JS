import { useState } from 'react'
import { useData } from '../data/store'
import { TimeLine } from '../ui/Charts'
import { useNav } from '../nav'
import { personalRecords } from '../logic/session'
import { Empty, TopBar } from '../ui/kit'
import { formatDuration } from '../logic/util'
import { IconTrophy } from '../ui/icons'
import { distanceHistory, formatChrono, formatDistance, moveRecords } from '../logic/move'

export function RecordsScreen() {
  const data = useData()
  const nav = useNav()
  const prs = personalRecords(data.sessions)
  const moves = moveRecords(data.sessions)
  const [open, setOpen] = useState<string>()
  const kg = (w: number) => `${String(w).replace('.', ',')} kg`
  return (
    <div className="screen">
      <div className="screen-inner">
        <TopBar title="Records personnels" onBack={nav.pop} right={data.settings.achievements !== false ? <button className="btn ghost sm" onClick={() => nav.push({ name: 'achievements' })}>Succès</button> : undefined} />
        {!prs.length && !moves.length && <Empty icon={<IconTrophy />}>Tes meilleures charges (et tes meilleures séries au poids du corps) apparaîtront ici dès que tu auras validé des séries.</Empty>}
        <div className="list">
          {prs.map((r) => (
            <div key={r.name} className="list-item">
              <IconTrophy style={{ width: 22, color: 'var(--khaki)', flex: 'none' }} />
              <div className="grow">
                <div style={{ fontWeight: 600 }}>{r.name}</div>
                <div className="small muted">
                  {new Date(r.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })} · {r.sessions} séance{r.sessions > 1 ? 's' : ''} {r.kind === 'charge' ? ` · 1RM estimé ${Math.round(r.best1RM)} kg` : ' · poids du corps'}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                {r.kind === 'charge' ? (
                  <>
                    <div style={{ fontWeight: 800, fontSize: 18 }}>{String(r.bestWeight).replace('.', ',')} kg</div>
                    <div className="small faint">× {r.repsAtBest}</div>
                  </>
                ) : r.kind === 'reps' ? (
                  <>
                    <div style={{ fontWeight: 800, fontSize: 18 }}>{r.bestReps}</div>
                    <div className="small faint">rép. d’affilée</div>
                  </>
                ) : (
                  <>
                    <div style={{ fontWeight: 800, fontSize: 18 }}>{formatDuration(r.bestSec ?? 0)}</div>
                    <div className="small faint">tenu</div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
        {moves.length > 0 && (
          <>
            <div className="section-title">En déplacement</div>
            <div className="list">
              {moves.map((r) => (
                <div key={r.key} className="list-item clickable" style={{ flexWrap: 'wrap' }} onClick={() => setOpen(open === r.key ? undefined : r.key)}>
                  <IconTrophy style={{ width: 22, color: 'var(--khaki)', flex: 'none' }} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{r.name}</div>
                    <div className="small muted">
                      {new Date(r.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })} · {r.sessions} séance{r.sessions > 1 ? 's' : ''}
                    </div>
                    {r.heaviest && <div className="small muted">Plus lourd : {kg(r.heaviest.weight)} sur {formatDistance(r.heaviest.dist)}</div>}
                    {r.fastest && <div className="small muted">Plus vite : {formatDistance(r.fastest.dist)} en {formatChrono(r.fastest.sec)}{r.fastest.weight ? ` à ${kg(r.fastest.weight)}` : ''}</div>}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 800, fontSize: 18 }}>{formatDistance(r.farthest.dist)}</div>
                    <div className="small faint">{r.farthest.weight ? `d’affilée à ${kg(r.farthest.weight)}` : 'd’affilée'}</div>
                  </div>
                  {open === r.key && (
                    <div style={{ flexBasis: '100%' }}>
                      <div className="small muted" style={{ margin: '6px 0 2px' }}>Distance par séance</div>
                      <TimeLine points={distanceHistory(data.sessions, r.key)} format={formatDistance} width={360} height={160} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
