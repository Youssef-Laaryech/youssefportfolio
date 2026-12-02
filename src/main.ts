import '@fontsource/instrument-serif/400.css'
import '@fontsource-variable/inter'
import '@fontsource/jetbrains-mono/400.css'
import './style.css'

import gsap from 'gsap'
import Lenis from 'lenis'
import { days, profile, TEAM_NAME } from './content'
import { Flood } from './gl/flood'
import { Stage, webgl2Available } from './gl/stage'
import { href, page, parse, type Route } from './pages'
import { Director } from './scene'
import { initCursor } from './ui/cursor'
import { Terminal } from './ui/terminal'

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)]
const pad = (n: number) => String(n).padStart(2, '0')

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const hasGL = webgl2Available()
const FONT = '"Instrument Serif"'
const lit = days.map((d) => d.done)
// which side each finished day is on: the hall tints its edge light by team on /days
const teams = days.map((d) => (d.team === 'red' ? 1 : d.team === 'blue' ? -1 : 0))

history.scrollRestoration = 'manual'

/* ============ scroll (inside a page) ============ */

const lenis = new Lenis({ autoRaf: false, lerp: reduced ? 1 : 0.1, smoothWheel: !reduced })
gsap.ticker.add((t) => lenis.raf(t * 1000))
gsap.ticker.lagSmoothing(0)
lenis.stop()

/* ============ the page ============ */

const pageEl = $('#page')
let route: Route = parse(location.pathname, location.hash)
let mode: 'loading' | 'released' | 'sealed' = 'loading'

const io = new IntersectionObserver(
  (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) } }),
  { threshold: 0.1, rootMargin: '0px 0px -6% 0px' },
)

/** Put a page into the DOM (hidden until `reveal`). */
function mount(r: Route) {
  const p = page(r)
  route = r
  pageEl.innerHTML = p.html
  document.title = p.title
  document.body.dataset.scene = p.scene
  for (const a of $$('[data-key]')) {
    if (a.dataset.key === p.nav) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
  lenis.scrollTo(0, { immediate: true, force: true })
  scrollTo(0, 0)
  tickClock()
  return p
}

/** Bring the page's text in, top to bottom. */
function reveal(delay = 0) {
  const els = $$('.rv', pageEl)
  els.forEach((el, i) => {
    el.style.transitionDelay = `${delay + Math.min(i, 8) * 0.06}s`
    // what is already on screen comes in now; the rest as it scrolls into view
    if (el.getBoundingClientRect().top < innerHeight) el.classList.add('is-in')
    else io.observe(el)
  })
  if ($('.detail__chain', pageEl)) cutAnimation(delay)
  $<HTMLElement>('[tabindex="-1"]', pageEl)?.focus({ preventScroll: true })
}

/** Writeup page: a line is cut down the kill chain, lighting each step as it passes. */
function cutAnimation(delay: number) {
  const chain = $('.detail__chain', pageEl)
  const steps = $$('.detail__step', pageEl)
  const total = 0.38 * steps.length + 0.3
  const tl = gsap.timeline({ delay: delay + 0.2 })
  tl.fromTo($('.detail__cut', pageEl), { scaleY: 0 }, { scaleY: 1, duration: total, ease: 'none' }, 0)
  steps.forEach((s) => tl.call(() => s.classList.add('is-cut'), [], (s.offsetTop / chain.offsetHeight) * total + 0.05))
  gsap.fromTo($('.detail__name', pageEl), { yPercent: 30, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.2, ease: 'expo.out', delay })
}

/* the clock on the index */
const clockFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: profile.timeZone })
function tickClock() {
  const el = document.querySelector<HTMLElement>('[data-clock]')
  if (el) el.textContent = clockFmt.format(new Date())
}
setInterval(tickClock, 20_000)

/* ============ the stage ============ */

let stage: Stage | null = null
let director: Director | null = null
const flood = new Flood($('#flood'))

const sealEl = $('#seal')
const holdBtn = $<HTMLButtonElement>('.seal__hold')
const loadState = { p: 0 }
function setLoad(p: number) {
  gsap.to(loadState, {
    p, duration: 0.6, ease: 'power2.out',
    onUpdate: () => {
      $('.seal__fill').style.transform = `scaleY(${loadState.p})`
      const c = document.querySelector('.seal__count')
      if (c) c.textContent = pad(Math.round(loadState.p * 100))
    },
  })
}

