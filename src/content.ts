// Every fact here comes from the public READMEs on github.com/Youssef-Laaryech.
// Edit freely — the whole site (released + sealed terminal) reads from this file.

export const profile = {
  name: 'Youssef Laaryech',
  handle: 'sokalary',
  school: 'INPT',
  // TODO: check these two. The clock on the landing page shows this time zone.
  city: 'Rabat',
  timeZone: 'Africa/Casablanca',
  role: 'Offensive security · Detection engineering',
  // the one line under the name on the landing page
  line: 'I break HackTheBox machines, write up every step, and build the detections that would have caught me.',
  status: 'Open to internships',
  // About page, one string per paragraph. Plain and specific beats clever.
  bio: [
    'I study at INPT and I am working toward red teaming and penetration testing.',
    'I learn offense on HackTheBox. Every machine I root gets a full writeup, from the first scan to the last privilege escalation, so the reasoning is on the page and not just the flag.',
    'I learn defense by building it: a mini SIEM, an SSH brute-force detector, and research on detecting ransomware when real telemetry is scarce. Right now I am building one security tool a day for thirty days, from scratch.',
  ],
  focus: ['Penetration testing', 'Active Directory attacks', 'Red teaming', 'Detection engineering'],
  // how I work (from the GitHub profile)
  method: ['Learn by building, breaking and documenting.', 'Every attack I run, I also try to detect.', 'Concepts in my own words; mistakes written down.'],
  github: 'https://github.com/Youssef-Laaryech',
  linkedin: 'https://www.linkedin.com/in/youssef-laaryech',
  writeups: 'https://github.com/Youssef-Laaryech/writeups',
  // TODO: add a public contact email and a résumé PDF (put it in public/ and write '/resume.pdf') if you want them on the site.
  email: '',
  resume: '',
}

const WRITEUPS_REPO = 'https://github.com/Youssef-Laaryech/writeups/blob/HEAD/'
const W = 'Cybervault/Projects/labs and machines/writeaps/'
const wu = (p: string) => WRITEUPS_REPO + encodeURI(W + p)

export type Writeup = {
  slug: string
  name: string
  os: string
  difficulty: 'Easy' | 'Medium' | 'Hard'
  status: 'Complete' | 'In progress'
  chain: string[]
  url: string
}

// IMPORTANT before publishing: HackTheBox forbids public writeups of ACTIVE machines.
// Set `listed: false` (or remove) any machine that is not retired yet.
export const writeups: Writeup[] = [
  {
    slug: 'orion', name: 'Orion', os: 'Linux', difficulty: 'Hard', status: 'Complete',
    chain: ['Second-order SQL injection', 'TOTP / 2FA bypass via SQLi', 'SSH agent socket hijacking', 'Sudo misconfiguration'],
    url: wu('Orion htb machine/Orion writeup (github).md'),
  },
  {
    slug: 'support', name: 'Support', os: 'Windows · DC', difficulty: 'Easy', status: 'Complete',
    chain: ['SMB null session', '.NET binary decompilation (ilspycmd)', 'XOR obfuscation reversal', 'LDAP info-attribute credential', 'WinRM shell', 'BloodHound GenericAll → RBCD → S4U2Self / S4U2Proxy → SYSTEM'],
    url: wu('support htb machine/support writeup (github).md'),
  },
  {
    slug: 'silentium', name: 'Silentium', os: 'Linux', difficulty: 'Medium', status: 'Complete',
    chain: ['Subdomain fuzzing', 'CVE-2025-58434 — Flowise account takeover', 'CVE-2025-59528 — Flowise CustomMCP RCE', 'Container env credential leak', 'CVE-2025-8110 — Gogs symlink → sshCommand → root'],
    url: wu('silentium htb machine/silentium writeup (github).md'),
  },
  {
    slug: 'cohort', name: 'Cohort', os: 'Linux', difficulty: 'Medium', status: 'Complete',
    chain: ['SSRF + loopback filter bypass (127.1)', 'Internal port enumeration', 'Nginx /status vhost leak', 'CVE-2026-39987 — Marimo pre-auth WebSocket RCE', 'CVE-2026-41651 — PackageKit TOCTOU → root'],
    url: wu('Cohort Htb machine/Cohort htb machine (github).md'),
  },
  {
    slug: 'nexus', name: 'Nexus', os: 'Linux', difficulty: 'Easy', status: 'Complete',
    chain: ['Vhost fuzzing', 'Git commit history leak', 'CVE-2026-38526 — unrestricted upload → RCE', 'os.path.join() path traversal', 'Raw Git object crafting'],
    url: wu('nexus htb machine/Nexus htb machine (github).md'),
  },
  {
    slug: 'twomillion', name: 'TwoMillion', os: 'Linux', difficulty: 'Easy', status: 'Complete',
    chain: ['JS deobfuscation (ROT13 / base64)', 'API invite-code generation', 'Broken object-level authorization → admin', 'OS command injection', '.env credential reuse', 'CVE-2023-0386 — OverlayFS SUID → root'],
    url: wu('2million htb machine/2million writeup (github).md'),
  },
  {
    slug: 'abducted', name: 'Abducted', os: 'Linux · Samba', difficulty: 'Medium', status: 'In progress',
    chain: ['SMB null session', 'RPC anonymous enumeration', 'User / share / policy extraction (enum4linux-ng)'],
    url: wu('Abducted htb machine/Abducted writeup (github).md'),
  },
  {
    slug: 'paperwork', name: 'Paperwork', os: 'Linux', difficulty: 'Medium', status: 'In progress',
    chain: ['OS command injection via unsanitized job name in a subprocess shell call'],
    url: wu('paperwork htb machine/paperwork writeup.md'),
  },
]

