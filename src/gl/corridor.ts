import * as THREE from 'three'
import type { View } from './formations'
import { rng } from './formations'

// The corridor: two rows of giant blades arching inward like the ribs of a nave, one per day of
// 30 Days of Cyber. On the landing page it rises out of the ground and stays whole. On /days the
// blades of unfinished days break into shards and only the finished ones stand. Leaving the hall,
// it breaks apart and the shards fly on to the next page's formation.
// Cel-shaded on purpose: dark faces, a hard white cutting edge, a faint spine line.

export const PAIRS = 15 // 30 blades = 30 days
const SEG = 48

/** Day index of blade (pair k, side s): days alternate left/right as the corridor recedes. */
export const dayOf = (k: number, s: number) => k * 2 + (s < 0 ? 0 : 1)

type Dims = { W: number; C: number; H: number; BW: number; Z0: number; SP: number }

function dims(view: View): Dims {
  const narrow = view.aspect < 1
  return {
    W: narrow ? 1.3 : 4.1, // half-width of the corridor at the base
    C: narrow ? 0.95 : 3.1, // how far the blades lean inward by the tip
    H: 12, // blade length
    BW: narrow ? 0.34 : 0.78, // blade width
    Z0: narrow ? -1.5 : 2.2, // nearest pair (camera is at z = 10); every one of the 30 days stays in frame
    SP: narrow ? 3.6 : 4.2, // spacing between pairs
  }
}

/** Spine point and inward normal of blade (k, side s) at u ∈ [0, 1], in local corridor space. */
function frame(d: Dims, k: number, s: number, u: number) {
  const z = d.Z0 - k * d.SP
  const x = s * (d.W - d.C * Math.pow(u, 2.2))
  const y = d.H * u
  const tx = -s * d.C * 2.2 * Math.pow(Math.max(u, 1e-4), 1.2)
  const ty = d.H
  const l = Math.hypot(tx, ty)
  return { x, y, z, nx: (-s * ty) / l, ny: (s * tx) / l }
}

/** Width from spine to edge. The edge sweeps up into the spine at the point (kissaki). */
function width(d: Dims, u: number) {
  return u < 0.86 ? d.BW : d.BW * (1 - (u - 0.86) / 0.14) ** 0.8
}