let readyPromise: Promise<void> | null = null
function prepare() {
  if (readyPromise) return readyPromise
  readyPromise = (async () => {
    setLoad(0.12)
    await Promise.race([document.fonts.load(`400 200px ${FONT}`), new Promise((r) => setTimeout(r, 2500))])
    setLoad(0.4)
    stage = new Stage($('#stage'), lit, FONT, teams)
    director = new Director(stage)
    // dev-only handles for review and for recording the reel (art/reel/record.js)
    if (import.meta.env.DEV) Object.assign(window, { __stage: stage, __director: director, __lenis: lenis, __gsap: gsap, __go: go })
    setLoad(0.75)
    await stage.warm()
    setLoad(1)
    await new Promise((r) => setTimeout(r, 500))
  })()
  return readyPromise
}

/** Hold the button (or Space / Enter) until the blade sinks. A plain click works too. */
function waitForHold() {
  return new Promise<void>((resolve) => {
    holdBtn.disabled = false
    $('.seal__hold-label').textContent = 'Hold to enter'
    holdBtn.focus({ preventScroll: true })
    const line = $('.seal__line')
    const ripples = $$('.seal__ripples i')
    const h = { v: 0 }
    let tween: gsap.core.Tween | null = null
    let done = false
    let pressedAt = 0
    const paint = () => {
      line.style.transform = `translate(-50%, ${h.v * 40}vh)`
      line.style.clipPath = `inset(0 0 ${h.v * 100}% 0)`
      ripples.forEach((r, i) => { r.style.opacity = String(h.v * (0.5 - i * 0.12)); r.style.transform = `translate(-50%,-50%) scale(${h.v * (0.25 + i * 0.12)})` })
    }
    const down = () => {
      if (done) return
      pressedAt = performance.now()
      tween?.kill()
      tween = gsap.to(h, { v: 1, duration: 1.1 * (1 - h.v), ease: 'power1.in', onUpdate: paint, onComplete: finish })
    }
    const up = () => {
      if (done || !pressedAt) return
      const click = performance.now() - pressedAt < 350
      pressedAt = 0
      // a plain click commits: the blade keeps sinking on its own. Letting go of a real hold rewinds.
      if (click) return
      tween?.kill()
      tween = gsap.to(h, { v: 0, duration: 0.5, ease: 'power2.out', onUpdate: paint })
    }
    const key = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.type === 'keydown' ? down() : up() }
    }
    function finish() {
      done = true
      holdBtn.removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      holdBtn.removeEventListener('keydown', key)
      holdBtn.removeEventListener('keyup', key)
      resolve()
    }
    holdBtn.addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    holdBtn.addEventListener('pointercancel', up)
    holdBtn.addEventListener('keydown', key)
    holdBtn.addEventListener('keyup', key)
  })
}

/**
 * Enter. On the index the hall of thirty blades rises out of the ground, a light runs up the
 * edges, and it stays: that is the landing page. Arriving on another page, the shards fly in.
 */
