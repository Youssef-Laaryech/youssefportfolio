// Target shapes the shards fly between. Everything is in world units on the z=0 plane,
// where the visible area is view.w × view.h (perspective camera, fov 35°, distance 10).

export type View = { w: number; h: number; aspect: number }

export const FOV = 35
export const CAM_Z = 10

export function viewSize(aspect: number): View {
  const h = 2 * CAM_Z * Math.tan((FOV * Math.PI) / 360)
  return { w: h * aspect, h, aspect }
}

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/* ---------------- text ---------------- */

export type TextSample = { pts: Float32Array; count: number; boxAspect: number }
const textCache = new Map<string, TextSample>()

/** Rasterise text and keep every filled pixel, normalised so the box width is 1. */
export function sampleText(lines: string[], fontFamily: string): TextSample {
  const key = lines.join('|') + fontFamily
  const hit = textCache.get(key)
  if (hit) return hit

  const cw = 2200
  const c = document.createElement('canvas')
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.font = `400 200px ${fontFamily}`
  const widest = Math.max(...lines.map((l) => g.measureText(l).width))
  const size = Math.floor((200 * (cw * 0.96)) / widest)
  const lineH = size * 0.92
  const ch = Math.ceil(lineH * lines.length + size * 0.35)
  c.width = cw
  c.height = ch
  g.font = `400 ${size}px ${fontFamily}`
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  lines.forEach((l, i) => g.fillText(l, cw / 2, size * 0.86 + i * lineH))

  const data = g.getImageData(0, 0, cw, ch).data
  const tmp: number[] = []
  for (let y = 0; y < ch; y += 1) {
    for (let x = 0; x < cw; x += 1) {
      if (data[(y * cw + x) * 4 + 3] > 140) tmp.push(x / cw - 0.5, -(y / ch - 0.5) * (ch / cw))
    }
  }
  const out = { pts: new Float32Array(tmp), count: tmp.length / 2, boxAspect: cw / ch }
  textCache.set(key, out)
  return out
}

export function buildText(out: Float32Array, n: number, view: View, sample: TextSample, seed = 1) {
  const r = rng(seed)
  const width = view.w * (view.aspect < 0.9 ? 0.86 : 0.8)
  const yOff = view.h * 0.05
  const px = (1 / 2200) * width // one source pixel in world units
  for (let i = 0; i < n; i++) {
    const j = Math.floor(r() * sample.count) * 2
    out[i * 3] = (sample.pts[j] * width) + (r() - 0.5) * px * 2
    out[i * 3 + 1] = sample.pts[j + 1] * width + yOff + (r() - 0.5) * px * 2
    out[i * 3 + 2] = (r() - 0.5) * 0.12
  }
}

/* ---------------- swords ---------------- */

type SwordSpec = { x: number; base: number; z: number; len: number; bw: number; curve: number; tilt: number }

/** One point inside a katana silhouette: hilt, guard, curved blade with a rounded point. */
function swordPoint(s: SwordSpec, r: () => number, o: number[]) {
  const hilt = s.len * 0.24
  const k = r()
  let x: number
  let y: number
  if (k < 0.11) {
    // hilt
    x = (r() - 0.5) * s.bw * 1.1
    y = r() * hilt
  } else if (k < 0.16) {
    // guard (tsuba): flat ellipse
    const a = r() * Math.PI * 2
    const rr = Math.sqrt(r())
    x = Math.cos(a) * rr * s.bw * 2.4
    y = hilt + Math.sin(a) * rr * s.bw * 0.45
  } else {
    // blade
    const u = Math.pow(r(), 0.9)
    const half = s.bw * 0.5 * Math.sqrt(Math.max(0, 1 - u)) * (1 - 0.25 * u)
    x = (r() * 2 - 1) * half + s.curve * u * u
    y = hilt + s.bw * 0.45 + u * s.len
  }
  const c = Math.cos(s.tilt)
  const sn = Math.sin(s.tilt)
  o[0] = s.x + x * c - y * sn
  o[1] = s.base + x * sn + y * c
  o[2] = s.z + (r() - 0.5) * s.bw * 0.6
}

/** The final single blade. */
export function buildBlade(out: Float32Array, n: number, view: View, seed = 3) {
  const r = rng(seed)
  const wide = view.aspect > 1.1
  const len = view.h * (wide ? 0.66 : 0.5)
  const spec: SwordSpec = {
    x: wide ? view.w * 0.27 : view.w * 0.18,
    base: -view.h * (wide ? 0.46 : 0.3),
    z: 0,
    len,
    bw: len * 0.05,
    curve: len * 0.06,
    tilt: wide ? 0.16 : 0.1,
  }
  const p = [0, 0, 0]
  for (let i = 0; i < n; i++) {
    swordPoint(spec, r, p)
    out[i * 3] = p[0]
    out[i * 3 + 1] = p[1]
    out[i * 3 + 2] = p[2]
  }
}
