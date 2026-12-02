import { blue, certs, days, daysRepo, domains, profile, red, TEAM_NAME, writeups, type Project, type Team, type Writeup } from './content'
import type { SceneName } from './scene'

// Every page of the site, as HTML. Each page is one screen with one job; the WebGL scene behind it
// is picked by its `scene`. Links with data-nav are handled by the router (src/main.ts).
// The work is split the way it is done: red team (offense), blue team (defense), and everything
// else sorted by domain.

export type Route =
  | { name: 'home' | 'red' | 'blue' | 'days' | 'other' | 'about' | 'contact' }
  | { name: 'chain'; slug: string }
  | { name: 'void' }

export type Page = { html: string; title: string; scene: SceneName; nav: string }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const pad = (n: number) => String(n).padStart(2, '0')
const ext = (href: string, label: string, cls = '') => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${label}<span class="ext" aria-hidden="true">↗</span></a>`
/** The small square that marks a team, everywhere on the site. */
export const sq = (t: Team) => `<i class="sq sq--${t}" aria-hidden="true"></i>`

const SITE = 'Youssef Laaryech'
const rooted = writeups.filter((w) => w.status === 'Complete')
const open = writeups.filter((w) => w.status !== 'Complete')
const built = days.filter((d) => d.done)
const builtBy = (t: Team) => built.filter((d) => d.team === t)

export const PATHS = { home: '/', red: '/red', blue: '/blue', days: '/days', other: '/other', about: '/about', contact: '/contact' } as const
const ORDER = ['home', 'red', 'blue', 'days', 'other', 'about', 'contact'] as const
const NAMES: Record<(typeof ORDER)[number], string> = { home: 'Index', red: 'Red team', blue: 'Blue team', days: '30 days of cyber', other: 'Other work', about: 'About', contact: 'Contact' }
// addresses from earlier versions of the site
const LEGACY: Record<string, (typeof ORDER)[number]> = { '/work': 'red', '/projects': 'blue' }

export function parse(path: string, hash = ''): Route {
  const legacy = hash.match(/^#\/kill-chain\/([\w-]+)$/)
  if (legacy) return { name: 'chain', slug: legacy[1] }
  const p = path.replace(/\/+$/, '') || '/'
  if (p === '/') return { name: 'home' }
  const m = p.match(/^\/(?:red|work)\/([\w-]+)$/)
  if (m) return writeups.some((w) => w.slug === m[1]) ? { name: 'chain', slug: m[1] } : { name: 'void' }
  if (LEGACY[p]) return { name: LEGACY[p] }
  const hit = (Object.keys(PATHS) as (keyof typeof PATHS)[]).find((k) => PATHS[k] === p)
  return hit ? { name: hit } : { name: 'void' }
}

export function href(r: Route) {
  if (r.name === 'chain') return '/red/' + r.slug
  if (r.name === 'void') return location.pathname
  return PATHS[r.name]
}

/** The link at the foot of every page to the one after it. */
function next(after: (typeof ORDER)[number]) {
  const n = ORDER[(ORDER.indexOf(after) + 1) % ORDER.length]
  return `<a class="next rv" href="${PATHS[n]}" data-nav><span class="meta">Next</span><span class="next__t">${NAMES[n]}</span><span class="next__go" aria-hidden="true">→</span></a>`
}

function head(title: string, intro: string, kicker = '') {
  return `<header class="ph${kicker ? ' ph--kick' : ''}">
      ${kicker ? `<p class="ph__kicker meta rv">${kicker}</p>` : ''}
      <h1 class="ph__title rv" tabindex="-1">${title}</h1>
      <p class="ph__intro rv">${intro}</p>
    </header>`
}

const sub = (label: string, extra = '') => `<h2 class="sub meta rv">${label}${extra ? `<span>${extra}</span>` : ''}</h2>`

/** Days of 30 Days of Cyber as a ruled list of tools. */
function tools(t: Team) {
  return `<ol class="tools">${builtBy(t)
    .map((d) => `<li class="rv"><a href="${esc(d.url!)}" target="_blank" rel="noopener">
        <span class="meta">Day ${pad(d.n)}</span>
        <span class="tools__name">${esc(d.name)}</span>
        <span class="tools__what meta">${esc(d.what ?? '')}</span>
        <span class="ext" aria-hidden="true">↗</span>
      </a></li>`)
    .join('')}</ol>`
}

/** Projects as a ruled list: number, name, what it is, stack, links. */
function workList(items: Project[], from = 0) {
  return `<ol class="work-list">${items
    .map((p, i) => {
      const links = p.links ?? (p.url ? [['Source', p.url] as [string, string]] : [])
      return `<li class="work-item rv">
      <span class="work-item__n meta">${pad(from + i + 1)}</span>
      <h3 class="work-item__t">${esc(p.title)}</h3>
      <div class="work-item__body">
        <p>${esc(p.text)}</p>
        <p class="work-item__stack meta">${p.tags.map(esc).join(' · ')}</p>
        ${links.length ? `<p class="work-item__links">${links.map(([l, u]) => ext(u, esc(l))).join('')}</p>` : ''}
      </div>
      ${p.status ? `<span class="work-item__status meta"><span class="dot" aria-hidden="true"></span>${esc(p.status)}</span>` : ''}
    </li>`
    })
    .join('')}</ol>`
}

function kit(groups: [string, string[]][], cls = '') {
  return `<div class="kit${cls}">${groups.map(([h, l]) => `<div class="rv"><h3>${esc(h)}</h3><ul>${l.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`).join('')}</div>`
}

/* ---------------------------------------------------------------- index */

function home(): Page {
  const fact = (to: string, label: string, value: string) =>
    `<li class="rv"><a href="${to}" data-nav><span class="meta">${label}</span><span class="facts__v">${value}</span><span class="facts__go" aria-hidden="true">→</span></a></li>`
  const web3 = domains[0].items[0]
  return {
    title: `${SITE} — red team and blue team`,
    scene: 'home',
    nav: 'home',
    html: `<section class="page home">
      <div class="home__id">
        <p class="meta rv">${esc(profile.role)}</p>
        <h1 class="home__name rv" tabindex="-1">${esc(profile.name)}</h1>
        <p class="home__line rv">${esc(profile.line)}</p>
      </div>
      <div class="home__side">
        <p class="home__status meta rv"><span class="dot" aria-hidden="true"></span>${esc(profile.status)}</p>
        <ul class="facts">
          ${fact('/red', `${sq('red')}Red team`, `${rooted.length} HackTheBox machines rooted and written up${open.length ? `, ${open.length} in progress` : ''}`)}
          ${fact('/blue', `${sq('blue')}Blue team`, `Ransomware detection research, a Wazuh home lab, ${builtBy('blue').length} defensive tools`)}
          ${fact('/days', 'Building', `${built.length} of 30 security tools, from scratch`)}
          ${fact('/other', 'Web3', `${esc(web3.title.split(',')[0])}: AI agents that pay per query for threat intel, at ETHOnline 2026`)}
        </ul>
        <p class="home__where meta rv">${esc(profile.school)}, ${esc(profile.city)} <time data-clock></time></p>
      </div>
      <p class="home__alt rv">Prefer plain text? <button type="button" data-term>Open the terminal</button> <kbd>~</kbd></p>
    </section>`,
  }
}

/* ---------------------------------------------------------------- red team */

function chains() {
  const rows = writeups
    .map((w, i) => {
      const path = w.chain.length > 1 ? `${esc(w.chain[0])} <i>→</i> ${esc(w.chain[w.chain.length - 1])}` : esc(w.chain[0])
      const done = w.status === 'Complete'
      return `<li class="rv"><a class="chain" href="/red/${w.slug}" data-nav>
        <span class="chain__n meta">${pad(i + 1)}</span>
        <span class="chain__name">${esc(w.name)}</span>
        <span class="chain__os">${esc(w.os)}</span>
        <span class="chain__diff${w.difficulty === 'Hard' ? ' is-hard' : ''}">${w.difficulty}</span>
        <span class="chain__path">${path}<small>${w.chain.length} steps</small></span>
        <span class="chain__status${done ? ' is-root' : ''}">${done ? 'Rooted' : 'In progress'}</span>
      </a></li>`
    })
    .join('')
  return `<div class="chains" role="table" aria-label="HackTheBox writeups">
        <div class="chains__head meta rv" role="row" aria-hidden="true"><span>№</span><span>Machine</span><span>OS</span><span>Difficulty</span><span>Entry → last step</span><span>Status</span></div>
        <ol>${rows}</ol>
      </div>`
}

function redPage(): Page {
  return {
    title: `Red team — ${SITE}`,
    scene: 'red',
    nav: 'red',
    html: `<section class="page team red">
      ${head('Red team', esc(red.intro), `${sq('red')}Offense`)}
      ${sub('HackTheBox writeups', `${rooted.length} rooted · ${open.length} in progress`)}
      ${chains()}
      <p class="aside rv">Pick a machine to see its whole kill chain. ${esc(red.now)} Every writeup is in ${ext(profile.writeups, 'the writeups repository')}.</p>
      ${sub('Field manual', 'Cybervault')}
      <div class="vault">
        <dl class="stats">${red.vault.map(([v, l]) => `<div class="rv"><dt class="meta">${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        <p class="vault__note rv">My notes, kept next to the writeups: the process I follow on every box, and a page for each tool and technique, written in my own words.</p>
      </div>
      ${sub('Offensive tools I built', `${builtBy('red').length} of the 30 days`)}
      ${tools('red')}
      ${sub('What I work with', 'In the order of an engagement')}
      ${kit(red.kit)}
      ${next('red')}
    </section>`,
  }
}

