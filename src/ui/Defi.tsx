import { useEffect, useMemo, useState } from 'react'
import { getData, useData } from '../data/store'
import type { AppData, DefiDay, DefiItem, DefiLevel } from '../data/types'
import { DEFI_LABEL, DEFI_LEVELS, DEFI_XP, achievedLevel, amountLabel, defiFor, defiStats, targetAt, weekView, type DefiStats } from '../logic/defi'
import { dropDefi, markDefiItem, saveSettings, startDefi } from '../logic/actions'
import { gainsOfDefi, tierLabel } from '../logic/achievements'
import { buzzRestOver, tap } from '../logic/native'
import { dateKey, formatClock, WEEKDAYS_SHORT } from '../logic/util'
import { Sheet } from './kit'
import { Ex3D } from './Ex3D'
import { hasAnim } from './engine3d'
import { Kranos } from './Kranos'
import { LevelBadge, Medal } from './Medal'
import { IconCheck, IconFlame, IconMinus, IconPlay, IconPlus } from './icons'
import { useNow } from './useNow'

const IconShield = ({ style }: { style?: React.CSSProperties }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden>
    <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z" />
  </svg>
)

const fmt = (n: number) => Math.round(n).toLocaleString('fr-FR')

/** Durée estimée : 3 s par répétition (×2 par côté), les temps tenus, 20 s entre deux exercices. */
function estimateMin(items: DefiItem[], level: DefiLevel, saved: boolean): number {
  let sec = 0
  for (const it of items) {
    const n = saved ? it.target : targetAt(it, level)
    sec += (it.sec ? n : n * 3) * (it.side ? 2 : 1) + 20
  }
  return Math.max(1, Math.round(sec / 60))
}

/** Petite ligne « série en cours · bouclier ». */
function StreakLine({ stats }: { stats: DefiStats }) {
  if (!stats.streak) return <div className="small muted defi-streak">Lance ta série de victoires dès aujourd’hui.</div>
  return (
    <div className="row small defi-streak">
      <IconFlame style={{ width: 16, color: 'var(--khaki)' }} />
      <b style={{ color: 'var(--khaki)' }}>{stats.streak} jour{stats.streak > 1 ? 's' : ''}</b>
      <span className="muted">de série{stats.shieldReady ? ' · bouclier prêt' : ' · bouclier utilisé cette semaine'}</span>
      <IconShield style={{ width: 15, color: stats.shieldReady ? 'var(--khaki)' : 'var(--faint)' }} />
    </div>
  )
}

export function DefiWeek({ stats, today }: { stats: DefiStats; today: string }) {
  const days = weekView(stats, today)
  return (
    <div className="defi-week" role="list" aria-label="Défis de la semaine">
      {days.map((d, i) => (
        <div key={d.key} className={d.state} role="listitem" aria-label={`${WEEKDAYS_SHORT[i]} : ${d.state === 'won' ? 'réussi' : d.state === 'shield' ? 'bouclier' : d.state === 'today' ? 'aujourd’hui' : d.state === 'missed' ? 'manqué' : 'à venir'}`}>
          <span>{WEEKDAYS_SHORT[i]}</span>
          <i>{d.state === 'won' ? <IconCheck /> : d.state === 'shield' ? <IconShield /> : d.state === 'today' ? <IconFlame /> : null}</i>
        </div>
      ))}
    </div>
  )
}

