import { Capacitor, registerPlugin } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { KeepAwake } from '@capacitor-community/keep-awake'

const native = Capacitor.isNativePlatform()
const android = Capacitor.getPlatform() === 'android'
export const isNative = native

let vibrateNotifs = true
/** Réglage « vibration des notifications » : choisit le canal avec ou sans vibration. */
export function setNotifVibration(on: boolean) {
  vibrateNotifs = on
}
type ChannelId = 'repos' | 'rappels' | 'repos_alarme' | 'minuteur_alarme' | 'minuteur_fin_alarme' | 'fin_silence'
const channel = (id: ChannelId) => (vibrateNotifs ? id : `${id}_muet`)

const REST_ID = 1001
const ONGOING_ID = 1002
let permissionAsked = false

async function ensurePermission(): Promise<boolean> {
  if (!native) return false
  try {
    const status = await LocalNotifications.checkPermissions()
    if (status.display === 'granted') return true
    if (permissionAsked) return false
    permissionAsked = true
    const asked = await LocalNotifications.requestPermissions()
    return asked.display === 'granted'
  } catch {
    return false
  }
}

let channelReady = false
async function ensureChannels() {
  if (channelReady || Capacitor.getPlatform() !== 'android') return
  channelReady = true
  try {
    await LocalNotifications.createChannel({
      id: 'repos',
      name: 'Fin du repos',
      description: 'Prévient quand le temps de repos est écoulé',
      importance: 5,
      vibration: true,
      visibility: 1,
    })
    await LocalNotifications.createChannel({
      id: 'rappels',
      name: 'Rappels',
      description: 'Rappel de séance et tâches à heure fixe',
      importance: 4,
      vibration: true,
      visibility: 1,
    })
    // Android fige la vibration d'un canal : un canal « sans vibration » pour chaque type.
    await LocalNotifications.createChannel({
      id: 'repos_muet',
      name: 'Fin du repos (sans vibration)',
      description: 'Fin du repos et minuteur, sans vibrer',
      importance: 5,
      vibration: false,
      visibility: 1,
    })
    await LocalNotifications.createChannel({
      id: 'rappels_muet',
      name: 'Rappels (sans vibration)',
      description: 'Rappels, sans vibrer',
      importance: 4,
      vibration: false,
      visibility: 1,
    })
    await LocalNotifications.createChannel({
      id: 'seance',
      name: 'Séance en cours',
      description: 'Affiche la séance en cours',
      importance: 2,
      vibration: false,
      visibility: 1,
    })
  } catch {
    channelReady = false
  }
}

/** Programme la notification de fin de repos (elle sonne même appli en arrière-plan). */
export async function scheduleRestEnd(at: number, body: string) {
  if (!(await ensurePermission())) return
  await ensureChannels()
  try {
    await LocalNotifications.cancel({ notifications: [{ id: REST_ID }] })
    await LocalNotifications.schedule({
      notifications: [
        {
          id: REST_ID,
          title: 'Repos terminé',
          body,
          channelId: await soundChannel('repos_alarme'),
          schedule: { at: new Date(at), allowWhileIdle: true },
        },
      ],
    })
  } catch {
    // pas de notification : le minuteur à l'écran reste la référence
  }
}

export async function cancelRestEnd() {
  if (!native) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: REST_ID }] })
  } catch {
    /* rien */
  }
}

/* ---------- Compte à rebours du repos sur l'écran verrouillé (plugin Android RestTimer) ---------- */

interface RestTimerPlugin {
  ensureChannels(): Promise<{ channels: Record<string, boolean>; error?: string }>
  scheduleDings(o: { items: { id: number; at: number; sound: DingSound }[]; volume: number }): Promise<void>
  cancelDings(o: { ids: number[] }): Promise<void>
  playDing(o: { sound: DingSound; volume: number }): Promise<void>
  setCustomSound(o: { data?: string }): Promise<void>
  show(o: { endsAt: number; title: string; body: string }): Promise<void>
  hide(): Promise<void>
  addListener(event: 'action', cb: (e: { kind: 'add' | 'skip' }) => void): Promise<{ remove(): Promise<void> }>
}
const RestTimer = registerPlugin<RestTimerPlugin>('RestTimer')

export type DingSound = 'ding' | 'double_ding' | 'triple_ding' | 'dong_grave'

/* ---------- Dings joués par l'appli sur le volume média (entendus même en vibreur) ---------- */

let dingVolume = 80
/** Réglage « Volume des dings » (0 = coupé, 100 = volume média plein). */
export function setDingVolume(v: number) {
  dingVolume = Math.max(0, Math.min(100, v))
}
/** Sur Android, les dings viennent de l'appli : les notifications restent alors silencieuses. */
export const dingsByApp = () => android && dingVolume > 0

const REST_DING = 1
const REST_WARN_DING = 2
/** Dong grave quand il reste ce temps de repos : se remettre en position. */
export const REST_WARN_MS = 10_000
const INTERVAL_DING_BASE = 100
let intervalDings = 0