function chain(w: Writeup): Page {
  const i = writeups.indexOf(w)
  const nxt = writeups[(i + 1) % writeups.length]
  const last = w.chain.length - 1
  const done = w.status === 'Complete'
  const label = (k: number) => (k === 0 ? 'Entry' : k === last ? (done ? 'Root' : 'Where it stands') : `Step ${pad(k + 1)}`)
  return {
    title: `${w.name} — HackTheBox writeup — ${SITE}`,
    scene: 'red',
    nav: 'red',
    html: `<section class="page detail">
      <a class="back meta" href="/red" data-nav>← Red team</a>
      <header class="detail__head">
        <p class="meta">${sq('red')}HackTheBox · ${pad(i + 1)} of ${pad(writeups.length)}</p>
        <h1 class="detail__name" tabindex="-1">${esc(w.name)}</h1>
        <dl class="detail__meta">
          <div><dt class="meta">OS</dt><dd>${esc(w.os)}</dd></div>
          <div><dt class="meta">Difficulty</dt><dd class="${w.difficulty === 'Hard' ? 'is-hard' : ''}">${w.difficulty}</dd></div>
          <div><dt class="meta">Status</dt><dd>${done ? 'Rooted' : 'In progress'}</dd></div>
          <div><dt class="meta">Steps</dt><dd>${w.chain.length}</dd></div>
        </dl>
      </header>
      <div class="detail__chain">
        <span class="detail__cut" aria-hidden="true"></span>
        <ol>${w.chain.map((c, k) => `<li class="detail__step${k === last && done ? ' is-root' : ''}"><span class="meta">${label(k)}</span><p>${esc(c)}</p></li>`).join('')}</ol>
      </div>
      <p class="detail__read">${ext(w.url, 'Read the full writeup on GitHub', 'btn')}</p>
      <a class="next" href="/red/${nxt.slug}" data-nav><span class="meta">Next writeup</span><span class="next__t">${esc(nxt.name)}</span><span class="next__go" aria-hidden="true">→</span></a>
    </section>`,
  }
}

