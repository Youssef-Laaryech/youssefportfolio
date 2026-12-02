import * as THREE from 'three'

// Stable-fluids solver (Stam 1999 / GPU Gems ch.38), written for three.js render targets.
// Velocity is stored in sim texels per second; dye density lives in the red channel.

const baseVert = /* glsl */ `
  uniform vec2 texelSize;
  varying vec2 vUv, vL, vR, vT, vB;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    vL = vUv - vec2(texelSize.x, 0.0);
    vR = vUv + vec2(texelSize.x, 0.0);
    vT = vUv + vec2(0.0, texelSize.y);
    vB = vUv - vec2(0.0, texelSize.y);
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`
const head = 'varying vec2 vUv, vL, vR, vT, vB;\n'

const frag = {
  advect: head + `
    uniform sampler2D uVelocity, uSource; uniform vec2 texelSize; uniform float dt, dissipation;
    void main() {
      vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
      gl_FragColor = texture2D(uSource, coord) / (1.0 + dissipation * dt);
    }`,
  divergence: head + `
    uniform sampler2D uVelocity;
    void main() {
      float L = texture2D(uVelocity, vL).x, R = texture2D(uVelocity, vR).x;
      float T = texture2D(uVelocity, vT).y, B = texture2D(uVelocity, vB).y;
      vec2 C = texture2D(uVelocity, vUv).xy;
      if (vL.x < 0.0) L = -C.x; if (vR.x > 1.0) R = -C.x;
      if (vT.y > 1.0) T = -C.y; if (vB.y < 0.0) B = -C.y;
      gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
    }`,
  curl: head + `
    uniform sampler2D uVelocity;
    void main() {
      float L = texture2D(uVelocity, vL).y, R = texture2D(uVelocity, vR).y;
      float T = texture2D(uVelocity, vT).x, B = texture2D(uVelocity, vB).x;
      gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
    }`,
  vorticity: head + `
    uniform sampler2D uVelocity, uCurl; uniform float curl, dt;
    void main() {
      float L = texture2D(uCurl, vL).x, R = texture2D(uCurl, vR).x;
      float T = texture2D(uCurl, vT).x, B = texture2D(uCurl, vB).x, C = texture2D(uCurl, vUv).x;
      vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
      force /= length(force) + 0.0001;
      force *= curl * C; force.y *= -1.0;
      vec2 v = texture2D(uVelocity, vUv).xy + force * dt;
      gl_FragColor = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
    }`,
  pressure: head + `
    uniform sampler2D uPressure, uDivergence;
    void main() {
      float L = texture2D(uPressure, vL).x, R = texture2D(uPressure, vR).x;
      float T = texture2D(uPressure, vT).x, B = texture2D(uPressure, vB).x;
      gl_FragColor = vec4((L + R + B + T - texture2D(uDivergence, vUv).x) * 0.25, 0.0, 0.0, 1.0);
    }`,
  gradient: head + `
    uniform sampler2D uPressure, uVelocity;
    void main() {
      float L = texture2D(uPressure, vL).x, R = texture2D(uPressure, vR).x;
      float T = texture2D(uPressure, vT).x, B = texture2D(uPressure, vB).x;
      vec2 v = texture2D(uVelocity, vUv).xy - vec2(R - L, T - B);
      gl_FragColor = vec4(v, 0.0, 1.0);
    }`,
  scale: head + `
    uniform sampler2D uTexture; uniform float value;
    void main() { gl_FragColor = value * texture2D(uTexture, vUv); }`,
  splat: head + `
    uniform sampler2D uTarget; uniform float aspectRatio, radius; uniform vec3 color; uniform vec2 point;
    void main() {
      vec2 p = vUv - point; p.x *= aspectRatio;
      vec3 s = exp(-dot(p, p) / radius) * color;
      gl_FragColor = vec4(texture2D(uTarget, vUv).xyz + s, 1.0);
    }`,
}

type Double = { read: THREE.WebGLRenderTarget; write: THREE.WebGLRenderTarget; swap(): void }

