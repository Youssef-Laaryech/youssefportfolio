import { blue, days, domains, neofetch as cfg, writeups } from '../content'
import { NAME, PORTRAIT } from './neofetch-art'

// neofetch, as on github.com/Youssef-Laaryech: the ASCII portrait on the left with a colour wave
// running down it, the name in figlet, then the info lines. The two columns are two <pre> blocks
// with the same line height, so row n of the info sits beside row n of the portrait, as in the card.
// Colours: --nf-a/b/c in style.css (.nf). The GitHub card's green → cyan → blue is one line there.

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** "1 year, 4 months" since a YYYY-MM. */
export function uptime(since: string, now = new Date()) {
  const [y, m] = since.split('-').map(Number)
  const months = Math.max(0, (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m))
  const yr = Math.floor(months / 12)
  const mo = months % 12
  const parts: string[] = []
  if (yr) parts.push(`${yr} year${yr > 1 ? 's' : ''}`)
  if (mo || !yr) parts.push(`${mo} month${mo === 1 ? '' : 's'}`)
  return parts.join(', ')
}

export function neofetch() {
  const counts: Record<string, string> = {
    rooted: String(writeups.filter((w) => w.status === 'Complete').length),
    built: String(days.filter((d) => d.done).length),
    projects: String(blue.research.length + domains.reduce((n, d) => n + d.items.length, 0)),
    uptime: `${uptime(cfg.since)} <span class="dim">(since ${cfg.since})</span>`,
  }
  const fill = (v: string) => esc(v).replace(/\{(\w+)\}/g, (_, k: string) => counts[k] ?? '')
  const wave = (line: string, i: number) => `<span class="nf__w" style="--i:${i}">${esc(line)}</span>`

  // the right column, row for row with the portrait (same rows as the GitHub card)
  const right: string[] = Array(PORTRAIT.length).fill('')
  NAME.forEach((l, i) => (right[1 + i] = `<span aria-hidden="true">${wave(l, 1 + i)}</span>`))
  right[11] = `<b class="nf__u">youssef</b>@<b class="nf__u">inpt</b>`
  right[12] = `<span class="dim">${'-'.repeat(12)}</span>`
  cfg.rows.forEach(([k, v], i) => (right[13 + i] = `<span class="nf__k">${esc(k.padEnd(11))}</span>${fill(v)}`))
  right[14 + cfg.rows.length] = ['--crimson-hi', '--ice', '--steel', '--paper'].map((c) => `<span style="color:var(${c})">███</span>`).join(' ')

  return `<div class="nf">
<pre class="nf__art" aria-hidden="true">${PORTRAIT.map(wave).join('\n')}</pre>
<pre class="nf__info"><span class="sr-only">Youssef Laaryech</span>${right.join('\n')}</pre>
</div>`
}

export const motd = () => cfg.motd.map(esc).join('\n')
