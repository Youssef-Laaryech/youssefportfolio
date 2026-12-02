import * as THREE from 'three'
import katanaUrl from '../assets/katana.bin?url'
import { rng, type View } from './formations'
import { lockupLayout, SWORD_CM } from './lockup'

// The sword the storm returns to. Modelled in Blender (art/blender/katana.py): a 70 cm curved blade
// with a shinogi ridge, a silver habaki, a pierced tsuba and a silk-wrapped handle. On the contact
// page the shards land on its surface, then it is forged into solid steel from the pommel to the
// point, lying through the name. Its steel reflects a studio rendered in Blender too (art/blender/matcap.py).

const AXIS_X = 1.55 // the handle's axis in model space (the tsuba sits at y = 0)
const SWORD_POMMEL = -27
const SWORD_TIP = SWORD_POMMEL + SWORD_CM
const ROLL = -0.5 // turns the flat up toward the studio's key light, so the steel shows its face

const vertex = /* glsl */ `
  attribute float aS, aA, aPart;
  varying vec3 vNormalV, vNormalW, vWorld, vViewPos;
  varying float vS, vA, vPart;
  void main() {
    vS = aS; vA = aA; vPart = aPart;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vNormalV = normalize(normalMatrix * normal);
    vec4 mv = viewMatrix * w;
    vViewPos = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`

const fragment = /* glsl */ `
  uniform sampler2D uMatcap;
  uniform float uForge, uFade, uTime;
  uniform vec3 uLight;
  uniform vec2 uLook;
  varying vec3 vNormalV, vNormalW, vWorld, vViewPos;
  varying float vS, vA, vPart;

  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }

  vec3 matcap(vec3 n) {
    vec3 r = reflect(normalize(vViewPos), n);
    float m = 2.8284271 * sqrt(r.z + 1.0);
    vec2 uv = r.xy / m + 0.5 + uLook;
    return texture2D(uMatcap, clamp(uv, 0.02, 0.98)).rgb;
  }

  void main() {
    // forged in slivers, pommel first, the point last (the same cut as the shards)
    float dis = 1.0 - uForge;
    vec2 cell = floor(vec2(vS * 320.0 + vA * 2.2, vA * 3.0));
    float r = hash(vec3(cell, vPart * 3.1 + 0.7));
    float th = dis * 1.35 - (1.0 - vS) * 0.35;
    if (r < th) discard;
    float burn = (1.0 - smoothstep(0.0, 0.025, r - th)) * step(0.0001, dis);

    vec3 nv = normalize(vNormalV);
    vec3 nw = normalize(vNormalW);
    if (!gl_FrontFacing) { nv = -nv; nw = -nw; }
    vec3 env = matcap(nv);
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 L = normalize(uLight);
    float spec = pow(max(dot(nw, normalize(L + V)), 0.0), 110.0);
    float diff = max(dot(nw, L), 0.0);
    float part = floor(vPart + 0.5);
    vec3 col;

    if (part < 0.5) {
      // blade: mirror-polished body, the hardened edge frosted white behind a wavy temper line (hamon)
      // the finer waves of the temper line fade out when the blade is small on screen, or they alias into noise
      float fs = fwidth(vS);
      float hamon = 0.7 + 0.04 * sin(vS * 205.0)
        + 0.022 * sin(vS * 547.0 + 1.7) * clamp(1.0 - fs * 547.0 * 1.6, 0.0, 1.0)
        + 0.012 * sin(vS * 1410.0) * clamp(1.0 - fs * 1410.0 * 1.6, 0.0, 1.0);
      float aw = max(0.018, fwidth(vA) * 1.2);
      float ha = smoothstep(hamon - aw, hamon + aw, vA);
      float nie = step(0.94, hash(vec3(floor(vec2(vS * 2600.0, vA * 70.0)), 3.0))) * smoothstep(0.03, 0.0, abs(vA - hamon))
        * clamp(1.0 - fs * 2600.0, 0.0, 1.0);
      float lum = dot(env, vec3(0.3333));
      vec3 frosted = mix(vec3(lum * 0.55 + 0.12), env, 0.25);
      col = mix(env * 1.05, frosted, ha) + nie * 0.22;
      col += vec3(0.9, 0.93, 1.0) * smoothstep(0.02, 0.0, abs(vA - hamon)) * 0.08; // the bright nioi along the line
      col += vec3(1.0, 0.985, 0.97) * smoothstep(0.955, 0.992, vA) * 0.85; // the cutting edge, drawn hard
      col += vec3(0.75, 0.8, 0.9) * (1.0 - smoothstep(0.0, 0.025, vA)) * 0.25; // the spine
      col += vec3(1.0, 0.97, 0.93) * spec * 2.2;
    } else if (part < 1.5) {
      // habaki: brushed silver
      col = env * (0.82 + 0.1 * sin(vA * 900.0)) + vec3(1.0) * spec * 1.4;
    } else if (part < 2.5) {
      // seppa: polished spacers
      col = env * 0.75 + spec;
    } else if (part > 4.5 && part < 5.5) {
      // tsuka: black silk cord crossing over pale ray-skin, leaving diamond windows
      float per = vA * 8.4;
      float y = vS * 97.0;
      float b1 = abs(fract((y + per * 0.95) / 2.7) - 0.5);
      float b2 = abs(fract((y - per * 0.95) / 2.7) - 0.5);
      float win = smoothstep(0.25, 0.28, b1) * smoothstep(0.25, 0.28, b2);
      float nod = hash(vec3(floor(vec2(y * 9.0, per * 9.0)), 5.0));
      vec3 ito = vec3(0.016, 0.016, 0.019) * (0.5 + diff) + env * 0.07 + spec * 0.35;
      vec3 same = vec3(0.6, 0.58, 0.54) * (0.18 + 0.55 * diff) * (0.7 + 0.3 * nod);
      col = mix(ito, same, win);
    } else {
      // tsuba, fuchi, kashira: dark iron
      col = env * 0.3 + vec3(0.012) + spec * 0.7;
    }

    col += vec3(1.0, 0.97, 0.94) * burn * 0.9;
    col *= uFade;
    gl_FragColor = vec4(col, 1.0);
  }
`