export async function scheduleRestDing(at: number) {
  if (!android) return
  try {
    await RestTimer.cancelDings({ ids: [REST_DING, REST_WARN_DING] })
    if (dingVolume > 0 && at > Date.now()) {
      const items: { id: number; at: number; sound: DingSound }[] = [{ id: REST_DING, at, sound: 'double_ding' }]
      // Le dong grave seulement s'il reste plus de 10 s (+ marge) au moment de programmer.
      if (at - REST_WARN_MS > Date.now() + 500) items.push({ id: REST_WARN_DING, at: at - REST_WARN_MS, sound: 'dong_grave' })
      await RestTimer.scheduleDings({ items, volume: dingVolume / 100 })
    }
  } catch {
    /* ancienne version sans dings natifs */
  }
}

export async function cancelRestDing() {
  if (!android) return
  RestTimer.cancelDings({ ids: [REST_DING, REST_WARN_DING] }).catch(() => {})
}

/** Un ding à chaque changement d'étape du minuteur, trois à la fin d'un exercice. */
export async function scheduleIntervalDings(items: { at: number; endsExercise?: boolean }[]) {
  await cancelIntervalDings()
  if (!android || dingVolume <= 0) return
  const future = items.filter((x) => x.at > Date.now() + 500).slice(0, INTERVAL_MAX)
  if (!future.length) return
  try {
    await RestTimer.scheduleDings({
      items: future.map((x, i) => ({ id: INTERVAL_DING_BASE + i, at: x.at, sound: x.endsExercise ? 'triple_ding' : 'ding' })),
      volume: dingVolume / 100,
    })
    intervalDings = future.length
  } catch {
    /* rien */
  }
}

export async function cancelIntervalDings() {
  if (!android || !intervalDings) return
  const n = intervalDings
  intervalDings = 0
  RestTimer.cancelDings({ ids: Array.from({ length: n }, (_, i) => INTERVAL_DING_BASE + i) }).catch(() => {})
}

/** Sur Android : les dings peuvent utiliser un son importé du téléphone. */
export const customDingSupported = android

/** Enregistre un son importé (fichier audio) comme ding ; undefined = retour au son de PETRA. */
export async function setCustomDing(file?: File): Promise<void> {
  if (!android) throw new Error('Android uniquement')
  if (!file) return RestTimer.setCustomSound({})
  if (file.size > 2_000_000) throw new Error('Fichier trop gros (2 Mo max)')
  const data = await new Promise<string>((ok, ko) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result).split(',')[1] ?? '')
    r.onerror = () => ko(r.error)
    r.readAsDataURL(file)
  })
  await RestTimer.setCustomSound({ data })
}

/** Bouton « Tester » du réglage : joue le double ding tout de suite. */
export function testDing(volume = dingVolume) {
  if (android) RestTimer.playDing({ sound: 'double_ding', volume: volume / 100 }).catch(() => beep(true, 2))
  else beep(true, 2)
}

/**
 * Canal de la notification : silencieux quand l'appli joue elle-même le ding, sinon canal « alarme » natif,
 * et l'ancien canal (son de notification) si le canal voulu n'existe pas, pour ne jamais perdre l'alerte.
 */
async function soundChannel(wanted: 'repos_alarme' | 'minuteur_alarme' | 'minuteur_fin_alarme'): Promise<string> {
  const fallback = channel('repos')
  if (!android) return fallback
  const id: ChannelId = dingsByApp() ? 'fin_silence' : wanted
  // Demandé à chaque fois (appel natif léger) : un canal supprimé dans les réglages est recréé, jamais de cache périmé.
  let channels: Record<string, boolean>
  try {
    channels = (await RestTimer.ensureChannels()).channels ?? {}
  } catch {
    return fallback
  }
  const want = channel(id)
  return channels[want] ? want : fallback
}

/** Affiche le temps de repos restant dans une notification (il défile tout seul, écran verrouillé). */
export async function showRestCountdown(endsAt: number, title: string, body: string) {
  if (!android || !(await ensurePermission())) return
  try {
    await RestTimer.show({ endsAt, title, body })
  } catch {
    /* ancienne version sans le plugin : seule la notification de fin reste */
  }
}

export async function hideRestCountdown() {
  if (!android) return
  try {
    await RestTimer.hide()
  } catch {
    /* rien */
  }
}

/** Boutons « +15 s » et « Passer » de la notification de repos. */
export function onRestAction(cb: (kind: 'add' | 'skip') => void) {
  if (!android) return
  RestTimer.addListener('action', (e) => cb(e.kind)).catch(() => {})
}

const INTERVAL_BASE = 2000
const INTERVAL_MAX = 60
let intervalCount = 0

