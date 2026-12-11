import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { NavContext, type Nav, type Route, type Tab } from './nav'
import { getData, useData } from './data/store'
import { computeReminders } from './logic/reminders'
import { scheduleReminders, setDingVolume, setNotifVibration } from './logic/native'
import { dateKey } from './logic/util'
import { ToastHost, pressable } from './ui/kit'
import { StorageAlert } from './ui/StorageAlert'
import { Splash } from './ui/Splash'
import { GuideHost } from './ui/Guide'
import { IconBody, IconBook, IconChart, IconDumbbell, IconFlame, IconSettings, IconToday } from './ui/icons'
import { TodayScreen } from './screens/Today'
import { ProgramsScreen } from './screens/Programs'
import { ProgramDetailScreen } from './screens/ProgramDetail'
import { RoutinesScreen } from './screens/Routines'
import { ExercisesScreen } from './screens/Exercises'
import { FinishersScreen } from './screens/Finishers'
import { SettingsScreen, SettingsSectionScreen } from './screens/Settings'
import { WorkoutScreen } from './screens/Workout'
import { HistoryScreen, SessionDetailScreen } from './screens/History'
import { RecordsScreen } from './screens/Records'
import { AchievementsScreen } from './screens/Achievements'
import { AppearanceScreen } from './screens/Appearance'
import { ProgressScreen } from './screens/Progress'
import { BodyScreen } from './screens/Body'
import { StatsScreen } from './screens/Stats'
import { formatClock } from './logic/util'
import { useNow } from './ui/useNow'
import { checkOnLaunch } from './logic/updates'
import { listenRestNotification } from './logic/actions'
import { activeTheme, applyTheme, themeOf } from './ui/theme'
import { progress } from './logic/level'
import { syncAppIcon } from './logic/appIcon'
import { autoSync, startLiveSync } from './logic/pcsync'
import { desktop, isDesktop, startDesktop, useUpdateState } from './logic/desktop'

const ALL_TABS: { tab: Tab; label: string; Icon: typeof IconToday; pc?: boolean }[] = [
  { tab: 'today', label: 'Aujourd’hui', Icon: IconToday },
  { tab: 'programs', label: 'Programmes', Icon: IconDumbbell },
  { tab: 'body', label: 'Corps', Icon: IconBody, pc: true },
  { tab: 'stats', label: 'Graphiques', Icon: IconChart, pc: true },
  { tab: 'exercises', label: 'Exercices', Icon: IconBook },
  { tab: 'finishers', label: 'Finishers', Icon: IconFlame },
  { tab: 'settings', label: 'Paramètres', Icon: IconSettings },
]
/** Le schéma du corps et les graphiques n'existent que dans PCTRA. */
const TABS = ALL_TABS.filter((t) => !t.pc || isDesktop).map((t) => (isDesktop && t.tab === 'today' ? { ...t, label: 'Accueil' } : t))

