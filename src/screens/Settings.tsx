import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { emptyData, getData, setData, update, useData } from '../data/store'
import { BACKUP_KEEP, parseBackup, restoreBackup, writeBackup } from '../logic/backup'
import { useNav } from '../nav'
import type { Settings } from '../data/types'
import { saveSettings } from '../logic/actions'
import { personalRecords } from '../logic/session'
import { UpdateBody } from '../ui/UpdateCard'
import { ScanSheet } from '../ui/Share'
import { activeTheme } from '../ui/theme'
import { progress } from '../logic/level'
import { DEFI_LABEL, DEFI_LEVELS } from '../logic/defi'
import { Header, LogoFull, TopBar, imgUrl, NumInput, SectionTitle, Sheet, Toggle, confirmAction, toast, pressable } from '../ui/kit'
import { IconBell, IconBook, IconQr, IconCheckList, IconChevron, IconClock, IconHistory, IconTrophy, IconUser, IconMonitor, IconDumbbell } from '../ui/icons'
import { syncNow, unpair } from '../logic/pcsync'
import { customDingSupported, setCustomDing, setDingVolume, testDing } from '../logic/native'
import { Kranos } from '../ui/Kranos'
import { replayTour } from '../ui/Guide'
import { EquipmentSection, equipmentSummary } from './Equipment'
import { encodePairing } from '../logic/sync'
import { desktop, isDesktop, lastPhoneSync, onPhoneSync, useUpdateState, useWindowState, type PairingState, type WindowMode } from '../logic/desktop'

