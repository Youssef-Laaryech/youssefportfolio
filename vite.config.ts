import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const root = fileURLToPath(new URL('.', import.meta.url))

/**
 * Dev server only: the page can POST a rendered frame to /__capture?dir=reel&name=0001.jpg and it is
 * written to art/capture/<dir>/<name>. Used to record the showreel and stills (see art/reel/README.md).
 * Names are reduced to a bare file name, so nothing can be written outside art/capture.
 */
function frameCapture(): Plugin {
  const out = resolve(root, 'art/capture')
  return {
    name: 'frame-capture',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__capture', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end()
          return
        }
        const q = new URL(req.url ?? '', 'http://localhost').searchParams
        const dir = resolve(out, basename(q.get('dir') || 'stills'))
        const name = basename(q.get('name') || 'frame.png')
        const chunks: Buffer[] = []
        req.on('data', (c: Buffer) => chunks.push(c))
        req.on('end', () => {
          mkdirSync(dir, { recursive: true })
          writeFileSync(resolve(dir, name), Buffer.concat(chunks))
          res.end('ok')
        })
      })
    },
  }
}

/**
 * The site has real paths (/work, /days …) but is one HTML file. Static hosts such as GitHub Pages
 * serve 404.html for any path they do not know, so a copy of index.html there makes deep links work.
 * (Netlify and Vercel: add a rewrite of /* to /index.html instead.)
 */
function spaFallback(): Plugin {
  let outDir = 'dist'
  return {
    name: 'spa-fallback',
    apply: 'build',
    configResolved(c) { outDir = resolve(c.root, c.build.outDir) },
    closeBundle() {
      const index = resolve(outDir, 'index.html')
      if (existsSync(index)) copyFileSync(index, resolve(outDir, '404.html'))
    },
  }
}

export default defineConfig({ plugins: [frameCapture(), spaFallback()] })
