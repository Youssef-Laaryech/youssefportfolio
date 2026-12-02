# Design notes

Dated decisions and research for the portfolio. Read this before changing the look.

## 2026-12-02 — Reference hunt: award-winning 3D sites and portfolios

Goal: find what the winners actually do, and borrow techniques (never designs) to make this site stand out.
Every reference was opened and read, not judged from a search snippet. Case studies are linked.

### The winners and how they are built

| Site | Award | How it is built (from its case study) | Technique we can borrow |
|---|---|---|---|
| [Lando Norris](https://landonorris.com) by OFF+BRAND | Awwwards Site of the Year 2025 ([listing](https://www.awwwards.com/sites/lando-norris)) | Seen on the site: a photo portrait with a 3D wireframe helmet over it that the pointer reveals; a handwritten signature drawn as a stroke; topographic contour lines behind everything; one acid accent colour (#D2FF00) on near-black. | **One person, one object, one accent.** The 3D thing is about *him* (his helmet), not decoration. Pointer reveals a hidden layer. |
| [Igloo Inc](https://www.igloo.inc) by abeto | Awwwards Site of the Year 2024 ([case study](https://awwwards.com/igloo-inc-case-study.html)) | three.js, three-mesh-bvh, Svelte, GSAP, Vite. Art made in the browser with live-reload tools. Intro is real-time, not a video, and flows into the site. Scene transitions mix chromatic aberration, displacement and frost. UI text drawn in WebGL so glitches and scrambles are cheap (change the SDF offset). Ice blocks grown procedurally; each project gets its own. Particles form shapes from compressed volume data. Sound follows the particles. | **Exploded view with numbered callouts** (the igloo's blocks lift apart, each tagged). **Text scramble** on titles. **Transition = a material effect** (theirs frost, ours steel/blood). **Each project gets its own object.** |
| [Messenger](https://messenger.abeto.co) by abeto | Awwwards Developer Site of the Year 2025 ([case study](https://www.awwwards.com/messenger.html)) | three.js, three-mesh-bvh, vanilla JS, C++/WASM for glyphs. UI in WebGL. A 16×16 px colour atlas holds every colour, so the mood changes in one place. Custom LOD, strict memory tracking for iPhone Safari. Spatial sound per area. Mouse-only and one-finger controls. No tutorial; players discover. | **Colour atlas / palette texture** to re-light the whole world at once (our red-team / blue-team lens). **Spatial sound per zone.** **No hand-holding**: discovery is the reward. |
| [Bruno Simon](https://bruno-simon.com) | Awwwards Site of the Month, Jan 2026 ([case study](https://www.awwwards.com/brunos-portfolio-case-study.html), [code, MIT](https://github.com/brunosimon/folio-2025)) | three.js with TSL (runs on WebGPU when available, WebGL otherwise). World built in Blender, behaviour set by object names. Instancing, looping grass, frustum culling, one palette texture, KTX2 (ETC1S/UASTC) textures, Draco. Lower-quality preset on phones. Commissioned music, spatial sound, a single UI click sound. **Achievements** that unlock rewards. Light multiplayer: shared counters, a daily leaderboard. | **Achievements** (a portfolio you can *complete*). **Shared counters** ("N visitors captured the flag"). **Sound as UX.** **Asset pipeline**: KTX2 + Draco + palette texture. |
| Martin Laxenaire's portfolio ([case study](https://tympanus.net/codrops/2025/10/06/self-doubt-and-the-quest-for-fun-how-i-ended-up-turning-my-portfolio-into-a-game/)) | Codrops case study | Nuxt, GSAP, Lenis, his own WebGPU engine. Turned the page into a game late in the project: each 3D scene is a small puzzle that unlocks the next part; progress is tracked; a "skip" is always offered. | **Unlock the next section by solving the scene**, with a skip. Fits a pentester exactly. |
| Stas Bondar ([case study](https://tympanus.net/codrops/2025/03/25/stas-bondar-25-the-code-techniques-behind-a-next-level-portfolio/)) | GSAP Site of the Month | Astro, GSAP (SplitText), three.js, Barba.js. Ordered (Bayer) dithering shader on every image and video, which resolves to the real image on hover. Physics-driven "about" text that falls apart. | **Dither-to-clear on hover** for project media (reads as "decrypting"). **Text that physically breaks.** |
| [Lusion](https://lusion.co) ([studio profile](https://tympanus.net/codrops/2026/04/13/lusion-where-digital-craft-meets-ambitious-experimentation/)) | Site of the Year at FWA, Awwwards and CSSDA | Every project gets its own system; monthly internal experiments (Lusion Labs). | **A Lab**: small experiments shipped monthly keep a portfolio alive. |
| [CrowdStrike Adversary Universe](https://www.awwwards.com/sites/crowdstrike-adversary-universe) by Jam3 | Awwwards SOTD 2021 | WebGL, glitch transitions, adversaries as characters; three colours (#000, #D14836, #fff). | Proof that **cybersecurity can be told as a world**, not a list. (Characters are not for us.) |

Also checked: the [Awwwards portfolio winners](https://www.awwwards.com/websites/winner_category_portfolio/) list (Jesper Landberg, Louis Bocquet, Bruno Simon, Artiom Yakushev and others) and the [2025 annual winners](https://www.awwwards.com/annual-awards/winners).

### What every winner has in common

1. **One idea you can say in a sentence.** Drive a car through my world. A messenger on a tiny planet. An igloo that opens into projects.
2. **The 3D is the content**, not a background. You navigate *through* it or it *is* the project.
3. **Sound.** All three abeto/Bruno case studies spend a section on it.
4. **Discovery and reward.** Achievements, unlocks, hidden counters, no tutorial.
5. **Text that moves in the material of the world** (WebGL scramble/glitch, dither, physics).
6. **Real-time intro that flows into the site** (no video, no loader-then-cut).
7. **Ruthless performance**: palette textures, KTX2, Draco, LOD, adaptive quality, phone preset.

### Where this site stands

Already at that level: one material through the whole site (steel shards), the crimson flood transition, the hall that rises and stays, the katana through the name, a real-time intro, adaptive pixel ratio, a reduced-motion and no-WebGL path, the terminal mode, a hidden flag.

Missing, by the list above:
- **No single sentence yet.** "Shards that reform" is a look, not an idea a visitor *does*.
- **The 3D does not carry the content.** Writeups, tools and projects are HTML lists over a background.
- **No sound.**
- **Discovery stops at one flag.**
- **Titles are static HTML**; nothing in the type belongs to the steel.
- **The red/blue split is only colour.** The world does not change when you cross from offense to defense.
- **Bundle is 738 KB** in one chunk; no KTX2/Draco on the katana.

### Proposed upgrades (ranked by impact on "jaw-dropping", then by effort)

1. **The kill chain as an exploded blade** (from Igloo). On a writeup page the katana breaks into one shard per step, the shards hang in order with numbered callouts (Entry, Step 02, … Root), and scrolling walks the camera down the chain. The step text is pinned to each shard. Root is the crimson one. *This makes the 3D carry the content.* Effort: medium-high.
2. **Red lens / blue lens** (from Messenger's colour atlas). One switch re-lights the whole world: red = crimson ink, exposed edges, the attacker's view; blue = ice, scan lines and log text sliding along the blades, the defender's view. The Red team and Blue team pages *are* the two lenses. Effort: medium.
3. **The portfolio is a CTF** (from Bruno's achievements and Laxenaire's unlocks). Flags hidden in the 3D world, the terminal and the writeups; a small HUD shows `3/7 flags`; finishing unlocks something (a katana skin, a hidden page). Always skippable. Optional later: a shared counter of visitors who captured all flags (needs a tiny backend). Effort: medium.
4. **Sound** (from Bruno, Messenger, Igloo). A low steel drone in the hall, a ring when a blade forges, a wet hit for the flood, one click for UI; off by default with a visible toggle. Effort: low-medium (needs licensed or self-made sounds).
5. **Titles that scramble and cut** (from Igloo, Stas Bondar). Page titles decode from random glyphs like a cracked hash, and project media is dithered until hover (decrypting). Effort: low.
6. **Performance pass** (from Bruno, Messenger). Split the bundle (terminal and katana load on demand), KTX2 + Draco for the katana, a phone quality preset. Effort: low-medium.

Decision pending: the big refactor plan in [refactor-plan.md](refactor-plan.md) (2026-12-02) folds upgrades 1–6 into one idea, "edge and spine". Waiting for the user to approve it.