const when = (t: number) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function SettingsScreen() {
  const data = useData()
  const nav = useNav()
  const [scanning, setScanning] = useState(false)
  const s = data.settings
  const totalSec = data.sessions.reduce((n, x) => n + ((x.endedAt ?? x.startedAt) - x.startedAt) / 1000, 0)
  const row = (label: string, sub: string, icon: React.ReactNode, onClick: () => void) => (
    <div className="list-item clickable" {...pressable(onClick)}>
      <div className="icon-box">{icon}</div>
      <div className="grow">
        <div style={{ fontWeight: 600 }}>{label}</div>
        <div className="small muted">{sub}</div>
      </div>
      <IconChevron style={{ width: 18, color: 'var(--faint)' }} />
    </div>
  )

  return (
    <div className="screen">
      <div className="screen-inner">
        <Header title="Paramètres" />
        {scanning && <ScanSheet onClose={() => setScanning(false)} />}
        <div className="card">
          <LogoFull />
          <div className="stat-grid" style={{ marginTop: 14 }}>
            <div className="stat"><div className="v">{data.sessions.length}</div><div className="l">Séances</div></div>
            <div className="stat"><div className="v">{Math.round(totalSec / 3600)} h</div><div className="l">Entraînement</div></div>
            <div className="stat"><div className="v">{personalRecords(data.sessions).length}</div><div className="l">Records</div></div>
          </div>
        </div>

        <button className="list-item clickable" style={{ width: '100%', textAlign: 'left' }} onClick={() => nav.push({ name: 'appearance' })}>
          <img src={imgUrl(activeTheme({ ...s, ...progress(data) }).emblem)} alt="" style={{ width: 40, height: 40, objectFit: 'contain' }} />
          <div className="grow">
            <div style={{ fontWeight: 600 }}>Apparence</div>
            <div className="small muted">Thème {activeTheme({ ...s, ...progress(data) }).label}</div>
          </div>
          <IconChevron style={{ width: 18, color: 'var(--faint)' }} />
        </button>

        <div className="list">
          {row('Utilisateur', s.name ? s.name : 'Prénom pour l’accueil', <IconUser />, () => nav.push({ name: 'settingsSection', section: 'user' }))}
          {row('Séances', `Repos ${s.defaultRestSec} s${s.vibrate ? ' · vibration' : ''}${s.keepAwake ? ' · écran allumé' : ''}`, <IconClock />, () => nav.push({ name: 'settingsSection', section: 'sessions' }))}
          {row('Mon matériel', equipmentSummary(s.equipment), <IconDumbbell />, () => nav.push({ name: 'settingsSection', section: 'equipment' }))}
          {row('Notifications', notifSummary(s), <IconBell />, () => nav.push({ name: 'settingsSection', section: 'notifications' }))}
          {isDesktop && row('Fenêtre', 'Plein écran, taille, zoom, démarrage avec Windows', <IconMonitor />, () => nav.push({ name: 'settingsSection', section: 'window' }))}
          {row(isDesktop ? 'Téléphone' : 'Appli PC', pcSummary(s), <IconMonitor />, () => nav.push({ name: 'settingsSection', section: 'pc' }))}
          {row('Scanner un QR code', 'Importer une séance, une semaine ou un finisher', <IconQr />, () => setScanning(true))}
          {row('Données', s.lastBackupAt ? `Dernière sauvegarde : ${when(s.lastBackupAt)}` : 'Sauvegarde et restauration', <IconBook />, () => nav.push({ name: 'settingsSection', section: 'data' }))}
        </div>

        <div className="list">
          <div className="list-item clickable" {...pressable(() => nav.push({ name: 'history' }))}>
            <div className="icon-box"><IconHistory /></div>
            <span className="grow" style={{ fontWeight: 600 }}>Historique des séances</span>
            <IconChevron style={{ width: 18, color: 'var(--faint)' }} />
          </div>
          <div className="list-item clickable" {...pressable(() => nav.push({ name: 'records' }))}>
            <div className="icon-box"><IconTrophy /></div>
            <span className="grow" style={{ fontWeight: 600 }}>Records personnels</span>
            <IconChevron style={{ width: 18, color: 'var(--faint)' }} />
          </div>
          <div className="list-item clickable" {...pressable(() => nav.push({ name: 'routines' }))}>
            <div className="icon-box"><IconCheckList /></div>
            <span className="grow" style={{ fontWeight: 600 }}>Routines et tâches</span>
            <IconChevron style={{ width: 18, color: 'var(--faint)' }} />
          </div>
        </div>

        <SectionTitle>Kranos, ton guide</SectionTitle>
        <div className="card stack">
          <div className="row">
            <Kranos mood={s.guide === false ? 'fatigue' : 'salut'} size={52} />
            <div className="grow">
              <div style={{ fontWeight: 600 }}>Explications de Kranos</div>
              <div className="small muted">Une bulle la première fois que tu ouvres un écran, et son casque en haut pour réexpliquer.</div>
            </div>
            <Toggle on={s.guide !== false} onChange={(v) => saveSettings({ guide: v })} />
          </div>
          <button className="btn block" onClick={() => { replayTour(); nav.reset({ name: 'today' }) }}>Revoir la visite guidée</button>
        </div>

        <SectionTitle>Application</SectionTitle>
        <div className="card">
          {isDesktop ? <DesktopVersion /> : <UpdateBody />}
        </div>
        <div className="center faint small">Plus fort aujourd’hui, plus utile demain.</div>
      </div>

    </div>
  )
}

export type SettingsSection = 'user' | 'sessions' | 'equipment' | 'notifications' | 'data' | 'pc' | 'window'

const TITLES: Record<SettingsSection, string> = { user: 'Utilisateur', sessions: 'Séances', equipment: 'Mon matériel', notifications: 'Notifications', data: 'Données', pc: isDesktop ? 'Téléphone' : 'Appli PC', window: 'Fenêtre' }