/** Carte « Défi du jour » de l'accueil. */
export function DefiCard() {
  const data = useData()
  const today = dateKey()
  const saved = data.defis?.[today]
  const [level, setLevel] = useState<DefiLevel>(data.settings.defiLevel ?? 'normale')
  const [open, setOpen] = useState(false)
  const day = useMemo(() => defiFor(data, today, level), [data, today, level])
  const stats = useMemo(() => defiStats(data, today), [data, today])
  if (!day.items.length) return null
  const lv = saved?.level ?? level
  const done = saved?.items.filter((it) => it.done != null).length ?? 0
  const won = saved ? achievedLevel(saved) : undefined

  const start = () => {
    tap()
    if (!saved) startDefi(day, today)
    setOpen(true)
  }

  return (
    <div className={`card${saved?.doneAt ? '' : ' accent'} defi-card`}>
      <div className="row between">
        <h3 className="row" style={{ gap: 6 }}><IconFlame style={{ width: 18, color: 'var(--khaki)' }} />Défi du jour</h3>
        <span className={`badge ${won ? 'green' : 'gold'}`}>{won ? `+${DEFI_XP[won]} XP gagnés` : `+${DEFI_XP[lv]} XP`}</span>
      </div>
      <div className="small muted" style={{ marginTop: 2 }}>
        {saved?.doneAt
          ? won ? `Défi relevé en ${DEFI_LABEL[won]}` : 'Défi terminé, en dessous de la difficulté Simple'
          : saved ? `${DEFI_LABEL[lv]} · ${done}/${saved.items.length} exercices faits · jusqu’à minuit` : `Bonus facultatif · environ ${estimateMin(day.items, lv, false)} min · sans matériel`}
      </div>
      {!saved && (
        <div className="seg" style={{ marginTop: 10 }} role="radiogroup" aria-label="Difficulté du défi">
          {DEFI_LEVELS.map((l) => (
            <button key={l} role="radio" aria-checked={l === level} className={l === level ? 'on' : ''} onClick={() => setLevel(l)}>{DEFI_LABEL[l]}</button>
          ))}
        </div>
      )}
      <ul className="defi-list">
        {day.items.map((it, i) => (
          <li key={i} className={it.done != null ? 'done' : ''}>
            <b>{it.done != null ? <IconCheck style={{ width: 16, color: 'var(--success)' }} /> : amountLabel({ sec: it.sec }, saved ? it.target : targetAt(it, lv))}</b>
            <span className="grow">{it.name}{it.side ? ' (par côté)' : ''}</span>
            {it.done != null && <span className="small faint">{amountLabel({ sec: it.sec }, it.done)}</span>}
          </li>
        ))}
      </ul>
      {saved?.doneAt ? <div style={{ marginTop: 12 }}><DefiWeek stats={stats} today={today} /></div> : <StreakLine stats={stats} />}
      {!saved?.doneAt && (
        <button className="btn primary block big" style={{ marginTop: 12 }} onClick={start}>
          <IconPlay style={{ width: 16 }} /> {saved ? 'Reprendre le défi' : 'Relever le défi'}
        </button>
      )}
      {saved && !saved.doneAt && done === 0 && (
        <button className="btn ghost sm block" style={{ marginTop: 6 }} onClick={() => dropDefi(today)}>Changer de difficulté</button>
      )}
      {open && saved && <DefiRun day={data.defis![today]} dayKey={today} onClose={() => setOpen(false)} />}
    </div>
  )
}