/* ------------------------------------------------------------------ teams */

// The site is split the way the work is: red team (offense), blue team (defense), and everything
// else sorted by domain. Each finished day of 30 Days of Cyber belongs to one team; change `team`
// below if you see a tool differently.
export type Team = 'red' | 'blue'
export const TEAM_NAME: Record<Team, string> = { red: 'Red team', blue: 'Blue team' }

export type Day = { n: number; name: string; path?: string; team?: Team; what?: string }

const DAYS_REPO = 'https://github.com/Youssef-Laaryech/30-days-of-cyber/tree/HEAD/'
const doneDays: Day[] = [
  { n: 1, name: 'Multi-Cipher Encoder / Decoder', path: 'day01/cipher-tool', team: 'red', what: 'Classic ciphers, both ways' },
  { n: 2, name: 'Port Scanner', path: 'day02/port-scanner', team: 'red', what: 'Recon' },
  { n: 3, name: 'DNS Lookup CLI', path: 'day03/dns_lookup', team: 'red', what: 'Recon' },
  { n: 4, name: 'Hash Cracker', path: 'day04/hash-cracker', team: 'red', what: 'Credential attacks' },
  { n: 5, name: 'Metadata Scraper', path: 'day05/metadata', team: 'red', what: 'OSINT' },
  { n: 6, name: 'Network Traffic Analyzer', path: 'day06/network_traffic_annalyser', team: 'blue', what: 'Network monitoring' },
  { n: 8, name: 'Linux CIS Hardening Auditor', path: 'day08/auditor', team: 'blue', what: 'Hardening' },
  { n: 9, name: 'SSH Brute-Force Detector', path: 'day09/ssh-detector', team: 'blue', what: 'Detection' },
  { n: 10, name: 'Systemd Persistence Scanner', path: 'day10/persistance-scanner', team: 'blue', what: 'Threat hunting' },
  { n: 11, name: 'Secrets Scanner', path: 'day11/secrets-scanner', team: 'blue', what: 'Leak prevention' },
  { n: 12, name: 'Canary Token Generator', path: 'day12/canary-generator', team: 'blue', what: 'Deception' },
  { n: 13, name: 'Mini SIEM', path: 'day13/mini-siem', team: 'blue', what: 'Log correlation and alerting' },
  { n: 15, name: 'HTTP Security Header Scanner', path: 'day15/header-scanner', team: 'red', what: 'Web assessment' },
]

export const days: (Day & { done: boolean; url?: string })[] = Array.from({ length: 30 }, (_, i) => {
  const d = doneDays.find((x) => x.n === i + 1)
  return d
    ? { ...d, done: true, url: DAYS_REPO + d.path }
    : { n: i + 1, name: 'Not built yet', done: false }
})
export const daysRepo = 'https://github.com/Youssef-Laaryech/30-days-of-cyber'

export type Project = { title: string; text: string; tags: string[]; url?: string; links?: [string, string][]; status?: string }

/* ------------------------------------------------------------------ red team */