/** Sous-pages de Paramètres. */
export function SettingsSectionScreen({ section }: { section: SettingsSection }) {
  const data = useData()
  const nav = useNav()
  const s = data.settings
  return (
    <div className="screen">
      <div className="screen-inner">
        <TopBar title={TITLES[section]} onBack={nav.pop} />
        {section === 'user' && (
        <div className="card stack">
          <label className="field">
            <span>Prénom</span>
            <input className="input" value={s.name} placeholder="Pour l’accueil" onChange={(e) => saveSettings({ name: e.target.value })} />
          </label>
        </div>
        )}
        {section === 'sessions' && (
        <div className="card stack">
          <div className="row">
            <div className="grow">
              <div style={{ fontWeight: 600 }}>Repos par défaut</div>
              <div className="small muted">Minimum entre deux exercices et pour les exercices perso.</div>
            </div>
            <NumInput value={s.defaultRestSec} onChange={(v) => saveSettings({ defaultRestSec: Math.max(0, Math.round(v ?? 0)) })} />
            <span className="small faint">s</span>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <div style={{ fontWeight: 600 }}>Construction des exercices</div>
            <div className="seg">
              <button className={(s.exerciseMode ?? 'guidee') === 'guidee' ? 'on' : ''} onClick={() => saveSettings({ exerciseMode: 'guidee' })}>Guidée</button>
              <button className={s.exerciseMode === 'libre' ? 'on' : ''} onClick={() => saveSettings({ exerciseMode: 'libre' })}>Libre</button>
            </div>
            <div className="small muted">
              {s.exerciseMode === 'libre'
                ? 'Les nouveaux exercices arrivent en séries simples (répétitions × charge) : tu ajoutes toi-même chauffe et séries. Tes programmes actuels ne changent pas.'
                : 'Les nouveaux exercices arrivent avec chauffe, 2 séries de travail et hypertrophie, charges calculées depuis la charge de travail. Tes programmes actuels ne changent pas.'}
            </div>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <div style={{ fontWeight: 600 }}>Mode de séance</div>
            <div className="seg">
              <button className={(s.sessionMode ?? 'demander') === 'demander' ? 'on' : ''} onClick={() => saveSettings({ sessionMode: 'demander' })}>Demander</button>
              <button className={s.sessionMode === 'focus' ? 'on' : ''} onClick={() => saveSettings({ sessionMode: 'focus' })}>Focus</button>
              <button className={s.sessionMode === 'libre' ? 'on' : ''} onClick={() => saveSettings({ sessionMode: 'libre' })}>Libre</button>
            </div>
            <div className="small muted">
              {s.sessionMode === 'focus'
                ? 'Chaque séance démarre en mode focus : tu règles les charges, tu valides les séries et tu peux remplacer un exercice par un similaire.'
                : s.sessionMode === 'libre'
                  ? 'Chaque séance démarre en mode libre : tout reste modifiable en cours de route.'
                  : 'Le choix entre mode focus et mode libre t’est proposé au début de chaque séance.'}
            </div>
          </div>
          <div className="row">
            <div className="grow">
              <div style={{ fontWeight: 600 }}>Vibrer à la fin du repos</div>
            </div>
            <Toggle on={s.vibrate} onChange={(v) => saveSettings({ vibrate: v })} label="Vibration" />
          </div>
          <div className="row">
            <div className="grow">
              <div style={{ fontWeight: 600 }}>Bips du minuteur d’intervalles</div>
              <div className="small muted">Décompte 3-2-1 et bip à chaque changement</div>
            </div>
            <Toggle on={s.timerSound} onChange={(v) => saveSettings({ timerSound: v })} label="Bips" />
          </div>
          <div className="row">
            <div className="grow">
              <div style={{ fontWeight: 600 }}>Écran allumé pendant la séance</div>
            </div>
            <Toggle on={s.keepAwake} onChange={(v) => saveSettings({ keepAwake: v })} label="Écran allumé" />
          </div>
          <div className="row">
            <div className="grow">
              <div style={{ fontWeight: 600 }}>Animations 3D en séance</div>
              <div className="small muted">Le geste de l’exercice en cours au-dessus des séries, et le suivant pendant le repos</div>
            </div>
            <Toggle on={s.anim3d !== false} onChange={(v) => saveSettings({ anim3d: v })} label="Animations 3D" />
          </div>
          <div className="row">
            <div className="grow">
              <div style={{ fontWeight: 600 }}>Succès et XP</div>
              <div className="small muted">Médailles, niveau et XP sur l’accueil et en fin de séance</div>
            </div>
            <Toggle on={s.achievements !== false} onChange={(v) => saveSettings({ achievements: v })} label="Succès" />
          </div>
        </div>
        )}
        {section === 'sessions' && (
          <>
            <SectionTitle>Défi du jour</SectionTitle>
            <div className="card stack">
              <div className="row">
                <div className="grow">
                  <div style={{ fontWeight: 600 }}>Défi du jour</div>
                  <div className="small muted">Carte sur l’accueil : 4 exercices au poids du corps en bonus, pour de l’XP en plus</div>
                </div>
                <Toggle on={s.defi !== false} onChange={(v) => saveSettings({ defi: v })} label="Défi du jour" />
              </div>
              {s.defi !== false && (
                <>
                  <div className="field">
                    <span>Difficulté proposée</span>
                    <div className="seg">
                      {DEFI_LEVELS.map((l) => (
                        <button key={l} className={(s.defiLevel ?? 'normale') === l ? 'on' : ''} onClick={() => saveSettings({ defiLevel: l })}>{DEFI_LABEL[l]}</button>
                      ))}
                    </div>
                    <div className="small faint">Changeable chaque jour sur la carte tant que le défi n’est pas commencé. Simple ×0,6, Difficile ×1,5 répétitions.</div>
                  </div>
                  <div className="row">
                    <div className="grow">
                      <div style={{ fontWeight: 600 }}>Éviter les muscles de la séance</div>
                      <div className="small muted">Pas de jambes après une séance jambes, pas de haut du corps après une séance haut du corps</div>
                    </div>
                    <Toggle on={s.defiAvoid !== false} onChange={(v) => saveSettings({ defiAvoid: v })} label="Éviter les muscles de la séance" />
                  </div>
                  <div className="small muted">
                    <b>Le bouclier :</b> un jour sans défi par semaine (lundi → dimanche) ne casse pas ta série de victoires. Se reposer fait partie de l’entraînement.
                  </div>
                </>
              )}
            </div>
          </>
        )}
        {section === 'equipment' && <EquipmentSection />}
        {section === 'notifications' && <NotificationsSection />}
        {section === 'data' && <DataSection />}
        {section === 'pc' && (isDesktop ? <PhoneLinkSection /> : <PcLinkSection />)}
        {section === 'window' && <WindowSection />}
      </div>
    </div>
  )
}

