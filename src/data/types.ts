import type { Finisher } from './finishers'

/** effort et retour : anciennes phases de cardio (avant la 1.2.1), gardées pour l'historique. */
export type Phase = 'chauffe' | 'travail' | 'hypertrophie' | 'serie' | 'cardio' | 'effort' | 'retour'

export const PHASE_LABEL: Record<Phase, string> = {
  chauffe: 'Chauffe',
  travail: 'Travail',
  hypertrophie: 'Hypertrophie',
  serie: 'Série',
  cardio: 'Cardio',
  effort: 'Effort',
  retour: 'Retour au calme',
}

/** Série prévue dans un programme. Une série « durée » a durationSec, sinon reps (+ charge éventuelle). */
export interface PlannedSet {
  phase: Phase
  reps?: number
  weight?: number
  durationSec?: number
  /** Unité des répétitions quand ce ne sont pas des répétitions classiques (sauts, m). */
  unit?: string
  /** Série à faire jusqu'à l'échec (nombre de répétitions libre). */
  toFailure?: boolean
  /** Charge en % de la charge de travail (chauffe, hypertrophie). Les séries de travail sont à 100 %. */
  pct?: number
  /** Repos après la série ; à défaut, celui de l'exercice. */
  restSec?: number
  /** Superset : répétitions / charge de chaque exercice du combiné pour ce tour (même ordre que parts). */
  parts?: PartSet[]
  /** Exercice en déplacement chronométré : temps mis pour la série, en secondes (dixièmes). */
  chronoSec?: number
}

export interface PartSet {
  reps?: number
  weight?: number
  durationSec?: number
}

/** Exercice d'un superset (combiné A + B + C enchaînés, un seul Valider par tour). */
export interface SupersetPart {
  catalogId?: string
  name: string
  group: string
  parCote: boolean
  usesLoad?: boolean
  reps?: number
  weight?: number
  durationSec?: number
}

export interface ProgramExercise {
  id: string
  catalogId?: string
  name: string
  group: string
  parCote: boolean
  /** Faux pour un exercice au poids du corps (lest facultatif). */
  usesLoad?: boolean
  /** Charge des séries de travail, en kg ; les autres séries en découlent. */
  workLoad?: number
  /** Écart entre deux charges possibles (kg), réglé à la main ; sinon d'après le matériel (logic/loads). */
  loadStep?: number
  /** Secondes ajoutées à chaque série en temps quand la progression le propose (défaut 5 s). */
  timeStep?: number
  restSec: number
  sets: PlannedSet[]
  note?: string
  /** Présent pour un superset : les exercices du combiné ; chaque série est un tour. */
  parts?: SupersetPart[]
  /** Bloc AMRAP (1.4.3) : le circuit `parts` en boucle pendant capSec. Au programme, une seule série = un tour type. */
  amrap?: Amrap
  /** Exercice en déplacement mesuré en distance ou en allers-retours (les séries ont alors unit « m » ou « A/R »). */
  move?: MoveMeasure
}

/** Mesure d'un exercice en déplacement : mètres par série, ou allers-retours d'une longueur donnée. */
export interface MoveMeasure {
  mode: 'distance' | 'ar'
  /** Longueur d'un aller, en mètres (allers-retours). */
  legM?: number
  /** Chaque série est chronométrée (record « le plus rapide »). */
  chrono?: boolean
}

/**
 * AMRAP (autant de tours que possible) : durée, puis en séance le chrono en cours et le résultat.
 * Une fois enregistré, chaque tour complet devient une série faite (et le tour entamé une série de plus).
 */
export interface Amrap {
  capSec: number
  /** Chrono en cours (séance active) : départ après le décompte, pauses déduites. */
  run?: AmrapRun
  /** Résultat : tours complets. */
  rounds?: number
  /** Répétitions faites dans le tour entamé, par exercice du circuit. */
  partial?: number[]
  /** Durée de chaque tour complet, en secondes. */
  roundSec?: number[]
}