export const red = {
  intro: 'Offense, learned on HackTheBox and written down. Every machine I root gets a full kill chain, and when I need a tool, I build it.',
  // Cybervault: the notes vault in the writeups repository. [count, what]
  vault: [
    ['8', 'Pentest phases, scoping to report'],
    ['26', 'Tool notes'],
    ['20', 'Technique notes'],
    ['7', 'Cheatsheets'],
  ] as [string, string][],
  // what I can run, grouped the way an engagement goes (from `sudo -l` on my GitHub profile)
  kit: [
    ['Recon', ['nmap', 'ffuf', 'enum4linux-ng', 'smbmap', 'ldapsearch', 'Shodan']],
    ['Web', ['Burp Suite', 'sqlmap', 'Nikto', 'curl']],
    ['Exploitation', ['Path traversal', 'File upload to RCE', 'SSRF', 'SQL injection', 'Command injection', 'CVE exploitation']],
    ['Active Directory', ['BloodHound', 'Impacket', 'Evil-WinRM', 'GenericAll abuse', 'RBCD', 'Kerberos S4U']],
    ['Post-exploitation', ['Privilege escalation', 'Container escape (cdk)', 'Credential reuse', 'Pivoting', 'Metasploit']],
    ['Cracking and RE', ['Hydra', 'John the Ripper', 'ilspycmd (.NET)']],
  ] as [string, string[]][],
  now: 'Working through the HTB Academy path for the CJCA certification.',
}

/* ------------------------------------------------------------------ blue team */

export const blue = {
  intro: 'Defense, learned by building it. Every attack I run, I also try to detect.',
  research: [
    {
      title: 'Ransomware detection with synthetic data',
      tags: ['CTGAN', 'TGAN', 'TVAE', 'scikit-learn'],
      text: 'Real ransomware telemetry is scarce, so I generated it. Three generative models produce synthetic datasets, which are evaluated and used to train classifiers, to find the approach that detects ransomware best.',
      url: 'https://github.com/Youssef-Laaryech/ransomware-data-augmentation',
    },
    {
      title: 'Attack and defense home lab',
      tags: ['Wazuh', 'Sysmon', 'Sigma', 'MITRE ATT&CK'],
      text: 'I attack my own machines, then read the logs: what the defender sees, what the rules catch, and what they miss.',
      status: 'Active',
    },
  ] as Project[],
  kit: [
    ['Monitoring and detection', ['Wazuh', 'Sysmon', 'Sigma']],
    ['Network', ['Wireshark', 'tcpdump']],
    ['Vulnerability management', ['Nessus', 'OpenVAS', 'Qualys']],
    ['Frameworks', ['MITRE ATT&CK', 'NIST CSF', 'PASTA']],
  ] as [string, string[]][],
}

/* ------------------------------------------------------------------ everything else, by domain */

export const domains: { name: string; note?: string; items: Project[] }[] = [
  {
    name: 'Web3 and blockchain security',
    items: [
      {
        title: 'CIM, Cyber Intel Marketplace',
        tags: ['Hedera', 'x402', 'HCS', 'World ID', 'ETHOnline 2026'],
        text: 'AI agents discover a threat-intel feed, get an HTTP 402, pay per query in HBAR, and write a threat report. Every paid request is logged on Hedera; providers are gated by World ID against Sybil attacks. A real payment, settled on testnet.',
        links: [
          ['Repository', 'https://github.com/zayd-mzn/ethonline2026'],
          ['Live demo', 'https://ethonline-dun.vercel.app/'],
          ['ETHGlobal showcase', 'https://ethglobal.com/showcase/cim-uvx7x'],
        ],
      },
      {
        title: 'IBC CTF platform',
        tags: ['CTFd', 'Astro', 'Smart-contract vulnerabilities'],
        text: '100 challenges across 17 classes of blockchain attack, written for and played by 150 players.',
      },
    ],
  },
  {
    name: 'Secure software',
    items: [
      {
        title: 'Clavis',
        tags: ['Email OTP MFA', 'Encryption at rest', 'ACL', 'Audit log'],
        text: 'Secure file sharing: multi-factor sign-in, files encrypted at rest, per-file access control, and an audit log of who touched what.',
      },
      {
        title: 'Deleg-IT',
        tags: ['React', 'TypeScript', 'Express', 'JWT'],
        text: 'The toolkit INPT class representatives were missing: file collection, a class treasury, secure single-vote elections, a broadcast hub and an exam archive.',
        url: 'https://github.com/Youssef-Laaryech/Deleg-IT',
      },
    ],
  },
  {
    name: 'Data and machine learning',
    note: 'The ransomware detection research is on the Blue team page.',
    items: [
      {
        title: 'Cereals regression analysis',
        tags: ['Python', 'statsmodels', 'pandas', 'LaTeX'],
        text: 'Predicting a cereal’s rating from its sugar content with simple linear regression, then improving the fit with transformations (R² from 0.58 to 0.65).',
        url: 'https://github.com/Youssef-Laaryech/SLR-Cereals-Analysis',
      },
      {
        title: 'Big data coursework',
        tags: ['Coursework', 'LaTeX'],
        text: 'Projects and practical work in big-data processing.',
        url: 'https://github.com/Youssef-Laaryech/Big-data',
      },
    ],
  },
  {
    name: 'DevOps',
    items: [
      {
        title: 'DevOps labs',
        tags: ['Java', 'CI / CD'],
        text: 'Building, testing and shipping a Java service.',
        url: 'https://github.com/Youssef-Laaryech/TP_Devops',
      },
    ],
  },
]