function pcSummary(s: Settings): string {
  if (isDesktop) {
    const at = lastPhoneSync()
    return at ? `Dernière synchro : ${when(at)}` : 'Associer PETRA sur le téléphone'
  }
  if (!s.pc) return 'Synchroniser avec PCTRA sur ton PC'
  return s.pc.lastAt ? `${s.pc.name} · ${when(s.pc.lastAt)}` : s.pc.name
}

const MODE_LABELS: { mode: WindowMode; label: string; sub: string }[] = [
  { mode: 'fenetre', label: 'Fenêtré', sub: 'Taille au choix' },
  { mode: 'maximise', label: 'Agrandi', sub: 'Tout l’écran, barre des tâches visible' },
  { mode: 'plein-ecran', label: 'Plein écran', sub: 'Sans barre de titre ni barre des tâches' },
]

/** PCTRA : réglages de la fenêtre, propres à ce PC. */
function WindowSection() {
  const [w, set] = useWindowState()
  if (!w) return null
  const sizeOn = (x: { width: number; height: number }) => w.mode === 'fenetre' && w.width === x.width && w.height === x.height
  return (
    <>
      <SectionTitle>Affichage</SectionTitle>
      <div className="card stack">
        <div className="choice-grid">
          {MODE_LABELS.map((m) => (
            <button key={m.mode} className={`choice${w.mode === m.mode ? ' on' : ''}`} onClick={() => set({ mode: m.mode })}>
              <div style={{ fontWeight: 600 }}>{m.label}</div>
              <div className="small muted">{m.sub}</div>
            </button>
          ))}
        </div>
        <div className="small faint">Raccourci : F11 pour passer en plein écran et en sortir.</div>
      </div>
      <SectionTitle>Taille de la fenêtre</SectionTitle>
      <div className="card stack">
        <div className="row wrap">
          {w.sizes.map((x) => (
            <button key={`${x.width}x${x.height}`} className={`btn sm${sizeOn(x) ? ' primary' : ''}`} onClick={() => set({ width: x.width, height: x.height })}>{x.width} × {x.height}</button>
          ))}
        </div>
        <div className="row">
          <span className="grow small muted">Taille perso</span>
          <NumInput value={w.width} width={90} onChange={(v) => v && v >= 900 && set({ width: v, height: w.height })} />
          <span className="small faint">×</span>
          <NumInput value={w.height} width={90} onChange={(v) => v && v >= 600 && set({ width: w.width, height: v })} />
        </div>
        <div className="small faint">Ton écran : {w.screen.width} × {w.screen.height}. En mode fenêtré, PCTRA rouvre là où tu l’as laissé.</div>
      </div>
      <SectionTitle>Taille du texte</SectionTitle>
      <div className="card stack">
        <div className="row">
          <button className="btn sm" disabled={w.zoom <= 0.8} onClick={() => set({ zoom: w.zoom - 0.1 })}>A−</button>
          <div className="grow center" style={{ fontWeight: 600 }}>{Math.round(w.zoom * 100)} %</div>
          <button className="btn sm" disabled={w.zoom >= 1.5} onClick={() => set({ zoom: w.zoom + 0.1 })}>A+</button>
          <button className="btn ghost sm" disabled={w.zoom === 1} onClick={() => set({ zoom: 1 })}>100 %</button>
        </div>
        <div className="small faint">Raccourcis : Ctrl + et Ctrl − pour zoomer, Ctrl 0 pour revenir à 100 %.</div>
      </div>
      <SectionTitle>Comportement</SectionTitle>
      <div className="card stack">
        <NotifRow title="Toujours au premier plan" sub="PCTRA reste visible par-dessus les autres fenêtres" on={w.onTop} onChange={(v) => set({ onTop: v })} />
        {w.canAutoStart && (
          <>
            <NotifRow title="Lancer avec Windows" sub="PCTRA s’ouvre au démarrage du PC : la synchro avec le téléphone est toujours prête" on={w.autoStart} onChange={(v) => set({ autoStart: v })} />
            {w.autoStart && <NotifRow title="Démarrer réduit" sub="Au démarrage de Windows, PCTRA s’ouvre dans la barre des tâches" on={w.startMinimized} onChange={(v) => set({ startMinimized: v })} />}
          </>
        )}
      </div>
    </>
  )
}