export interface AmrapRun {
  /** Fin du décompte de préparation (le chrono démarre là). */
  startedAt: number
  pausedMs: number
  pausedAt?: number
  /** Temps écoulé (s, pauses déduites) à la fin de chaque tour complet. */
  marks: number[]
  /** Arrêté (temps écoulé ou arrêt à la main) : il reste à saisir le tour entamé. */
  stoppedAt?: number
}

export interface Program {
  id: string
  name: string
  notes?: string
  exercises: ProgramExercise[]
  createdAt: number
}

export interface SessionSet extends PlannedSet {
  done: boolean
  doneAt?: number
  /** Série validée par le minuteur d'intervalles (succès « Sous le chrono »). */
  timer?: boolean
}

export interface SessionExercise extends Omit<ProgramExercise, 'sets'> {
  sets: SessionSet[]
  /** Chaos de Kranos (1.4.9) : nom de l'exercice du programme que celui-ci remplace pour cette séance. */
  chaosFrom?: string
  /** Chaos de Kranos : exercice jamais fait, charge à choisir. */
  chaosNew?: boolean
}

export interface DoneFinisher {
  type: FinisherType
  id: string
  name: string
  items: string[]
}

/** Finisher fait seul, sans séance autour (1.4.7) : compte pour l'XP et les succès finishers. */
export interface SoloFinisher extends DoneFinisher {
  startedAt: number
  endedAt: number
}

export type SessionMode = 'libre' | 'focus'

export interface Session {
  id: string
  programId?: string
  programName: string
  startedAt: number
  endedAt?: number
  exercises: SessionExercise[]
  notes?: string
  finisher?: DoneFinisher
  /** Nombre de séries prévues au départ (depuis la 1.3.13) : une séance est parfaite si toutes sont faites. */
  planned?: number
  /** Exercices dans l'ordre du programme au départ (ids de séance), pour le succès « Psychorigide ». */
  order?: string[]
  /** Mode choisi au départ : libre (tout modifiable) ou focus (charges, validation, remplacement par un similaire). */
  mode?: SessionMode
  /** Séance tirée par le Chaos de Kranos (1.4.9) : accessoires remplacés par des équivalents. */
  chaos?: boolean
}

export interface Rest {
  startedAt: number
  endsAt: number
  label: string
}

/** Étape du minuteur d'intervalles : préparation, travail (une série en durée) ou repos. */
export interface IntervalStep {
  kind: 'prep' | 'work' | 'rest'
  sec: number
  /** Exercice et série validés à la fin d'une étape de travail. */
  exId?: string
  index?: number
  name: string
}

/** Minuteur façon HIIT : les étapes s'enchaînent seules à partir de startedAt (pauses déduites). */
export interface IntervalTimer {
  steps: IntervalStep[]
  startedAt: number
  pausedMs: number
  pausedAt?: number
}

export interface ActiveSession extends Session {
  rest?: Rest
  timer?: IntervalTimer
}

export type Recurrence =
  | { kind: 'once'; date: string }
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: number[] } // 0 = lundi … 6 = dimanche

export interface Routine {
  id: string
  name: string
  time?: string // HH:MM
  recurrence: Recurrence
  createdAt: number
}

export type TaskStatus = 'fait' | 'reporte' | 'saute'

export type FinisherType = 'abdos' | 'dos' | 'pecs' | 'jambes' | 'epaules_bras'

export type ThemeId = 'spartiate' | 'olympe' | 'arene' | 'acier' | 'jade' | 'crepuscule' | 'abysse' | 'givre' | 'lave' | 'sakura' | 'carbone' | 'minimal' | 'vantablack' | 'pompier' | 'neon' | 'lambda' | 'loup' | 'phalange' | 'phenix' | 'nuit' | 'miroir' | 'citrouille' | 'leonidas' | 'immortel' | 'architecte'
/** Thèmes retirés en 1.3.13 (remplacés par le thème spartiate). */
export const OLD_THEMES = ['militaire', 'police', 'gendarmerie', 'forces']