export default function App() {
  const [stack, setStack] = useState<Route[]>([{ name: 'today' }])
  const stackRef = useRef(stack)
  useEffect(() => {
    stackRef.current = stack
  }, [stack])
  const data = useData()

  const nav: Nav = useMemo(
    () => ({
      route: stack[stack.length - 1],
      push: (r) => setStack((s) => [...s, r]),
      pop: () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)),
      reset: (r) => setStack([r]),
      replace: (r) => setStack((s) => [...s.slice(0, -1), r]),
    }),
    [stack],
  )

  const handleBack = useCallback(() => {
    const ev = new Event('petra:back', { cancelable: true })
    window.dispatchEvent(ev)
    if (ev.defaultPrevented) return
    const s = stackRef.current
    if (s.length > 1) setStack(s.slice(0, -1))
    else if (s[0].name !== 'today') setStack([{ name: 'today' }])
    else if (Capacitor.isNativePlatform()) CapApp.minimizeApp()
  }, [])

  useEffect(() => {
    if (isDesktop) {
      startDesktop()
      return
    }
    // Synchro instantanée avec PCTRA (thème, programmes…) tant que l'appli est ouverte, téléphone compris.
    startLiveSync()
    if (Capacitor.isNativePlatform()) {
      listenRestNotification()
      checkOnLaunch()
      autoSync()
      // Synchro avec le PC aussi quand on revient dans l'appli.
      const sub = CapApp.addListener('resume', autoSync)
      return () => {
        sub.then((h) => h.remove())
      }
    }
  }, [])

  // Rappels (séance du jour, tâches à heure fixe) reprogrammés quand le planning ou les réglages changent.
  const st = data.settings
  setNotifVibration(st.notifVibrate)
  setDingVolume(st.dingVolume ?? 80)
  const reminderKey = JSON.stringify([st.notifVibrate, st.notifDaily, st.notifDailyTime, st.notifDailyPlannedOnly, st.notifRoutines, st.notifDefi, st.notifDefiTime, st.defi, data.defis?.[dateKey()]?.doneAt, st.abWeeks, st.weekAAnchor, data.routines, data.weekPlan, data.weekPlanB, data.planOverrides, data.programs.map((p) => [p.id, p.name]), data.sessions[0]?.startedAt, dateKey()])
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const id = window.setTimeout(() => scheduleReminders(computeReminders(getData())), 800)
    return () => window.clearTimeout(id)
  }, [reminderKey])

  const theme = activeTheme({ ...data.settings, ...progress(data) }).id
  // Avant l'affichage (pas après) : jamais une image avec les couleurs d'un autre thème.
  useLayoutEffect(() => {
    applyTheme(theme)
    syncAppIcon(theme, themeOf(theme).swatches[0])
    desktop?.setTheme?.(theme, themeOf(theme).swatches[0])
  }, [theme])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const sub = CapApp.addListener('backButton', handleBack)
    return () => {
      sub.then((h) => h.remove())
    }
  }, [handleBack])

  const route = nav.route
  const rootTab = stack[0].name as Tab
  const showTabs = route.name !== 'workout'

  return (
    <NavContext.Provider value={nav}>
      <div className={`app${isDesktop ? ' desktop' : ''}`}>
        <Screen route={route} key={JSON.stringify(route)} />
        <Splash />
        {data.active && route.name !== 'workout' && <LiveBanner name={data.active.programName} startedAt={data.active.startedAt} restEnd={data.active.rest?.endsAt} onOpen={() => nav.push({ name: 'workout' })} />}
        {isDesktop && <PctraUpdateBanner />}
        {showTabs && (
          <nav className="tabbar">
            {isDesktop && <div className="tabbar-brand">PCTRA</div>}
            {TABS.map(({ tab, label, Icon }) => (
              <button key={tab} data-tab={tab} className={`tab${rootTab === tab ? ' on' : ''}`} onClick={() => nav.reset({ name: tab })}>
                <span className="pill">
                  <Icon />
                  {isDesktop && label}
                </span>
                {!isDesktop && label}
              </button>
            ))}
          </nav>
        )}
        <GuideHost />
        <StorageAlert />
        <ToastHost />
      </div>
    </NavContext.Provider>
  )
}

/** PCTRA : la nouvelle version est téléchargée, elle s'installe à la fermeture ou tout de suite. */
function PctraUpdateBanner() {
  const update = useUpdateState()
  if (update.kind !== 'ready') return null
  return (
    <div className="update-banner">
      <span className="grow">PCTRA {update.version} est prête. Elle s’installera à la fermeture.</span>
      <button className="btn sm primary" onClick={() => desktop?.installUpdate()}>Redémarrer maintenant</button>
    </div>
  )
}

function LiveBanner({ name, startedAt, restEnd, onOpen }: { name: string; startedAt: number; restEnd?: number; onOpen: () => void }) {
  const now = useNow(1000)
  const resting = restEnd != null && restEnd > now
  return (
    <div className="live-banner" {...pressable(onOpen)}>
      <span className="dot" />
      <span className="grow ellipsis">{name}</span>
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{resting ? `Repos ${formatClock((restEnd - now) / 1000)}` : formatClock((now - startedAt) / 1000)}</span>
    </div>
  )
}

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'today':
      return <TodayScreen />
    case 'programs':
      return <ProgramsScreen />
    case 'program':
      return <ProgramDetailScreen id={route.id} />
    case 'exercises':
      return <ExercisesScreen />
    case 'finishers':
      return <FinishersScreen />
    case 'settings':
      return <SettingsScreen />
    case 'routines':
      return <RoutinesScreen />
    case 'workout':
      return <WorkoutScreen />
    case 'history':
      return <HistoryScreen />
    case 'session':
      return <SessionDetailScreen id={route.id} />
    case 'records':
      return <RecordsScreen />
    case 'achievements':
      return <AchievementsScreen />
    case 'appearance':
      return <AppearanceScreen />
    case 'settingsSection':
      return <SettingsSectionScreen section={route.section} />
    case 'progress':
      return <ProgressScreen id={route.id} />
    case 'body':
      return <BodyScreen />
    case 'stats':
      return <StatsScreen />
  }
}
