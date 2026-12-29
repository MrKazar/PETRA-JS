/**
 * Animations de Kranos au lancement d'une séance (1.4.9) : Chaos de Kranos (5), mode focus (5), mode libre (5).
 * Une version est tirée au hasard à chaque fois. Toutes celles d'un même mode finissent sur le même écran.
 * Dessin et maquettes : /mnt/project-files/petra-js/apercus/metamorphose/ (animations-kranos.html, focus-libre-kranos.html).
 * DOM et Web Animations seulement : le calque est construit ici, React ne fait que le monter.
 */

export type ShowKind = 'chaos' | 'focus' | 'libre'

export interface ShowItem {
  name: string
  sub: string
  /** Chaos : exercice remplacé. */
  from?: string
  /** Gros exercice qui ne change pas. */
  locked?: boolean
}

export interface ShowFocus {
  name: string
  label: string
  dots: number
  reps: string
  unit: string
  kg?: string
  next?: string
}

export interface ShowData {
  title: string
  before: ShowItem[]
  /** Chaos : la liste tirée. */
  after?: ShowItem[]
  focus?: ShowFocus
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// --- Kranos (même dessin que src/ui/Kranos.tsx, avec des calques d'yeux à basculer) ---
const OUT = 'M100,26 L132,30 L150,46 L157,76 L157,96 L145,98 L142,110 L154,120 L150,140 L138,152 L100,152 L62,152 L50,140 L46,120 L58,110 L55,98 L43,96 L43,76 L50,46 L68,30 L100,26 Z'
const OPEN = 'M100,79 L141,79 L141,95 L126,102 L112,107 L108,152 L100,152 L92,152 L88,107 L74,102 L59,95 L59,79 L100,79 Z'
const CREST = 'M84,32 L86,2 L100,-10 L114,2 L116,32 Z'
const NASAL = 'M95,58 L105,58 L105,104 L100,112 L95,104 Z'
const RIDGE = 'M95,26 L105,26 L105,58 L95,58 Z'
const SLIT = [[60, 80], [92, 80], [92, 104], [74, 101.5], [60, 95]]
const eye = (sc = 1) => SLIT.map(([x, y], i) => `${i ? 'L' : 'M'}${(76 + (x - 76) * 0.52 * sc).toFixed(1)},${(91 + (y - 91) * 0.4 * sc).toFixed(1)}`).join(' ') + ' Z'
const glow = (d: string, tr = '') => `<g transform="${tr}"><path d="${d}" fill="var(--kr-glow)" stroke="var(--kr-glow)" stroke-width="2" filter="url(#ksb)"/><path d="${d}" fill="var(--kr-glow)" stroke="var(--kr-glow)" stroke-width="2" stroke-linejoin="round"/></g>`
const both = (rot = 0, sc = 1) => glow(eye(sc), `rotate(${rot} 76 91)`) + glow(eye(sc), `translate(200,0) scale(-1,1) rotate(${rot} 76 91)`)
const KRANOS = `<svg viewBox="0 -16 200 190"><defs>
<linearGradient id="ksh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--kr-c1)"/><stop offset="1" style="stop-color:var(--kr-c2)"/></linearGradient>
<linearGradient id="ksv" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:var(--kr-c2)"/><stop offset=".45" style="stop-color:var(--kr-c1)"/><stop offset="1" style="stop-color:var(--kr-c2)"/></linearGradient>
<linearGradient id="ksc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:var(--kr-cr2)"/><stop offset=".5" style="stop-color:var(--kr-cr)"/><stop offset="1" style="stop-color:var(--kr-cr2)"/></linearGradient>
<filter id="ksb" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter></defs>
<path d="${CREST}" fill="url(#ksc)" stroke="var(--kr-cr2)" stroke-width="2" stroke-linejoin="round"/>
<path d="M93,30 L93,0 M100,30 L100,-8 M107,30 L107,0" stroke="var(--kr-cr2)" stroke-width="1.8" opacity=".6"/>
<path d="${OUT}" fill="url(#ksh)" stroke="var(--kr-st)" stroke-width="3" stroke-linejoin="round"/>
<path d="${RIDGE}" fill="url(#ksv)" stroke="var(--kr-st)" stroke-width="2"/>
<path d="${OPEN}" fill="var(--kr-dark)"/>
<g class="e-base">${both()}</g>
<g class="e-mot">${both(14, 1.1)}</g>
<g class="e-conc"><path d="M69,92 L83,92 M117,92 L131,92" stroke="var(--kr-glow)" stroke-width="5" stroke-linecap="round"/></g>
<g class="e-wink">${glow(eye())}<path d="M116,93 Q124,85 132,93" stroke="var(--kr-glow)" stroke-width="4.5" fill="none" stroke-linecap="round"/></g>
<g class="ks-band"><path d="M150,62 L184,50 L179,64 Z M150,67 L182,80 L172,86 Z" fill="var(--kr-cr)" stroke="var(--kr-cr2)" stroke-width="2"/><path d="M44,57 L156,57 L157,72 L43,72 Z" fill="var(--kr-cr)" stroke="var(--kr-cr2)" stroke-width="2.4"/></g>
<path d="${NASAL}" fill="url(#ksv)" stroke="var(--kr-st)" stroke-width="2" stroke-linejoin="round"/></svg>`
const HAND = (flip: boolean) => `<svg viewBox="-20 -24 40 48" style="transform:scaleX(${flip ? -1 : 1})"><g transform="rotate(${flip ? -8 : 8})">
<path d="M-11,12 L-11,-8 Q-11,-19 0,-19 Q11,-19 11,-8 L11,12 Q11,17 0,17 Q-11,17 -11,12Z" fill="var(--kr-c1)" stroke="var(--kr-st)" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M-3.6,-18 L-3.6,-7 M3.6,-18 L3.6,-7" stroke="var(--kr-st)" stroke-width="1.8"/>
<path d="M11,0 Q18,-2 17,-9 Q16,-14 11,-11" fill="var(--kr-c1)" stroke="var(--kr-st)" stroke-width="2.2"/></g></svg>`
const LOCK = '<svg class="ks-lock" viewBox="0 0 11 12"><rect x="1" y="5" width="9" height="7" rx="1.5" fill="currentColor"/><path d="M3,5 V3.5 a2.5,2.5 0 0 1 5,0 V5" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>'

// --- Écrans ---
const items = (list: ShowItem[], prev?: ShowItem[], tools = false) =>
  `<ul>${list.map((it) => {
    const chg = prev && it.from
    return `<li${chg ? ' class="chg"' : ''}><span class="n">${esc(it.name)}</span><span class="s">${esc(it.sub)}</span>${chg ? `<span class="was">à la place de : ${esc(it.from!)}</span>` : ''}${it.locked ? LOCK : ''}${tools ? '<span class="tools"><em>Modifier</em><em>+ Série</em><em>Plus tard</em></span>' : ''}</li>`
  }).join('')}</ul>`
const top = (title: string, chip: string) => `<div class="ks-top"><b>${esc(title)}</b><span class="ks-chip">${chip}</span></div>`
const listScreen = (d: ShowData, list: ShowItem[], chip: string, prev?: ShowItem[]) => top(d.title, chip) + items(list.slice(0, 6), prev)
const focusScreen = (d: ShowData) => {
  const f = d.focus!
  return `${top(d.title, 'Focus')}<div class="ks-fc"><div class="in"><span class="s">${esc(f.label)}</span><b class="fn">${esc(f.name)}</b><div class="dots">${Array.from({ length: Math.min(f.dots, 8) }, (_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>
<div class="big">${esc(f.reps)} <small>${esc(f.unit)}</small></div>${f.kg ? `<div class="kg">${esc(f.kg)}</div>` : ''}<div class="val">Valider · Série 1</div></div></div>${f.next ? `<p class="ks-next">Ensuite : ${esc(f.next)}</p>` : '<p class="ks-next"></p>'}`
}
const libreScreen = (d: ShowData) => top(d.title, 'Libre') + items(d.before.slice(0, 4), undefined, true) + '<div class="ks-adds"><em>+ Exercice</em><em>+ Superset</em><em>+ AMRAP</em></div>'

// --- Outils ---
type El = HTMLElement
const an = (el: Element, k: Keyframe[], d: number, o: KeyframeAnimationOptions = {}) => el.animate(k, { duration: d, easing: 'ease-in-out', fill: 'forwards', ...o }).finished.catch(() => undefined)
const rnd = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

interface Ctx {
  root: El
  stage: El
  g: El
  k: El
  h: El[]
  b: El
  a: El
  d: ShowData
  stop: { v: boolean }
  wait: (ms: number) => Promise<void>
}
const rel = (c: Ctx, el: Element) => {
  const p = c.stage.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  return { x: r.left - p.left, y: r.top - p.top, w: r.width, h: r.height }
}
const mood = (c: Ctx, m: '' | 'mot' | 'conc' | 'wink') => { c.k.dataset.m = m }
async function krIn(c: Ctx) {
  const low = c.k.classList.contains('low')
  await an(c.k, [{ transform: `translateY(${low ? 240 : -170}px)` }, { transform: `translateY(${low ? -8 : 8}px)`, offset: 0.75 }, { transform: 'translateY(0)' }], 380, { easing: 'cubic-bezier(.3,.7,.4,1)' })
}
async function krOut(c: Ctx) {
  const low = c.k.classList.contains('low')
  mood(c, 'wink')
  await c.wait(380)
  await an(c.k, [{ transform: 'translateY(0)' }, { transform: `translateY(${low ? 240 : -170}px)` }], 320, { easing: 'ease-in' })
}
const handsIn = (c: Ctx, d = 200) => Promise.all(c.h.map((x) => an(x, [{ opacity: 0 }, { opacity: 1 }], d)))
const handsOut = (c: Ctx, d = 200) => Promise.all(c.h.map((x) => an(x, [{ opacity: 1 }, { opacity: 0 }], d)))
const pop = (a: El) => Promise.all([...a.querySelectorAll('em')].map((e, n) => e.animate([{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.2)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 300, delay: n * 30, easing: 'ease-out', fill: 'backwards' }).finished.catch(() => undefined)))
const flash = (c: Ctx) => c.b.querySelectorAll('li.chg').forEach((li, n) => li.animate([{ background: 'var(--khaki-soft)', borderColor: 'var(--khaki)', transform: 'scale(1.04)' }, { transform: 'scale(1)' }], { duration: 700, delay: n * 70, easing: 'ease-out' }))

// --- Chaos de Kranos : la liste est secouée, puis rendue avec les nouveaux exercices ---
const swap = (c: Ctx) => { c.b.innerHTML = listScreen(c.d, c.d.after ?? c.d.before, 'Chaos', c.d.before) }
const S = 0.6
async function secousse(c: Ctx) {
  const { g, k } = c
  await krIn(c)
  g.classList.add('held'); void handsIn(c)
  await an(g, [{ transform: 'scale(1)' }, { transform: `scale(${S})` }], 260, { easing: 'cubic-bezier(.5,0,.3,1.3)' })
  mood(c, 'mot')
  const f: Keyframe[] = [], kf: Keyframe[] = []
  for (let n = 0; n <= 8; n++) { const s = n % 2 ? 1 : -1, a = n === 0 || n === 8 ? 0 : 1; f.push({ transform: `scale(${S}) translateX(${s * 30 * a}px) rotate(${s * 5 * a}deg)` }); kf.push({ transform: `translateX(${s * 18 * a}px) rotate(${s * 5 * a}deg)` }) }
  setTimeout(() => swap(c), 300)
  await Promise.all([an(g, f, 620, { easing: 'linear' }), an(k, kf, 620, { easing: 'linear' })])
  void handsOut(c, 180)
  await an(g, [{ transform: `scale(${S})` }, { transform: 'scale(1.03)', offset: 0.8 }, { transform: 'scale(1)' }], 320)
  g.classList.remove('held'); flash(c)
  await krOut(c)
}
async function shaker(c: Ctx) {
  const { g, k } = c
  await krIn(c)
  g.classList.add('held'); void handsIn(c)
  await an(g, [{ transform: 'scale(1) rotate(0)' }, { transform: 'scale(.55) rotate(-10deg)' }], 280)
  mood(c, 'mot')
  const f: Keyframe[] = [], kf: Keyframe[] = []
  for (let n = 0; n <= 10; n++) { const y = n === 0 || n === 10 ? 0 : n % 2 ? -42 : 30; f.push({ transform: `scale(.55) rotate(-10deg) translateY(${y}px)` }); kf.push({ transform: `translateY(${y * 0.45}px)` }) }
  setTimeout(() => swap(c), 360)
  await Promise.all([an(g, f, 720, { easing: 'linear' }), an(k, kf, 720, { easing: 'linear' })])
  void handsOut(c, 180)
  await an(g, [{ transform: 'scale(.55) rotate(-10deg)' }, { transform: 'scale(1.03) rotate(1deg)', offset: 0.8 }, { transform: 'scale(1) rotate(0)' }], 340)
  g.classList.remove('held'); flash(c)
  await krOut(c)
}
async function tourbillon(c: Ctx) {
  const { g, k } = c
  await krIn(c)
  g.classList.add('held'); void handsIn(c, 150)
  await an(g, [{ transform: 'scale(1) rotate(0)' }, { transform: 'scale(.5) rotate(0)' }], 260)
  mood(c, 'mot'); void handsOut(c, 120)
  setTimeout(() => swap(c), 420)
  await Promise.all([
    an(g, [{ transform: 'scale(.5) rotate(0)' }, { transform: 'scale(.42) rotate(360deg)', offset: 0.5 }, { transform: 'scale(.5) rotate(720deg)' }], 860, { easing: 'cubic-bezier(.45,0,.55,1)' }),
    an(k, [{ transform: 'rotate(0)' }, { transform: 'translateY(4px) rotate(-12deg)', offset: 0.25 }, { transform: 'rotate(12deg)', offset: 0.75 }, { transform: 'rotate(0)' }], 860),
  ])
  await handsIn(c, 120); void handsOut(c, 180)
  await an(g, [{ transform: 'scale(.5) rotate(720deg)' }, { transform: 'scale(1.03) rotate(720deg)', offset: 0.8 }, { transform: 'scale(1) rotate(720deg)' }], 320)
  g.getAnimations().forEach((x) => x.cancel())
  g.classList.remove('held'); flash(c)
  await krOut(c)
}
async function cartes(c: Ctx) {
  const { g, k, b } = c
  await krIn(c)
  g.classList.add('held'); void handsIn(c)
  await an(g, [{ transform: 'scale(1)' }, { transform: 'scale(.62)' }], 260)
  mood(c, 'mot')
  const lis = [...b.querySelectorAll('li')]
  const out = lis.map((li, n) => {
    if (n === 0) return Promise.resolve()
    const side = n % 2 ? 1 : -1
    return an(li, [{ transform: 'none' }, { transform: `translate(${side * 120}px,${(3 - n) * 14}px) rotate(${side * 18}deg)`, offset: 0.35 }, { transform: `translate(${-side * 120}px,${(n - 3) * 18}px) rotate(${-side * 16}deg)`, offset: 0.7 }, { transform: 'none' }], 900, { delay: n * 40 })
  })
  setTimeout(() => {
    if (c.stop.v) return
    swap(c)
    ;[...b.querySelectorAll('li')].forEach((li, n) => { const side = n % 2 ? 1 : -1; if (n) li.animate([{ transform: `translate(${-side * 120}px,${(n - 3) * 18}px) rotate(${-side * 16}deg)` }, { transform: 'none' }], { duration: 270, delay: n * 40, easing: 'ease-out', fill: 'backwards' }) })
  }, 630)
  await Promise.all([...out, an(k, [{ transform: 'rotate(0)' }, { transform: 'rotate(-10deg)', offset: 0.35 }, { transform: 'rotate(10deg)', offset: 0.7 }, { transform: 'rotate(0)' }], 900)])
  await c.wait(120)
  void handsOut(c, 180)
  await an(g, [{ transform: 'scale(.62)' }, { transform: 'scale(1.03)', offset: 0.8 }, { transform: 'scale(1)' }], 320)
  g.classList.remove('held'); flash(c)
  await krOut(c)
}
async function lancer(c: Ctx) {
  const { g, k } = c
  await krIn(c)
  g.classList.add('held'); void handsIn(c)
  await an(g, [{ transform: 'scale(1)' }, { transform: 'scale(.55) translateY(60px)' }], 280)
  mood(c, 'mot')
  await an(k, [{ transform: 'translateY(0)' }, { transform: 'translateY(14px)' }], 120)
  void handsOut(c, 100)
  setTimeout(() => swap(c), 420)
  await Promise.all([
    an(g, [{ transform: 'scale(.55) translateY(60px) rotateX(0)' }, { transform: 'scale(.5) translateY(-260px) rotateX(360deg)', offset: 0.5, easing: 'ease-in' }, { transform: 'scale(.55) translateY(60px) rotateX(720deg)' }], 900, { easing: 'ease-out' }),
    an(k, [{ transform: 'translateY(14px)' }, { transform: 'translateY(0)', offset: 0.3 }, { transform: 'translateY(0)', offset: 0.85 }, { transform: 'translateY(12px)' }], 900),
  ])
  void handsIn(c, 80)
  await an(k, [{ transform: 'translateY(12px)' }, { transform: 'translateY(0)' }], 150)
  void handsOut(c, 180)
  await an(g, [{ transform: 'scale(.55) translateY(60px) rotateX(720deg)' }, { transform: 'scale(1.03) translateY(0) rotateX(720deg)', offset: 0.8 }, { transform: 'scale(1) translateY(0) rotateX(720deg)' }], 340)
  g.getAnimations().forEach((x) => x.cancel())
  g.classList.remove('held'); flash(c)
  await krOut(c)
}

// --- Mode focus : tout finit sur la carte focus, qui grandit depuis le premier exercice ---
async function toFocusCard(c: Ctx) {
  const { b, a } = c
  const li = b.querySelector('li'), fc = a.querySelector('.ks-fc') as El, inn = fc.querySelector('.in') as El, nx = a.querySelector('.ks-next') as El
  if (!li) { a.style.opacity = '1'; b.style.opacity = '0'; return }
  const r1 = li.getBoundingClientRect(), r2 = fc.getBoundingClientRect()
  const from = `translate(${r1.left - r2.left}px,${r1.top - r2.top}px) scale(${r1.width / r2.width},${r1.height / r2.height})`
  inn.style.opacity = '0'; nx.style.opacity = '0'; a.style.opacity = '1'
  void an(b, [{ opacity: 1 }, { opacity: 0 }], 180)
  await an(fc, [{ transform: from }, { transform: 'none' }], 420, { easing: 'cubic-bezier(.3,0,.2,1)' })
  void an(inn, [{ opacity: 0 }, { opacity: 1 }], 220)
  await an(nx, [{ opacity: 0 }, { opacity: 1 }], 220)
}
const isolate = (c: Ctx, d = 350) => { c.b.querySelector('li')?.classList.add('lit'); return an(c.b.querySelector('.ks-dim')!, [{ opacity: 0 }, { opacity: 1 }], d) }

async function bandeau(c: Ctx) {
  await krIn(c)
  c.k.classList.add('band')
  await an(c.k.querySelector('.ks-band')!, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 320, { easing: 'cubic-bezier(.3,1.4,.5,1)' })
  mood(c, 'mot')
  void an(c.k, [{ transform: 'translateY(0)' }, { transform: 'translateY(-8px)' }, { transform: 'translateY(0)' }], 220)
  await isolate(c, 400)
  await c.wait(150)
  await toFocusCard(c)
  await krOut(c)
}
async function projecteur(c: Ctx) {
  await krIn(c)
  mood(c, 'mot')
  const beam = c.stage.querySelector('.ks-beam') as unknown as SVGSVGElement
  const li = c.b.querySelector('li')
  if (li) {
    const r = rel(c, li), kr = rel(c, c.k)
    const ex = kr.x + kr.w / 2, ey = kr.y + kr.h * 0.58
    beam.querySelector('polygon')!.setAttribute('points', `${ex - 14},${ey} ${ex + 14},${ey} ${r.x + r.w},${r.y + r.h - 4} ${r.x},${r.y + r.h - 4}`)
    beam.style.transformOrigin = `${ex}px ${ey}px`
  }
  void isolate(c, 300)
  await an(beam, [{ opacity: 0, transform: 'scaleY(0)' }, { opacity: 1, transform: 'scaleY(1)' }], 320, { easing: 'ease-out' })
  await an(beam, [{ opacity: 1 }, { opacity: 0.6 }, { opacity: 1 }, { opacity: 0.8 }, { opacity: 1 }], 400, { easing: 'linear' })
  void an(beam, [{ opacity: 1 }, { opacity: 0 }], 250)
  await toFocusCard(c)
  await krOut(c)
}
async function viseur(c: Ctx) {
  await krIn(c)
  mood(c, 'conc')
  const ret = c.stage.querySelector('.ks-ret') as El
  const lis = [...c.b.querySelectorAll('li')]
  const at = (n: number, s = 56) => { const r = rel(c, lis[Math.min(n, lis.length - 1)]); return { left: `${r.x + r.w / 2 - s / 2}px`, top: `${r.y + r.h / 2 - s / 2}px`, width: `${s}px`, height: `${s}px` } }
  if (lis.length) {
    await an(ret, [{ ...at(4), opacity: 0, transform: 'scale(1.6)' }, { ...at(4), opacity: 1, transform: 'scale(1)' }], 250)
    await an(ret, [at(4), at(2)], 380)
    await an(ret, [at(2), at(3)], 260)
    await an(ret, [at(3), at(0)], 420, { easing: 'cubic-bezier(.4,0,.2,1)' })
    const r = rel(c, lis[0])
    ret.classList.add('lock')
    await an(ret, [at(0), { left: `${r.x - 4}px`, top: `${r.y - 4}px`, width: `${r.w + 8}px`, height: `${r.h + 8}px` }], 220, { easing: 'cubic-bezier(.3,1.5,.5,1)' })
  }
  await isolate(c, 300)
  void an(ret, [{ opacity: 1 }, { opacity: 0 }], 180)
  await toFocusCard(c)
  await krOut(c)
}
async function aspiration(c: Ctx) {
  await krIn(c)
  const kr = rel(c, c.k), cx = kr.x + kr.w / 2, cy = kr.y + kr.h * 0.55
  await an(c.k, [{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }], 300)
  mood(c, 'mot')
  const lis = [...c.b.querySelectorAll('li')].slice(1).reverse()
  await Promise.all([
    an(c.k, [{ transform: 'scale(1.15)' }, { transform: 'scale(1.15) translateY(-3px)' }, { transform: 'scale(1.15)' }], 700, { easing: 'linear' }),
    ...lis.map((li, n) => { const r = rel(c, li); return an(li, [{ transform: 'none', opacity: 1 }, { transform: `translate(${cx - (r.x + r.w / 2)}px,${cy - (r.y + r.h / 2)}px) scale(.05) rotate(${n % 2 ? 40 : -40}deg)`, opacity: 0 }], 420, { delay: n * 70, easing: 'cubic-bezier(.6,0,.9,.4)' }) }),
  ])
  await an(c.k, [{ transform: 'scale(1.15)' }, { transform: 'scale(1)' }], 200)
  await isolate(c, 250)
  await toFocusCard(c)
  await krOut(c)
}
async function chute(c: Ctx) {
  await krIn(c)
  mood(c, 'mot')
  await an(c.k, [{ transform: 'none' }, { transform: 'translateY(14px)' }, { transform: 'translateY(-30px)' }, { transform: 'none' }], 380, { easing: 'cubic-bezier(.5,0,.3,1)' })
  void an(c.g, [{ transform: 'none' }, { transform: 'translateY(6px)' }, { transform: 'translateY(-3px)' }, { transform: 'none' }], 260)
  const lis = [...c.b.querySelectorAll('li')]
  if (lis[0]) void an(lis[0], [{ transform: 'none' }, { transform: 'rotate(-2deg)' }, { transform: 'rotate(1.5deg)' }, { transform: 'none' }], 500)
  const H = c.stage.clientHeight + 100
  await Promise.all(lis.slice(1).reverse().map((li, n) => an(li, [{ transform: 'none' }, { transform: `translateY(-8px) rotate(${n % 2 ? 3 : -3}deg)`, offset: 0.2 }, { transform: `translateY(${H}px) rotate(${n % 2 ? 28 : -28}deg)` }], 520, { delay: n * 90, easing: 'cubic-bezier(.5,0,1,.6)' })))
  await isolate(c, 250)
  await toFocusCard(c)
  await krOut(c)
}

// --- Mode libre : tout finit sur la séance avec ses outils ---
async function dechire(c: Ctx) {
  const { g, b, a, h } = c
  await krIn(c)
  mood(c, 'mot')
  h[0].style.cssText = 'top:calc(var(--safe-top) + 2px);left:4px;margin:0'
  h[1].style.cssText = 'top:calc(var(--safe-top) + 2px);right:4px;margin:0'
  await Promise.all(h.map((x) => an(x, [{ opacity: 0, transform: 'translateY(-30px)' }, { opacity: 1, transform: 'none' }], 220)))
  const L = b.cloneNode(true) as El, R = b.cloneNode(true) as El
  L.className = 'ks-screen ks-half hl'; R.className = 'ks-screen ks-half hr'
  L.append(h[0]); R.append(h[1]); g.append(L, R)
  b.style.opacity = '0'; a.style.opacity = '1'
  a.querySelectorAll('em').forEach((e) => ((e as El).style.opacity = '0'))
  const steps = [0, 0.25, 0.5, 0.75, 1]
  await Promise.all([
    an(L, steps.map((s) => ({ transform: `translate(${-s * 12}px,${s * 6}px) rotate(${-s * 6}deg)` })), 620, { easing: 'steps(5,end)' }),
    an(R, steps.map((s) => ({ transform: `translate(${s * 12}px,${s * 6}px) rotate(${s * 6}deg)` })), 620, { easing: 'steps(5,end)' }),
    an(c.k, [{ transform: 'none' }, { transform: 'translateY(4px) rotate(-3deg)' }, { transform: 'translateY(4px) rotate(3deg)' }, { transform: 'none' }], 620),
  ])
  L.classList.add('ball'); R.classList.add('ball')
  await Promise.all([
    an(L, [{ transform: 'translate(-12px,6px) rotate(-6deg)' }, { transform: 'translate(30px,-80px) rotate(-200deg) scale(.22)' }], 320, { easing: 'ease-in' }),
    an(R, [{ transform: 'translate(12px,6px) rotate(6deg)' }, { transform: 'translate(-30px,-80px) rotate(200deg) scale(.22)' }], 320, { easing: 'ease-in' }),
  ])
  L.style.zIndex = R.style.zIndex = '0'
  await Promise.all([
    an(c.k, [{ transform: 'none' }, { transform: 'translateY(-6px) rotate(-14deg)', offset: 0.4 }, { transform: 'none' }], 560),
    an(L, [{ transform: 'translate(30px,-80px) rotate(-200deg) scale(.22)' }, { transform: 'translate(-70px,-240px) rotate(-420deg) scale(.15)', offset: 0.6 }, { transform: 'translate(-150px,-300px) rotate(-560deg) scale(.1)', opacity: 0 }], 560, { easing: 'ease-out' }),
    an(R, [{ transform: 'translate(-30px,-80px) rotate(200deg) scale(.22)' }, { transform: 'translate(-40px,-260px) rotate(380deg) scale(.15)', offset: 0.6 }, { transform: 'translate(-110px,-320px) rotate(520deg) scale(.1)', opacity: 0 }], 600, { easing: 'ease-out', delay: 70 }),
  ])
  a.querySelectorAll('em').forEach((e) => ((e as El).style.opacity = ''))
  await pop(a)
  await krOut(c)
}
async function outils(c: Ctx) {
  const { b, a, h } = c
  await krIn(c)
  mood(c, 'mot')
  const kr = rel(c, c.k)
  h[0].style.cssText = `top:${kr.y + kr.h * 0.6}px;left:${kr.x - 20}px;margin:0`
  h[1].style.cssText = `top:${kr.y + kr.h * 0.6}px;left:${kr.x + kr.w - 14}px;right:auto;margin:0`
  await Promise.all(h.map((x) => an(x, [{ opacity: 0 }, { opacity: 1 }], 150)))
  await Promise.all([an(h[0], [{ transform: 'none' }, { transform: 'translateX(34px)' }, { transform: 'translateX(30px)' }], 200), an(h[1], [{ transform: 'none' }, { transform: 'translateX(-34px)' }, { transform: 'translateX(-30px)' }], 200)])
  void an(c.k, [{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }], 200)
  h.forEach((x) => void an(x, [{ opacity: 1 }, { opacity: 0 }], 200))
  const ems = [...a.querySelectorAll('em')] as El[]
  ems.forEach((e) => (e.style.opacity = '0'))
  await Promise.all([an(b, [{ opacity: 1 }, { opacity: 0 }], 250), an(a, [{ opacity: 0 }, { opacity: 1 }], 250)])
  const cx = kr.x + kr.w / 2, cy = kr.y + kr.h / 2
  await Promise.all(ems.map((e, n) => {
    const r = rel(c, e), dx = cx - (r.x + r.w / 2), dy = cy - (r.y + r.h / 2)
    return e.animate([{ transform: `translate(${dx}px,${dy}px) scale(.3) rotate(${n % 2 ? -90 : 90}deg)`, opacity: 1 }, { transform: `translate(${dx * 0.3}px,${dy * 0.3 - 30}px) scale(.9) rotate(${n % 2 ? -20 : 20}deg)`, opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: n * 45, easing: 'ease-out', fill: 'both' }).finished.catch(() => undefined)
  }))
  ems.forEach((e) => { e.getAnimations().forEach((x) => x.cancel()); e.style.opacity = '' })
  await krOut(c)
}
async function retournees(c: Ctx) {
  const { b, a } = c
  await krIn(c)
  mood(c, 'mot')
  await an(c.k, [{ transform: 'none' }, { transform: 'scale(1.1) rotate(-6deg)' }, { transform: 'none' }], 220)
  await Promise.all([...b.querySelectorAll('li')].map((li, n) => an(li, [{ transform: 'perspective(500px) rotateX(0)' }, { transform: 'perspective(500px) rotateX(90deg)' }], 220, { delay: n * 60, easing: 'ease-in' })))
  b.style.opacity = '0'; a.style.opacity = '1'
  const al = [...a.querySelectorAll('li'), a.querySelector('.ks-adds')!]
  await Promise.all(al.map((li, n) => li.animate([{ transform: 'perspective(500px) rotateX(-90deg)' }, { transform: 'perspective(500px) rotateX(0)' }], { duration: 260, delay: n * 60, easing: 'ease-out', fill: 'backwards' }).finished.catch(() => undefined)))
  await krOut(c)
}
async function brise(c: Ctx) {
  const { b, a } = c
  await krIn(c)
  mood(c, 'mot')
  const w = c.stage.querySelector('.ks-wind')!
  await an(c.k, [{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }], 250)
  void an(w, [{ opacity: 0, transform: 'translateX(-60px)' }, { opacity: 1, transform: 'translateX(0)', offset: 0.4 }, { opacity: 0, transform: 'translateX(80px)' }], 900, { easing: 'linear' })
  void an(c.k, [{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], 700)
  const sway = (n: number) => [0, 1, 2, 3].map((j) => ({ transform: `translate(${(j % 2 ? 1 : -1) * (10 + n * 2)}px,${-6 * j}px) rotate(${(j % 2 ? 1 : -1) * (3 + (n % 3))}deg)` }))
  await Promise.all([...b.querySelectorAll('li')].map((li, n) => an(li, [{ transform: 'none', opacity: 1 }, ...sway(n), { transform: 'translate(40px,-40px) rotate(8deg)', opacity: 0 }], 700, { delay: n * 40 })))
  b.style.opacity = '0'; a.style.opacity = '1'
  const al = [...a.querySelectorAll('li'), a.querySelector('.ks-adds')!]
  await Promise.all(al.map((li, n) => li.animate([{ transform: 'translate(-40px,-50px) rotate(-8deg)', opacity: 0 }, { transform: 'translate(8px,-10px) rotate(3deg)', opacity: 1, offset: 0.6 }, { transform: 'translate(-3px,0) rotate(-1deg)', offset: 0.85 }, { transform: 'none', opacity: 1 }], { duration: 600, delay: n * 60, easing: 'ease-out', fill: 'backwards' }).finished.catch(() => undefined)))
  await krOut(c)
}
async function tampon(c: Ctx) {
  const { g, b, a } = c
  const sp = c.stage.querySelector('.ks-stamp')!
  await krIn(c)
  mood(c, 'mot')
  await an(c.k, [{ transform: 'none' }, { transform: 'translateY(-12px)' }], 200)
  void an(c.k, [{ transform: 'translateY(-12px)' }, { transform: 'translateY(10px)' }, { transform: 'none' }], 250)
  await an(sp, [{ opacity: 0, transform: 'translate(-50%,-50%) rotate(-14deg) scale(2.6)' }, { opacity: 1, transform: 'translate(-50%,-50%) rotate(-14deg) scale(1)' }], 220, { easing: 'cubic-bezier(.6,0,1,1)' })
  void an(g, [{ transform: 'none' }, { transform: 'scale(.97)' }, { transform: 'scale(1.01)' }, { transform: 'none' }], 260)
  await c.wait(450)
  await Promise.all([an(b, [{ opacity: 1 }, { opacity: 0 }], 300), an(a, [{ opacity: 0 }, { opacity: 1 }], 300), an(sp, [{ opacity: 1, transform: 'translate(-50%,-50%) rotate(-14deg) scale(1)' }, { opacity: 0, transform: 'translate(-50%,-50%) rotate(-14deg) scale(1.15)' }], 400)])
  await pop(a)
  await krOut(c)
}

export const SHOWS: Record<ShowKind, ((c: Ctx) => Promise<void>)[]> = {
  chaos: [secousse, shaker, tourbillon, cartes, lancer],
  focus: [bandeau, projecteur, viseur, aspiration, chute],
  libre: [dechire, outils, retournees, brise, tampon],
}

/** Joue une animation tirée au hasard dans root. stop.v = true l'abrège (les attentes rendent la main tout de suite). */
export async function playShow(root: El, kind: ShowKind, d: ShowData, stop: { v: boolean }): Promise<void> {
  root.innerHTML = `<div class="ks-stage"><div class="ks-grip"><div class="ks-screen ks-after"></div><div class="ks-screen ks-before"></div>
<div class="ks-hand l">${HAND(false)}</div><div class="ks-hand r">${HAND(true)}</div></div>
<svg class="ks-beam"><defs><linearGradient id="ksg" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="var(--kr-glow)" stop-opacity=".75"/><stop offset="1" stop-color="var(--kr-glow)" stop-opacity=".12"/></linearGradient></defs><polygon fill="url(#ksg)"/></svg>
<div class="ks-ret"><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><svg class="x" viewBox="0 0 40 40"><circle cx="20" cy="20" r="11"/><path d="M20,2 V12 M20,28 V38 M2,20 H12 M28,20 H38"/></svg></div>
<div class="ks-stamp">Libre</div>
<svg class="ks-wind" viewBox="0 0 234 484" preserveAspectRatio="none"><path d="M-20,150 Q60,130 120,160 T260,150"/><path d="M-20,250 Q70,230 130,260 T260,245"/><path d="M-20,350 Q60,330 120,360 T260,350"/></svg>
<div class="ks-kr${kind === 'focus' ? ' low' : ''}">${KRANOS}</div></div>`
  const stage = root.firstElementChild as El
  const q = (s: string) => stage.querySelector(s) as El
  const b = q('.ks-before'), a = q('.ks-after')
  const chip = kind === 'chaos' ? 'Chaos' : `0 / ${d.before.length}`
  b.innerHTML = listScreen(d, d.before, chip) + '<div class="ks-dim"></div>'
  a.innerHTML = kind === 'focus' && d.focus ? focusScreen(d) : kind === 'libre' ? libreScreen(d) : ''
  const c: Ctx = {
    root, stage, g: q('.ks-grip'), k: q('.ks-kr'), h: [...stage.querySelectorAll('.ks-hand')] as El[], b, a, d, stop,
    wait: (ms) => new Promise((r) => { if (stop.v) r(); else setTimeout(r, ms) }),
  }
  const run = kind === 'focus' && !d.focus ? null : rnd(SHOWS[kind])
  if (run) await run(c)
}