function DesktopVersion() {
  const u = useUpdateState()
  const status =
    u.kind === 'checking' ? 'Recherche d’une mise à jour…'
    : u.kind === 'none' ? 'Tu as la dernière version.'
    : u.kind === 'downloading' ? `Téléchargement de la ${u.version ?? 'nouvelle version'}… ${u.percent} %`
    : u.kind === 'ready' ? `La ${u.version} est prête : elle s’installe à la fermeture de PCTRA.`
    : u.kind === 'error' ? u.message
    : 'Mises à jour automatiques depuis GitHub'
  return (
    <div className="row">
      <div className="grow">
        <div style={{ fontWeight: 600 }}>PCTRA {desktop?.version}</div>
        <div className="small muted">{status}</div>
      </div>
      {u.kind === 'ready' ? (
        <button className="btn sm primary" onClick={() => desktop?.installUpdate()}>Redémarrer</button>
      ) : (
        <button className="btn sm" disabled={u.kind === 'checking' || u.kind === 'downloading'} onClick={() => desktop?.checkUpdate()}>Vérifier</button>
      )}
    </div>
  )
}

/** Téléphone : association avec PCTRA (QR code) et synchro. */
function PcLinkSection() {
  const pc = useData().settings.pc
  const [scanning, setScanning] = useState(false)
  const [busy, setBusy] = useState(false)
  const sync = async () => {
    setBusy(true)
    const r = await syncNow()
    setBusy(false)
    toast(r.ok ? 'Synchronisé avec le PC' : r.error)
  }
  return (
    <>
      {scanning && <ScanSheet onClose={() => setScanning(false)} />}
      <div className="card stack">
        <div className="small muted">
          PCTRA est l’appli PETRA pour Windows. Le téléphone et le PC échangent leurs données directement par le Wi-Fi de la maison, sans cloud ni compte.
        </div>
        {pc ? (
          <>
            <div>
              <div style={{ fontWeight: 600 }}>Associé à {pc.name}</div>
              <div className="small" style={{ color: pc.lastError ? 'var(--fr-red)' : 'var(--khaki)' }}>
                {pc.lastError ?? (pc.lastAt ? `Dernière synchro : ${when(pc.lastAt)}` : 'Pas encore synchronisé')}
              </div>
            </div>
            <button className="btn primary block" disabled={busy} onClick={sync}>{busy ? 'Synchronisation…' : 'Synchroniser maintenant'}</button>
            <div className="small faint">Synchro automatique à l’ouverture de PETRA et après chaque séance, quand le PC est allumé avec PCTRA ouvert.</div>
            <div className="row">
              <button className="btn ghost sm grow" onClick={() => setScanning(true)}>Scanner un autre QR code</button>
              <button className="btn danger sm" onClick={() => confirmAction(`Ne plus synchroniser avec ${pc.name} ? Tes données restent sur les deux appareils.`) && unpair()}>Oublier ce PC</button>
            </div>
          </>
        ) : (
          <>
            <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
              <li>Ouvre PCTRA sur ton PC, Paramètres › Téléphone.</li>
              <li>Mets le téléphone sur le même Wi-Fi que le PC.</li>
              <li>Scanne le QR code affiché par PCTRA.</li>
            </ol>
            <button className="btn primary block" onClick={() => setScanning(true)}>Scanner le QR code de PCTRA</button>
          </>
        )}
      </div>
    </>
  )
}