type KatanaData = { pos: Float32Array; nrm: Float32Array; part: Float32Array; s: Float32Array; a: Float32Array; index: Uint16Array }

function parse(buf: ArrayBuffer): KatanaData {
  const dv = new DataView(buf)
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3))
  if (magic !== 'KTN1') throw new Error('katana.bin: bad header')
  const V = dv.getUint32(4, true)
  const I = dv.getUint32(8, true)
  const lo = [dv.getFloat32(12, true), dv.getFloat32(16, true), dv.getFloat32(20, true)]
  const hi = [dv.getFloat32(24, true), dv.getFloat32(28, true), dv.getFloat32(32, true)]
  let o = 36
  const qp = new Uint16Array(buf, o, V * 3); o += V * 6
  const qn = new Int8Array(buf, o, V * 4); o += V * 4
  const qsa = new Uint16Array(buf, o, V * 2); o += V * 4
  const index = new Uint16Array(buf.slice(o, o + I * 2))
  const pos = new Float32Array(V * 3)
  const nrm = new Float32Array(V * 3)
  const part = new Float32Array(V)
  const s = new Float32Array(V)
  const a = new Float32Array(V)
  for (let i = 0; i < V; i++) {
    for (let c = 0; c < 3; c++) {
      pos[i * 3 + c] = lo[c] + (qp[i * 3 + c] / 65535) * (hi[c] - lo[c])
      nrm[i * 3 + c] = qn[i * 4 + c] / 127
    }
    part[i] = qn[i * 4 + 3]
    s[i] = qsa[i * 2] / 65535
    a[i] = qsa[i * 2 + 1] / 65535
  }
  return { pos, nrm, part, s, a, index }
}