/* ---------------------------------------------------------------- blue team */

function bluePage(): Page {
  return {
    title: `Blue team — ${SITE}`,
    scene: 'blue',
    nav: 'blue',
    html: `<section class="page team blue">
      ${head('Blue team', esc(blue.intro), `${sq('blue')}Defense`)}
      ${sub('Research and lab')}
      ${workList(blue.research)}
      ${sub('Defensive tools I built', `${builtBy('blue').length} of the 30 days`)}
      ${tools('blue')}
      ${sub('What I work with')}
      ${kit(blue.kit, ' kit--4')}
      ${next('blue')}
    </section>`,
  }
}

/* ---------------------------------------------------------------- 30 days */

function daysPage(): Page {
  const todo = days.filter((d) => !d.done).map((d) => d.n)
  // 7, 14, 16, 17, … → "07, 14, 16–30"
  const ranges: string[] = []
  for (let i = 0; i < todo.length; ) {
    let j = i
    while (j + 1 < todo.length && todo[j + 1] === todo[j] + 1) j++
    ranges.push(j > i ? `${pad(todo[i])}–${pad(todo[j])}` : pad(todo[i]))
    i = j + 1
  }
  const group = (t: Team) => `<div class="days__team">
        <h2 class="meta rv">${sq(t)}${TEAM_NAME[t]} <span>${builtBy(t).length}</span></h2>
        <ol>${builtBy(t)
          .map((d) => `<li class="rv"><a href="${esc(d.url!)}" target="_blank" rel="noopener" data-day="${d.n - 1}"><span class="meta">${pad(d.n)}</span><span class="days__name">${esc(d.name)}</span><span class="ext" aria-hidden="true">↗</span></a></li>`)
          .join('')}</ol>
      </div>`
  return {
    title: `30 days of cyber — ${SITE}`,
    scene: 'days',
    nav: 'days',
    html: `<section class="page days">
      ${head('30 days of cyber', `One security tool a day, built from scratch, research first. ${built.length} of 30 are done: ${builtBy('red').length} for attack, ${builtBy('blue').length} for defense. Each finished day stands in the hall as a blade, the rest are still shards.`)}
      <div class="days__list">${group('red')}${group('blue')}</div>
      <p class="aside rv">Still to build: ${ranges.join(', ')}. Point at a blade to see its day. The code is in ${ext(daysRepo, 'the repository')}.</p>
      ${next('days')}
    </section>`,
  }
}