/** PC : QR code d'association à scanner avec PETRA. */
function PhoneLinkSection() {
  const [pairing, setPairing] = useState<PairingState>()
  const [img, setImg] = useState<string>()
  const [last, setLast] = useState(lastPhoneSync())
  useEffect(() => {
    void desktop?.pairing().then(setPairing)
    return onPhoneSync(setLast)
  }, [])
  useEffect(() => {
    if (!pairing || pairing.error || !pairing.hosts.length) return
    void QRCode.toDataURL(encodePairing(pairing), { margin: 2, width: 640, color: { dark: '#000000', light: '#ffffff' } }).then(setImg)
  }, [pairing])
  const renew = async () => {
    if (!desktop || !confirmAction('Changer le code ? Le téléphone déjà associé devra scanner le nouveau QR code.')) return
    setPairing(await desktop.newToken())
  }
  return (
    <div className="card stack">
      {pairing?.error ? (
        <div className="small" style={{ color: 'var(--fr-red)' }}>{pairing.error}</div>
      ) : pairing && !pairing.hosts.length ? (
        <div className="small muted">Ce PC n’est connecté à aucun réseau. Branche-le au Wi-Fi ou à la box, puis reviens sur cette page.</div>
      ) : img ? (
        <img src={img} alt="QR code d’association" className="qr-img" />
      ) : (
        <div className="qr-img" />
      )}
      <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
        <li>Sur le téléphone : PETRA › Paramètres › Appli PC › Scanner le QR code.</li>
        <li>Le téléphone doit être sur le même Wi-Fi (ou la même box) que ce PC.</li>
        <li>Au premier lancement, Windows demande d’autoriser PCTRA sur le réseau : accepte pour les réseaux privés.</li>
      </ol>
      <div className="small" style={{ color: last ? 'var(--khaki)' : 'var(--faint)' }}>{last ? `Dernière synchro avec le téléphone : ${when(last)}` : 'Aucun téléphone synchronisé pour l’instant'}</div>
      {pairing && <div className="small faint">Adresse : {pairing.hosts.join(', ') || '—'} · port {pairing.port} · {pairing.name}</div>}
      <button className="btn ghost sm" onClick={renew}>Changer le code d’association</button>
    </div>
  )
}

function notifSummary(s: Settings): string {
  const on = [s.notifRestEnd && 'fin du repos', s.notifIntervals && 'minuteur', s.notifDaily && `rappel ${s.notifDailyTime}`, s.notifRoutines && 'tâches', s.notifDefi && 'défi'].filter(Boolean)
  return on.length ? on.join(' · ') : 'Aucune'
}

function NotifRow({ title, sub, on, onChange }: { title: string; sub: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="row">
      <div className="grow">
        <div style={{ fontWeight: 600 }}>{title}</div>
        <div className="small muted">{sub}</div>
      </div>
      <Toggle on={on} onChange={onChange} label={title} />
    </div>
  )
}