let introTl: gsap.core.Timeline | null = null
function playIntro() {
  mode = 'released'
  document.body.classList.remove('is-loading')
  const p = mount(route)
  const s = stage!
  const d = director!
  const c = s.corridor
  const cu = c.uniforms
  const hall = p.scene === 'home' || p.scene === 'days'
  gsap.set('.bar', { opacity: 0 })
  gsap.set(pageEl, { opacity: 0 })

  const tl = (introTl = gsap.timeline({
    onComplete: () => {
      introTl = null
      lenis.start()
    },
  }))
  if (import.meta.env.DEV) Object.assign(window, { __intro: tl })
  tl.to($$('.seal__ripples i'), { scale: 3.2, opacity: 0, duration: 1.8, ease: 'expo.out', stagger: 0.12 }, 0)
  tl.to(['.seal__choice', '.seal__who'], { opacity: 0, duration: 0.4 }, 0)
  tl.to(sealEl, { opacity: 0, duration: 1.1, ease: 'power2.inOut' }, 0.1)
  tl.set(sealEl, { display: 'none' })

  if (hall) {
    d.set(p.scene, [0, 0])
    cu.uRise.value = 0
    c.setDolly(0)
    const dolly = { v: 0 }
    const fx = { ca: 0 }
    tl.to(cu.uRise, { value: 1, duration: 2.6, ease: 'power2.out' }, 0.15)
    tl.to(dolly, { v: 1, duration: 3.4, ease: 'power2.out', onUpdate: () => c.setDolly(dolly.v) }, 0)
    tl.to(fx, { ca: 0.006, duration: 1.4, ease: 'power2.out', onUpdate: () => { s.ca = fx.ca } }, 0.3)
    tl.to(fx, { ca: 0, duration: 1.6, ease: 'power2.inOut', onUpdate: () => { s.ca = fx.ca } }, 2.4)
    // the first light up the edges; after this the hall sweeps on its own every few seconds
    tl.fromTo(cu.uSweep, { value: -0.3 }, { value: 1.4, duration: 1.3, ease: 'power1.inOut', onStart: () => (sweepClock = -99) }, 2.0)
    tl.call(() => (sweepClock = 0), [], 3.3)
    if (p.scene === 'days') tl.to(d.s, { bx: 1.75, duration: 1.8, ease: 'power1.inOut' }, 2.6)
    tl.to(pageEl, { opacity: 1, duration: 0.01 }, 2.7)
    tl.call(() => reveal(0), [], 2.7)
    tl.to('.bar', { opacity: 1, duration: 1 }, 3.1)
  } else {
    // a deep link: the storm gathers straight into this page's shape
    d.set('about')
    d.s.fade = 0
    s.corridor.group.visible = false
    cu.uRise.value = 1
    c.setDolly(1)
    tl.call(() => d.go(p.scene), [], 0.2)
    tl.to(pageEl, { opacity: 1, duration: 0.01 }, 0.9)
    tl.call(() => reveal(0), [], 0.9)
    tl.to('.bar', { opacity: 1, duration: 1 }, 1.1)
  }
}

// impatient? any wheel, touch or key fast-forwards the entrance
const hurry = () => { if (introTl && introTl.timeScale() === 1) introTl.timeScale(3) }
addEventListener('wheel', hurry, { passive: true })
addEventListener('touchstart', hurry, { passive: true })
addEventListener('keydown', hurry)

/* ============ navigation (through the flood) ============ */

let busy = false
let queued: { r: Route; x: number; y: number; push: boolean } | null = null

async function go(r: Route, x = innerWidth / 2, y = innerHeight / 2, push = true) {
  if (mode === 'sealed') return
  if (busy) { queued = { r, x, y, push }; return }
  if (push && href(r) === location.pathname && r.name === route.name) return
  busy = true
  closeMenu()
  const fx = !reduced && flood.ok && mode === 'released'
  if (fx) await flood.cover(x, y, 0.72)
  else gsap.to(pageEl, { opacity: 0, duration: 0.2 })
  if (push) history.pushState(null, '', href(r))
  const p = mount(r)
  if (!fx) gsap.to(pageEl, { opacity: 1, duration: 0.3 })
  director?.go(p.scene)
  setHover(-1)
  if (fx) {
    reveal(0.35)
    await flood.drain(0.9)
  } else reveal(0)
  busy = false
  if (queued) {
    const q = queued
    queued = null
    go(q.r, q.x, q.y, q.push)
  }
}

document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement
  const a = t.closest<HTMLAnchorElement>('a[data-nav]')
  if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
    e.preventDefault()
    go(parse(new URL(a.href).pathname), e.clientX || innerWidth / 2, e.clientY || innerHeight / 2)
    return
  }
  if (t.closest('[data-term]')) seal()
})
addEventListener('popstate', () => go(parse(location.pathname, location.hash), innerWidth / 2, innerHeight / 2, false))

/* phone menu */
const menu = $('#menu')
const menuBtn = $('.bar__menu')
function closeMenu() {
  if (menu.hidden) return
  menu.hidden = true
  menuBtn.setAttribute('aria-expanded', 'false')
  menuBtn.textContent = 'Menu'
  document.body.classList.remove('is-menu')
}
menuBtn.addEventListener('click', () => {
  if (!menu.hidden) return closeMenu()
  menu.hidden = false
  menuBtn.setAttribute('aria-expanded', 'true')
  menuBtn.textContent = 'Close'
  document.body.classList.add('is-menu')
})

/* ============ 30 days: the blades are the chart ============ */

const labelBox = $('.senkei__labels')
labelBox.innerHTML = days.map((d, k) => `<span data-k="${k}" class="${d.done ? `is-done is-${d.team}` : ''}">${pad(d.n)}</span>`).join('')
const labelEls = $$('[data-k]', labelBox)
const tip = $('.senkei__tip')
const cursorEl = $('.cursor')
type P = { x: number; y: number }
let screenMid: P[][] = [] // per day: the blade's midline on screen
let screenHalf: number[] = [] // per day: half the blade's width on screen
let senkeiW = 0
let hoverCol = -1