/* ---------------------------------------------------------------- other work, by domain */

function otherPage(): Page {
  let n = 0
  const sections = domains
    .map((d) => {
      const html = `${sub(esc(d.name))}${workList(d.items, n)}${d.note ? `<p class="aside rv">${esc(d.note).replace('Blue team page', '<a href="/blue" data-nav>Blue team page</a>')}</p>` : ''}`
      n += d.items.length
      return html
    })
    .join('')
  return {
    title: `Other work — ${SITE}`,
    scene: 'other',
    nav: 'other',
    html: `<section class="page other">
      ${head('Other work', 'Everything that is not attack or defense, sorted by domain: blockchain security, secure software, data, DevOps.')}
      ${sections}
      ${next('other')}
    </section>`,
  }
}

/* ---------------------------------------------------------------- about */

function about(): Page {
  const links = [ext(profile.github, 'GitHub'), ext(profile.linkedin, 'LinkedIn'), ext(profile.writeups, 'Writeups')]
  if (profile.resume) links.push(ext(profile.resume, 'Résumé (PDF)'))
  return {
    title: `About — ${SITE}`,
    scene: 'about',
    nav: 'about',
    html: `<section class="page about">
      <header class="ph ph--solo"><h1 class="ph__title rv" tabindex="-1">About</h1></header>
      <div class="about__grid">
        <div class="about__bio">${profile.bio.map((p) => `<p class="rv">${esc(p)}</p>`).join('')}
          <p class="about__links rv">${links.join('')}</p>
        </div>
        <dl class="about__facts rv">
          <div><dt class="meta">School</dt><dd>${esc(profile.school)}, ${esc(profile.city)}</dd></div>
          <div><dt class="meta">Focus</dt><dd>${profile.focus.map(esc).join('<br />')}</dd></div>
          <div><dt class="meta">Now</dt><dd>30 days of cyber, day ${built.length} of 30${open.length ? `<br />Rooting ${open.map((w) => esc(w.name)).join(' and ')}` : ''}<br />HTB Academy, CJCA path</dd></div>
          <div><dt class="meta">Status</dt><dd>${esc(profile.status)}</dd></div>
        </dl>
      </div>
      ${sub('How I work')}
      <ol class="method">${profile.method.map((m, i) => `<li class="rv"><span class="meta">${pad(i + 1)}</span><p>${esc(m)}</p></li>`).join('')}</ol>
      ${sub('Certificates')}
      <ul class="certs">${certs.map(([c, s]) => `<li class="rv"><span class="certs__t">${esc(c)}</span><span class="meta">${esc(s)}</span></li>`).join('')}</ul>
      ${next('about')}
    </section>`,
  }
}

/* ---------------------------------------------------------------- contact */

function contact(): Page {
  const links = [ext(profile.github, 'GitHub'), ext(profile.linkedin, 'LinkedIn'), ext(profile.writeups, 'Writeups')]
  if (profile.email) links.unshift(`<a href="mailto:${esc(profile.email)}">${esc(profile.email)}</a>`)
  return {
    title: `Contact — ${SITE}`,
    scene: 'contact',
    nav: 'contact',
    html: `<section class="page contact">
      <h1 class="sr-only" tabindex="-1">Contact ${esc(profile.name)}</h1>
      <div class="contact__foot">
        <p class="meta rv">${esc(profile.role)} · ${esc(profile.school)}</p>
        <p class="contact__lead rv">${esc(profile.status)}, red-team labs and good problems.</p>
        <p class="contact__links rv">${links.join('')}</p>
        <p class="contact__flag rv">There is a flag hidden in the <button type="button" data-term>terminal</button>. Find it and submit it there.</p>
      </div>
      <footer class="colophon meta">© ${new Date().getFullYear()} ${esc(profile.name)} · three.js, GSAP, a katana modelled in Blender · no template</footer>
    </section>`,
  }
}

/* ---------------------------------------------------------------- 404 */

function nothing(): Page {
  return {
    title: `Not found — ${SITE}`,
    scene: 'void',
    nav: '',
    html: `<section class="page void">
      ${head('Nothing here', 'This page does not exist, or it moved when the site was reorganised into red team, blue team and other work.')}
      <p><a class="btn" href="/" data-nav>Back to the index</a></p>
    </section>`,
  }
}

export function page(r: Route): Page {
  switch (r.name) {
    case 'home': return home()
    case 'red': return redPage()
    case 'chain': return chain(writeups.find((w) => w.slug === r.slug)!)
    case 'blue': return bluePage()
    case 'days': return daysPage()
    case 'other': return otherPage()
    case 'about': return about()
    case 'contact': return contact()
    default: return nothing()
  }
}
