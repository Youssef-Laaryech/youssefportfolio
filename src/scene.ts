import gsap from 'gsap'
import type { PoseName } from './gl/shards'
import type { Stage } from './gl/stage'

// What the steel is doing on each page, and how it gets from one page's shape to the next.
// One material through the whole site: the hall of thirty blades on the landing page, the same hall
// with only the finished days standing on /days, crimson ink under the red team, still steel behind
// the blue team, a storm behind the other work and about, one katana through the name on contact.

export type SceneName = 'home' | 'red' | 'blue' | 'days' | 'other' | 'about' | 'contact' | 'void'

type Spec = {
  pose: PoseName
  fade: number // shard brightness
  ink: number // the crimson ink under the shards (pointer-driven)
  brk: [number, number] // the hall: [unfinished days, finished days], 0 whole … 2.3 gone
  look: number // corridor look: 0 the hall (bold edge light), 1 Senkei (hover, day by day)
  drift: number // storm centre, in view widths from the middle
}

const GONE: [number, number] = [2.3, 2.3]
export const SCENES: Record<SceneName, Spec> = {
  home: { pose: 'corridor', fade: 1, ink: 0, brk: [0, 0], look: 0, drift: 0 },
  days: { pose: 'senkei', fade: 1, ink: 0, brk: [1.75, 0], look: 1, drift: 0 },
  red: { pose: 'drift', fade: 0.16, ink: 1, brk: GONE, look: 1, drift: 0 },
  blue: { pose: 'drift', fade: 0.34, ink: 0, brk: GONE, look: 1, drift: 0.18 },
  other: { pose: 'storm', fade: 0.3, ink: 0, brk: GONE, look: 1, drift: -0.3 },
  about: { pose: 'storm', fade: 0.42, ink: 0, brk: GONE, look: 1, drift: 0.34 },
  contact: { pose: 'blade', fade: 1, ink: 0, brk: GONE, look: 1, drift: 0 },
  void: { pose: 'drift', fade: 0.3, ink: 0, brk: GONE, look: 1, drift: 0 },
}

export const isHall = (p: PoseName) => p === 'corridor' || p === 'senkei'

export class Director {
  /** The live state the frame loop reads. a → b is the pose pair, t the flight between them. */
  s = { a: 'corridor' as PoseName, b: 'corridor' as PoseName, t: 1, fade: 1, ink: 0, bx: 0, by: 0, look: 0, drift: 0 }
  name: SceneName = 'home'
  private tl: gsap.core.Timeline | null = null

  constructor(private stage: Stage) {}

  /** Jump to a scene with nothing in flight. */
  set(name: SceneName, brk?: [number, number]) {
    this.tl?.kill()
    this.name = name
    const to = SCENES[name]
    const [bx, by] = brk ?? to.brk
    Object.assign(this.s, { a: to.pose, b: to.pose, t: 1, fade: to.fade, ink: to.ink, bx, by, look: to.look, drift: to.drift })
  }

  /**
   * Fly to another scene. Called while the flood covers the screen, so whatever was still in
   * flight can land instantly where it was heading.
   */
  go(name: SceneName) {
    const from = this.s.b
    const to = SCENES[name]
    this.name = name
    this.tl?.kill()
    const s = this.s
    const tl = (this.tl = gsap.timeline())
    s.a = from
    s.b = to.pose
    s.t = from === to.pose ? 1 : 0
    const hallFrom = isHall(from)
    const hallTo = isHall(to.pose)
    if (hallFrom && !hallTo) {
      // the hall breaks, tips first; each shard flies on the moment it comes loose
      tl.to(s, { bx: 2.3, by: 2.3, duration: 2.1, ease: 'power1.in' }, 0)
      tl.to(s, { t: 1, duration: 2.5, ease: 'none' }, 0)
      tl.call(() => this.burst(), [], 0.5)
    } else if (!hallFrom && hallTo) {
      // the shards fly in and the blades are forged out of them
      s.bx = s.by = 2.3
      tl.to(s, { t: 1, duration: 2.1, ease: 'none' }, 0)
      tl.to(s, { bx: to.brk[0], by: to.brk[1], duration: 1.9, ease: 'power2.out' }, 1.35)
    } else if (hallFrom && hallTo) {
      tl.to(s, { t: 1, duration: 1.2, ease: 'none' }, 0)
      tl.to(s, { bx: to.brk[0], by: to.brk[1], duration: 1.8, ease: 'power1.inOut' }, 0.15)
    } else {
      s.bx = s.by = 2.3
      if (s.t < 1) tl.to(s, { t: 1, duration: 2.1, ease: 'none' }, 0)
    }
    tl.to(s, { fade: to.fade, ink: to.ink, look: to.look, drift: to.drift, duration: 1.6, ease: 'power2.inOut' }, 0)
  }

  /** A ring of force in the fluid as the hall breaks, so the first shards are thrown, not dropped. */
  private burst() {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      this.stage.fluid.splat(0.5, 0.3, Math.cos(a) * 900, Math.sin(a) * 900, 0, 0.005)
    }
  }

  /** How much of a pose is on screen right now (0–1). */
  weight(p: PoseName) {
    const s = this.s
    return (s.a === p ? 1 - s.t : 0) + (s.b === p ? s.t : 0)
  }

  apply() {
    const st = this.stage
    const s = this.s
    st.setPose(s.a, s.b, s.t)
    st.setFade(s.fade)
    st.inkLevel = s.ink
    st.setBreak(s.bx, s.by)
    st.corridor.group.visible = (isHall(s.a) || isHall(s.b)) && Math.min(s.bx, s.by) < 2.29
    st.corridor.uniforms.uMode.value = s.look
    ;(st.shards.uniforms.uDrift.value as { x: number }).x = s.drift * st.view.w
  }
}