/** Volume des dings (fin du repos, minuteur) : joués par l'appli sur le volume média, entendus même en vibreur. */
function DingVolumeRow() {
  const v = useData().settings.dingVolume ?? 80
  const custom = useData().settings.dingCustomName
  const file = useRef<HTMLInputElement>(null)
  const pick = async (f?: File) => {
    try {
      await setCustomDing(f)
      saveSettings({ dingCustomName: f?.name })
      toast(f ? `Son choisi : ${f.name}` : 'Sons de PETRA rétablis')
      if (f) testDing(v)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Son illisible')
    }
  }
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row">
        <div className="grow">
          <div style={{ fontWeight: 600 }}>Volume des dings</div>
          <div className="small muted">Dong grave à 10 s de la fin de la pause, fin de la pause (2 dings), étapes du minuteur (1), fin d’exercice (3). Sur le volume média, même en vibreur. {v === 0 ? 'Coupé.' : `${v} %`}</div>
        </div>
        <button className="btn" onClick={() => testDing(v)} disabled={v === 0}>Tester</button>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={10}
        value={v}
        aria-label="Volume des dings"
        style={{ width: '100%', accentColor: 'var(--khaki)' }}
        onChange={(e) => {
          const n = Number(e.target.value)
          setDingVolume(n)
          saveSettings({ dingVolume: n })
        }}
      />
      {customDingSupported && (
        <div className="row" style={{ gap: 8 }}>
          <div className="grow small muted ellipsis">Son : {custom ? `${custom} (joué 1, 2 ou 3 fois)` : 'ding de PETRA'}</div>
          <button className="btn" onClick={() => file.current?.click()}>{custom ? 'Changer' : 'Mon son…'}</button>
          {custom && <button className="btn" onClick={() => pick(undefined)}>Par défaut</button>}
          <input ref={file} type="file" accept="audio/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) pick(f) }} />
        </div>
      )}
    </div>
  )
}

function NotificationsSection() {
  const s = useData().settings
  return (
    <>
      <div className="card stack">
        <NotifRow title="Vibration" sub="Les notifications font vibrer le téléphone" on={s.notifVibrate} onChange={(v) => saveSettings({ notifVibrate: v })} />
      </div>
      <SectionTitle>Pendant la séance</SectionTitle>
      <div className="card stack">
        <DingVolumeRow />
        <NotifRow title="Repos" sub="Compte à rebours sur l’écran verrouillé (+15 s, Passer) et alerte quand la pause est finie" on={s.notifRestEnd} onChange={(v) => saveSettings({ notifRestEnd: v })} />
        <NotifRow title="Étapes du minuteur" sub="Travail / repos annoncés, même écran verrouillé" on={s.notifIntervals} onChange={(v) => saveSettings({ notifIntervals: v })} />
        <NotifRow title="Séance en cours" sub="Notification permanente avec la série suivante" on={s.notifOngoing} onChange={(v) => saveSettings({ notifOngoing: v })} />
      </div>
      <SectionTitle>Rappels</SectionTitle>
      <div className="card stack">
        <NotifRow title="Rappel quotidien" sub="Un rappel chaque jour à heure fixe" on={s.notifDaily} onChange={(v) => saveSettings({ notifDaily: v })} />
        {s.notifDaily && (
          <>
            <label className="row">
              <span className="grow" style={{ fontWeight: 600 }}>Heure</span>
              <input className="input" type="time" style={{ width: 140 }} value={s.notifDailyTime} onChange={(e) => e.target.value && saveSettings({ notifDailyTime: e.target.value })} />
            </label>
            <NotifRow title="Seulement les jours de séance" sub="Selon ton planning ; rien si la séance est déjà faite" on={s.notifDailyPlannedOnly} onChange={(v) => saveSettings({ notifDailyPlannedOnly: v })} />
          </>
        )}
        <NotifRow title="Défi du jour" sub="Un rappel si le défi du jour n’est pas encore fait" on={!!s.notifDefi} onChange={(v) => saveSettings({ notifDefi: v })} />
        {s.notifDefi && (
          <label className="row">
            <span className="grow" style={{ fontWeight: 600 }}>Heure du rappel</span>
            <input className="input" type="time" style={{ width: 140 }} value={s.notifDefiTime ?? '19:00'} onChange={(e) => e.target.value && saveSettings({ notifDefiTime: e.target.value })} />
          </label>
        )}
        <NotifRow title="Tâches à heure fixe" sub="Un rappel à l’heure de chaque tâche qui en a une" on={s.notifRoutines} onChange={(v) => saveSettings({ notifRoutines: v })} />
      </div>
    </>
  )
}