function target(w: number, h: number, filter: typeof THREE.LinearFilter | typeof THREE.NearestFilter) {
  return new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: filter,
    magFilter: filter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  })
}
function double(w: number, h: number, filter: typeof THREE.LinearFilter | typeof THREE.NearestFilter): Double {
  const d = {
    read: target(w, h, filter),
    write: target(w, h, filter),
    swap() {
      const t = d.read
      d.read = d.write
      d.write = t
    },
  }
  return d
}

export class Fluid {
  velocity: Double
  dye: Double
  private pressure: Double
  private divergence: THREE.WebGLRenderTarget
  private curlRT: THREE.WebGLRenderTarget
  private quad: THREE.Mesh
  private scene = new THREE.Scene()
  private cam = new THREE.Camera()
  private mats: Record<keyof typeof frag, THREE.ShaderMaterial>
  readonly simTexel: THREE.Vector2
  readonly dyeTexel: THREE.Vector2
  aspect = 1
  // tuned for "thick liquid that heals": fast-settling velocity, slow-fading dye
  config = { velocityDissipation: 1.6, dyeDissipation: 0.55, pressureDecay: 0.8, iterations: 18, curl: 22 }

  constructor(private renderer: THREE.WebGLRenderer, simRes = 128, dyeRes = 512) {
    const ar = window.innerWidth / window.innerHeight
    const sim = ar >= 1 ? [Math.round(simRes * ar), simRes] : [simRes, Math.round(simRes / ar)]
    const dye = ar >= 1 ? [Math.round(dyeRes * ar), dyeRes] : [dyeRes, Math.round(dyeRes / ar)]
    this.simTexel = new THREE.Vector2(1 / sim[0], 1 / sim[1])
    this.dyeTexel = new THREE.Vector2(1 / dye[0], 1 / dye[1])
    this.velocity = double(sim[0], sim[1], THREE.LinearFilter)
    this.dye = double(dye[0], dye[1], THREE.LinearFilter)
    this.pressure = double(sim[0], sim[1], THREE.NearestFilter)
    this.divergence = target(sim[0], sim[1], THREE.NearestFilter)
    this.curlRT = target(sim[0], sim[1], THREE.NearestFilter)

    const make = (fs: string, u: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({
        vertexShader: baseVert,
        fragmentShader: fs,
        uniforms: { texelSize: { value: this.simTexel }, ...u },
        depthTest: false,
        depthWrite: false,
      })
    const t = () => ({ value: null as THREE.Texture | null })
    this.mats = {
      advect: make(frag.advect, { uVelocity: t(), uSource: t(), dt: { value: 0 }, dissipation: { value: 0 } }),
      divergence: make(frag.divergence, { uVelocity: t() }),
      curl: make(frag.curl, { uVelocity: t() }),
      vorticity: make(frag.vorticity, { uVelocity: t(), uCurl: t(), curl: { value: 0 }, dt: { value: 0 } }),
      pressure: make(frag.pressure, { uPressure: t(), uDivergence: t() }),
      gradient: make(frag.gradient, { uPressure: t(), uVelocity: t() }),
      scale: make(frag.scale, { uTexture: t(), value: { value: 0 } }),
      splat: make(frag.splat, { uTarget: t(), aspectRatio: { value: 1 }, radius: { value: 0 }, color: { value: new THREE.Vector3() }, point: { value: new THREE.Vector2() } }),
    }
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mats.advect)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
    this.aspect = ar
  }

  private pass(mat: THREE.ShaderMaterial, out: THREE.WebGLRenderTarget) {
    this.quad.material = mat
    this.renderer.setRenderTarget(out)
    this.renderer.render(this.scene, this.cam)
  }

  /** x, y in uv (0..1, y up). dx, dy: velocity to inject. ink: dye density to add. */
  splat(x: number, y: number, dx: number, dy: number, ink: number, radius = 0.0022) {
    const m = this.mats.splat
    m.uniforms.aspectRatio.value = this.aspect
    m.uniforms.point.value.set(x, y)
    m.uniforms.radius.value = this.aspect > 1 ? radius * this.aspect : radius
    m.uniforms.uTarget.value = this.velocity.read.texture
    m.uniforms.color.value.set(dx, dy, 0)
    this.pass(m, this.velocity.write)
    this.velocity.swap()
    if (ink > 0) {
      m.uniforms.uTarget.value = this.dye.read.texture
      m.uniforms.color.value.set(ink, ink * 0.6, 0)
      m.uniforms.radius.value *= 1.4
      this.pass(m, this.dye.write)
      this.dye.swap()
    }
  }