/** Une notification à chaque changement d'étape du minuteur : il guide aussi écran verrouillé. */
export async function scheduleIntervals(items: { at: number; title: string; body: string; endsExercise?: boolean }[]) {
  await cancelIntervals()
  const future = items.filter((x) => x.at > Date.now() + 500).slice(0, INTERVAL_MAX)
  if (!future.length || !(await ensurePermission())) return
  await ensureChannels()
  const step = await soundChannel('minuteur_alarme')
  const end = await soundChannel('minuteur_fin_alarme')
  try {
    await LocalNotifications.schedule({
      notifications: future.map((x, i) => ({
        id: INTERVAL_BASE + i,
        title: x.title,
        body: x.body,
        // Sur Android, canaux « alarme » (natifs) : un ding par étape, trois à la fin d'un exercice.
        channelId: x.endsExercise ? end : step,
        schedule: { at: new Date(x.at), allowWhileIdle: true },
      })),
    })
    intervalCount = future.length
  } catch {
    /* le minuteur à l'écran reste la référence */
  }
}

export async function cancelIntervals() {
  if (!native || !intervalCount) return
  const n = intervalCount
  intervalCount = 0
  try {
    await LocalNotifications.cancel({ notifications: Array.from({ length: n }, (_, i) => ({ id: INTERVAL_BASE + i })) })
  } catch {
    /* rien */
  }
}

let audio: AudioContext | undefined
/** Dong grave (cloche basse) : il reste 10 s de repos. */
export function dong() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    const t = audio.currentTime
    for (const [ratio, amp, dur] of [[1, 0.5, 1.4], [2, 0.25, 0.8], [3, 0.12, 0.5]]) {
      const o = audio.createOscillator()
      const g = audio.createGain()
      o.frequency.value = 330 * ratio
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(amp, t + 0.005)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      o.connect(g).connect(audio.destination)
      o.start(t)
      o.stop(t + dur + 0.02)
    }
  } catch {
    /* pas de son */
  }
}
/** Bip court (décompte) ou long (changement d'étape), comme une appli HIIT. */
export function beep(long = false, times = 1) {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    const d = long ? 0.45 : 0.15
    for (let k = 0; k < times; k++) {
      const o = audio.createOscillator()
      const g = audio.createGain()
      o.frequency.value = long ? 1320 : 880
      const t = audio.currentTime + k * (d + 0.15)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + d)
      o.connect(g).connect(audio.destination)
      o.start(t)
      o.stop(t + d + 0.02)
    }
  } catch {
    /* pas de son */
  }
}

export function buzzStep() {
  if (native) Haptics.vibrate({ duration: 400 }).catch(() => {})
  else if ('vibrate' in navigator) navigator.vibrate?.(400)
}

const REMINDER_BASE = 3000
const REMINDER_MAX = 60

/** Remplace tous les rappels programmés (séance du jour, tâches à heure fixe). */
export async function scheduleReminders(items: { at: number; title: string; body: string }[]) {
  if (!native) return
  try {
    const pending = await LocalNotifications.getPending()
    const old = pending.notifications.filter((n) => n.id >= REMINDER_BASE && n.id < REMINDER_BASE + REMINDER_MAX)
    if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) })
  } catch {
    /* rien */
  }
  const future = items.filter((x) => x.at > Date.now()).slice(0, REMINDER_MAX)
  if (!future.length || !(await ensurePermission())) return
  await ensureChannels()
  try {
    await LocalNotifications.schedule({
      notifications: future.map((x, i) => ({
        id: REMINDER_BASE + i,
        title: x.title,
        body: x.body,
        channelId: channel('rappels'),
        schedule: { at: new Date(x.at), allowWhileIdle: true },
      })),
    })
  } catch {
    /* rien */
  }
}

/** Notification permanente « séance en cours ». */
export async function showOngoing(title: string, body: string) {
  if (!(await ensurePermission())) return
  await ensureChannels()
  try {
    await LocalNotifications.schedule({
      notifications: [{ id: ONGOING_ID, title, body, channelId: 'seance', ongoing: true, autoCancel: false }],
    })
  } catch {
    /* rien */
  }
}

export async function hideOngoing() {
  if (!native) return
  cancelRestDing()
  cancelIntervalDings()
  try {
    await LocalNotifications.cancel({ notifications: [{ id: ONGOING_ID }, { id: REST_ID }] })
    await cancelIntervals()
    await hideRestCountdown()
  } catch {
    /* rien */
  }
}

export async function hideOngoingOnly() {
  if (!native) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: ONGOING_ID }] })
  } catch {
    /* rien */
  }
}

export function tap() {
  if (native) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
}

export function buzzRestOver() {
  if (native) Haptics.notification({ type: NotificationType.Success }).catch(() => {})
  else if ('vibrate' in navigator) navigator.vibrate?.([200, 100, 200])
}

export function setKeepAwake(on: boolean) {
  if (!native) return
  ;(on ? KeepAwake.keepAwake() : KeepAwake.allowSleep()).catch(() => {})
}