export interface Settings {
  defaultRestSec: number
  /** Alternance semaine A / semaine B. */
  abWeeks: boolean
  /** Un lundi (AAAA-MM-JJ) d'une semaine A : les semaines alternent à partir de là. */
  weekAAnchor: string
  finishersEnabled: boolean
  /** Construction des exercices : guidée (chauffe, travail, hypertrophie) ou libre (séries simples). */
  exerciseMode?: 'guidee' | 'libre'
  /** Mode de séance au départ : demandé à chaque fois (par défaut), ou toujours libre / toujours focus. */
  sessionMode?: 'demander' | SessionMode
  vibrate: boolean
  /** Bips du minuteur d'intervalles (décompte et changement d'étape). */
  timerSound: boolean
  keepAwake: boolean
  name: string
  /** Thème graphique : couleurs, polices et logo. */
  theme: ThemeId
  /** Notifications de séance. */
  notifRestEnd: boolean
  notifOngoing: boolean
  notifIntervals: boolean
  /** Les notifications font vibrer le téléphone. */
  notifVibrate: boolean
  /** Volume des dings joués par l'appli sur le volume média (0 = coupé), entendus même en vibreur. Défaut 80. */
  dingVolume?: number
  /** Rappel quotidien de séance, à l'heure notifDailyTime (HH:MM). */
  notifDaily: boolean
  notifDailyTime: string
  /** Rappel seulement les jours où une séance est prévue au planning. */
  notifDailyPlannedOnly: boolean
  /** Rappel des tâches qui ont une heure fixe. */
  notifRoutines: boolean
  /** Date de la dernière sauvegarde automatique (fichier dans Documents/PETRA). */
  lastBackupAt?: number
  /** Appli PC associée (synchro par le Wi-Fi local). Propre à cet appareil, jamais synchronisé. */
  pc?: PcLink
  /** Succès et XP affichés (oui par défaut). */
  achievements?: boolean
  /** Animations 3D des exercices pendant la séance (oui par défaut, 1.4.0). */
  anim3d?: boolean
  /** Mon matériel (identifiants de src/data/equipment.ts). Absent ou null = pas de filtre (1.4.1) ; null
   * (« Ne plus filtrer ») passe par la synchro, contrairement à undefined. */
  equipment?: string[] | null
  /** Compteurs de quelques succès (secrets, partages…), mis en commun entre téléphone et PC. */
  feats?: Feats
  /** Mode test (caché, propre à l'appareil) : toutes les apparences ouvertes, sans toucher à l'XP ni aux succès. */
  devThemes?: boolean
  /** Kranos, la mascotte guide (oui par défaut). Propre à l'appareil. */
  guide?: boolean
  /** Animations de Kranos au lancement d'une séance (Chaos de Kranos, mode focus ou libre), oui par défaut (1.4.9). */
  kranosShows?: boolean
  /** Bulles de Kranos déjà vues (« tour » = visite guidée, sinon clé d'écran). Propre à l'appareil. */
  guideSeen?: string[]
  /** Défi du jour affiché sur l'accueil (oui par défaut, 1.4.5). */
  defi?: boolean
  /** Difficulté proposée chaque jour (Normale par défaut). */
  defiLevel?: DefiLevel
  /** Éviter la zone déjà chargée par la séance du jour (oui par défaut). */
  defiAvoid?: boolean
  /** Rappel du défi s'il n'est pas fait, à l'heure notifDefiTime (HH:MM). Propre à l'appareil. */
  notifDefi?: boolean
  notifDefiTime?: string
}

/** Difficulté du défi du jour (1.4.5) : elle ne change que les quantités. */
export type DefiLevel = 'simple' | 'normale' | 'difficile'