  step(dt: number) {
    const c = this.config
    const M = this.mats
    M.curl.uniforms.uVelocity.value = this.velocity.read.texture
    this.pass(M.curl, this.curlRT)

    M.vorticity.uniforms.uVelocity.value = this.velocity.read.texture
    M.vorticity.uniforms.uCurl.value = this.curlRT.texture
    M.vorticity.uniforms.curl.value = c.curl
    M.vorticity.uniforms.dt.value = dt
    this.pass(M.vorticity, this.velocity.write)
    this.velocity.swap()

    M.divergence.uniforms.uVelocity.value = this.velocity.read.texture
    this.pass(M.divergence, this.divergence)

    M.scale.uniforms.uTexture.value = this.pressure.read.texture
    M.scale.uniforms.value.value = c.pressureDecay
    this.pass(M.scale, this.pressure.write)
    this.pressure.swap()

    M.pressure.uniforms.uDivergence.value = this.divergence.texture
    for (let i = 0; i < c.iterations; i++) {
      M.pressure.uniforms.uPressure.value = this.pressure.read.texture
      this.pass(M.pressure, this.pressure.write)
      this.pressure.swap()
    }

    M.gradient.uniforms.uPressure.value = this.pressure.read.texture
    M.gradient.uniforms.uVelocity.value = this.velocity.read.texture
    this.pass(M.gradient, this.velocity.write)
    this.velocity.swap()

    M.advect.uniforms.dt.value = dt
    M.advect.uniforms.uVelocity.value = this.velocity.read.texture
    M.advect.uniforms.uSource.value = this.velocity.read.texture
    M.advect.uniforms.dissipation.value = c.velocityDissipation
    this.pass(M.advect, this.velocity.write)
    this.velocity.swap()

    M.advect.uniforms.uVelocity.value = this.velocity.read.texture
    M.advect.uniforms.uSource.value = this.dye.read.texture
    M.advect.uniforms.dissipation.value = c.dyeDissipation
    this.pass(M.advect, this.dye.write)
    this.dye.swap()

    this.renderer.setRenderTarget(null)
  }
}

/** Fullscreen quad that renders the dye as thick, glossy, dark crimson liquid. */
export function inkMaterial(dyeTexel: THREE.Vector2) {
  return new THREE.ShaderMaterial({
    uniforms: { uDye: { value: null }, uTexel: { value: dyeTexel }, uInk: { value: 0 }, uLight: { value: new THREE.Vector3(0.4, 0.7, 1) } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.999, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDye; uniform vec2 uTexel; uniform float uInk; uniform vec3 uLight;
      varying vec2 vUv;
      float d(vec2 o) { return texture2D(uDye, vUv + o * uTexel * 1.5).r; }
      void main() {
        float c = d(vec2(0.0));
        if (c < 0.002 || uInk < 0.001) { gl_FragColor = vec4(0.0); return; }
        // surface normal from the density gradient → wet, viscous highlights
        vec3 N = normalize(vec3((d(vec2(-1.0, 0.0)) - d(vec2(1.0, 0.0))) * 2.4, (d(vec2(0.0, -1.0)) - d(vec2(0.0, 1.0))) * 2.4, 1.0));
        float th = smoothstep(0.0, 0.7, c);
        vec3 mid = vec3(0.24, 0.005, 0.022), deep = vec3(0.045, 0.0, 0.006);
        vec3 col = mix(mid, deep, smoothstep(0.3, 1.4, c)) * th;
        vec3 H = normalize(normalize(uLight) + vec3(0.0, 0.0, 1.0));
        float spec = pow(max(dot(N, H), 0.0), 90.0) * smoothstep(0.05, 0.3, c);
        float edge = smoothstep(0.02, 0.1, c) * (1.0 - smoothstep(0.1, 0.35, c));
        col += vec3(1.0, 0.88, 0.88) * spec * 1.1 + vec3(0.32, 0.01, 0.03) * edge * 0.4;
        gl_FragColor = vec4(col * uInk, 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  })
}
