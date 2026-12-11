import { SessionBody } from '../ui/SessionBody'
import { useState } from 'react'
import { useData } from '../data/store'
import { useNav } from '../nav'
import { PHASE_LABEL } from '../data/types'
import { finisherTypeLabel } from '../data/finishers'
import { deleteSession, deleteSoloFinisher } from '../logic/actions'
import type { Session, SoloFinisher } from '../data/types'
import { describeSet, statsOf } from '../logic/session'
import { formatDuration } from '../logic/util'
import { overloadSuggestions } from '../logic/progress'
import { OverloadCard } from '../ui/Overload'
import { AmrapResultCard } from '../ui/Amrap'
import { Empty, Sheet, TopBar, confirmAction, pressable } from '../ui/kit'
import { IconChevron, IconFlame, IconHistory, IconTrash, IconTrophy } from '../ui/icons'
import { formatDistance, newMoveRecords, sessionDistance } from '../logic/move'
import { SessionGains, achievementsOn } from './Achievements'

const fmtDate = (t: number) => new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const fmtTime = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

type Entry = { s: Session; f?: undefined } | { f: SoloFinisher & { key: string }; s?: undefined }

export function HistoryScreen() {
  const data = useData()
  const nav = useNav()
  const [solo, setSolo] = useState<SoloFinisher & { key: string }>()

  // Séances et finishers faits seuls, du plus récent au plus ancien.
  const entries: Entry[] = [
    ...data.sessions.map((s): Entry => ({ s })),
    ...Object.entries(data.soloFinishers ?? {}).map(([key, f]): Entry => ({ f: { ...f, key } })),
  ].sort((a, b) => (b.s?.startedAt ?? b.f!.startedAt) - (a.s?.startedAt ?? a.f!.startedAt))
  const byMonth = new Map<string, Entry[]>()
  for (const e of entries) {
    const k = new Date(e.s?.startedAt ?? e.f!.startedAt).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
    byMonth.set(k, [...(byMonth.get(k) ?? []), e])
  }

  return (
    <div className="screen">
      <div className="screen-inner">
        <TopBar title="Historique" onBack={nav.pop} />
        {!entries.length && <Empty icon={<IconHistory />}>Tes séances terminées apparaîtront ici.</Empty>}
        {[...byMonth].map(([month, list]) => (
          <div key={month} className="stack">
            <div className="section-title" style={{ textTransform: 'uppercase' }}>{month} · {list.length}</div>
            <div className="list">
              {list.map((e) => {
                if (e.f) {
                  const f = e.f
                  return (
                    <div key={f.key} className="list-item clickable" {...pressable(() => setSolo(f))}>
                      <IconFlame style={{ width: 18, color: 'var(--khaki)' }} />
                      <div className="grow">
                        <div style={{ fontWeight: 600 }}>{f.name}</div>
                        <div className="small muted cap">
                          {new Date(f.startedAt).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })} · Finisher seul · {formatDuration(Math.max(1, Math.round((f.endedAt - f.startedAt) / 1000)))}
                        </div>
                      </div>
                      <IconChevron style={{ width: 18, color: 'var(--faint)' }} />
                    </div>
                  )
                }
                const s = e.s
                const st = statsOf(s)
                return (
                  <div key={s.id} className="list-item clickable" {...pressable(() => nav.push({ name: 'session', id: s.id }))}>
                    <div className="grow">
                      <div style={{ fontWeight: 600 }}>{s.programName}</div>
                      <div className="small muted cap">
                        {new Date(s.startedAt).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })} · {formatDuration(st.durationSec)} · {st.setsDone} séries
                        {st.volumeKg ? ` · ${Math.round(st.volumeKg)} kg` : ''}
                        {sessionDistance(s).total ? ` · ${formatDistance(sessionDistance(s).total)}` : ''}
                      </div>
                    </div>
                    {s.finisher && <IconFlame style={{ width: 18, color: 'var(--khaki)' }} />}
                    <IconChevron style={{ width: 18, color: 'var(--faint)' }} />
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <Sheet open={!!solo} onClose={() => setSolo(undefined)} title={solo?.name}>
        {solo && (
          <div className="stack">
            <div className="small muted cap">{fmtDate(solo.startedAt)} · {fmtTime(solo.startedAt)} · {formatDuration(Math.max(1, Math.round((solo.endedAt - solo.startedAt) / 1000)))}</div>
            <div className="card accent">
              <div className="eyebrow">Finisher seul · {finisherTypeLabel(solo.type)}</div>
              <ol className="finisher-list">
                {solo.items.map((it, i) => <li key={i}>{it}</li>)}
              </ol>
            </div>
            <button
              className="btn danger block"
              onClick={() => {
                if (!confirmAction(`Supprimer ce finisher de l’historique ?`)) return
                deleteSoloFinisher(solo.key)
                setSolo(undefined)
              }}
            >
              <IconTrash /> Supprimer
            </button>
          </div>
        )}
      </Sheet>
    </div>
  )
}

export function SessionDetailScreen({ id }: { id: string }) {
  const data = useData()
  const nav = useNav()
  const s = data.sessions.find((x) => x.id === id)
  if (!s) {
    return (
      <div className="screen">
        <div className="screen-inner">
          <TopBar title="Séance" onBack={nav.pop} />
          <Empty>Séance introuvable.</Empty>
        </div>
      </div>
    )
  }
  const st = statsOf(s)
  const program = data.programs.find((p) => p.id === s.programId)
  const latest = program && !data.sessions.some((x) => x.programId === program.id && x.startedAt > s.startedAt)
  const suggestions = program ? overloadSuggestions(program.id, data.sessions, program.exercises) : []
  const remove = () => {
    if (!confirmAction('Supprimer cette séance de l’historique ?')) return
    deleteSession(s.id)
    nav.pop()
  }

  return (
    <div className="screen">
      <div className="screen-inner">
        <TopBar title={s.programName} onBack={nav.pop} />
        <div className="muted small cap" style={{ marginTop: -6 }}>
          {fmtDate(s.startedAt)} · {fmtTime(s.startedAt)}
        </div>
        <div className="stat-grid">
          <div className="stat"><div className="v">{formatDuration(st.durationSec).split(/(\d+)/).map((p, i) => (/\d/.test(p) ? p : <span key={i} className="u">{p}</span>))}</div><div className="l">Durée</div></div>
          <div className="stat"><div className="v">{st.setsDone}</div><div className="l">Séries</div></div>
          <div className="stat"><div className="v">{st.exercisesDone}</div><div className="l">Exercices</div></div>
          <div className="stat"><div className="v">{Math.round(st.volumeKg)}</div><div className="l">Volume (kg)</div></div>
        </div>

        {(() => {
          const d = sessionDistance(s)
          const recs = newMoveRecords(s, data.sessions)
          return (
            <>
              {d.total > 0 && (
                <div className="card tight row">
                  <div className="grow">
                    <div className="eyebrow">Distance parcourue</div>
                    <div style={{ fontWeight: 700, fontSize: 20 }}>{formatDistance(d.total)}</div>
                  </div>
                  {d.loaded > 0 && <div className="small muted" style={{ textAlign: 'right' }}>dont {formatDistance(d.loaded)}<br />en charge</div>}
                </div>
              )}
              {recs.length > 0 && (
                <div className="card tight row">
                  <IconTrophy style={{ width: 22, color: 'var(--khaki)', flex: 'none' }} />
                  <div className="grow">
                    <div style={{ fontWeight: 600 }}>{recs.length > 1 ? `${recs.length} records` : 'Nouveau record'} en déplacement</div>
                    {recs.map((r) => <div key={r} className="small muted">{r}</div>)}
                  </div>
                </div>
              )}
            </>
          )
        })()}

        {achievementsOn(data) && data.sessions.every((x) => x.startedAt <= s.startedAt) && <SessionGains sessionId={s.id} />}

        <SessionBody session={s} />

        {s.finisher && (
          <div className="card accent">
            <div className="row">
              <IconFlame style={{ width: 22, color: 'var(--khaki)' }} />
              <div className="grow">
                <div className="eyebrow">Finisher · {finisherTypeLabel(s.finisher.type)}</div>
                <h3>{s.finisher.name}</h3>
              </div>
            </div>
            <ol className="finisher-list">
              {s.finisher.items.map((it, i) => <li key={i}>{it}</li>)}
            </ol>
          </div>
        )}

        {program && latest && suggestions.length > 0 && (
          <div className="card stack" style={{ gap: 8 }}>
            <div className="eyebrow">Surcharge progressive</div>
            {suggestions.map((x) => <OverloadCard key={x.exerciseId} programId={program.id} s={x} showName />)}
          </div>
        )}
        {program && (
          <button className="btn block" onClick={() => nav.push({ name: 'progress', id: program.id })}>
            <IconHistory /> Progression de « {program.name} »
          </button>
        )}

        {s.exercises.map((e) => e.amrap ? (
          <AmrapResultCard key={e.id} ex={e} session={s} sessions={data.sessions} />
        ) : (
          <div key={e.id} className="card tight">
            <div style={{ fontWeight: 700, marginBottom: e.parts ? 0 : 6 }}>{e.parts ? `Superset · ${e.name}` : e.name}</div>
            {e.parts && <div className="small muted" style={{ marginBottom: 6 }}>{e.parts.map((p) => p.name).join(" · ")}</div>}
            {e.sets.map((set, i) => (
              <div key={i} className="row small" style={{ padding: '4px 0', borderTop: i ? '1px solid var(--line)' : undefined }}>
                <span className="faint" style={{ width: 20, fontWeight: 700 }}>{i + 1}</span>
                <span className="muted grow">{e.parts ? 'Tour' : PHASE_LABEL[set.phase]}</span>
                <span style={{ fontWeight: 600 }}>{describeSet(set, e.parCote, e.move)}</span>
              </div>
            ))}
          </div>
        ))}

        {s.notes && (
          <div className="card tight">
            <div className="eyebrow" style={{ marginBottom: 4 }}>Notes</div>
            <div style={{ whiteSpace: 'pre-wrap' }}>{s.notes}</div>
          </div>
        )}

        <div className="row">
          <button className="btn grow" onClick={() => nav.reset({ name: 'today' })}>Aujourd’hui</button>
          <button className="btn danger" onClick={remove} aria-label="Supprimer">
            <IconTrash />
          </button>
        </div>
      </div>
    </div>
  )
}
