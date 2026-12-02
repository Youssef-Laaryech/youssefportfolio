# The big refactor — plan (2026-12-02)

Status: **plan only, nothing built.** Based on the reference hunt in [README.md](README.md).

---

## 1. The one idea

> **Every machine I root, you watch fall in steel. Then you flip the blade and watch it get caught.**

A katana has two sides: the **edge** cuts, the **spine** guards. The whole site is one blade seen from both sides.

- **Edge (red lens):** the attack. Kill chains break the steel, step by step, down to root, in crimson.
- **Spine (blue lens):** the defense. The same chains seen by the defender: what Sysmon/Wazuh/Sigma would have logged at each step, which steps get caught, which slip through. Ice blue.
- **One control flips the lens everywhere** (a key, `F`, and a control in the bar). The world re-lights, the type re-colours, the sound changes, the copy changes from "what I did" to "what would have caught me".

No other portfolio does this, and it says exactly who you are: a pentester who writes detections for his own attacks (your GitHub line: "every attack I run, I also try to detect").

Why this beats what we have: today the 3D is a beautiful background and red/blue is only a colour. After the refactor the 3D *is* the content (the kill chain is something you walk down) and red/blue is something you *do*.

## 2. What stays (the user likes these; they are decided)

- The hall of 30 blades that rises and stays on the landing page.
- The crimson flood between sections ("the blood design").
- The katana laid through YOUSSEF / LAARYECH on contact.
- The terminal mode, its neofetch, and the hidden flag.
- The design rules: serif names, sans sentences, mono data; ruled lists, no blurred cards; square controls; plain copy; crimson only for threat; ice only for blue team. Not anime.

## 3. The world, place by place

One continuous world. URLs stay real (deep links, back button, SEO), but each URL is a **place and a camera shot** in the same world, not a scene swap. The flood still covers jumps between wings; inside a wing the camera flies.

| URL | Place | What happens | Borrowed from |
|---|---|---|---|
| `/` | **The hall** | As now: 30 blades rise. New: the lens control appears here; flipping it re-lights the hall (crimson edges ↔ ice spines). | Messenger (one palette re-lights the world) |
| `/red` | **The armory** | Each HTB machine is a steel monolith in a row, its name cut into it. Hover: a thin crack line runs along its kill chain. Rooted ones are split; in-progress ones are cracked but standing. | Igloo (each project its own object) |
| `/red/<box>` | **The kill chain** | The monolith shatters into **one shard per step**, hung in order along a cut line, each with a numbered callout (Entry, Step 02 … Root). Scrolling walks the camera down the chain; each step's text is pinned beside its shard; Root lands in crimson. **Flip the lens** on this page and the same shards turn to ice, and each callout shows the defender's side: ATT&CK technique, the log source, the rule, and **CAUGHT / MISSED**. | Igloo exploded view with numbered callouts; Lando's pointer-revealed layer |
| `/blue` | **The watch** | The armory seen through the blue lens by default: log lines slide along the steel, detections light up on the steps they cover. Research (ransomware) and the home lab sit here as their own objects. A coverage meter: "of the 31 attack steps across my rooted boxes, my rules catch N". | Messenger, Bruno (live numbers) |
| `/days` | **The hall, Senkei** | As now: finished days stand, coloured by team. | — |
| `/other` | **The workshop** | Other work by domain, as ruled lists. Project images dithered until hover ("decrypting"). | Stas Bondar (dither) |
| `/about` | **The forge** | Bio, how I work, certificates. The shards drift. | — |
| `/contact` | **The name** | As now: the katana through the name. New: when every flag is captured, the blade is forged in black steel. | Bruno (achievement rewards) |

## 4. The CTF layer (the portfolio you can complete)