function updateSenkei() {
  if (!stage) return
  if (senkeiW < 0.02) {
    if (labelBox.style.opacity !== '0') { labelBox.style.opacity = '0'; labelBox.classList.remove('is-live'); setHover(-1) }
    screenMid = []
    return
  }
  labelBox.style.opacity = String(senkeiW * senkeiW)
  labelBox.classList.toggle('is-live', senkeiW > 0.6)
  const lines = stage.corridor.lines
  screenMid = lines.map((l) => l.mid.map((q) => stage!.project(q.x, q.y, q.z)))
  screenHalf = lines.map((l, d) => {
    const m = screenMid[d][2]
    const e = stage!.project(l.edge[2].x, l.edge[2].y, l.edge[2].z)
    return Math.hypot(e.x - m.x, e.y - m.y)
  })
  // day numbers sit low on each blade. Where the far blades crowd together they step aside, and
  // where the page's text covers a blade the list names that day instead
  const avoid = $$('.ph, .days__list, .aside, .next', pageEl).map((e) => e.getBoundingClientRect())
  const clear = (q: P) => avoid.every((r) => q.x < r.left - 24 || q.x > r.right + 24 || q.y < r.top - 16 || q.y > r.bottom + 16)
  const placed: P[] = []
  lines.forEach((_l, d) => {
    const q = screenMid[d].slice(1).find((o) => o.y < innerHeight - 40 && o.x > 20 && o.x < innerWidth - 20) ?? screenMid[d][1]
    const free = q.y > 0 && q.y < innerHeight - 12 && clear(q) && placed.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > 30)
    const el = labelEls[d]
    el.style.visibility = free ? '' : 'hidden'
    if (free) {
      placed.push(q)
      el.style.transform = `translate3d(${q.x}px, ${q.y}px, 0) translate(-50%, -50%)`
    }
  })
}

function setHover(k: number, px?: number, py?: number) {
  if (k !== hoverCol) {
    hoverCol = k
    stage?.setHover(k)
    cursorEl.classList.toggle('is-link', k >= 0 && days[k].done)
    for (const a of $$('[data-day]', pageEl)) a.classList.toggle('is-hover', Number(a.dataset.day) === k)
  }
  if (k >= 0 && px !== undefined && py !== undefined) {
    const d = days[k]
    tip.innerHTML = d.done && d.team
      ? `<i class="sq sq--${d.team}"></i>Day ${pad(d.n)} · ${TEAM_NAME[d.team]} — ${d.name}`
      : `Day ${pad(d.n)} — not built yet`
    tip.style.transform = `translate3d(${Math.min(px + 18, innerWidth - tip.offsetWidth - 12)}px, ${py - 36}px, 0)`
    tip.classList.add('is-on')
  } else tip.classList.remove('is-on')
}

function distToSeg(x: number, y: number, a: P, b: P) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(x - a.x - t * dx, y - a.y - t * dy)
}

addEventListener('pointermove', (e) => {
  if (senkeiW < 0.6 || !screenMid.length) return setHover(-1)
  const t = e.target
  if (!(t instanceof HTMLElement)) return setHover(-1)
  // the list and the hall are one chart: pointing at a day in the list lights its blade
  const row = t.closest<HTMLElement>('[data-day]')
  if (row) return setHover(Number(row.dataset.day))
  if (t.dataset.k !== undefined) return setHover(Number(t.dataset.k), e.clientX, e.clientY)
  if (t.closest('a, button, p, h1, li')) return setHover(-1)
  let best = -1
  let bestD = Infinity
  screenMid.forEach((pts, d) => {
    let m = Infinity
    for (let i = 0; i < pts.length - 1; i++) m = Math.min(m, distToSeg(e.clientX, e.clientY, pts[i], pts[i + 1]))
    const r = screenHalf[d] + 6
    if (m < r && m / r < bestD) { best = d; bestD = m / r }
  })
  setHover(best, e.clientX, e.clientY)
}, { passive: true })

addEventListener('click', (e) => {
  if (hoverCol < 0 || senkeiW < 0.6) return
  if ((e.target as HTMLElement).closest('a, button')) return
  const d = days[hoverCol]
  if (d.done && d.url) window.open(d.url, '_blank', 'noopener')
})