const vertex = /* glsl */ `
  attribute float aU, aV, aK, aDay, aLit, aTeam;
  uniform float uRise, uH;
  varying float vU, vV, vY, vRise, vDepth, vDay, vLit, vTeam;
  varying vec3 vWorld;
  void main() {
    float delay = aK / ${PAIRS.toFixed(1)} * 0.55;
    float r = clamp((uRise - delay) / 0.45, 0.0, 1.0);
    r = 1.0 - pow(1.0 - r, 3.0);
    vec3 p = position;
    p.y -= (1.0 - r) * uH * 1.08;
    vY = p.y;
    vRise = r;
    vU = aU; vV = aV; vDay = aDay; vLit = aLit; vTeam = aTeam;
    vec4 w = modelMatrix * vec4(p, 1.0);
    vWorld = w.xyz;
    vec4 mv = viewMatrix * w;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

const fragment = /* glsl */ `
  uniform float uSweep, uSweepGain, uEdge, uMode, uHover;
  uniform vec2 uBreak; // x: blades of unfinished days, y: finished days. 0 = whole, past 1.3 = gone
  varying float vU, vV, vY, vRise, vDepth, vDay, vLit, vTeam;
  varying vec3 vWorld;

  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }

  void main() {
    if (vY < 0.0) discard; // still under the ground

    // break / forge, in slivers shaped like the shards. Tips break first and are forged last.
    float dis = mix(uBreak.x, uBreak.y, vLit);
    vec2 cell = floor(vec2(vU * 110.0 + vV * 2.2, vV * 2.0));
    float r = hash(vec3(cell, vDay * 7.31 + 0.5));
    float th = dis * 1.35 - (1.0 - vU) * 0.35;
    if (r < th) discard;
    float burn = (1.0 - smoothstep(0.0, 0.022, r - th)) * step(0.0001, dis) * step(dis, 1.2);

    float hover = (1.0 - step(0.5, abs(vDay - uHover))) * uMode;
    float aa = fwidth(vV) * 1.5;
    vec3 face = mix(vec3(0.01, 0.011, 0.016), vec3(0.06, 0.066, 0.082), smoothstep(0.0, 0.95, vV));
    face += vec3(0.035, 0.038, 0.048) * (1.0 - smoothstep(0.0, 0.02 + aa, abs(vV - 0.42))); // shinogi line
    face += vec3(0.05, 0.055, 0.07) * hover;
    float edge = smoothstep(0.88, 0.95, vV);
    float spine = 1.0 - smoothstep(0.0, 0.035 + aa, vV);
    float sweep = exp(-pow((vU - uSweep) * mix(5.0, 11.0, uMode), 2.0)) * uSweepGain;

    // on /days a finished blade's edge carries its team: crimson for attack, ice for defense.
    // Deep crimson on purpose: added white or bloom turns a light red pink. The light that runs up
    // the edges takes the team colour for the same reason.
    vec3 steel = vec3(1.0, 0.985, 0.97);
    vec3 team = vTeam > 0.0 ? vec3(0.7, 0.025, 0.06) : vec3(0.5, 0.66, 0.84);
    float tk = abs(vTeam) * vLit * uMode;
    vec3 col = face
      + mix(steel, team, tk) * edge * 0.95 * uEdge
      + mix(steel, team * 1.15, tk) * edge * (sweep * 2.4 + hover * 1.6) * uEdge
      + vec3(0.62, 0.68, 0.8) * spine * (0.3 + sweep * 0.8 + hover * 0.6) * uEdge;

    // the seam of light where a blade breaks the ground
    col += vec3(1.0, 0.97, 0.94) * smoothstep(0.45, 0.0, vY) * (1.0 - vRise) * 2.5;

    col *= exp(-max(vDepth - 9.0, 0.0) * 0.04);  // depth haze
    col *= mix(0.04, 1.0, smoothstep(0.0, 3.2, vY)); // bases sink into dark ground mist
    col *= (1.0 - smoothstep(1.0 - aa, 1.0, vV)) * smoothstep(0.0, aa, vV); // soften silhouettes
    col += vec3(1.0, 0.97, 0.94) * burn * 0.9;
    gl_FragColor = vec4(col, 1.0);
  }
