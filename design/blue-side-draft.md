# Blue side — DRAFT for the user to check (2026-12-02)

The blue lens shows, for every step of every kill chain, how a defender would see it. This is my first draft from the step names in `src/content.ts`. **Nothing here goes on the site until you've checked it.**

How to check it:
- **ATT&CK**: fix any technique that doesn't match what you actually did.
- **Would see it**: the log source that would record the step.
- **Rule idea**: what a detection would look for.
- **Verdict**: fill this in yourself. CAUGHT means a rule you wrote, or a default Wazuh/Sysmon/Sigma rule, would fire. MISSED means it would not. Be honest: MISSED steps are the most interesting part of the page.
- My guess is in brackets. It assumes a lab like yours: Wazuh with Sysmon on Windows, auditd and Sysmon for Linux, and web server logs collected.
- Steps marked *offline* happen on your own machine, so no defender can see them. They will show as "nothing to log" rather than MISSED.

Totals: 31 steps across the 6 rooted boxes, plus 4 steps on the 2 in progress.

## Orion (Linux, Hard)

| # | Step | ATT&CK | Would see it | Rule idea | Verdict |
|---|---|---|---|---|---|
| 1 | Second-order SQL injection | T1190 Exploit Public-Facing Application | DB query log, app error log | SQL syntax errors, or queries containing stored input with quotes and `UNION` | [MISSED: second-order payloads look like normal data when stored] |
| 2 | TOTP / 2FA bypass via SQLi | T1212 Exploitation for Credential Access (check: or T1111) | App auth log | 2FA success with no OTP prompt, or from a new IP, right after the SQLi | [CAUGHT only if the app logs 2FA events] |
| 3 | SSH agent socket hijacking | T1563.001 SSH Hijacking | auditd | One user opening another user's `/tmp/ssh-*/agent.*` socket | [CAUGHT with an auditd watch on /tmp/ssh-*] |
| 4 | Sudo misconfiguration | T1548.003 Sudo and Sudo Caching | auth.log, auditd execve | A sudo-run binary spawning a shell (GTFOBins pattern) | [CAUGHT] |

## Support (Windows domain controller, Easy)

| # | Step | ATT&CK | Would see it | Rule idea | Verdict |
|---|---|---|---|---|---|
| 1 | SMB null session | T1135 Network Share Discovery | Security 4624 (ANONYMOUS LOGON), 5140 | Anonymous access to a non-default share | [CAUGHT] |
| 2 | .NET binary decompilation (ilspycmd) | — *offline* (fetching the file: T1039 Data from Network Shared Drive) | 5145 for the download only | Download of an .exe from the share by an anonymous session | nothing to log (the download: [CAUGHT]) |
| 3 | XOR obfuscation reversal | T1552.001 Credentials In Files, *offline* | — | — | nothing to log |
| 4 | LDAP info-attribute credential | T1087.002 Domain Account Discovery + T1552 Unsecured Credentials | Directory Service 1644 (off by default) | LDAP queries reading the `info` attribute; a honey attribute | [MISSED: LDAP query logging is off by default] |
| 5 | WinRM shell | T1021.006 Windows Remote Management | 4624 type 3, WinRM 91, Sysmon 1 (`wsmprovhost.exe`) | WinRM logon by a service account that never uses it | [CAUGHT] |
| 6 | BloodHound GenericAll → RBCD → S4U → SYSTEM | T1069/T1087 (BloodHound), T1136.002 (new computer account), T1098 (msDS-AllowedToActOnBehalfOfOtherIdentity), T1558 (S4U tickets) | 4741, 5136, 4769 | A non-admin creating a computer account, then a 5136 write to msDS-AllowedToActOnBehalfOfOtherIdentity | [CAUGHT: this is a high-fidelity pair] |

## Silentium (Linux, Medium)

| # | Step | ATT&CK | Would see it | Rule idea | Verdict |
|---|---|---|---|---|---|
| 1 | Subdomain fuzzing | T1595.003 Wordlist Scanning | Web access log | Burst of requests with many Host headers from one IP | [CAUGHT] |
| 2 | CVE-2025-58434, Flowise account takeover | T1190 | Flowise app log | Password reset or token use not started by the account owner | [MISSED: depends on Flowise logging] |
| 3 | CVE-2025-59528, Flowise CustomMCP RCE | T1190 + T1059.004 Unix Shell | auditd / Sysmon for Linux | `node` spawning `sh` or `bash` | [CAUGHT] |
| 4 | Container env credential leak | T1552 Unsecured Credentials (environment variables) | — | Reading `/proc/*/environ` | [MISSED] |
| 5 | CVE-2025-8110, Gogs symlink → sshCommand → root | T1068 Exploitation for Privilege Escalation | auditd, Gogs log | A commit containing a symlink into `.git/config`; a write to `core.sshCommand` | [CAUGHT only with a file watch on repo configs] |