/** Défi en cours : un exercice à la fois ; « Plus tard » passe au suivant, on peut revenir dans la journée. */
function DefiRun({ day, dayKey, onClose }: { day: DefiDay; dayKey: string; onClose: () => void }) {
  const data = useData()
  const pending = day.items.map((it, i) => (it.done == null ? i : -1)).filter((i) => i >= 0)
  const [cur, setCur] = useState(pending[0] ?? 0)
  const [holdEnd, setHoldEnd] = useState<number>()
  const [less, setLess] = useState<number>()
  const now = useNow(250)
  const it = day.items[cur]
  const anim = data.settings.anim3d !== false
  const showTip = data.settings.guide !== false && !(data.settings.guideSeen ?? []).includes('defi')
  const left = holdEnd != null ? Math.max(0, Math.ceil((holdEnd - now) / 1000)) : undefined

  const goNext = (from: number, justDone?: number) => {
    setHoldEnd(undefined)
    setLess(undefined)
    const rest = day.items.map((x, i) => (x.done == null && i !== justDone ? i : -1)).filter((i) => i >= 0)
    if (!rest.length) return
    setCur(rest.find((i) => i > from) ?? rest[0])
  }
  const mark = (n: number) => {
    tap()
    markDefiItem(dayKey, cur, n)
    goNext(cur, cur)
  }

  useEffect(() => {
    if (holdEnd == null || now < holdEnd || !it) return
    buzzRestOver()
    mark(it.target)
  }, [now, holdEnd]) // eslint-disable-line react-hooks/exhaustive-deps

  if (day.doneAt) return <DefiDone dayKey={dayKey} onClose={onClose} />
  if (!it || it.done != null) return null
  const next = pending.filter((i) => i !== cur)
  const nextIt = next.length ? day.items[next.find((i) => i > cur) ?? next[0]] : undefined

  return (
    <Sheet open onClose={onClose} title={`Défi du jour · ${DEFI_LABEL[day.level]}`}>
      <div className="stack fin-run">
        <div className="defi-steps">{day.items.map((x, i) => <i key={i} className={x.done != null ? 'done' : i === cur ? 'cur' : ''} />)}</div>
        {showTip && (
          <div className="amrap-tip">
            <Kranos mood="motive" size={70} className="float" />
            <div className="guide-bubble">
              <div>Ton défi du jour ! Il est en bonus, il ne remplace pas ta séance. Tu peux t’arrêter et revenir plus tard, jusqu’à minuit.</div>
              <div className="guide-actions"><span className="grow" /><button className="btn primary sm" onClick={() => saveSettings({ guideSeen: [...(getData().settings.guideSeen ?? []), 'defi'] })}>Compris</button></div>
            </div>
          </div>
        )}
        {anim && hasAnim(it.catalogId) && <Ex3D key={it.catalogId} id={it.catalogId} size="live" />}
        <div className="card accent fin-now">
          <div className="fin-value">{it.sec ? formatClock(left ?? it.target) : it.target}</div>
          <div className="fin-name">{it.name}</div>
          <div className="small muted" style={{ marginTop: 4 }}>{it.sec ? 'secondes' : 'répétitions'}{it.side ? ' par côté' : ''}{it.sec ? '' : ' · en plusieurs fois si besoin'}</div>
        </div>
        {less != null ? (
          <div className="card stack">
            <div style={{ fontWeight: 600 }}>Combien en as-tu fait ?</div>
            <div className="row" style={{ justifyContent: 'center', gap: 12 }}>
              <button className="icon-btn" aria-label="Moins" onClick={() => setLess(Math.max(0, less - (it.sec ? 5 : 1)))}><IconMinus /></button>
              <b style={{ fontSize: 28, minWidth: 70, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{amountLabel({ sec: it.sec }, less)}</b>
              <button className="icon-btn" aria-label="Plus" onClick={() => setLess(Math.min(it.target, less + (it.sec ? 5 : 1)))}><IconPlus /></button>
            </div>
            <div className="row">
              <button className="btn grow" onClick={() => setLess(undefined)}>Annuler</button>
              <button className="btn primary grow" onClick={() => mark(less)}><IconCheck /> Valider</button>
            </div>
          </div>
        ) : it.sec && holdEnd == null ? (
          <button className="btn primary block big" onClick={() => { tap(); setHoldEnd(Date.now() + it.target * 1000) }}>
            <IconPlay /> Démarrer le chrono
          </button>
        ) : (
          <button className="btn primary block big" onClick={() => mark(it.target)}>
            <IconCheck /> Fait
          </button>
        )}
        {nextIt && less == null && <div className="small muted" style={{ textAlign: 'center' }}>Ensuite : {amountLabel(nextIt, nextIt.target)} · {nextIt.name.toLowerCase()}</div>}
        {less == null && (
          <div className="row">
            <button className="btn grow" onClick={() => (next.length ? goNext(cur) : onClose())}>Plus tard</button>
            <button className="btn grow" onClick={() => { setHoldEnd(undefined); setLess(Math.max(0, it.target - (it.sec ? 5 : 1))) }}>J’en ai fait moins</button>
          </div>
        )}
      </div>
    </Sheet>
  )
}

/** Défi fini : XP, série de la semaine et médailles gagnées. */
function DefiDone({ dayKey, onClose }: { dayKey: string; onClose: () => void }) {
  const data = useData()
  const day = data.defis?.[dayKey]
  const g = useMemo(() => gainsOfDefi(data, dayKey), [data, dayKey])
  const stats = useMemo(() => defiStats(data, dayKey), [data, dayKey])
  if (!day) return null
  const won = achievedLevel(day)
  const min = day.doneAt && day.startedAt ? Math.max(1, Math.round((day.doneAt - day.startedAt) / 60000)) : undefined
  return (
    <Sheet open onClose={onClose} title={won ? 'Défi relevé !' : 'Défi terminé'}>
      <div className="stack">
        <div className="defi-result">
          <div className="small muted">{won ? `Réussi en ${DEFI_LABEL[won]}${won !== day.level ? ` (visé : ${DEFI_LABEL[day.level]})` : ''}` : 'Pas tout à fait la difficulté Simple : retente demain !'}</div>
          <div className="defi-score">+{fmt(g.xp)} XP</div>
          <div className="row" style={{ justifyContent: 'center', gap: 6, marginTop: 4 }}>
            {stats.streak > 0 && <span className="badge gold"><IconFlame style={{ width: 12, marginRight: 4 }} />{stats.streak} jour{stats.streak > 1 ? 's' : ''} de série</span>}
            {min && min < 600 && <span className="badge green">{min} min</span>}
          </div>
        </div>
        <DefiWeek stats={stats} today={dayKey} />
        {[...stats.shielded].some((k) => weekView(stats, dayKey).some((d) => d.key === k)) && <div className="small muted" style={{ textAlign: 'center', marginTop: -4 }}>Un jour de repos couvert par ton bouclier cette semaine</div>}
        {g.after.level > g.before.level && (
          <div className="list-item"><LevelBadge level={g.after.level} size={44} /><div className="grow"><div style={{ fontWeight: 600 }}>Niveau {g.after.level} atteint</div><div className="small muted">{g.after.title}</div></div></div>
        )}
        {g.gains.length > 0 && (
          <div className="list">
            {g.gains.map((x) => (
              <div key={`${x.achievement.def.id}:${x.tier}`} className="list-item">
                <Medal metal={x.metal} icon={x.achievement.def.icon} size={44} label={x.achievement.def.name} secretId={x.achievement.def.family === 'secrets' ? x.achievement.def.id : undefined} />
                <div className="grow"><div style={{ fontWeight: 600 }}>{x.achievement.def.name}</div><div className="small muted">{x.achievement.def.family === 'secrets' ? 'Succès secret' : tierLabel(x.achievement.def, x.achievement.def.tiers[x.tier])}</div></div>
              </div>
            ))}
          </div>
        )}
        <button className="btn primary block big" onClick={onClose}><IconCheck /> Terminer</button>
      </div>
    </Sheet>
  )
}

/** Défi du jour affiché ? (réglage, et le catalogue a de quoi le tirer.) */
export const showDefi = (d: AppData) => d.settings.defi !== false

/** PCTRA : défi du jour en lecture seule (il se fait sur le téléphone). */
export function DefiPcCard() {
  const data = useData()
  const today = dateKey()
  const saved = data.defis?.[today]
  const stats = useMemo(() => defiStats(data, today), [data, today])
  const day = useMemo(() => defiFor(data, today), [data, today])
  if (!showDefi(data) || !day.items.length) return null
  const won = saved ? achievedLevel(saved) : undefined
  return (
    <div className="card">
      <div className="row between">
        <h3 className="row" style={{ gap: 6 }}><IconFlame style={{ width: 18, color: 'var(--khaki)' }} />Défi du jour</h3>
        <span className={`badge ${won ? 'green' : 'gold'}`}>{won ? `Relevé · ${DEFI_LABEL[won]}` : saved ? 'Commencé' : 'À faire sur le téléphone'}</span>
      </div>
      <ul className="defi-list">
        {day.items.map((it, i) => (
          <li key={i} className={it.done != null ? 'done' : ''}>
            <b>{it.done != null ? <IconCheck style={{ width: 16, color: 'var(--success)' }} /> : amountLabel({ sec: it.sec }, it.target)}</b>
            <span className="grow">{it.name}{it.side ? ' (par côté)' : ''}</span>
          </li>
        ))}
      </ul>
      <div style={{ marginTop: 12 }}><DefiWeek stats={stats} today={today} /></div>
      <StreakLine stats={stats} />
    </div>
  )
}