/** Exercice du défi du jour. */
export interface DefiItem {
  catalogId: string
  name: string
  group: string
  /** Quantité visée : répétitions, ou secondes si `sec` (par côté si `side`). */
  target: number
  /** Quantité « Normale », pour recalculer les autres difficultés. */
  base: number
  sec?: boolean
  side?: boolean
  /** Quantité faite (absente = pas encore fait ; reporté avec « Plus tard »). */
  done?: number
  doneAt?: number
}

/** Défi d'un jour, enregistré dès qu'il est commencé (le tirage ne bouge plus ensuite). */
export interface DefiDay {
  level: DefiLevel
  items: DefiItem[]
  startedAt: number
  /** Tous les exercices faits. */
  doneAt?: number
}

export interface Feats {
  /** Appuis sur l'emblème de l'accueil. */
  logoTaps?: number
  /** Thèmes essayés. */
  themes?: string[]
  /** Thèmes cachés débloqués par un code (Apparence). */
  codes?: string[]
  /** Partages par QR code. */
  shares?: number
  /** 1 dès qu'un appareil a été associé à PCTRA (pour que le PC compte aussi « Base arrière »). */
  paired?: number
}

/** Appli PC associée en scannant son QR code. */
export interface PcLink {
  /** Adresses IP du PC sur le réseau local, la dernière qui a marché en premier. */
  hosts: string[]
  port: number
  token: string
  /** Nom du PC, pour l'affichage. */
  name: string
  lastAt?: number
  /** Message de la dernière synchro ratée (effacé à la suivante réussie). */
  lastError?: string
}

/**
 * Suivi des modifications pour la synchro avec l'appli PC : date de dernière modification et de
 * suppression de chaque élément (« p:<id> » programme, « s:<id> » séance, « r:<id> » routine,
 * « log:<date> », « ov:<date> », « f:<champ> », « set:<réglage> »).
 */
export interface SyncMeta {
  stamps: Record<string, number>
  gone: Record<string, number>
}

/**
 * Version du format des données. À augmenter quand la forme des données change, avec une migration
 * dans store.ts (MIGRATIONS). La synchro avec PCTRA la compare pour prévenir si une appli est en retard.
 */
export const DATA_VERSION = 2

export interface AppData {
  /** Version du format (DATA_VERSION de l'appli qui les a écrites). */
  version: number
  programs: Program[]
  sessions: Session[]
  active?: ActiveSession
  routines: Routine[]
  /** date (AAAA-MM-JJ) → id de routine → statut */
  routineLog: Record<string, Record<string, TaskStatus>>
  /** jour de la semaine (0 = lundi) → id de programme, pour la semaine A */
  weekPlan: Record<number, string | undefined>
  /** Idem pour la semaine B (utilisée seulement si l'alternance A/B est activée). */
  weekPlanB: Record<number, string | undefined>
  /** date → id de programme, ou null pour « repos » ce jour-là */
  planOverrides: Record<string, string | null>
  lastFinisher: Partial<Record<FinisherType, string>>
  /** Finishers personnalisés ; absent tant que l'utilisateur garde ceux par défaut. */
  finishers?: Finisher[]
  settings: Settings
  /** Dates de modification pour fusionner avec l'appli PC (absent tant que rien n'a changé). */
  sync?: SyncMeta
  /** Défis du jour commencés : date (AAAA-MM-JJ) → défi (1.4.5). */
  defis?: Record<string, DefiDay>
  /** Finishers faits seuls, hors séance : id → finisher (1.4.7). */
  soloFinishers?: Record<string, SoloFinisher>
  /** Objectifs de PCTRA (restent sur le PC, ne passent pas par la synchro). */
  goals?: Goal[]
}

/** Objectif sur un exercice chargé : un 1RM estimé ou une charge à soulever (PCTRA 1.2.0). */
export interface Goal {
  id: string
  /** Exercice visé (exerciseKey : fiche du catalogue, sinon nom). */
  key: string
  name: string
  kind: 'e1rm' | 'max'
  /** Cible en kg. */
  target: number
  /** Date visée (AAAA-MM-JJ), facultative. */
  deadline?: string
  createdAt: number
}