## Cohort (Linux, Medium)

| # | Step | ATT&CK | Would see it | Rule idea | Verdict |
|---|---|---|---|---|---|
| 1 | SSRF + loopback filter bypass (127.1) | T1190 | Web access log | URL parameters holding `127.1`, `0x7f…`, `localhost` variants | [CAUGHT] |
| 2 | Internal port enumeration | T1046 Network Service Discovery | Network / conntrack | The web server process connecting to many local ports in seconds | [MISSED without network telemetry] |
| 3 | Nginx /status vhost leak | T1082 System Information Discovery (check) | Nginx access log | Requests to `/status` or `/nginx_status` from outside | [CAUGHT] |
| 4 | CVE-2026-39987, Marimo pre-auth WebSocket RCE | T1190 + T1059.006 Python | auditd / Sysmon for Linux | `marimo` (python) spawning a shell | [CAUGHT] |
| 5 | CVE-2026-41651, PackageKit TOCTOU → root | T1068 | auditd, polkit/journal | packagekitd installing from a user-writable path | [MISSED: race conditions look like normal installs] |

## Nexus (Linux, Easy)

| # | Step | ATT&CK | Would see it | Rule idea | Verdict |
|---|---|---|---|---|---|
| 1 | Vhost fuzzing | T1595.003 Wordlist Scanning | Web access log | Burst of Host headers from one IP | [CAUGHT] |
| 2 | Git commit history leak | T1213.003 Code Repositories (check) | Web access log | Any request to `/.git/` | [CAUGHT: classic Sigma rule] |
| 3 | CVE-2026-38526, unrestricted upload → RCE | T1190 + T1505.003 Web Shell | Wazuh file integrity, auditd | New script file in an upload folder; web server spawning a shell | [CAUGHT] |
| 4 | os.path.join() path traversal | T1083 File and Directory Discovery | Web access log | Absolute paths or `../` in parameters | [CAUGHT] |
| 5 | Raw Git object crafting | T1068 (check: depends on what ran Git as root) | auditd | A root process reading objects written by a low-privilege user | [MISSED] |

## TwoMillion (Linux, Easy)

| # | Step | ATT&CK | Would see it | Rule idea | Verdict |
|---|---|---|---|---|---|
| 1 | JS deobfuscation (ROT13 / base64) | — *offline* (in your browser) | — | — | nothing to log |
| 2 | API invite-code generation | T1136 Create Account (in the app) | App / API log | An invite generated and used within seconds by the same IP | [MISSED] |
| 3 | Broken object-level authorization → admin | T1098 Account Manipulation | App audit log | A role changed to admin by a non-admin | [CAUGHT if the app audits roles] |
| 4 | OS command injection | T1059.004 Unix Shell | auditd execve | `www-data` / php-fpm spawning `sh` | [CAUGHT] |
| 5 | .env credential reuse | T1552.001 Credentials In Files + T1078 Valid Accounts | auth.log | SSH login as the app's DB user, or from the web server itself | [CAUGHT] |
| 6 | CVE-2023-0386, OverlayFS SUID → root | T1068 | auditd | An unprivileged user namespace mounting overlayfs; a new SUID file in /tmp | [CAUGHT: public rules exist] |

## In progress (shown as unfinished)

| Box | Step | ATT&CK | Would see it |
|---|---|---|---|
| Abducted | SMB null session | T1135 | 4624 ANONYMOUS LOGON / Samba log |
| Abducted | RPC anonymous enumeration | T1087 Account Discovery | Samba log |
| Abducted | enum4linux-ng extraction | T1087 + T1201 Password Policy Discovery | Samba log |
| Paperwork | Command injection via job name | T1059.004 | auditd execve |

## My guesses, counted

Of the 28 steps a defender could see: about 20 CAUGHT and 8 MISSED. The 3 *offline* steps can't be seen at all. That gives the blue page an honest headline: **"My rules catch about seven in ten of my own attacks."** Use your real numbers once you've checked.
