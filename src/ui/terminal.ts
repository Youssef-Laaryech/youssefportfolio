import { blue, certs, days, domains, neofetch as nf, profile, red, TEAM_NAME, writeups, type Project, type Team } from '../content'
import { motd, neofetch } from './neofetch'

// Terminal mode: the whole site as text. Fast, keyboard-first, and every command is also a button
// (the chips above the prompt), so nobody needs to know a shell to use it. Plus a small CTF.

const FLAG = 'INPT{scatter_and_reform}'
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const link = (url: string, label = url) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
const pad = (n: number) => String(n).padStart(2, '0')
/** A team's colour: crimson for the red team, ice for the blue team. */
const tc = (t: Team | '' | undefined, html: string) => (t === 'red' ? `<span class="red">${html}</span>` : t === 'blue' ? `<span class="ice">${html}</span>` : html)
const built = (t: Team) => days.filter((d) => d.done && d.team === t)
const linksOf = (p: Project) => p.links ?? (p.url ? [['source', p.url] as [string, string]] : [])
const projectText = (p: Project) =>
  `<span class="hi">${esc(p.title)}</span>${p.status ? `  <span class="dim">[${esc(p.status.toLowerCase())}]</span>` : ''}\n${esc(p.text)}\n<span class="dim">${p.tags.map(esc).join(' / ')}</span>` +
  (linksOf(p).length ? '\n' + linksOf(p).map(([l, u]) => link(u, l.toLowerCase() + ' ↗')).join('   ') : '')
const indent = (s: string, n = 2) => s.split('\n').map((l) => ' '.repeat(n) + l).join('\n')

type File = { name: string; body: () => string }
type Dir = Record<string, File[]>

function buildFs(): Dir {
  const wfiles = writeups.map<File>((w) => ({
    name: w.slug + '.md',
    body: () =>
      `<span class="hi"># ${esc(w.name)}</span>  <span class="dim">${esc(w.os)} · ${w.difficulty} · ${w.status}</span>\n\n` +
      w.chain.map((c, i) => `  <span class="dim">${String(i + 1).padStart(2, '0')}</span>  ${esc(c)}`).join('\n') +
      `\n\n  ${link(w.url, 'read the full writeup ↗')}`,
  }))
  const asFile = (p: Project): File => ({ name: slug(p.title.split(',')[0]) + '.md', body: () => projectText(p) })
  const dfiles = days.filter((d) => d.done).map<File>((d) => ({
    name: `day${pad(d.n)}.md`,
    body: () => `<span class="hi"># Day ${pad(d.n)} — ${esc(d.name)}</span>  ${tc(d.team, TEAM_NAME[d.team!].toLowerCase())}\n${esc(d.what ?? '')}\n\n${link(d.url!, 'source ↗')}`,
  }))
  return {
    '~': [
      { name: 'about.txt', body: () => profile.bio.map(esc).join('\n\n') },
      { name: 'contact.txt', body: () => contact() },
      { name: 'arsenal.txt', body: () => sudoList() },
      { name: 'certs.txt', body: () => certs.map(([c, st]) => `${esc(c)}  <span class="dim">${esc(st)}</span>`).join('\n') },
      { name: '.flag', body: () => btoa(FLAG) + '\n\n<span class="dim"># decode it. you know how. then: submit &lt;flag&gt;</span>' },
    ],
    writeups: wfiles,
    blue: blue.research.map(asFile),
    projects: domains.flatMap((d) => d.items).map(asFile),
    days: dfiles,
  }
}

function contact() {
  const lines = [`  github    ${link(profile.github)}`, `  linkedin  ${link(profile.linkedin)}`]
  if (profile.email) lines.push(`  email     ${link('mailto:' + profile.email, profile.email)}`)
  return lines.join('\n')
}
function sudoList() {
  return (
    'User youssef may run the following commands on inpt:\n\n' +
    nf.sudo.map(([g, t, l]) => `    ${tc(t, esc(`(${g})`.padEnd(13)))}${esc(l)}`).join('\n')
  )
}

const HINT = `This is the whole site as text. Tap a command under the output, or type one.
<span class="dim">Tab completes, ↑ recalls, and</span> <span class="hi">exit</span> <span class="dim">goes back to the 3D site.</span>
`
const CHIPS = ['red', 'blue', 'days', 'projects', 'whoami', 'neofetch', 'sudo -l', 'ps', 'contact', 'help', 'ls -a', 'clear']
const DIRS = ['writeups', 'blue', 'projects', 'days']

