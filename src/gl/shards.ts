import * as THREE from 'three'
import type { Corridor } from './corridor'
import type { Katana } from './katana'
import { buildBlade, rng, type View } from './formations'

// Poses: 0 text · 1 storm · 2 senkei · 3 blade · 4 drift · 5 corridor
export const POSE = { text: 0, storm: 1, senkei: 2, blade: 3, drift: 4, corridor: 5 } as const
export type PoseName = keyof typeof POSE

/** A forged sliver: two triangles meeting at a raised ridge (shinogi), so each half catches light on its own. */
function bladeGeometry() {
  const top = [0, 0.5, 0]
  const bot = [0, -0.5, 0]
  const l = [-0.08, -0.12, -0.035]
  const r = [0.08, -0.12, -0.035]
  const pos = new Float32Array([...top, ...l, ...bot, ...top, ...bot, ...r])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

const vertex = /* glsl */ `
  uniform float uTime, uT, uPoseA, uPoseB, uFade, uHover, uDisturb, uKatana;
  uniform vec2 uBreak;           // how broken the hall's blades are: x unfinished days, y finished days (0 whole, 2.3 gone)
  uniform vec3 uDrift;           // where the storm is centred
  uniform vec2 uView;            // world w, h at z = 0
  uniform sampler2D uVel;        // fluid velocity (sim texels / s)
  uniform vec2 uVelTexel;
  attribute vec3 aText, aBlade, aCorr;
  attribute float aCorrU, aBladeU;
  attribute vec4 aSeed;
  attribute float aCol, aLit;
  varying vec3 vN, vWorld;
  varying float vLit, vDim, vHover, vRose, vFade, vBase, vFog;

  const float TAU = 6.2831853;

  mat3 euler(vec3 a) {
    vec3 s = sin(a), c = cos(a);
    mat3 rx = mat3(1., 0., 0., 0., c.x, s.x, 0., -s.x, c.x);
    mat3 ry = mat3(c.y, 0., -s.y, 0., 1., 0., s.y, 0., c.y);
    mat3 rz = mat3(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.);
    return rz * ry * rx;
  }

  vec3 storm(float slow) {
    float r = mix(2.2, uView.x * 0.55 + 3.4, pow(aSeed.z, 0.7));
    float sp = (0.07 + 0.2 * aSeed.y) * (3.2 / (1.0 + r * 0.45)) * slow;
    float a = aSeed.x * TAU + uTime * sp;
    float y = (aSeed.w - 0.5) * uView.y * 1.3 + sin(a * 2.0 + aSeed.x * 31.0) * 0.3;
    return vec3(cos(a) * r, y, sin(a) * r * 0.9 - 3.2) + uDrift;
  }

  vec3 posePos(float id) {
    if (id < 0.5) return aText + vec3(0.0, sin(uTime * 0.8 + aSeed.x * 50.0) * 0.006, 0.0);
    if (id < 1.5) return storm(1.0);
    if (id < 2.5) return aCorr;
    if (id < 3.5) return aBlade;
    if (id > 4.5) return aCorr;
    vec3 p = storm(0.3);
    return vec3(p.x * 1.25, p.y * 1.1, p.z - 3.5);
  }

  vec3 poseRot(float id) {
    float t = uTime;
    if (id < 0.5) return vec3((aSeed.y - 0.5) * 1.2 + sin(t * 0.6 + aSeed.x * 40.0) * 0.3,
                              (aSeed.z - 0.5) * 1.2 + cos(t * 0.5 + aSeed.w * 40.0) * 0.3,
                              aSeed.w * TAU);
    if (id < 1.5 || (id > 3.5 && id < 4.5)) {
      float s = id > 3.5 ? 0.35 : 1.0;
      return vec3(t * s * (0.4 + aSeed.y * 1.3) + aSeed.x * 20.0,
                  t * s * (0.3 + aSeed.z) + aSeed.w * 20.0,
                  aSeed.x * TAU + t * s * 0.2);
    }
    return vec3((aSeed.y - 0.5) * 0.6 + sin(t * 0.7 + aSeed.x * 30.0) * 0.18,
                (aSeed.z - 0.5) * 1.1 + sin(t * 0.9 + aSeed.w * 30.0) * 0.25,
                (aSeed.w - 0.5) * 0.3);
  }

  float poseScale(float id) {
    if (id < 0.5) return 0.046;
    if (id < 1.5) return 0.085;
    if (id < 3.5) return 0.058;
    if (id > 4.5) return 0.07;
    return 0.07;
  }

  // how much diffuse light a pose keeps: formations read as solid, storms read as glints
  float poseBase(float id) {
    if (id < 0.5) return 0.42;
    if (id < 1.5) return 0.16;
    if (id < 3.5) return 0.36;
    if (id > 4.5) return 0.3;
    return 0.12;
  }

  float easeIO(float x) { return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5; }

  void main() {
    vec3 A = posePos(uPoseA);
    vec3 B = posePos(uPoseB);

    // staggered release: a sweep from left to right plus individual hesitation
    float sweep = clamp(A.x / uView.x + 0.5, 0.0, 1.0);
    float delay = aSeed.y * 0.16 + sweep * 0.34;
    float e = easeIO(clamp((uT - delay) / 0.5, 0.0, 1.0));
    // the hall (poses 2 and 5): a shard exists only where its sliver has broken off the blade,
    // and leaving the hall it takes flight the moment it comes loose
    bool corrA = abs(uPoseA - 5.0) < 0.5 || abs(uPoseA - 2.0) < 0.5;
    bool corrB = abs(uPoseB - 5.0) < 0.5 || abs(uPoseB - 2.0) < 0.5;
    float th = mix(uBreak.x, uBreak.y, aLit) * 1.35 - (1.0 - aCorrU) * 0.35;
    if (corrA && !corrB) e = min(e, easeIO(clamp((th - aSeed.x) * 0.85, 0.0, 1.0)));
    float wC = (corrA ? 1.0 - e : 0.0) + (corrB ? e : 0.0);
    float flight = sin(e * 3.14159265);

    vec3 arc = normalize(vec3(aSeed.x - 0.5, aSeed.w - 0.5, 0.5 + aSeed.z)) * (0.4 + 2.2 * aSeed.z);
    vec3 pos = mix(A, B, e) + arc * flight;

    vec3 rot = mix(poseRot(uPoseA), poseRot(uPoseB), e) + vec3(flight * aSeed.x * TAU, flight * aSeed.y * 3.14, 0.0);
    float scl = mix(poseScale(uPoseA), poseScale(uPoseB), e) * (1.0 + flight * 0.8) * (0.55 + 0.9 * aSeed.z);

    // the fluid underneath pushes shards around and flips them into the light
    vec4 clip0 = projectionMatrix * viewMatrix * vec4(pos, 1.0);
    vec2 suv = clip0.xy / clip0.w * 0.5 + 0.5;
    vec2 vel = texture2D(uVel, suv).xy * uVelTexel;     // uv / s
    float sp = length(vel);
    pos.xy += vel * uView * 0.09 * uDisturb;
    pos.z += sp * 1.6 * (aSeed.z - 0.35) * uDisturb;
    rot.x += sp * 6.0 * (aSeed.y - 0.5) * uDisturb;
    rot.y += sp * 4.0 * (aSeed.x - 0.5) * uDisturb;

    float wS = (abs(uPoseA - 2.0) < 0.5 ? 1.0 - e : 0.0) + (abs(uPoseB - 2.0) < 0.5 ? e : 0.0);
    vLit = aLit * wS;
    vDim = (1.0 - aLit) * wS;
    vHover = (abs(aCol - uHover) < 0.5 ? 1.0 : 0.0) * wS;
    vRose = step(0.972, fract(aSeed.w * 7.13));
    vFade = uFade;
    vBase = mix(poseBase(uPoseA), poseBase(uPoseB), e);

    scl *= 0.35 + 0.65 * uFade;
    scl *= mix(1.0, smoothstep(0.0, 0.04, th - aSeed.x), wC);
    // Sheathe: the shards that landed on the katana give way to the forged steel, pommel first
    float wB = (abs(uPoseA - 3.0) < 0.5 ? 1.0 - e : 0.0) + (abs(uPoseB - 3.0) < 0.5 ? e : 0.0);
    float thk = (1.0 - uKatana) * 1.35 - (1.0 - aBladeU) * 0.35;
    scl *= 1.0 - wB * (1.0 - smoothstep(0.0, 0.04, thk - aSeed.x));
    mat3 R = euler(rot);
    vec3 local = R * (position * vec3(scl, scl, scl));
    vec3 world = pos + local;
    vN = R * normal;
    vWorld = world;
    vFog = smoothstep(-11.0, 1.5, world.z);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`

const fragment = /* glsl */ `
  uniform vec3 uLight;
  uniform sampler2D uMatcap;
  varying vec3 vN, vWorld;
  varying float vLit, vDim, vHover, vRose, vFade, vBase, vFog;
  void main() {
    vec3 N = normalize(vN);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 L = normalize(uLight);
    vec3 H = normalize(L + V);
    float diff = max(dot(N, L), 0.0);
    float spec = pow(max(dot(N, H), 0.0), 56.0);
    float spec2 = pow(max(dot(N, normalize(vec3(-0.6, -0.4, 1.0) + V)), 0.0), 24.0);
    float rim = pow(1.0 - abs(dot(N, V)), 3.0);

    vec3 steel = mix(vec3(0.36, 0.38, 0.42), vec3(0.74, 0.56, 0.58), vRose * 0.7);
    // each facet also mirrors the studio rendered in Blender, so slivers flash as they turn
    vec3 nv = normalize((viewMatrix * vec4(N, 0.0)).xyz);
    vec3 env = texture2D(uMatcap, clamp(nv.xy * 0.48 + 0.5, 0.02, 0.98)).rgb;
    vec3 col = steel * (0.04 + vBase * diff * 0.8)
             + env * (0.35 + vBase * 1.6)
             + vec3(1.0, 0.97, 0.93) * spec * 3.0
             + vec3(0.55, 0.6, 0.72) * spec2 * 0.35
             + vec3(0.45, 0.5, 0.6) * rim * 0.18;
    col *= 1.0 - 0.8 * vDim;
    col += vec3(1.0, 0.96, 0.9) * (vLit * (0.05 + spec * 0.8) + vHover * 0.9);
    col *= vFade * mix(0.05, 1.0, vFog * vFog);
    gl_FragColor = vec4(col, 1.0);
  }
`

export class Shards {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  uniforms: Record<string, THREE.IUniform>
  private n: number
  private aText: THREE.InstancedBufferAttribute
  private aBlade: THREE.InstancedBufferAttribute
  private aCol: THREE.InstancedBufferAttribute
  private aLit: THREE.InstancedBufferAttribute
  private aCorr: THREE.InstancedBufferAttribute
  private aCorrU: THREE.InstancedBufferAttribute
  private aBladeU: THREE.InstancedBufferAttribute

  constructor(n: number, velTex: THREE.Texture, velTexel: THREE.Vector2) {
    this.n = n
    const base = bladeGeometry()
    const geo = new THREE.InstancedBufferGeometry()
    geo.setAttribute('position', base.getAttribute('position'))
    geo.setAttribute('normal', base.getAttribute('normal'))
    geo.instanceCount = n

    const r = rng(7)
    const seed = new Float32Array(n * 4)
    for (let i = 0; i < seed.length; i++) seed[i] = r()
    this.aText = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)
    this.aBlade = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)
    this.aLit = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)
    this.aCorr = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)
    this.aCorrU = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)
    this.aBladeU = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)
    geo.setAttribute('aBladeU', this.aBladeU)
    geo.setAttribute('aCorr', this.aCorr)
    geo.setAttribute('aCorrU', this.aCorrU)
    geo.setAttribute('aText', this.aText)
    geo.setAttribute('aBlade', this.aBlade)
    geo.setAttribute('aCol', this.aCol)
    geo.setAttribute('aLit', this.aLit)
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))

    this.uniforms = {
      uTime: { value: 0 },
      uT: { value: 0 },
      uPoseA: { value: POSE.storm },
      uPoseB: { value: POSE.storm },
      uFade: { value: 1 },
      uHover: { value: -1 },
      uDisturb: { value: 1 },
      uBreak: { value: new THREE.Vector2(2.3, 2.3) },
      uDrift: { value: new THREE.Vector3() },
      uKatana: { value: 0 },
      uMatcap: { value: null },
      uView: { value: new THREE.Vector2(1, 1) },
      uVel: { value: velTex },
      uVelTexel: { value: velTexel },
      uLight: { value: new THREE.Vector3(0.4, 0.7, 1) },
    }
    const mat = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: this.uniforms, side: THREE.DoubleSide })
    this.mesh = new THREE.Mesh(geo, mat)
    this.mesh.frustumCulled = false
  }

  /** Rebuild every target formation for the current viewport. */
  layout(view: View, lit: boolean[], corridor: Corridor, katana: Katana) {
    if (katana.loaded) katana.sample(view, this.aBlade.array as Float32Array, this.aBladeU.array as Float32Array, this.n)
    else buildBlade(this.aBlade.array as Float32Array, this.n, view)
    corridor.build(view, lit)
    corridor.sample(this.aCorr.array as Float32Array, this.aCorrU.array as Float32Array, this.aCol.array as Float32Array, this.n)
    const litArr = this.aLit.array as Float32Array
    const colArr = this.aCol.array as Float32Array
    for (let i = 0; i < this.n; i++) litArr[i] = lit[colArr[i]] ? 1 : 0
    for (const a of [this.aText, this.aBlade, this.aBladeU, this.aCol, this.aLit, this.aCorr, this.aCorrU]) a.needsUpdate = true
    ;(this.uniforms.uView.value as THREE.Vector2).set(view.w, view.h)
  }
}
