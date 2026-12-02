import gsap from 'gsap'

// The Minazuki transition: a separate tiny WebGL2 canvas above the DOM.
// It floods from the click point with viscous fingers, then drains downward leaving streaks.

const vs = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

const fs = `#version 300 es
precision highp float;
uniform vec2 uRes, uOrigin;
uniform float uTime, uCover, uDrain;
out vec4 outColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return v;
}

float field(vec2 p) {
  float aspect = uRes.x / uRes.y;
  vec2 o = uOrigin / uRes.y;
  float maxR = length(vec2(max(o.x, aspect - o.x), max(o.y, 1.0 - o.y))) + 0.3;
  float d = distance(p, o);
  float ang = atan(p.y - o.y, p.x - o.x);
  float n = fbm(p * 2.4 + vec2(0.0, uTime * 0.1));
  float fingers = fbm(vec2(ang * 2.2 + 4.0, d * 1.5 - uTime * 0.25));
  float h1 = uCover * maxR * 1.05 - d + (n - 0.5) * 0.24 + (fingers - 0.5) * 0.3 * smoothstep(0.0, 0.5, uCover);
  float streak = pow(fbm(vec2(p.x * 7.0, 3.1)), 2.5) * 1.6;
  float surface = 1.2 - uDrain * 2.1 + streak * uDrain * 1.1;
  float h2 = surface - p.y + (n - 0.5) * 0.06;
  return min(h1, h2);
}

void main() {
  vec2 p = gl_FragCoord.xy / uRes.y;
  float h = field(p);
  float mask = smoothstep(0.0, 2.0 / uRes.y, h);
  if (mask <= 0.0) { outColor = vec4(0.0); return; }

  // meniscus: a thick bulge right at the front gives the liquid its volume
  float e = 2.0 / uRes.y;
  float gx = smoothstep(0.0, 0.06, field(p + vec2(e, 0.0))) - smoothstep(0.0, 0.06, field(p - vec2(e, 0.0)));
  float gy = smoothstep(0.0, 0.06, field(p + vec2(0.0, e))) - smoothstep(0.0, 0.06, field(p - vec2(0.0, e)));
  vec3 N = normalize(vec3(-gx * 9.0, -gy * 9.0, 1.0));
  vec3 L = normalize(vec3(-0.4, 0.65, 1.0));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(N, H), 0.0), 70.0);
  float depth = smoothstep(0.0, 0.18, h);

  vec3 rim = vec3(0.58, 0.03, 0.07);
  vec3 core = vec3(0.035, 0.0, 0.006);
  vec3 col = mix(rim, core, depth);
  col += vec3(1.0, 0.82, 0.82) * spec * (1.0 - depth * 0.85) * 1.2;
  col += vec3(0.25, 0.0, 0.03) * fbm(p * 5.0 + uTime * 0.05) * (1.0 - depth) * 0.6;
  outColor = vec4(col * mask, mask);
}`

export class Flood {
  private gl: WebGL2RenderingContext | null
  private prog: WebGLProgram | null = null
  private u: Record<string, WebGLUniformLocation | null> = {}
  private state = { cover: 0, drain: 0, ox: 0, oy: 0 }
  private running = false
  private t0 = performance.now()

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false })
    if (!this.gl) return
    const gl = this.gl
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s))
      return s
    }
    const p = gl.createProgram()!
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs))
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs))
    gl.linkProgram(p)
    this.prog = p
    for (const k of ['uRes', 'uOrigin', 'uTime', 'uCover', 'uDrain']) this.u[k] = gl.getUniformLocation(p, k)
    this.resize()
    addEventListener('resize', () => this.resize())
  }

  get ok() { return !!this.gl }

  private resize() {
    const dpr = Math.min(devicePixelRatio, 1.25)
    this.canvas.width = Math.round(innerWidth * dpr)
    this.canvas.height = Math.round(innerHeight * dpr)
  }

  private draw = () => {
    const gl = this.gl
    if (!gl || !this.prog) return
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(this.prog)
    const s = this.state
    const k = this.canvas.width / innerWidth
    gl.uniform2f(this.u.uRes, this.canvas.width, this.canvas.height)
    gl.uniform2f(this.u.uOrigin, s.ox * k, (innerHeight - s.oy) * k)
    gl.uniform1f(this.u.uTime, (performance.now() - this.t0) / 1000)
    gl.uniform1f(this.u.uCover, s.cover)
    gl.uniform1f(this.u.uDrain, s.drain)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  private start() {
    if (this.running) return
    this.running = true
    this.canvas.classList.add('is-on')
    gsap.ticker.add(this.draw)
  }
  private stop() {
    this.running = false
    gsap.ticker.remove(this.draw)
    this.canvas.classList.remove('is-on')
    this.gl?.clear(this.gl.COLOR_BUFFER_BIT)
  }

  /** Flood the screen from (x, y) in CSS pixels. Resolves once fully covered. */
  cover(x: number, y: number, duration = 1.05) {
    Object.assign(this.state, { cover: 0, drain: 0, ox: x, oy: y })
    this.start()
    return new Promise<void>((res) => gsap.to(this.state, { cover: 1, duration, ease: 'power2.inOut', onComplete: res }))
  }

  /** Drain the liquid down and off the screen. */
  drain(duration = 1.25) {
    return new Promise<void>((res) =>
      gsap.to(this.state, { drain: 1, duration, ease: 'power2.in', onComplete: () => { this.stop(); res() } }),
    )
  }
}