export class Terminal {
  private out: HTMLElement
  private input: HTMLInputElement
  private fs = buildFs()
  private cwd = '~'
  private history: string[] = []
  private hIdx = 0
  private booted = false

  constructor(private root: HTMLElement, private onRelease: () => void) {
    this.out = root.querySelector('.term__out')!
    this.input = root.querySelector('.term__in')!
    root.querySelector('.term__release')!.addEventListener('click', () => this.onRelease())
    root.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('a,button') && !getSelection()?.toString()) this.input.focus()
    })
    this.input.addEventListener('keydown', (e) => this.key(e))
    const chips = root.querySelector('.term__chips')!
    chips.innerHTML = CHIPS.map((c) => `<button type="button" data-cmd="${c}">${c}</button>`).join('')
    chips.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]')
      if (!b) return
      this.exec(b.dataset.cmd!)
      this.input.focus({ preventScroll: true })
    })
  }

  /** Run a command as if it had been typed. */
  exec(raw: string) {
    this.print(`<span class="dim">${esc(this.ps1())}</span> ${esc(raw)}`)
    if (raw.trim()) { this.history.push(raw); this.hIdx = this.history.length }
    this.run(raw.trim())
  }

  get isOpen() { return this.root.classList.contains('is-open') }

  open(note?: string) {
    this.root.classList.add('is-open')
    this.root.setAttribute('aria-hidden', 'false')
    if (!this.booted) {
      this.booted = true
      this.exec('neofetch')
      this.exec('cat /etc/motd')
      this.print('\n' + HINT)
    }
    if (note) this.print(`<span class="dim">${esc(note)}</span>\n`)
    setTimeout(() => this.input.focus({ preventScroll: true }), 50)
  }

  close() {
    this.root.classList.remove('is-open')
    this.root.setAttribute('aria-hidden', 'true')
    this.input.blur()
  }

  private print(html: string) {
    const el = document.createElement('div')
    el.innerHTML = html
    this.out.appendChild(el)
    this.out.scrollTop = this.out.scrollHeight
  }

  private ps1() { return `youssef@inpt:${this.cwd === '~' ? '~' : '~/' + this.cwd}$` }

  private key(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      const raw = this.input.value
      this.input.value = ''
      this.exec(raw)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (this.hIdx > 0) this.input.value = this.history[--this.hIdx]
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      this.hIdx = Math.min(this.history.length, this.hIdx + 1)
      this.input.value = this.history[this.hIdx] ?? ''
    } else if (e.key === 'Tab') {
      e.preventDefault()
      this.complete()
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault()
      this.out.innerHTML = ''
    }
  }

  private complete() {
    const v = this.input.value
    const parts = v.split(/\s+/)
    const last = parts[parts.length - 1]
    const pool = parts.length === 1 ? Object.keys(this.cmds) : this.paths()
    const hits = pool.filter((p) => p.startsWith(last))
    if (hits.length === 1) {
      parts[parts.length - 1] = hits[0]
      this.input.value = parts.join(' ') + (hits[0].endsWith('/') ? '' : ' ')
    } else if (hits.length > 1) this.print(`<span class="dim">${hits.map(esc).join('   ')}</span>`)
  }

  private paths() {
    const here = this.cwd === '~' ? [...this.fs['~'].map((f) => f.name), ...DIRS.map((d) => d + '/')] : this.fs[this.cwd].map((f) => f.name)
    const deep = this.cwd === '~' ? DIRS.flatMap((d) => this.fs[d].map((f) => `${d}/${f.name}`)) : []
    return [...here, ...deep, '/etc/motd', '..', '~']
  }

  private resolve(p: string): File | 'dir' | null {
    p = p.replace(/^~\//, '').replace(/\/$/, '')
    if (p === '~' || p === '') return 'dir'
    if (this.cwd !== '~' && p === '..') return 'dir'
    const [a, b] = p.includes('/') ? p.split('/') : this.cwd === '~' ? [p, undefined] : [this.cwd, p]
    if (b === undefined) {
      if (this.fs[a] && a !== '~') return 'dir'
      return this.fs['~'].find((f) => f.name === a) ?? null
    }
    return this.fs[a]?.find((f) => f.name === b) ?? null
  }

  private cmds: Record<string, (args: string[]) => void> = {
    help: () =>
      this.print(
        [
          ['red', 'red team: writeups, offensive tools, field manual'],
          ['blue', 'blue team: research, home lab, defensive tools'],
          ['days', '30 days of cyber, by team'],
          ['projects', 'other work, by domain'],
          ['writeups', 'every HackTheBox kill chain at a glance'],
          ['whoami', 'who this is'],
          ['neofetch', 'system info'],
          ['sudo -l', 'what I can run'],
          ['ps', 'what I am on right now'],
          ['contact', 'where to reach me'],
          ['ls [-a] [dir]', `list files (${DIRS.map((d) => d + '/').join(', ')})`],
          ['cd <dir>', 'change directory'],
          ['cat <file>', 'read a file'],
          ['open <github|linkedin|writeups>', 'open a link'],
          ['submit <flag>', 'found the flag?'],
          ['clear', 'clear the screen (ctrl+l)'],
          ['exit', 'back to the 3D site'],
        ].map(([c, d]) => `  <span class="hi">${esc(c.padEnd(34))}</span><span class="dim">${d}</span>`).join('\n'),
      ),
    whoami: () =>
      this.print(
        `<span class="hi">${esc(profile.name)}</span> <span class="dim">(${profile.handle}) · ${esc(profile.status.toLowerCase())}</span>\n${esc(profile.role)}\n\n${profile.bio.map(esc).join('\n\n')}\n\n` +
          `<span class="dim">more:</span> ${tc('red', 'red')} · ${tc('blue', 'blue')} · days · projects · contact`,
      ),
    about: () => this.cmds.whoami([]),
    neofetch: () => this.print(neofetch()),
    red: () => {
      const rooted = writeups.filter((w) => w.status === 'Complete').length
      this.print(
        `${tc('red', '■ RED TEAM')}  <span class="dim">offense</span>\n${esc(red.intro)}\n\n` +
          `<span class="dim">writeups</span>  ${rooted} rooted, ${writeups.length - rooted} in progress  <span class="dim">→ writeups</span>\n` +
          `<span class="dim">vault</span>     ${red.vault.map(([v, l]) => `${v} ${esc(l.toLowerCase())}`).join(' · ')}\n\n` +
          `<span class="dim">offensive tools I built</span>\n` +
          built('red').map((d) => `  <span class="dim">${pad(d.n)}</span>  ${link(d.url!, d.name)}  <span class="dim">${esc(d.what ?? '')}</span>`).join('\n') +
          `\n\n<span class="dim">kit</span>\n` +
          red.kit.map(([g, l]) => `  ${esc(g.padEnd(18))}${l.map(esc).join(', ')}`).join('\n'),
      )
    },
    blue: () =>
      this.print(
        `${tc('blue', '■ BLUE TEAM')}  <span class="dim">defense</span>\n${esc(blue.intro)}\n\n` +
          blue.research.map((p) => indent(projectText(p))).join('\n\n') +
          `\n\n<span class="dim">defensive tools I built</span>\n` +
          built('blue').map((d) => `  <span class="dim">${pad(d.n)}</span>  ${link(d.url!, d.name)}  <span class="dim">${esc(d.what ?? '')}</span>`).join('\n') +
          `\n\n<span class="dim">kit</span>\n` +
          blue.kit.map(([g, l]) => `  ${esc(g.padEnd(26))}${l.map(esc).join(', ')}`).join('\n'),
      ),
    projects: () =>
      this.print(
        domains.map((d) => `<span class="dim">## ${esc(d.name.toLowerCase())}</span>\n` + d.items.map((p) => indent(projectText(p))).join('\n\n')).join('\n\n') +
          `\n\n<span class="dim">offense and defense:</span> ${tc('red', 'red')} · ${tc('blue', 'blue')}`,
      ),
    ps: () =>
      this.print(
        '<span class="dim">USER     PID  STAT COMMAND</span>\n' +
          nf.ps.map(([c, note], i) => `youssef  ${String(101 + i * 101).padEnd(4)} ${i < 2 ? 'R' : i === nf.ps.length - 1 ? 'T' : 'S'}    ${esc(c)}${note ? `   <span class="dim"># ${esc(note)}</span>` : ''}`).join('\n'),
      ),
    contact: () => this.print(contact()),
    ls: (args) => {
      const all = args.includes('-a')
      const target = args.find((a) => !a.startsWith('-'))
      const dir = target ? target.replace(/^~\/?/, '').replace(/\/$/, '') || '~' : this.cwd
      if (dir === '~' || (dir === '..' && this.cwd !== '~')) {
        const files = this.fs['~'].filter((f) => all || !f.name.startsWith('.')).map((f) => f.name)
        this.print((all ? '.  ..  ' : '') + [...DIRS.map((d) => `<span class="hi">${d}/</span>`), ...files.map(esc)].join('  '))
      } else if (this.fs[dir]) this.print(this.fs[dir].map((f) => esc(f.name)).join('\n'))
      else this.print(`<span class="red">ls: cannot access '${esc(dir)}': No such file or directory</span>`)
    },
    cd: (args) => {
      const d = (args[0] ?? '~').replace(/^~\/?/, '').replace(/\/$/, '')
      if (!d || d === '~' || d === '..') this.cwd = '~'
      else if (this.fs[d] && d !== '~') this.cwd = d
      else return this.print(`<span class="red">cd: ${esc(d)}: No such directory</span>`)
      this.root.querySelector('.term__ps1')!.textContent = this.ps1()
    },
    cat: (args) => {
      if (!args[0]) return this.print('<span class="red">cat: missing operand</span>')
      if (args[0] === '/etc/motd') return this.print(motd())
      const f = this.resolve(args[0])
      if (f === 'dir') this.print(`<span class="red">cat: ${esc(args[0])}: Is a directory</span>`)
      else if (!f) this.print(`<span class="red">cat: ${esc(args[0])}: No such file</span>`)
      else this.print(f.body())
    },
    writeups: () =>
      this.print(
        writeups
          .map((w, i) => `  <span class="dim">${String(i + 1).padStart(2, '0')}</span>  <span class="hi">${esc(w.name.padEnd(12))}</span>${esc(w.os.padEnd(15))}${w.difficulty.padEnd(8)}<span class="dim">${w.status}</span>`)
          .join('\n') + '\n\n<span class="dim">full chain:</span> cat writeups/&lt;name&gt;.md  <span class="dim">e.g.</span> cat writeups/orion.md',
      ),
    days: () => {
      const bar = days.map((d) => (d.done ? tc(d.team, '|') : '<span class="dim">·</span>')).join('')
      const n = days.filter((d) => d.done).length
      const team = (t: Team) => `${tc(t, '■ ' + TEAM_NAME[t].toLowerCase())}  <span class="dim">${built(t).length}</span>\n` + built(t).map((d) => `  <span class="dim">${pad(d.n)}</span>  ${esc(d.name)}`).join('\n')
      this.print(`  [${bar}]  ${n}/30 built\n\n${team('red')}\n\n${team('blue')}\n\n<span class="dim">read one:</span> cat days/day09.md`)
    },
    open: (args) => {
      const map: Record<string, string> = { github: profile.github, linkedin: profile.linkedin, writeups: profile.writeups }
      const url = map[args[0]]
      if (!url) return this.print('<span class="dim">usage: open github | linkedin | writeups</span>')
      window.open(url, '_blank', 'noopener')
      this.print(`<span class="dim">opening</span> ${link(url)}`)
    },
    submit: (args) => {
      if (args.join(' ').trim() === FLAG) {
        this.print(`<span class="hi">✓ flag accepted.</span> you read the source, decoded the seal, and came back. that is the whole job.\n<span class="dim">let's talk →</span> ${link(profile.linkedin)}`)
        try { localStorage.setItem('sokalary-flag', '1') } catch { /* private mode */ }
      } else this.print('<span class="red">✗ wrong flag.</span> <span class="dim">hint: ls -a</span>')
    },
    clear: () => { this.out.innerHTML = '' },
    pwd: () => this.print(this.cwd === '~' ? '/home/youssef' : '/home/youssef/' + this.cwd),
    echo: (args) => this.print(esc(args.join(' '))),
    date: () => this.print(new Date().toString()),
    history: () => this.print(this.history.map((h, i) => `  ${String(i + 1).padStart(3)}  ${esc(h)}`).join('\n')),
    sudo: (args) =>
      args[0] === '-l'
        ? this.print(sudoList())
        : this.print('<span class="red">youssef is not in the sudoers file. this incident will be reported.</span> <span class="dim">(nice try. sudo -l works)</span>'),
    rm: () => this.print('<span class="red">rm: permission denied — this one is read-only.</span>'),
    release: () => this.onRelease(),
    exit: () => this.onRelease(),
  }

  private run(line: string) {
    if (!line) return
    const [cmd, ...args] = line.split(/\s+/)
    const fn = this.cmds[cmd]
    if (fn) fn(args)
    else this.print(`<span class="red">${esc(cmd)}: command not found</span> <span class="dim">— try help</span>`)
  }
}
