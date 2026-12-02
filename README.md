# sokalary — portfolio

The portfolio of Youssef Laaryech (sokalary), cybersecurity student at INPT: red team, blue team, and the rest of the work by domain.

Built from scratch with Vite, TypeScript, three.js, GSAP and Lenis. No template.

- A hall of 30 steel blades, one per day of [30 Days of Cyber](https://github.com/Youssef-Laaryech/30-days-of-cyber), that rises on the landing page
- A crimson flood between pages
- A katana, modelled in Blender, laid through the name on the contact page
- A terminal mode with the whole site as text, a neofetch and a hidden flag

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check, then build to dist/ (with a 404.html copy for SPA hosting)
```

## Where things are

| Path | What |
|---|---|
| `src/content.ts` | every fact on the site: writeups, 30 days, projects, neofetch |
| `src/pages.ts` | the pages, as HTML |
| `src/main.ts` | router, intro, page interactions |
| `src/scene.ts` | which 3D scene each page shows |
| `src/gl/` | the WebGL world: shards, hall, katana, name lockup, fluid ink, flood |
| `src/ui/` | terminal, neofetch, cursor |
| `art/` | Blender scripts for the katana and matcap, VectorCraft favicon and OG image, the reel recorder |
| `design/` | dated design decisions, references and the refactor plan |

Fonts: Instrument Serif, Inter and JetBrains Mono, all under the SIL Open Font License.