function DataSection() {
  const data = useData()
  const s = data.settings
  const [backup, setBackup] = useState<'export' | 'import' | null>(null)
  const [importText, setImportText] = useState('')
  const [saving, setSaving] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const exportText = backup === 'export' ? JSON.stringify(getData(), null, 1) : ''

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exportText)
      toast('Sauvegarde copiée')
    } catch {
      toast('Copie impossible : sélectionne le texte à la main')
    }
  }
  const share = async () => {
    try {
      await navigator.share({ title: 'Sauvegarde PETRA', text: exportText })
    } catch {
      /* annulé */
    }
  }
  const restoreFrom = (text: string, what: string) => {
    try {
      const parsed = parseBackup(text)
      const n = parsed.sessions.length
      if (!confirmAction(`Remplacer toutes tes données par cette sauvegarde (${parsed.programs.length} programmes, ${n} séance${n > 1 ? 's' : ''}) ?`)) return
      restoreBackup(parsed)
      setBackup(null)
      setImportText('')
      toast('Sauvegarde restaurée')
    } catch {
      toast(`Ce ${what} n’est pas une sauvegarde PETRA valide`)
    }
  }
  const doImport = () => restoreFrom(importText, 'texte')
  const pickFile = (file?: File) => {
    if (!file) return
    file.text().then((t) => restoreFrom(t, 'fichier'), () => toast('Lecture du fichier impossible'))
  }
  const backupNow = async () => {
    setSaving(true)
    const r = await writeBackup()
    setSaving(false)
    toast(r.local ? 'Sauvegarde enregistrée dans Documents/PETRA' : 'Sauvegarde impossible sur ce téléphone')
  }

  return (
    <>
        <div className="card stack">
          <div>
            <div style={{ fontWeight: 600 }}>Sauvegarde automatique</div>
            <div className="small muted">
              Une copie après chaque séance terminée, dans Documents/PETRA sur le téléphone (les {BACKUP_KEEP} dernières sont gardées).
            </div>
            <div className="small" style={{ marginTop: 6, color: s.lastBackupAt ? 'var(--khaki)' : 'var(--faint)' }}>
              {s.lastBackupAt ? `Dernière sauvegarde : ${when(s.lastBackupAt)}` : 'Aucune sauvegarde pour l’instant'}
            </div>
          </div>
          <div className="row">
            <button className="btn grow" disabled={saving} onClick={backupNow}>Sauvegarder maintenant</button>
            <button className="btn grow" onClick={() => fileInput.current?.click()}>Restaurer un fichier</button>
            <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = '' }} />
          </div>
          <div className="row">
            <button className="btn ghost sm grow" onClick={() => setBackup('export')}>Copier en texte</button>
            <button className="btn ghost sm grow" onClick={() => setBackup('import')}>Coller un texte</button>
          </div>
          <div className="row wrap">
            <button className="btn danger sm" onClick={() => confirmAction('Effacer tout l’historique des séances ?') && update((d) => ({ ...d, sessions: [] }))}>Effacer les séances</button>
            <button className="btn danger sm" onClick={() => confirmAction('Effacer les routines et leur suivi ?') && update((d) => ({ ...d, routines: [], routineLog: {} }))}>Effacer les routines</button>
            <button className="btn danger sm" onClick={() => confirmAction('Tout effacer et repartir de zéro ?') && setData(emptyData())}>Tout effacer</button>
          </div>
        </div>
      <Sheet open={backup === 'export'} onClose={() => setBackup(null)} title="Sauvegarde">
        <div className="stack">
          <p className="small muted" style={{ margin: 0 }}>Copie ce texte et garde-le (notes, mail à toi-même…). Il contient tous tes programmes, séances et routines.</p>
          <textarea className="input" readOnly value={exportText} style={{ minHeight: 160, fontSize: 11, fontFamily: 'monospace' }} onFocus={(e) => e.target.select()} />
          <div className="row">
            <button className="btn primary grow" onClick={copy}>Copier</button>
            {'share' in navigator && <button className="btn grow" onClick={share}>Partager</button>}
          </div>
        </div>
      </Sheet>
      <Sheet open={backup === 'import'} onClose={() => setBackup(null)} title="Restaurer une sauvegarde">
        <div className="stack">
          <textarea className="input" value={importText} placeholder="Colle ici le texte de ta sauvegarde" style={{ minHeight: 160, fontSize: 11, fontFamily: 'monospace' }} onChange={(e) => setImportText(e.target.value)} />
          <button className="btn primary block" disabled={!importText.trim()} onClick={doImport}>Restaurer</button>
        </div>
      </Sheet>
    </>
  )
}