/* ============ contact: the katana through the name ============ */

let kForge = 0
function updateKatana(dt: number, bladeW: number) {
  if (!stage || !stage.katana.loaded) return
  const target = bladeW > 0.94 ? 1 : 0
  const rate = target ? 0.62 : 1.8 // forging is slow and deliberate; breaking is not
  kForge += Math.sign(target - kForge) * Math.min(Math.abs(target - kForge), dt * rate)
  stage.katana.uniforms.uForge.value = kForge
  stage.shards.uniforms.uKatana.value = kForge
  stage.katana.mesh.visible = kForge > 0.001
  // once the steel is whole, the name is revealed outward from the blade
  const lk = stage.lockup
  lk.uniforms.uReveal.value = Math.max(0, Math.min(1, (kForge - 0.55) / 0.45))
  lk.group.visible = kForge > 0.55
}

/* ============ the frame ============ */

let sweepClock = -99
gsap.ticker.add((_t, deltaMs) => {
  if (!stage || !director || mode !== 'released') return
  const dt = deltaMs / 1000
  const d = director
  d.apply()
  senkeiW = d.weight('senkei')
  // the hall: every few seconds a light runs up the edges (Senkei has its own, slower one)
  const cu = stage.corridor.uniforms
  if (sweepClock > -50) {
    sweepClock += dt
    const look = d.s.look
    const hall = ((sweepClock % 6.5) / 1.3) * 1.7 - 0.3
    const senkei = (((performance.now() / 1000) * 0.16) % 1) * 1.9 - 0.45
    cu.uSweep.value = look < 0.5 ? hall : senkei
    cu.uSweepGain.value = 1 - look * 0.55
  }
  cu.uHover.value = hoverCol
  updateSenkei()
  updateKatana(dt, d.weight('blade'))
  stage.frame(dt, lenis.velocity)
})

/* ============ terminal mode ============ */

const term = new Terminal($('#terminal'), () => release())

function seal(note?: string) {
  if (mode === 'sealed') return
  closeMenu()
  const wasLoading = mode === 'loading'
  mode = 'sealed'
  document.body.classList.add('is-sealed')
  lenis.stop()
  if (wasLoading) sealEl.style.display = 'none'
  term.open(note)
}

/** From the first screen into the 3D site. Safe to call twice: one hold, one entrance. */
let holdP: Promise<void> | null = null
let entered = false
async function enter() {
  await prepare()
  // dev only: sessionStorage.skipHold = 1 skips the hold while iterating
  if (import.meta.env.DEV && sessionStorage.getItem('skipHold')) holdP ??= Promise.resolve()
  await (holdP ??= waitForHold())
  if (entered || mode === 'sealed') return
  entered = true
  playIntro()
}

function release() {
  if (!hasGL) {
    term.open('WebGL2 is not available in this browser, so the terminal is the whole site here.')
    return
  }
  term.close()
  document.body.classList.remove('is-sealed')
  if (entered) {
    mode = 'released'
    lenis.start()
    return
  }
  // never entered yet: back to the first screen
  mode = 'loading'
  sealEl.style.display = ''
  document.body.classList.add('is-loading')
  enter()
}

$('.seal__term').addEventListener('click', () => seal())
addEventListener('keydown', (e) => {
  const typing = (e.target as HTMLElement).matches('input, textarea')
  if ((e.key === '~' || e.key === '`') && !typing) {
    e.preventDefault()
    mode === 'sealed' ? release() : mode === 'released' && seal()
  }
  if (e.key === 'Escape') {
    if (mode === 'sealed') release()
    else closeMenu()
  }
})

/* ============ boot ============ */

initCursor()

console.log(
  '%c sokalary %c the terminal has a hidden file. press ~ and try: ls -a',
  'background:#e9e6df;color:#050506;padding:4px 8px;font-family:monospace',
  'color:#9ba0a8;font-family:monospace',
)

// tidy old addresses (#/kill-chain/x, /work, /projects) to the current ones before anything is shown
if (route.name !== 'void' && (href(route) !== location.pathname || location.hash)) history.replaceState(null, '', href(route))
if (!hasGL || reduced) {
  mount(route)
  reveal(0)
  seal(!hasGL ? 'WebGL2 is not available, so this is the text version of the site.' : 'Your system asks for reduced motion, so the site opens as text. Type exit to see the 3D version.')
  document.body.classList.remove('is-loading')
} else enter()
