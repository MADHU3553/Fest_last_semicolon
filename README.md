# THE FINAL SEMICOLON

Squid Game styled individual coding contest. Participants arrange shuffled Java/Python lines into the right order: 10 questions, one shared 30-minute clock, red light / green light, live admin dashboard. Node.js 20+ only; no `npm install` needed.

## Run locally
```
npm start
```
- Participants: `http://localhost:3001/`
- Admin dashboard: `http://localhost:3001/admin`  (password: `VVIT2K26` unless you set `ADMIN_PASSWORD`)
- Other devices on the same Wi-Fi: use the laptop's IP, e.g. `http://192.168.1.20:3001/`. Allow Node through the firewall.

## Settings (environment variables)
| Variable | Purpose |
|---|---|
| `ADMIN_PASSWORD` | Admin password. Set your own before a real event. |
| `PORT` | Port (default 3001; hosting platforms set it for you). |
| `DATA_FILE` | Where results are stored (default `data/db.json`). Must be on a disk that survives restarts. |
| `TRUST_PROXY=1` | Set when running behind a proxy/load balancer so login throttling uses the real client IP. |
| `COOKIE_SECURE=1` | Mark the admin cookie Secure (automatic when the proxy sends `X-Forwarded-Proto: https`). |
| `CSP_OFF=1` | Drop the Content-Security-Policy header if a host needs different rules. |

## Deploying so everyone can reach it
Results are stored in one JSON file, so the host needs a **persistent disk** and a **single running instance** (do not scale to several copies).

**VPS (most reliable)**
```
git clone/upload the folder, then:
ADMIN_PASSWORD='your-password' TRUST_PROXY=1 PORT=3001 DATA_FILE=/var/lib/semicolon/db.json node server/server.js
```
Keep it running with `pm2 start server/server.js --name semicolon` or a systemd service, and put nginx/Caddy in front for HTTPS. For nginx add `proxy_buffering off;` for `/api/stream` (the server already sends `X-Accel-Buffering: no`).

**Render / Railway / Fly**: create a web service with start command `npm start`, add a persistent disk/volume, mount it (e.g. `/data`) and set `DATA_FILE=/data/db.json`, `ADMIN_PASSWORD`, `TRUST_PROXY=1`. Use `/healthz` as the health check. Free tiers without a persistent disk will lose results on every redeploy or restart.

**Offline or restricted Wi-Fi**: the pages load React from a CDN by default. Run `npm run vendor` once while online; this saves the libraries into `public/vendor/` and the game then works with no internet or CDN access. (That script is untested in the build environment because it had no network.)

## Troubleshooting
- **`EADDRINUSE ... port 3001`**: a server is already running (an earlier PowerShell window, VS Code terminal or a previous `npm start`). Open `http://localhost:3001/` (it is probably the game), or close that window with Ctrl+C. To find and stop it on Windows: `netstat -ano | findstr :3001` then `taskkill /PID <pid> /F`. To use another port: `$env:PORT=3002; npm start` (then use `http://localhost:3002/`). Never run two copies at once.
- **Page stays blank**: the browser cannot reach the CDN; run `npm run vendor` once while online.
- **Other phones cannot open the site**: use the laptop's IP address, not `localhost`, and allow Node.js through Windows Firewall.

## Before the event (checklist)
1. Set `ADMIN_PASSWORD`; open `/admin` and log in.
2. Open the site on two phones and a laptop, register a test player, play a few questions, then delete the test records in the admin dashboard.
3. Set green/red seconds and the penalty in the control panel; press **Start event** when everyone has registered. Participants press **Start** themselves; their 30 minutes begin then.
4. Export the CSV when finished and keep a copy of `data/db.json`.

## How the rules are enforced (all on the server)
- Question sets A, B, C are assigned randomly and evenly; the set is visible only in the admin dashboard. Answers never leave the server.
- Every drag/arrow press is a call to the server, which applies it only when the event is running, the light is green and the player is not frozen. Submit grades the server's own copy, so browser tools cannot bypass a red light or change a score.
- One 30-minute clock per player from their Start press (`GAME_SECONDS` in `server/questions.js`). At zero the current arrangement is graded, the rest score nothing, and the game ends. Submitting is final and there is no way back; submitting all ten ends the game immediately. Pause stops every clock.
- Red-light penalty: a move or submit attempt during red is rejected and freezes that player for the penalty seconds (default 5, editable) after green returns. The first 2 s of red is a grace period for network lag, repeated attempts within 1 s count once, and the cap is 30 s per red phase. The clock keeps running during the freeze.
- Points 10/20/30/40/50; ranking is highest score, then fastest finish (finished players first).
- One game per registration number (compared ignoring case, spaces, punctuation). Not started: can re-register. Playing: only the same name may resume. Finished: refused. To allow a replay, delete the record in the admin dashboard.
- Admin: scrypt password check, HttpOnly SameSite=Strict session, 5 failed logins per 5 minutes per IP, CSV formula-injection guard. The list, leaderboard and CSV include only people who pressed Start.
- After a server restart the event comes back **paused**; the admin presses Resume.

## Tests
```
npm run verify:questions   # runs all 30 solutions plus random valid orderings in real Java/Python (about 90 s, needs java and python3)
npm test                   # end-to-end API test (about 90 s)
npm run test:render        # renders every screen with stubbed React to catch template errors (no browser needed)
npm run check              # syntax check
```
The screens have never been click-tested in a real browser in the build environment; do the dry run in the checklist.

## Notes
- A questions bank change: edit `server/questions.js` (`free` lists lines whose order is interchangeable; `alts` lists swaps that give another valid order) and rerun `npm run verify:questions`.
- Question A4 follows the PDF's expected output (3), which only matches "increases by exactly 1"; the PDF wording ("continuous increasing") gives 4 for that array.
- The doll images and arena photo in `public/` are your supplied artwork.
