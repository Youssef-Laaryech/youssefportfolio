// Records the site's WebGL into numbered JPEG frames for the showreel (dev server only).
//
// In the page (dev server, on the index), right after "Hold to enter" has been pressed:
//     const r = await import('/art/reel/record.js'); r.record()   // then poll r.status
//
// GSAP's ticker is put to sleep and stepped by hand. With lag smoothing pinned to one frame, every
// tick advances the site by exactly 1/30 s however long the capture takes, so the footage is smooth
// and the timing true. performance.now() is faked the same way for the code that reads it.
// Frames go through the dev server's /__capture endpoint to art/capture/<take>/0000.jpg.

const FPS = 30
const W = window
export const status = { state: 'idle', take: '', frame: 0, error: null }

let realNow = performance.now.bind(performance)
let fakeNow = 0
let lastTick = 0
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const clamp01 = (x) => Math.max(0, Math.min(1, x))
const pointer = (x, y) => W.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y }))

async function tick() {
  const wait = 1000 / FPS + 2 - (realNow() - lastTick)
  if (wait > 0) await sleep(wait)
  fakeNow += 1000 / FPS
  lastTick = realNow()
  W.__gsap.ticker.tick()
}

function grab(take, n) {
  // Synchronous on purpose: called in the same task as the render, while the frame is still in the
  // drawing buffer. (toBlob encodes in idle time, and with the ticker asleep there is almost none.)
  const url = document.getElementById('stage').toDataURL('image/jpeg', 0.9)
  return fetch(url)
    .then((r) => r.blob())
    .then((b) => fetch(`/__capture?dir=${take}&name=${String(n).padStart(4, '0')}.jpg`, { method: 'POST', body: b }))
}

async function take(name, seconds, perFrame) {
  status.take = name
  const n = Math.round(seconds * FPS)
  for (let i = 0; i < n; i++) {
    perFrame?.(i / (n - 1), i / FPS)
    await tick()
    await grab(name, i)
    status.frame++
  }
}

async function settle(seconds, perFrame) {
  const n = Math.round(seconds * FPS)
  for (let i = 0; i < n; i++) {
    perFrame?.(i / FPS)
    await tick()
  }
}

export async function record() {
  const s = W.__stage
  const g = W.__gsap
  status.state = 'recording'
  // fixed quality: 1 px per CSS px, no adaptive steps while frames are slow
  s.adapt = () => {}
  s.dprIdx = 1
  s.dprMax = 1
  s.applySize()
  realNow = performance.now.bind(performance)
  fakeNow = realNow()
  const origNow = performance.now
  performance.now = () => fakeNow
  g.ticker.lagSmoothing(1000 / FPS, 1000 / FPS)
  g.ticker.sleep()
  lastTick = realNow()
  try {
    // 1 — enter: the hall of thirty blades rises out of the ground, a light runs up the edges, and it stays
    pointer(innerWidth * 0.5, innerHeight * 0.55)
    W.__intro.seek(0)
    W.__intro.play()
    await take('01-enter', 6.2)

    // 2 — 30 days: through the flood, and the blades of the days not built yet break into shards
    W.__go({ name: 'days' }, innerWidth * 0.36, innerHeight * 0.06)
    await take('02-days', 5.6)

    // 3 — red team: a stroke of crimson ink through the dark
    W.__go({ name: 'red' }, innerWidth * 0.62, innerHeight * 0.06)
    await settle(2.4)
    await take('03-ink', 3.8, (u, t) => {
      const k = clamp01(t / 2.4)
      if (k < 1) pointer(innerWidth * (0.12 + 0.76 * ease(k)), innerHeight * (0.52 + 0.2 * Math.sin(k * Math.PI * 2.2)))
    })

    // 4 — contact: the storm returns to one blade, forged pommel first, laid through the name
    pointer(innerWidth * 0.6, innerHeight * 0.4)
    W.__go({ name: 'contact' }, innerWidth * 0.82, innerHeight * 0.06)
    await take('04-contact', 7.6, (u, t) => {
      const k = clamp01((t - 4.0) / 3.4)
      pointer(innerWidth * (0.6 - 0.25 * ease(k)), innerHeight * (0.4 + 0.12 * ease(k)))
    })
    status.state = 'done'
  } catch (e) {
    status.state = 'failed'
    status.error = String(e)
  } finally {
    performance.now = origNow
    g.ticker.lagSmoothing(0)
    g.ticker.wake()
  }
}
