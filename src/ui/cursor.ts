import gsap from 'gsap'

/** A ring that trails the pointer with inertia, and a dot that is exact. Fine pointers only. */
export function initCursor() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return
  const root = document.querySelector<HTMLElement>('.cursor')!
  const ring = root.querySelector<HTMLElement>('.cursor__ring')!
  const dot = root.querySelector<HTMLElement>('.cursor__dot')!
  document.documentElement.classList.add('has-cursor')
  const p = { x: innerWidth / 2, y: innerHeight / 2 }
  const r = { x: p.x, y: p.y }
  addEventListener('pointermove', (e) => {
    p.x = e.clientX
    p.y = e.clientY
    dot.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`
  }, { passive: true })
  addEventListener('pointerover', (e) => {
    const t = (e.target as HTMLElement).closest('a, button, [data-cursor]')
    root.classList.toggle('is-link', !!t)
  })
  document.addEventListener('pointerleave', () => (root.style.opacity = '0'))
  document.addEventListener('pointerenter', () => (root.style.opacity = '1'))
  gsap.ticker.add((_t, dt) => {
    const k = 1 - Math.pow(0.0008, dt / 1000) // frame-rate independent lerp
    r.x += (p.x - r.x) * k
    r.y += (p.y - r.y) * k
    ring.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`
  })
}
