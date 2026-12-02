import * as THREE from 'three'
import { CAM_Z, type View } from './formations'

// The contact page's lockup: the name stacked in two words, a katana laid through the seam between
// them. The upper word sits behind the blade and the lower word in front of it, so the sword really
// passes between the letters (the depth test does the interleaving). Each word is one textured plane.
// When the katana has finished forging, the letters are revealed outward from the blade, as if it
// had just parted them.

const WORDS = ['YOUSSEF', 'LAARYECH'] as const
const Z = 0.5 // how far behind / in front of the blade the words sit
export const SWORD_CM = 97 // pommel to point, in model units

export type LockupLayout = {
  cx: number // centre of the text block
  cy: number // the seam between the words
  textW: number
  gap: number // empty band between the words (the blade is wider, so it overlaps both)
  swordCx: number // centre of the sword's span (pommel to point)
  swordLen: number
  tilt: number // the point rises a little
  narrow: boolean
}

export function lockupLayout(view: View): LockupLayout {
  const narrow = view.aspect < 0.9
  // the sword is longer than the name on both sides, like a title with a blade laid through it
  const textW = narrow ? view.w * 0.84 : Math.min(view.w * 0.5, view.h * 1.1)
  const ratio = narrow ? 1.14 : 1.55 // sword length / text width
  const left = narrow ? 0.6 : 0.81 // the pommel sticks out this far left of the text centre (× text width)
  const swordLen = textW * ratio
  // centre the sword on the screen; the text sits where that leaves it
  const swordCx = 0
  const cx = swordCx - (swordLen / 2 - left * textW)
  const k = swordLen / SWORD_CM
  // on a phone the lockup sits high, so the links fit underneath
  return { cx, cy: view.h * (narrow ? 0.2 : 0.075), textW, gap: 1.1 * k, swordCx, swordLen, tilt: narrow ? 0.03 : 0.04, narrow }
}

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const fragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uReveal, uSide, uFade;
  varying vec2 vUv;
  void main() {
    float a = texture2D(uMap, vUv).a;
    float d = uSide > 0.0 ? vUv.y : 1.0 - vUv.y; // 0 at the seam, 1 at the far edge
    float front = uReveal * 1.08;
    float m = smoothstep(d - 0.05, d, front);
    float glint = (1.0 - smoothstep(0.0, 0.035, abs(d - front + 0.02))) * step(front, 1.04);
    vec3 col = uColor + vec3(1.0, 0.98, 0.95) * glint * 1.6;
    gl_FragColor = vec4(col, a * m * uFade);
  }
`

type Word = { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; aspect: number }

export class Lockup {
  group = new THREE.Group()
  uniforms = { uReveal: { value: 0 }, uFade: { value: 1 } }
  private words: Word[] = []

  constructor(font: string, anisotropy: number) {
    WORDS.forEach((w, i) => {
      const { canvas, aspect } = drawWord(w, font)
      const map = new THREE.CanvasTexture(canvas)
      map.anisotropy = anisotropy
      map.generateMipmaps = true
      map.minFilter = THREE.LinearMipmapLinearFilter
      const mat = new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uMap: { value: map },
          // paper, a touch brighter than the page text: it has to hold its own against polished steel
          uColor: { value: new THREE.Color(0xf1eee8).convertSRGBToLinear() },
          uSide: { value: i === 0 ? 1 : -1 },
          uReveal: this.uniforms.uReveal,
          uFade: this.uniforms.uFade,
        },
      })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
      mesh.frustumCulled = false
      this.group.add(mesh)
      this.words.push({ mesh, aspect })
    })
    this.group.visible = false
  }

  layout(view: View) {
    const L = lockupLayout(view)
    this.words.forEach(({ mesh, aspect }, i) => {
      const top = i === 0
      const z = top ? -Z : Z
      // planes off z = 0 are drawn larger or smaller by perspective; this undoes it
      const s = (CAM_Z - z) / CAM_Z
      const h = L.textW / aspect
      const y = top ? L.cy + L.gap / 2 + h / 2 : L.cy - L.gap / 2 - h / 2
      mesh.scale.set(L.textW * s, h * s, 1)
      mesh.position.set(L.cx * s, y * s, z)
    })
  }
}

/** One word in Instrument Serif capitals, cropped tight to the cap height and baseline. */
function drawWord(word: string, font: string) {
  const c = document.createElement('canvas')
  const g = c.getContext('2d')!
  const size = 360
  const set = () => {
    g.font = `400 ${size}px ${font}`
    ;(g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${size * 0.015}px`
  }
  set()
  const m = g.measureText(word)
  const cap = g.measureText('H').actualBoundingBoxAscent
  const pad = Math.ceil(size * 0.02)
  const left = m.actualBoundingBoxLeft
  const w = Math.ceil(left + m.actualBoundingBoxRight)
  c.width = w + pad * 2
  c.height = Math.ceil(cap) + pad * 2
  set() // resizing the canvas resets its state
  g.fillStyle = '#fff'
  g.textBaseline = 'alphabetic'
  g.fillText(word, pad + left, pad + cap)
  // the canvas hugs the ink, so both words justify to one measure whatever their natural widths
  return { canvas: c, aspect: c.width / c.height }
}