export class Katana {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  uniforms = {
    uMatcap: { value: null as THREE.Texture | null },
    uForge: { value: 0 },
    uFade: { value: 1 },
    uTime: { value: 0 },
    uLight: { value: new THREE.Vector3(0.4, 0.7, 1) },
    uLook: { value: new THREE.Vector2() },
  }
  private data: KatanaData | null = null
  private cdf: Float32Array | null = null

  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: this.uniforms, side: THREE.DoubleSide }),
    )
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.matrixAutoUpdate = false
  }

  get loaded() { return !!this.data }

  async load() {
    const res = await fetch(katanaUrl)
    const d = (this.data = parse(await res.arrayBuffer()))
    const g = this.mesh.geometry
    g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(d.nrm, 3))
    g.setAttribute('aPart', new THREE.BufferAttribute(d.part, 1))
    g.setAttribute('aS', new THREE.BufferAttribute(d.s, 1))
    g.setAttribute('aA', new THREE.BufferAttribute(d.a, 1))
    g.setIndex(new THREE.BufferAttribute(d.index, 1))
    // cumulative triangle areas, so shards land evenly over the surface
    const tri = d.index.length / 3
    const cdf = (this.cdf = new Float32Array(tri))
    const p = d.pos
    let acc = 0
    for (let t = 0; t < tri; t++) {
      const [i, j, k] = [d.index[t * 3] * 3, d.index[t * 3 + 1] * 3, d.index[t * 3 + 2] * 3]
      const ux = p[j] - p[i], uy = p[j + 1] - p[i + 1], uz = p[j + 2] - p[i + 2]
      const vx = p[k] - p[i], vy = p[k + 1] - p[i + 1], vz = p[k + 2] - p[i + 2]
      acc += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * 0.5
      cdf[t] = acc
    }
  }

  /**
   * Lay the sword through the seam of the name lockup, the way a katana rests on its stand:
   * horizontal, hilt to the left, edge up, the flat turned a little toward the key light.
   */
  place(view: View) {
    const L = lockupLayout(view)
    const k = L.swordLen / SWORD_CM
    // model space: the blade runs up +y (pommel -27 → point 70), the edge faces +x, the flats ±z.
    // This turns it so the blade runs to the right (+x) with the edge up (+y).
    const lay = new THREE.Matrix4().set(0, 1, 0, 0, 1, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1)
    // the blade bows up toward its edge by about a centimetre on average: sit that on the seam
    const m = new THREE.Matrix4()
      .makeTranslation(L.swordCx, L.cy - 0.9 * k, 0)
      .multiply(new THREE.Matrix4().makeRotationZ(L.tilt))
      .multiply(new THREE.Matrix4().makeRotationX(ROLL))
      .multiply(lay)
      .multiply(new THREE.Matrix4().makeScale(k, k, k))
      .multiply(new THREE.Matrix4().makeTranslation(-AXIS_X, -(SWORD_TIP + SWORD_POMMEL) / 2, 0))
    this.mesh.matrix.copy(m)
    this.mesh.matrixWorldNeedsUpdate = true
    return m
  }

  /** Scatter n points over the surface (world space, as placed for `view`); u runs pommel → point. */
  sample(view: View, out: Float32Array, outU: Float32Array, n: number) {
    const d = this.data!
    const cdf = this.cdf!
    const m = this.place(view)
    const total = cdf[cdf.length - 1]
    const r = rng(29)
    const v = new THREE.Vector3()
    const p = d.pos
    for (let i = 0; i < n; i++) {
      const x = r() * total
      let lo = 0, hi = cdf.length - 1
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cdf[mid] < x) lo = mid + 1; else hi = mid }
      const ia = d.index[lo * 3], ib = d.index[lo * 3 + 1], ic = d.index[lo * 3 + 2]
      let b1 = r(), b2 = r()
      if (b1 + b2 > 1) { b1 = 1 - b1; b2 = 1 - b2 }
      const b0 = 1 - b1 - b2
      v.set(
        p[ia * 3] * b0 + p[ib * 3] * b1 + p[ic * 3] * b2,
        p[ia * 3 + 1] * b0 + p[ib * 3 + 1] * b1 + p[ic * 3 + 1] * b2,
        p[ia * 3 + 2] * b0 + p[ib * 3 + 2] * b1 + p[ic * 3 + 2] * b2,
      ).applyMatrix4(m)
      out[i * 3] = v.x
      out[i * 3 + 1] = v.y
      out[i * 3 + 2] = v.z
      outU[i] = d.s[ia] * b0 + d.s[ib] * b1 + d.s[ic] * b2
    }
  }
}