`

/** Screen-picking data for one day's blade: points along its midline and its cutting edge. */
export type BladeLine = { day: number; mid: THREE.Vector3[]; edge: THREE.Vector3[] }
export const LINE_U = [0.06, 0.16, 0.28, 0.4, 0.52, 0.64, 0.76, 0.88, 0.97]

export class Corridor {
  group = new THREE.Group()
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  uniforms = {
    uRise: { value: 0 },
    uBreak: { value: new THREE.Vector2(0, 0) },
    uSweep: { value: -1 },
    uSweepGain: { value: 1 },
    uEdge: { value: 1 },
    uTime: { value: 0 },
    uH: { value: 12 },
    uMode: { value: 0 }, // look: 0 = the hall on the landing page, 1 = Senkei (30 days)
    uHover: { value: -1 },
  }
  lines: BladeLine[] = []
  /** Per day: 1 red team, -1 blue team, 0 neither (set by the stage before the first build). */
  teams: number[] = []
  private d: Dims = dims({ w: 1, h: 1, aspect: 1.6 })
  /** Resting transform of the corridor (the intro dollies into it). */
  readonly rest = { y: -3.6, z: 0, rx: -0.16 }

  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: this.uniforms, side: THREE.DoubleSide }),
    )
    this.mesh.frustumCulled = false
    this.group.add(this.mesh)
    this.group.visible = false
    this.setDolly(0)
  }

  /** 0 = pulled back, 1 = at rest. */
  setDolly(t: number) {
    this.group.position.set(0, this.rest.y, this.rest.z - (1 - t) * 7)
    this.group.rotation.x = this.rest.rx - (1 - t) * 0.06
  }

  private restMatrix() {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(0, this.rest.y, this.rest.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(this.rest.rx, 0, 0)),
      new THREE.Vector3(1, 1, 1),
    )
  }

  build(view: View, lit: boolean[]) {
    const d = (this.d = dims(view))
    this.uniforms.uH.value = d.H
    const blades = PAIRS * 2
    const vpb = (SEG + 1) * 2
    const n = blades * vpb
    const pos = new Float32Array(n * 3)
    const aU = new Float32Array(n)
    const aV = new Float32Array(n)
    const aK = new Float32Array(n)
    const aDay = new Float32Array(n)
    const aLit = new Float32Array(n)
    const aTeam = new Float32Array(n)
    const idx: number[] = []
    const m = this.restMatrix()
    this.lines = []
    let v = 0
    for (let k = 0; k < PAIRS; k++) {
      for (const s of [-1, 1]) {
        const day = dayOf(k, s)
        const start = v
        for (let i = 0; i <= SEG; i++) {
          const u = i / SEG
          const f = frame(d, k, s, u)
          const w = width(d, u)
          for (const side of [0, 1]) {
            pos.set([f.x + f.nx * w * side, f.y + f.ny * w * side, f.z], v * 3)
            aU[v] = u
            aV[v] = side
            aK[v] = k
            aDay[v] = day
            aLit[v] = lit[day] ? 1 : 0
            aTeam[v] = this.teams[day] ?? 0
            v++
          }
        }
        for (let i = 0; i < SEG; i++) {
          const a = start + i * 2
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
        }
        const line: BladeLine = { day, mid: [], edge: [] }
        for (const u of LINE_U) {
          const f = frame(d, k, s, u)
          const w = width(d, u)
          line.mid.push(new THREE.Vector3(f.x + f.nx * w * 0.5, f.y + f.ny * w * 0.5, f.z).applyMatrix4(m))
          line.edge.push(new THREE.Vector3(f.x + f.nx * w, f.y + f.ny * w, f.z).applyMatrix4(m))
        }
        this.lines[day] = line
      }
    }
    const g = this.mesh.geometry
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aU', new THREE.BufferAttribute(aU, 1))
    g.setAttribute('aV', new THREE.BufferAttribute(aV, 1))
    g.setAttribute('aK', new THREE.BufferAttribute(aK, 1))
    g.setAttribute('aDay', new THREE.BufferAttribute(aDay, 1))
    g.setAttribute('aLit', new THREE.BufferAttribute(aLit, 1))
    g.setAttribute('aTeam', new THREE.BufferAttribute(aTeam, 1))
    g.setIndex(idx)
  }

  /**
   * Scatter n points over the blade faces, in world space at the resting transform, so the
   * shards sit exactly where the blades break and re-forge. Writes u (0 base → 1 tip) and the day.
   */
  sample(out: Float32Array, outU: Float32Array, outDay: Float32Array, n: number) {
    const d = this.d
    const r = rng(11)
    const m = this.restMatrix()
    const p = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      // near blades are bigger on screen, so they get more shards; every blade gets its share
      const k = i < PAIRS * 2 * 260 ? Math.floor(i / 2 / 260) % PAIRS : Math.min(PAIRS - 1, Math.floor(Math.pow(r(), 1.8) * PAIRS))
      const s = i < PAIRS * 2 * 260 ? (i % 2 ? 1 : -1) : r() < 0.5 ? -1 : 1
      const u = r()
      const f = frame(d, k, s, u)
      const w = width(d, u) * r()
      p.set(f.x + f.nx * w, f.y + f.ny * w, f.z + (r() - 0.5) * 0.05).applyMatrix4(m)
      out[i * 3] = p.x
      out[i * 3 + 1] = p.y
      out[i * 3 + 2] = p.z
      outU[i] = u
      outDay[i] = dayOf(k, s)
    }
  }
}
