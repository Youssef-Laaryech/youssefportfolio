import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { CAM_Z, FOV, viewSize, type View } from './formations'
import { Corridor } from './corridor'
import { Fluid, inkMaterial } from './fluid'
import { Katana } from './katana'
import { Lockup } from './lockup'
import matcapUrl from '../assets/steel-matcap.jpg'
import { POSE, Shards, type PoseName } from './shards'

export type Tier = 'high' | 'mid' | 'low'

export function detectTier(): Tier {
  const coarse = matchMedia('(pointer: coarse)').matches
  const cores = navigator.hardwareConcurrency || 4
  const small = Math.min(screen.width, screen.height) < 700
  if (coarse && small) return 'low'
  if (cores >= 8 && !coarse) return 'high'
  return 'mid'
}

export function webgl2Available() {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

const FinishShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uShift: { value: 0 }, uCA: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uShift, uCA; uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      float ca = 0.0012 + uShift + uCA * dot(c, c) * 4.0; // fringes grow toward the frame edges
      vec3 col = vec3(texture2D(tDiffuse, vUv + c * ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - c * ca).b);
      float vig = smoothstep(1.15, 0.3, length(c * vec2(1.0, 0.85)));
      col *= mix(0.5, 1.0, vig);
      col += (hash(vUv * uRes + fract(uTime) * 91.7) - 0.5) * 0.04;
      gl_FragColor = vec4(col, 1.0);
    }`,
}

const COUNTS: Record<Tier, number> = { high: 44000, mid: 24000, low: 12000 }
const DPR_STEPS = [0.75, 1, 1.25, 1.5, 2]

export class Stage {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera: THREE.PerspectiveCamera
  composer: EffectComposer
  bloom: UnrealBloomPass
  finish: ShaderPass
  fluid: Fluid
  shards: Shards
  corridor = new Corridor()
  katana = new Katana()
  lockup: Lockup
  /** Resolves once the Blender assets (katana, steel studio) are in. */
  ready: Promise<void>
  /** Extra chromatic aberration, used by the release sequence. */
  ca = 0
  ink: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  view: View
  tier: Tier
  private dprIdx: number
  private dprMax: number
  private frames: number[] = []
  private goodWindows = 0
  private time = 0
  private pointer = { x: 0.5, y: 0.5, px: 0.5, py: 0.5, moved: false, nx: 0, ny: 0 }
  private lightTarget = new THREE.Vector3(0.4, 0.7, 1)
  private ambientClock = 0
  inkLevel = 0
  onResize: (() => void) | null = null

  constructor(canvas: HTMLCanvasElement, private lit: boolean[], font: string, teams: number[] = []) {
    this.tier = detectTier()
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false })
    this.renderer.setClearColor(0x050506, 1)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05

    this.dprMax = Math.min(devicePixelRatio || 1, this.tier === 'low' ? 1.5 : 2)
    this.dprIdx = DPR_STEPS.findIndex((d) => d >= Math.min(this.dprMax, this.tier === 'high' ? 1.5 : 1.25))
    if (this.dprIdx < 0) this.dprIdx = 1

    this.view = viewSize(innerWidth / innerHeight)
    this.camera = new THREE.PerspectiveCamera(FOV, this.view.aspect, 0.1, 60)
    this.camera.position.set(0, 0, CAM_Z)

    this.fluid = new Fluid(this.renderer, this.tier === 'low' ? 96 : 128, this.tier === 'high' ? 640 : 384)

    this.ink = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), inkMaterial(this.fluid.dyeTexel))
    this.ink.frustumCulled = false
    this.ink.renderOrder = -1
    this.scene.add(this.ink)

    this.shards = new Shards(COUNTS[this.tier], this.fluid.velocity.read.texture, this.fluid.simTexel)
    this.scene.add(this.shards.mesh)
    this.corridor.teams = teams
    this.scene.add(this.corridor.group)
    this.scene.add(this.katana.mesh)
    this.lockup = new Lockup(font, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()))
    this.scene.add(this.lockup.group)

    const size = new THREE.Vector2(innerWidth, innerHeight)
    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(size, 0.5, 0.5, 0.86)
    this.bloom.enabled = this.tier !== 'low'
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.finish = new ShaderPass(FinishShader)
    this.composer.addPass(this.finish)

    this.applySize()
    this.layout()
    this.ready = this.loadAssets()

    addEventListener('pointermove', this.onPointer, { passive: true })
    let t: number | undefined
    addEventListener('resize', () => {
      clearTimeout(t)
      this.applySize()
      t = window.setTimeout(() => {
        this.layout()
        this.onResize?.()
      }, 120)
    })
  }

  /** Rebuild every formation for the current viewport. */
  private layout() {
    this.shards.layout(this.view, this.lit, this.corridor, this.katana)
    this.lockup.layout(this.view)
  }

  private async loadAssets() {
    const matcap = await new THREE.TextureLoader().loadAsync(matcapUrl).catch(() => null)
    if (matcap) {
      matcap.colorSpace = THREE.SRGBColorSpace
      this.shards.uniforms.uMatcap.value = matcap
      this.katana.uniforms.uMatcap.value = matcap
    }
    try {
      await this.katana.load()
      this.layout()
    } catch (e) {
      console.warn('katana unavailable, keeping the drawn blade', e)
    }
  }

  /** Compile every shader before the reveal, so the first frame never hitches. */
  async warm() {
    await this.ready
    this.corridor.group.visible = true
    this.katana.mesh.visible = this.katana.loaded
    this.lockup.group.visible = true
    const r = this.renderer as THREE.WebGLRenderer & { compileAsync?: (s: THREE.Object3D, c: THREE.Camera) => Promise<unknown> }
    if (r.compileAsync) await r.compileAsync(this.scene, this.camera)
    else this.renderer.compile(this.scene, this.camera)
    this.fluid.step(1 / 60)
    this.composer.render()
    this.corridor.group.visible = false
    this.katana.mesh.visible = false
    this.lockup.group.visible = false
  }

  private applySize() {
    const dpr = DPR_STEPS[this.dprIdx]
    this.view = viewSize(innerWidth / innerHeight)
    this.camera.aspect = this.view.aspect
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(innerWidth, innerHeight, false)
    this.composer.setPixelRatio(dpr)
    this.composer.setSize(innerWidth, innerHeight)
    ;(this.finish.uniforms.uRes.value as THREE.Vector2).set(innerWidth * dpr, innerHeight * dpr)
    this.fluid.aspect = this.view.aspect
  }

  private onPointer = (e: PointerEvent) => {
    const p = this.pointer
    p.x = e.clientX / innerWidth
    p.y = 1 - e.clientY / innerHeight
    p.moved = true
  }

  setPose(a: PoseName, b: PoseName, t: number) {
    const u = this.shards.uniforms
    u.uPoseA.value = POSE[a]
    u.uPoseB.value = POSE[b]
    u.uT.value = t
  }
  setFade(f: number) { this.shards.uniforms.uFade.value = f }
  /** How broken the hall is: unfinished days' blades, finished days' blades (0 whole … 2.3 all shards). */
  setBreak(unfinished: number, finished: number) {
    ;(this.corridor.uniforms.uBreak.value as THREE.Vector2).set(unfinished, finished)
    ;(this.shards.uniforms.uBreak.value as THREE.Vector2).set(unfinished, finished)
  }
  setHover(col: number) { this.shards.uniforms.uHover.value = col }

  /** Project a world point to CSS pixels. */
  project(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, z).project(this.camera)
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }
  }

  /** Adaptive quality: step the pixel ratio down when frames run long, back up when there is headroom. */
  private adapt(dtMs: number) {
    this.frames.push(dtMs)
    if (this.frames.length < 90) return
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length
    this.frames.length = 0
    if (avg > 21) {
      this.goodWindows = 0
      if (this.dprIdx > 0) { this.dprIdx--; this.applySize() }
      else if (this.bloom.enabled) this.bloom.enabled = false
    } else if (avg < 14) {
      this.goodWindows++
      if (this.goodWindows >= 4 && DPR_STEPS[this.dprIdx + 1] && DPR_STEPS[this.dprIdx + 1] <= this.dprMax) {
        this.goodWindows = 0
        this.dprIdx++
        this.applySize()
      }
    }
  }

  frame(dt: number, scrollVelocity: number) {
    const dts = Math.min(dt, 1 / 30)
    this.time += dts
    this.adapt(dt * 1000)

    // pointer → fluid
    const p = this.pointer
    if (p.moved) {
      const dx = (p.x - p.px) * this.view.aspect
      const dy = p.y - p.py
      const ink = this.inkLevel > 0.05 ? Math.min(Math.hypot(dx, dy) * 16, 0.6) * this.inkLevel : 0
      this.fluid.splat(p.x, p.y, dx * 5200, dy * 5200, ink)
      p.px = p.x
      p.py = p.y
      p.moved = false
    }
    // ambient ink so the flood section lives on touch screens and when idle
    if (this.inkLevel > 0.3) {
      this.ambientClock += dts
      if (this.ambientClock > 0.9) {
        this.ambientClock = 0
        const x = Math.random(), y = Math.random() * 0.8 + 0.1
        const a = Math.random() * Math.PI * 2
        this.fluid.splat(x, y, Math.cos(a) * 260, Math.sin(a) * 260, 0.35 * this.inkLevel, 0.004)
      }
    }
    this.fluid.step(dts)

    // the key light follows the cursor, so glints sweep across the blades
    p.nx += ((p.x - 0.5) * 2 - p.nx) * 0.06
    p.ny += ((p.y - 0.5) * 2 - p.ny) * 0.06
    this.lightTarget.set(p.nx * 1.3 + 0.2, p.ny * 1.1 + 0.6, 1)
    // and the camera leans with it, so near and far things part a little (depth you can feel)
    this.camera.position.set(p.nx * 0.22, p.ny * 0.13, CAM_Z)
    this.camera.lookAt(0, 0, 0)

    const u = this.shards.uniforms
    u.uTime.value = this.time
    u.uVel.value = this.fluid.velocity.read.texture
    ;(u.uLight.value as THREE.Vector3).copy(this.lightTarget)

    const im = this.ink.material.uniforms
    im.uDye.value = this.fluid.dye.read.texture
    im.uInk.value = this.inkLevel
    ;(im.uLight.value as THREE.Vector3).copy(this.lightTarget)
    this.ink.visible = this.inkLevel > 0.001

    this.finish.uniforms.uTime.value = this.time
    this.finish.uniforms.uShift.value = Math.min(Math.abs(scrollVelocity) * 0.00012, 0.006)
    this.finish.uniforms.uCA.value = this.ca
    this.corridor.uniforms.uTime.value = this.time
    const ku = this.katana.uniforms
    ku.uTime.value = this.time
    ku.uLight.value.copy(this.lightTarget)
    // moving the cursor slides the studio across the steel; at rest it drifts on its own
    ku.uLook.value.set(p.nx * 0.045 + Math.sin(this.time * 0.23) * 0.012, p.ny * 0.03 + Math.cos(this.time * 0.17) * 0.01)

    this.composer.render(dts)
  }
}
