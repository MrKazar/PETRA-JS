import type { AppData, DefiDay, DefiItem, DefiLevel, Program, Session } from '../data/types'
import { programFor } from './planner'
import { addDays, dateKey, weekday } from './util'
import { canDo, ownedSet } from './equipment'

/**
 * Défi du jour (PETRA 1.4.5) : un petit bonus facultatif en plus des séances prévues. Chaque jour,
 * 4 exercices au poids du corps (haut du corps, bas du corps, gainage, cardio) tirés au sort à partir
 * de la date : le même défi toute la journée. La difficulté ne change que les quantités.
 */

export const DEFI_LEVELS: DefiLevel[] = ['simple', 'normale', 'difficile']
export const DEFI_LABEL: Record<DefiLevel, string> = { simple: 'Simple', normale: 'Normale', difficile: 'Difficile' }
export const DEFI_FACTOR: Record<DefiLevel, number> = { simple: 0.6, normale: 1, difficile: 1.5 }
/** XP d'un défi réussi (une fois par jour) : moins qu'une séance, c'est un bonus. */
export const DEFI_XP: Record<DefiLevel, number> = { simple: 20, normale: 35, difficile: 50 }

type Slot = 'haut' | 'bas' | 'tronc' | 'cardio'

interface PoolItem {
  id: string
  name: string
  group: string
  /** Quantité en Normale : répétitions, ou secondes si `sec`. */
  base: number
  sec?: boolean
  /** Par côté (la quantité vaut pour chaque côté). */
  side?: boolean
}

/** Exercices du défi (fiches du catalogue, pour l'animation 3D), avec leur quantité « Normale ». */
export const POOL: Record<Slot, PoolItem[]> = {
  haut: [
    { id: 'pompes', name: 'Pompes', group: 'pectoraux', base: 20 },
    { id: 'pompes_larges', name: 'Pompes prise large', group: 'pectoraux', base: 20 },
    { id: 'pompes_diamant', name: 'Pompes diamant', group: 'triceps', base: 12 },
    { id: 'pompes_serrees', name: 'Pompes prise serrée', group: 'triceps', base: 15 },
    { id: 'pompes_piquees', name: 'Pompes piquées', group: 'epaules', base: 12 },
    { id: 'pompes_hindoues', name: 'Pompes hindoues', group: 'epaules', base: 12 },
    { id: 'pompes_spiderman', name: 'Pompes spiderman', group: 'pectoraux', base: 14 },
    { id: 'pompes_t', name: 'Pompes en T', group: 'pectoraux', base: 14 },
    { id: 'extension_triceps_sol', name: 'Extension triceps au sol', group: 'triceps', base: 15 },
    { id: 'superman', name: 'Superman', group: 'lombaires', base: 20 },
    { id: 'dips_banc', name: 'Dips entre deux bancs', group: 'triceps', base: 20 },
    { id: 'traction_pronation', name: 'Tractions pronation', group: 'dos', base: 8 },
    { id: 'traction_australienne', name: 'Tractions australiennes', group: 'dos', base: 15 },
  ],
  bas: [
    { id: 'squat_poids_corps', name: 'Squats au poids du corps', group: 'quadriceps', base: 30 },
    { id: 'squat_saute', name: 'Squats sautés', group: 'quadriceps', base: 20 },
    { id: 'fentes_sautees', name: 'Fentes sautées', group: 'quadriceps', base: 10, side: true },
    { id: 'pont_fessier', name: 'Pont fessier', group: 'fessiers', base: 30 },
    { id: 'frog_pump', name: 'Frog pump', group: 'fessiers', base: 30 },
    { id: 'pont_fessier_unilateral', name: 'Pont fessier unilatéral', group: 'fessiers', base: 15, side: true },
    { id: 'kickback_sol', name: 'Kickback fessier au sol', group: 'fessiers', base: 20, side: true },
    { id: 'mollets_pdc', name: 'Mollets debout', group: 'mollets', base: 40 },
    { id: 'chaise_murale', name: 'Chaise contre le mur', group: 'quadriceps', base: 60, sec: true },
  ],
  tronc: [
    { id: 'planche', name: 'Gainage planche', group: 'abdominaux', base: 45, sec: true },
    { id: 'planche_laterale', name: 'Gainage latéral', group: 'obliques', base: 30, sec: true, side: true },
    { id: 'hollow_hold', name: 'Hollow hold', group: 'abdominaux', base: 30, sec: true },
    { id: 'planche_toucher_epaules', name: 'Planche avec toucher d’épaules', group: 'abdominaux', base: 40, sec: true },
    { id: 'crunch_bicyclette', name: 'Crunch bicyclette', group: 'abdominaux', base: 30 },
    { id: 'crunch', name: 'Crunch au sol', group: 'abdominaux', base: 30 },
    { id: 'dead_bug', name: 'Dead bug', group: 'abdominaux', base: 20 },
    { id: 'v_ups', name: 'V-ups', group: 'abdominaux', base: 15 },
    { id: 'russian_twist_pdc', name: 'Russian twist', group: 'obliques', base: 30 },
    { id: 'toucher_talons', name: 'Touchers de talons', group: 'obliques', base: 30 },
    { id: 'essuie_glace', name: 'Essuie-glace au sol', group: 'obliques', base: 20 },
    { id: 'battements_jambes', name: 'Battements de jambes', group: 'abdominaux', base: 40, sec: true },
  ],
  cardio: [
    { id: 'burpees', name: 'Burpees', group: 'corps_entier', base: 15 },
    { id: 'jumping_jacks', name: 'Jumping jacks', group: 'corps_entier', base: 60 },
    { id: 'mountain_climbers', name: 'Mountain climbers', group: 'abdominaux', base: 40, sec: true },
    { id: 'bear_crawl', name: 'Marche de l’ours', group: 'corps_entier', base: 40, sec: true },
  ],
}