export const certs: [string, string][] = [
  ['Google Cybersecurity Professional Certificate', 'Earned'],
  ['HTB Certified Junior Cybersecurity Associate (CJCA)', 'In progress'],
  ['ETHOnline 2026', 'Hackathon, shipped CIM'],
]

export const arsenal = {
  offense: ['Kali', 'Burp Suite', 'Metasploit', 'Nmap', 'ffuf', 'sqlmap', 'Hydra', 'John', 'Nikto', 'Netcat', 'msfvenom', 'Shodan', 'aircrack-ng', 'cdk'],
  ad: ['BloodHound', 'Impacket', 'Evil-WinRM', 'ldapsearch', 'enum4linux-ng', 'smbmap', 'ILSpy'],
  defense: ['Wazuh', 'Sysmon', 'Sigma', 'Wireshark', 'tcpdump', 'Nessus', 'OpenVAS', 'Qualys'],
}

/* ------------------------------------------------------------------ the terminal's neofetch */

// The same card as on github.com/Youssef-Laaryech. Counts are filled in from the data above.
export const neofetch = {
  since: '2025-07', // uptime: when the GitHub started
  rows: [
    ['Alias', 'sokalary'],
    ['Role', 'Aspiring Cybersecurity Engineer'],
    ['Host', 'INPT, Morocco'],
    ['Focus', 'Red Teaming / Pentesting'],
    ['Passion', 'Blockchain & Web3 security'],
    ['OS', 'Kali Linux · Windows AD'],
    ['Uptime', '{uptime}'],
    ['Pwned', '{rooted} HTB boxes, all written up'],
    ['Packages', '{projects} projects · {built} tools built'],
    ['Langs', 'Python, TypeScript, Bash'],
    ['Arsenal', 'burp, bloodhound, impacket'],
    ['Web3', 'hedera-sdk, x402, ctfd'],
  ] as [string, string][],
  motd: ['Building labs, not just collecting certs.', 'I build stuff, break stuff, write down what broke, and see where it goes.'],
  // `sudo -l`: what I can run, as on my GitHub profile. The team colours the group in the terminal.
  sudo: [
    ['RECON', 'red', 'nmap, ffuf, enum4linux-ng, smbmap, ldapsearch, shodan'],
    ['WEB', 'red', 'burpsuite, sqlmap, nikto, curl'],
    ['EXPLOIT', 'red', 'path-traversal, file-upload-rce, ssrf, sqli, cmd-injection, cve-exploitation'],
    ['AD', 'red', 'bloodhound, impacket, evil-winrm, genericall-abuse, rbcd, kerberos-s4u'],
    ['POST-EXPL', 'red', 'privesc, container-escape (cdk), credential-reuse, pivoting, metasploit'],
    ['CRACK', 'red', 'hydra, john'],
    ['RE', 'red', 'ilspycmd (.NET)'],
    ['VULN-MGMT', 'blue', 'nessus, openvas, qualys'],
    ['BLUE-LAB', 'blue', 'wazuh, sysmon, sigma, wireshark, tcpdump'],
    ['BUILD', '', 'python, bash, powershell, typescript, react, flask, fastify, express, docker, nginx'],
    ['WEB3', '', 'hedera sdk, x402, hcs, smart-contract vulns, ctfd'],
    ['ML', '', 'scikit-learn, pandas, ctgan, tvae'],
    ['FRAMEWORK', '', 'mitre-att&ck, nist-csf, pasta'],
  ] as [string, Team | '', string][],
  // what I am on right now (`ps aux` on my GitHub profile)
  ps: [
    ['htb pwn abducted', 'samba null session, the door is somewhere'],
    ['htb pwn paperwork', 'cmd injection via job name'],
    ['htb-academy --path cjca', ''],
    ['web3-sec --study reentrancy,oracles,mev', ''],
    ['home-lab --siem wazuh --telemetry sysmon', 'attack it, then watch the logs'],
    ['30-days-of-cyber --day 16', '13/30 shipped. paused, not dead'],
  ] as [string, string][],
}
