import { useEffect, useRef } from 'react'
import { playShow, type ShowData, type ShowKind } from './kranosAnim'

/** Calque plein écran qui joue une animation de Kranos, puis rend la main. Un appui la passe. */
export function KranosShow({ kind, data, onDone }: { kind: ShowKind; data: ShowData; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const stop = useRef({ v: false })
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const s = { v: false }
    stop.current = s
    const el = ref.current
    if (!el) return
    void playShow(el, kind, data, s).then(() => {
      if (s.v) return
      // Fondu vers le vrai écran.
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).finished.then(() => !s.v && done.current(), () => undefined)
    })
    return () => { s.v = true }
    // Une animation par montage : kind et data sont figés au lancement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="ks" role="button" tabIndex={-1} aria-label="Passer l’animation" onClick={() => { stop.current.v = true; done.current() }}>
      <div ref={ref} style={{ position: 'absolute', inset: 0 }} />
      <span className="ks-skip">Toucher pour passer</span>
    </div>
  )
}

/** Animations de Kranos voulues : réglage (oui par défaut) et pas de demande « moins d'animations » du téléphone. */
export const showsWanted = (setting: boolean | undefined) => setting !== false && !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