const UPPER = new Set(['pectoraux', 'dos', 'epaules', 'triceps', 'biceps', 'trapezes', 'avant_bras', 'deltoides_anterieurs'])
const LOWER = new Set(['quadriceps', 'ischio_jambiers', 'fessiers', 'mollets', 'adducteurs'])
/** Séries d'une zone à partir desquelles la séance du jour l'a « bien chargée ». */
const LOADED_SETS = 6

/** Quantité pour une difficulté : arrondie à 5 (secondes, et répétitions à partir de 15), au moins 1. */
export function amountFor(base: number, level: DefiLevel, sec = false): number {
  const v = base * DEFI_FACTOR[level]
  if (sec || v >= 15) return Math.max(5, Math.round(v / 5) * 5)
  return Math.max(1, Math.round(v))
}

/** Générateur pseudo-aléatoire reproductible (même graine = même tirage). */
function rng(seed: string) {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const sessionDay = (s: Session) => dateKey(new Date(s.startedAt))

/** Séries par zone de la séance du jour : faite, en cours, sinon prévue au planning. */
function dayLoad(data: AppData, key: string): { haut: number; bas: number } {
  const done = data.sessions.filter((s) => sessionDay(s) === key)
  const active = data.active && sessionDay(data.active) === key ? [data.active] : []
  let exercises: { group: string; sets: unknown[] }[] = [...done, ...active].flatMap((s) => s.exercises)
  if (!exercises.length) {
    const p: Program | null = programFor(data, key)
    exercises = p?.exercises ?? []
  }
  const out = { haut: 0, bas: 0 }
  for (const e of exercises) {
    if (UPPER.has(e.group)) out.haut += e.sets.length
    else if (LOWER.has(e.group)) out.bas += e.sets.length
  }
  return out
}

/** Exercices des 7 derniers défis : on ne les reprend pas, pour varier. */
function recentIds(data: AppData, key: string): Set<string> {
  const ids = new Set<string>()
  for (let i = 1; i <= 7; i++) for (const it of data.defis?.[addDays(key, -i)]?.items ?? []) ids.add(it.catalogId)
  return ids
}

/** Les emplacements du jour, en évitant la zone que la séance a déjà bien chargée (réglage). */
export function slotsFor(data: AppData, key: string): Slot[] {
  if (data.settings.defiAvoid === false) return ['haut', 'bas', 'tronc', 'cardio']
  const load = dayLoad(data, key)
  const h = load.haut >= LOADED_SETS
  const b = load.bas >= LOADED_SETS
  if (h && b) return ['tronc', 'tronc', 'cardio', 'cardio']
  if (h) return ['bas', 'bas', 'tronc', 'cardio']
  if (b) return ['haut', 'haut', 'tronc', 'cardio']
  return ['haut', 'bas', 'tronc', 'cardio']
}

/** Tirage du jour (exercices et quantité « Normale »), du plus calme au plus intense. */
export function drawDefi(data: AppData, key: string): PoolItem[] {
  const random = rng(`petra-defi-${key}`)
  const owned = data.settings.equipment ? ownedSet(data.settings.equipment) : undefined
  const recent = recentIds(data, key)
  const picked: PoolItem[] = []
  for (const slot of slotsFor(data, key)) {
    const usable = POOL[slot].filter((x) => (!owned || canDo(x.id, owned)) && !picked.some((p) => p.id === x.id))
    const fresh = usable.filter((x) => !recent.has(x.id))
    const from = fresh.length ? fresh : usable
    if (!from.length) continue
    picked.push(from[Math.floor(random() * from.length)])
  }
  return picked
}

/** Défi du jour pour une difficulté : celui enregistré s'il est commencé, sinon le tirage. */
export function defiFor(data: AppData, key = dateKey(), level?: DefiLevel): DefiDay {
  const saved = data.defis?.[key]
  if (saved) return saved
  const lv = level ?? data.settings.defiLevel ?? 'normale'
  return { level: lv, items: drawDefi(data, key).map((x) => itemOf(x, lv)), startedAt: 0 }
}

const itemOf = (x: PoolItem, level: DefiLevel): DefiItem => ({
  catalogId: x.id,
  name: x.name,
  group: x.group,
  target: amountFor(x.base, level, x.sec),
  base: x.base,
  ...(x.sec ? { sec: true } : {}),
  ...(x.side ? { side: true } : {}),
})

/** Quantité de l'exercice pour une autre difficulté. */
export const targetAt = (it: DefiItem, level: DefiLevel) => amountFor(it.base, level, it.sec)

/** Libellé d'une quantité : « 20 », « 45 s », « 10 par côté ». */
export function amountLabel(it: Pick<DefiItem, 'sec' | 'side'>, n: number): string {
  return `${n}${it.sec ? ' s' : ''}${it.side ? ' par côté' : ''}`
}

/**
 * Difficulté atteinte : la plus haute dont toutes les quantités sont faites (fait moins que prévu
 * en Difficile mais au moins la Normale = réussi en Normale). Aucune = défi pas réussi.
 */
export function achievedLevel(d: DefiDay): DefiLevel | undefined {
  if (!d.doneAt || !d.items.length) return undefined
  const max = DEFI_LEVELS.indexOf(d.level)
  for (let i = max; i >= 0; i--) {
    const lv = DEFI_LEVELS[i]
    const ok = d.items.every((it) => (it.done ?? 0) >= (lv === d.level ? it.target : targetAt(it, lv)))
    if (ok) return lv
  }
  return undefined
}

export const defiOn = (data: Pick<AppData, 'settings'>) => data.settings.defi !== false

/* ---------- Série de victoires ---------- */

export interface DefiStats {
  /** Jour → difficulté réussie. */
  won: Map<string, DefiLevel>
  /** Série en cours (jours réussis, le bouclier couvre un jour manqué par semaine). */
  streak: number
  best: number
  /** Plus longue suite de jours réussis sans aucun trou (bouclier non utilisé). */
  bestPure: number
  /** Jours couverts par le bouclier (pour l'affichage de la semaine). */
  shielded: Set<string>
  /** Bouclier encore disponible cette semaine. */
  shieldReady: boolean
  /** Semaines (lundi → dimanche) avec 7 défis réussis. */
  fullWeeks: number
}

const mondayOf = (key: string) => addDays(key, -weekday(key))

/** Série de victoires jusqu'à `today` (aujourd'hui pas encore fait ne casse rien). */
export function defiStats(data: Pick<AppData, 'defis'>, today = dateKey()): DefiStats {
  const won = new Map<string, DefiLevel>()
  for (const [k, d] of Object.entries(data.defis ?? {})) {
    if (k > today) continue
    const lv = achievedLevel(d)
    if (lv) won.set(k, lv)
  }
  const out: DefiStats = { won, streak: 0, best: 0, bestPure: 0, shielded: new Set(), shieldReady: true, fullWeeks: 0 }
  const days = [...won.keys()].sort()
  if (!days.length) return out
  let streak = 0
  let pure = 0
  const usedWeeks = new Set<string>()
  const weekCount = new Map<string, number>()
  for (let k = days[0]; k <= today; k = addDays(k, 1)) {
    const week = mondayOf(k)
    if (won.has(k)) {
      streak++
      pure++
      weekCount.set(week, (weekCount.get(week) ?? 0) + 1)
    } else if (k === today) {
      // Pas encore fait aujourd'hui : la série tient jusqu'à minuit.
    } else if (streak > 0 && !usedWeeks.has(week)) {
      usedWeeks.add(week)
      out.shielded.add(k)
      pure = 0
    } else {
      streak = 0
      pure = 0
    }
    out.best = Math.max(out.best, streak)
    out.bestPure = Math.max(out.bestPure, pure)
  }
  out.streak = streak
  out.shieldReady = !usedWeeks.has(mondayOf(today))
  for (const n of weekCount.values()) if (n >= 7) out.fullWeeks++
  return out
}

/** Les 7 jours de la semaine de `today` : réussi, bouclier, aujourd'hui ou rien. */
export function weekView(stats: DefiStats, today = dateKey()): { key: string; state: 'won' | 'shield' | 'today' | 'missed' | 'future' }[] {
  const monday = mondayOf(today)
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDays(monday, i)
    const state = stats.won.has(key) ? 'won' : stats.shielded.has(key) ? 'shield' : key === today ? 'today' : key > today ? 'future' : 'missed'
    return { key, state }
  })
}