- **7 flags**, all skippable, never blocking content: the existing terminal one; one in the page source; one in the browser console; one in the 3D hall (a blade that isn't one of the 30); one on a writeup page in the blue lens (a step marked MISSED hides it); one in `robots.txt`; one through the neofetch art.
- A small HUD in the bar: `flags 2/7`. Submitted in the terminal (`submit`) or a field in the HUD. Stored in localStorage.
- Reward at 7/7: black-steel katana on contact, a "rooted" line in neofetch, and a hidden page.
- Later (optional, needs a tiny backend on the user's account, e.g. a Cloudflare Worker): a shared counter "N visitors have captured all 7".

## 5. Sound (off by default, one visible toggle)

Made in code with Web Audio (no licences needed): a low steel hum in the hall; a ring when a blade forges; a crack per shard on the kill chain, pitched by step; a wet hit for the flood; one UI click. The blue lens swaps to colder, filtered versions. Respects reduced motion and the mute toggle; never autoplays sound before a click.

## 6. Type and media

- Page titles **decode like a cracked hash** (random glyphs settling into the word), once, on arrival.
- Callouts on the kill chain type in like terminal output.
- Project media dithered until hover.
- No new fonts.

## 7. Architecture (how the code changes)

Today: `main.ts` (20 KB) does routing, the intro, the 30-days picking, the katana and the terminal flow; `Stage` owns everything; shard poses are hard-wired attributes (`aText`, `aBlade`, `aCorr` + procedural storm/drift), so every new formation means a new attribute and shader branch. That is the wall the new ideas hit.

New layout:

```
src/
  app/        router.ts, store.ts (route, lens, flags, sound, quality), bus.ts, boot.ts
  world/      world.ts (renderer, composer, quality), rig.ts (camera shots + flights on paths)
              palette.ts (one palette texture + uLens for every material; mirrors to CSS vars)
              shards/  sim.ts (GPU simulation: positions/velocities in float textures)
                       formations.ts (hall, text, blade, monolith, chain(N), storm, drift → target textures)
              places/  hall.ts  armory.ts  chain.ts  watch.ts  forge.ts  name.ts
                       (each: enter(from), leave(to), update(dt), layout(view), anchors())
              anchors.ts (DOM labels pinned to 3D points, with the avoid/hide logic now in main.ts)
              katana.ts, lockup.ts, corridor.ts, flood.ts, fluid.ts (moved, mostly unchanged)
  ui/         terminal/, hud.ts (flags, lens, sound), scramble.ts, dither.ts, cursor.ts
  audio/      engine.ts, voices.ts (synthesised)
  pages/      one file per page: html + mount()/unmount() for its own interactions
  content/    profile.ts, writeups.ts (new step model), days.ts, projects.ts, flags.ts
```

Key changes:
1. **Shards move to a GPU simulation** (three's `GPUComputationRenderer`, already in three, no new package). Each formation is a target texture; shards spring toward the target and can be struck, cracked, scattered and re-formed physically. Any number of formations, built at runtime (a chain of N shards for each box).
2. **Places instead of poses.** The Director becomes a place manager; each place owns its objects, its camera shot and its DOM anchors.
3. **One palette + `uLens`.** Every shader reads colour from one small palette texture and a lens value 0→1; CSS custom properties follow, so DOM and WebGL flip together.
4. **Code splitting.** Terminal, katana, fluid, audio and each place load on demand. Target: first load under 350 KB of JS (now 738 KB).
5. **Content model for writeups:**
   ```ts
   step = { text, attack: 'T1190', tactic: 'Initial Access',
            detect?: { source: 'Sysmon EID 1', rule: 'proc spawned by web server', caught: true } }
   ```
   This is the only part that needs the user's knowledge: the defender's side of each step.

## 8. Phases and gates

Each phase ends with something visible and checked before the next one starts (screenshots at 1600×900, 1920×1080 and phone; fps; console clean; build passes).

| # | Phase | Deliverable | Gate | Size |
|---|---|---|---|---|
| 0 | Decisions + safety | `git init` and a first commit (with the user's OK); content decisions below | Old site recoverable at any time | small |
| 1 | **Direction mocks** | The kill-chain page for one box (Support) as 2–3 real, running mocks: A shards hung in a line, B shards orbiting the cut, C shards as a vertical "fall" — each in red and blue lens | The user picks one by looking | 1–2 sessions |
| 2 | Foundation | New folders, store, router, places, palette, code splitting — **site looks identical** | Pixel-compare with today; first load < 350 KB; 60 fps | 2 sessions |
| 3 | GPU shards | Simulation replaces the attribute poses; hall, text, blade, storm, drift rebuilt as targets | Identical look, same or better fps on the laptop and a phone | 2 sessions |
| 4 | Armory + kill chain | `/red` monoliths and `/red/<box>` exploded chain with pinned callouts, scroll-driven camera | All 8 boxes work; readable at 375 px; reduced-motion version | 2–3 sessions |
| 5 | The lens | Flip control, palette swap, blue callouts (ATT&CK, source, caught/missed), `/blue` watch + coverage meter | Flip anywhere in < 1 s with no layout jump; both lenses pass contrast | 2 sessions |
| 6 | CTF layer | 7 flags, HUD, reward | Each flag findable, none blocks content, skip works | 1 session |
| 7 | Sound | Synth engine and voices, toggle | Off by default; no sound before a click | 1 session |
| 8 | Type + media | Title decode, callout typing, dithered media | Reduced-motion shows final text instantly | 1 session |
| 9 | Polish + proof | Phone preset, no-WebGL still, OG image, new reel, perf pass | Lighthouse perf ≥ 85 desktop; no console errors; every page checked | 1–2 sessions |
| 10 | Launch | Deploy (the user picks the host), absolute og:image, submit to Awwwards/FWA (the user submits) | Live URL works from a phone on mobile data | small |

Roughly 15–18 working sessions. Phases 6–8 can run in parallel sessions once phase 2 lands, because they touch separate folders.

## 9. Decisions needed from the user

1. **The idea.** Approve "edge and spine" (red lens / blue lens), or adjust it.
2. **Git.** OK to `git init` and commit the current site as the baseline before anything moves?
3. **Blue-side content.** For each rooted box, the defender's side of every step. I can draft ATT&CK technique IDs and likely log sources for all 31 steps; the user checks them and marks each CAUGHT / MISSED honestly (MISSED is fine; it's interesting).
4. **HackTheBox policy.** Confirm which boxes are retired; active ones (Nexus, Silentium, Cohort?) must come off before launch.
5. **Hosting** for launch (Cloudflare Pages, Netlify, Vercel or GitHub Pages; all serve the SPA fallback already built).
6. **New packages.** The plan needs none. If an in-world text library becomes necessary later (troika-three-text, MIT), I'll ask before installing.

## 10. Risks

- **Scope.** Bruno Simon's took a year. The phases are cut so that after phase 5 the site is already the new idea; 6–9 are polish that can ship one by one.
- **Phones.** GPU simulation and many callouts are heavy; the phone preset (fewer shards, no fluid, lower DPR) is designed in phase 3, not bolted on at the end.
- **The laptop is shared** (6 GB GPU): long renders and recordings run in the background with an ETA.
- **Content honesty.** The blue lens only works if the detections are real; drafts are marked as drafts until the user confirms them.
