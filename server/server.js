// THE FINAL SEMICOLON - game server. Zero npm dependencies (Node 20+).
// Server owns: question order, arrangement, timers, red/green phases, scoring, results, admin auth.
import http from 'node:http';
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync, statSync, createReadStream } from 'node:fs';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';
import { SETS, TIERS, GAME_SECONDS, check } from './questions.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = +process.env.PORT || 3001;
const DATA_FILE = process.env.DATA_FILE || path.join(ROOT, '..', 'data', 'db.json');
const DIST = path.join(ROOT, '..', 'public'); // static frontend, no build step
const NQ = 10;
const TS = +process.env.TIME_SCALE || 1; // tests shrink time limits; keep 1 in production
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'VVIT2K26';
if (!process.env.ADMIN_PASSWORD) console.warn('WARNING: ADMIN_PASSWORD not set; using the default. Set it as an environment variable before deploying.');
const salt = randomBytes(16), pwHash = scryptSync(ADMIN_PASSWORD, salt, 32);
const pwOk = s => { const h = scryptSync(String(s || ''), salt, 32); return timingSafeEqual(h, pwHash) };

// ---------- persistence (MongoDB Atlas when MONGODB_URI is set, atomic JSON file fallback for local/tests)
const MONGODB_URI = (process.env.MONGODB_URI || '').trim();
const MONGODB_DB = (process.env.MONGODB_DB || 'final_semicolon').trim();
const SHEET_WEBHOOK = (process.env.GOOGLE_SHEET_WEBHOOK_URL || '').trim();
const AUTO_START = process.env.AUTO_START === '1';
let mongoClient = null, mongoCol = null, writeChain = Promise.resolve();
let db = { participants: {}, game: { status: 'lobby', light: 'green', auto: true, greenSec: 20, redSec: 8, penaltySec: 5, lightSince: 0, lightEndsAt: 0, pausedAt: 0, pausedTotal: 0 } };
if (MONGODB_URI) {
  try {
    mongoClient = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
    await mongoClient.connect();
    mongoCol = mongoClient.db(MONGODB_DB).collection('app_state');
    const doc = await mongoCol.findOne({ _id: 'state' });
    if (doc && doc.db) db = doc.db;
    console.log('Connected to MongoDB Atlas (' + MONGODB_DB + ')');
  } catch (e) { console.error('MongoDB connection failed:', e.message); process.exit(1) }
} else {
  try { if (existsSync(DATA_FILE)) db = JSON.parse(readFileSync(DATA_FILE, 'utf8')) } catch (e) { console.error('Could not read data file', e.message); process.exit(1) }
}
if (AUTO_START) {
  if (db.game.status === 'paused') { db.game.pausedTotal += Date.now() - (db.game.pausedAt || Date.now()); db.game.pausedAt = 0; db.game.status = 'running' }
  else if (db.game.status === 'lobby') { db.game.status = 'running'; db.game.light = 'green'; db.game.lightSince = Date.now() - (db.game.pausedTotal || 0); db.game.lightEndsAt = db.game.auto ? db.game.lightSince + (db.game.greenSec || 20) * 1000 : 0 }
} else if (db.game.status === 'running') { db.game.status = 'paused'; db.game.pausedAt = Date.now() } // after a restart the admin must resume
let saveT = null;
function save() { clearTimeout(saveT); saveT = setTimeout(saveNow, 100) }
let lazyT = null; function saveLazy() { if (!lazyT) lazyT = setTimeout(() => { lazyT = null; saveNow() }, 3000) } // arrangements: no need to rewrite the whole file on every drag
function saveNow() {
  const data = JSON.stringify(db);
  if (mongoCol) {
    const snap = JSON.parse(data);
    writeChain = writeChain.then(() => mongoCol.replaceOne({ _id: 'state' }, { _id: 'state', db: snap, updatedAt: new Date() }, { upsert: true })).catch(e => {
      console.error('MongoDB save failed:', e.message);
      syncToSheet(Object.values(db.participants).map(p => sheetRow(p, 'db_fallback'))).catch(() => {});
    });
  }
  try { mkdirSync(path.dirname(DATA_FILE), { recursive: true }); const tmp = DATA_FILE + '.tmp'; writeFileSync(tmp, data); renameSync(tmp, DATA_FILE) }
  catch (e) {
    if (e && (e.code === 'EPERM' || e.code === 'EBUSY' || e.code === 'EACCES')) {
      try { writeFileSync(DATA_FILE, data) } catch (e2) { console.error('save fallback failed:', e2.message); save() }
    } else { console.error('save failed:', e.message) }
  }
  return writeChain;
}
const G = () => db.game;
const byToken = new Map(Object.values(db.participants).map(p => [p.token, p]));
function nextPlayerNo() {
  const used = new Set(Object.values(db.participants).map(x => x.playerNo).filter(Boolean));
  const free = []; for (let i = 1; i <= 456; i++) { const s = String(i).padStart(3, '0'); if (!used.has(s)) free.push(s) }
  return free.length ? free[Math.floor(Math.random() * free.length)] : String(Object.keys(db.participants).length + 1).padStart(3, '0');
}
{ let patched = false; for (const p of Object.values(db.participants)) if (!p.playerNo) { p.playerNo = nextPlayerNo(); patched = true } if (patched) save() }
const vnow = () => Date.now() - G().pausedTotal - (G().status === 'paused' && G().pausedAt ? Date.now() - G().pausedAt : 0);

// ---------- game state + SSE
const clients = new Set();
function gameView() { const g = G(); return { status: g.status, light: g.status === 'running' ? g.light : (g.status === 'paused' ? 'paused' : 'green'), remainingMs: g.status === 'running' && g.auto && g.lightEndsAt ? Math.max(0, g.lightEndsAt - vnow()) : null, greenSec: g.greenSec, redSec: g.redSec, penaltySec: g.penaltySec ?? 5, auto: g.auto, serverTime: Date.now() } }
function broadcast() { const m = 'data: ' + JSON.stringify(gameView()) + '\n\n'; for (const r of clients) r.write(m) }
const GRACE = 2000; // ms after a light change in which a late move is rejected but not penalised
function setLight(l, sec) { const g = G(); g.light = l; g.lightSince = vnow(); g.lightEndsAt = g.auto && sec ? vnow() + sec * 1000 : 0 }
function advancePlayerLight(p, now) {
  const g = G();
  if (g.status !== 'running' || !g.auto || !p.customLight) return false;
  let changed = false, guard = 0;
  while (p.customLight.endsAt && now >= p.customLight.endsAt && guard++ < 200) {
    const nextStart = p.customLight.endsAt;
    const nx = p.customLight.light === 'red' ? 'green' : 'red';
    const dur = (nx === 'green' ? g.greenSec : g.redSec) * 1000;
    p.customLight = { light: nx, since: nextStart, endsAt: nextStart + dur, redPenaltyMs: 0 };
    changed = true;
  }
  return changed;
}
function clearCustomLights() {
  for (const p of Object.values(db.participants)) if (p.customLight) delete p.customLight;
}
function effectiveLight(p, now) {
  const g = G();
  if (g.status === 'running' && g.auto && p && p.customLight) {
    advancePlayerLight(p, now);
    return { light: p.customLight.light, since: p.customLight.since, endsAt: p.customLight.endsAt, redPenaltyMs: p.customLight.redPenaltyMs || 0, personal: true };
  }
  return { light: g.light, since: g.lightSince || 0, endsAt: g.lightEndsAt || 0, redPenaltyMs: 0, personal: false };
}
function playerGameView(p) {
  const g = G(), v = gameView();
  if (g.status !== 'running' || !g.auto || !p || !p.customLight) return v;
  const now = vnow(), el = effectiveLight(p, now);
  return { ...v, light: el.light, remainingMs: Math.max(0, el.endsAt - now), personal: true };
}
function tick() {
  const g = G(); let changed = false;
  if (g.status === 'running' && g.auto && g.lightEndsAt && vnow() >= g.lightEndsAt) { const nx = g.light === 'green' ? 'red' : 'green'; setLight(nx, nx === 'green' ? g.greenSec : g.redSec); changed = true }
  if (g.status === 'running') { const now = vnow(); for (const p of Object.values(db.participants)) { if (settle(p)) changed = true; if (p.customLight && advancePlayerLight(p, now)) changed = true } }
  if (changed) { save(); broadcast() }
}
setInterval(tick, 250); setInterval(() => { for (const r of clients) r.write(': ping\n\n') }, 15000);

// ---------- participant logic
const clean = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim();
const qOf = p => SETS[p.set][p.qi];
function shuffled(q) { let a; for (let k = 0; k < 50; k++) { a = q.lines.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } if (!check(a, q)) break } return a }
const LIMIT = GAME_SECONDS * TS * 1000; // one clock for the whole game, started by the participant's Start press
const elapsed = p => vnow() - p.startV;
const lastCum = p => p.answers.length ? p.answers[p.answers.length - 1].cum : 0;
function grade(p, auto) {
  const q = qOf(p), t = TIERS[q.tier], cum = Math.round(Math.min(LIMIT, elapsed(p)) / 1000), ok = check(p.order, q);
  p.answers.push({ id: q.id, tier: q.tier, ok, points: ok ? t.points : 0, seconds: cum - lastCum(p), cum, auto: !!auto, at: Date.now() });
}
function finish(p, status, cum) { p.status = status; p.completedAt = Date.now(); p.finishSec = cum != null ? cum : lastCum(p); p.order = []; delete p.customLight; save(); syncToSheet(sheetRow(p, status)).catch(() => {}) }
function submitCurrent(p) { grade(p, false); if (p.qi === NQ - 1) finish(p, 'completed'); else { p.qi++; p.order = shuffled(qOf(p)); save() } } // no way back to a submitted question
function settle(p) { // time up: grade the current arrangement, leave the rest unanswered, end the game
  if (p.status !== 'active' || elapsed(p) < LIMIT) return false;
  grade(p, true); p.timedOut = true; finish(p, 'completed', Math.round(LIMIT / 1000)); return true;
}
const totals = p => { const a = p.answers, score = a.reduce((s, x) => s + x.points, 0), correct = a.filter(x => x.ok).length; return { score, correct, accuracy: Math.round(correct / NQ * 100), seconds: p.finishSec != null ? p.finishSec : lastCum(p) } };
function meView(p) {
  const v = { id: p.id, name: p.name, reg: p.reg, college: p.college || '', branch: p.branch || '', email: p.email || '', mobile: p.mobile || '', playerNo: p.playerNo || '456', status: p.status, qi: p.qi, total: NQ, timedOut: !!p.timedOut, game: playerGameView(p), answers: p.answers.map(a => ({ id: a.id, ok: a.ok, points: a.points, seconds: a.seconds, auto: a.auto })), ...totals(p) };
  if (p.status === 'active') { const q = qOf(p), t = TIERS[q.tier], remMs = Math.max(0, LIMIT - elapsed(p)); Object.assign(v, { question: { n: p.qi + 1, tier: q.tier, tierName: t.name, points: t.points, lang: q.lang, title: q.title, statement: q.statement, example: { input: q.input, output: q.output }, lines: p.order }, remainingMs: remMs, secondsLeft: Math.ceil(remMs / 1000), totalSeconds: Math.round(LIMIT / 1000), lockMs: Math.max(0, (p.lockUntil || 0) - vnow()), penaltyPendingMs: p.penaltyPending || 0 }) }
  return v;
}
function adminRow(p) { const t = totals(p); return { id: p.id, name: p.name, reg: p.reg, college: p.college || '', branch: p.branch || '', email: p.email || '', mobile: p.mobile || '', playerNo: p.playerNo || '456', set: p.set, status: p.status, qi: p.qi, finished: p.finishSec != null, penaltySec: p.penaltyTotal || 0, timedOut: !!p.timedOut, registeredAt: p.registeredAt, startedAt: p.startedAt || null, completedAt: p.completedAt || null, ...t, questions: p.answers.map(a => ({ id: a.id, ok: a.ok, points: a.points, seconds: a.seconds, auto: a.auto })) } }
const ranked = () => Object.values(db.participants).filter(p => p.status !== 'registered').map(adminRow).sort((a, b) => b.score - a.score || (b.finished - a.finished) || a.seconds - b.seconds || a.registeredAt - b.registeredAt).map((r, i) => ({ ...r, rank: i + 1 }));
function sheetRow(p, event = 'update') {
  const r = adminRow(p);
  const rank = ranked().find(x => x.id === p.id)?.rank || '';
  return {
    event, updatedAt: new Date().toISOString(), rank, playerNo: r.playerNo, name: r.name, reg: r.reg,
    college: r.college, branch: r.branch, email: r.email, mobile: r.mobile, set: r.set, status: r.status,
    score: r.score, correct: r.correct, accuracy: r.accuracy, seconds: r.seconds, penaltySec: r.penaltySec,
    timedOut: !!r.timedOut, startedAt: r.startedAt ? new Date(r.startedAt).toISOString() : '',
    completedAt: r.completedAt ? new Date(r.completedAt).toISOString() : '',
    answers: r.questions.map((q, i) => `Q${i + 1}:${q.ok ? q.points : 0}`).join(' | ')
  };
}
async function syncToSheet(rows) {
  if (!SHEET_WEBHOOK) return { ok: false, skipped: true };
  const list = Array.isArray(rows) ? rows : [rows];
  if (!list.length) return { ok: true, count: 0 };
  try {
    const r = await fetch(SHEET_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'upsert', rows: list }),
      signal: AbortSignal.timeout(8000)
    });
    return { ok: r.ok, status: r.status, count: list.length };
  } catch (e) {
    console.error('Google Sheet sync failed:', e.message);
    return { ok: false, error: e.message };
  }
}

// ---------- http helpers
const SEC = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' };
const CSP = "default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const send = (res, code, obj, h = {}) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...SEC, ...h }); res.end(JSON.stringify(obj)) };
const body = req => new Promise((ok, no) => { let d = ''; req.on('data', c => { d += c; if (d.length > 10000) { no(new Error('big')); req.destroy() } }); req.on('end', () => { try { ok(d ? JSON.parse(d) : {}) } catch (e) { no(e) } }) });
const sessions = new Map(), fails = new Map();
const cookie = (req, n) => (req.headers.cookie || '').split(/;\s*/).map(c => c.split('=')).find(c => c[0] === n)?.[1];
const isAdmin = req => { const t = cookie(req, 'fs_admin'), e = t && sessions.get(t); if (e && e > Date.now()) return t; if (t) sessions.delete(t); return null };
const participant = req => { const t = (req.headers.authorization || '').replace(/^Bearer /, ''); return t && byToken.get(t) };
const CT = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2' };
function serveStatic(req, res) {
  if (!existsSync(DIST)) { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('THE FINAL SEMICOLON API is running. The public/ folder is missing.') }
  let f = path.join(DIST, path.normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, ''));
  if (!f.startsWith(DIST) || !existsSync(f) || statSync(f).isDirectory()) { if (path.extname(req.url.split('?')[0])) { res.writeHead(404, SEC); return res.end('Not found') } f = path.join(DIST, 'index.html') } // missing files are 404; only page routes like /admin fall back to the app
  const ext = path.extname(f);
  const cc = ['.html', '.js', '.css'].includes(ext) ? 'no-store, no-cache, must-revalidate' : 'no-cache';
  res.writeHead(200, { 'Content-Type': CT[ext] || 'application/octet-stream', 'Cache-Control': cc, ...SEC, ...(ext === '.html' && !process.env.CSP_OFF ? { 'Content-Security-Policy': CSP } : {}) }); createReadStream(f).pipe(res);
}
const csvCell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"' };

// ---------- routes
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), p = url.pathname, m = req.method;
  try {
    if (p === '/healthz') return send(res, 200, { ok: true });
    if (!p.startsWith('/api/')) return serveStatic(req, res);
    if (p === '/api/state' && m === 'GET') return send(res, 200, gameView());
    if (p === '/api/stream' && m === 'GET') { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', ...SEC }); res.write('data: ' + JSON.stringify(gameView()) + '\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return }

    // ----- admin
    if (p === '/api/admin/login' && m === 'POST') {
      const ip = (process.env.TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress, f = fails.get(ip) || { n: 0, t: Date.now() };
      if (Date.now() - f.t > 300000) { f.n = 0; f.t = Date.now() }
      if (f.n >= 5) return send(res, 429, { error: 'TOO_MANY_ATTEMPTS' });
      const b = await body(req);
      if (!pwOk(b.password)) { f.n++; fails.set(ip, f); return send(res, 401, { error: 'BAD_PASSWORD' }) }
      fails.delete(ip); const t = randomBytes(32).toString('hex'); sessions.set(t, Date.now() + 8 * 3600e3);
      return send(res, 200, { ok: true }, { 'Set-Cookie': `fs_admin=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${process.env.COOKIE_SECURE || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });
    }
    if (p.startsWith('/api/admin/')) {
      const tok = isAdmin(req);
      if (p === '/api/admin/logout' && m === 'POST') { if (tok) sessions.delete(tok); return send(res, 200, { ok: true }, { 'Set-Cookie': 'fs_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' }) }
      if (!tok) return send(res, 401, { error: 'UNAUTHORIZED' });
      if (p === '/api/admin/me') return send(res, 200, { ok: true });
      if (p === '/api/admin/overview') {
        const r = ranked(), done = r.filter(x => x.status === 'completed');
        return send(res, 200, { game: gameView(), registered: Object.keys(db.participants).length, played: r.length, completed: done.length, active: r.filter(x => x.status === 'active').length, bySet: Object.fromEntries(Object.keys(SETS).map(k => [k, r.filter(x => x.set === k).length])), highest: r[0] ? r[0].score : 0, average: done.length ? Math.round(done.reduce((s, x) => s + x.score, 0) / done.length * 10) / 10 : 0, leaderboard: r.slice(0, 20) });
      }
      if (p === '/api/admin/participants' && m === 'GET') {
        let r = ranked(); const q = (url.searchParams.get('q') || '').toLowerCase(), s = url.searchParams.get('set');
        if (q) r = r.filter(x => (x.name + ' ' + x.reg + ' ' + x.college + ' ' + x.branch + ' ' + x.email + ' ' + x.mobile).toLowerCase().includes(q)); if (s) r = r.filter(x => x.set === s);
        return send(res, 200, { participants: r });
      }
      const mm = p.match(/^\/api\/admin\/participants\/([\w-]+)$/);
      if (mm) {
        const x = db.participants[mm[1]]; if (!x) return send(res, 404, { error: 'NOT_FOUND' });
        if (m === 'GET') return send(res, 200, { participant: { ...(ranked().find(r => r.id === x.id) || adminRow(x)), questions: x.answers.map((a, i) => ({ ...a, title: SETS[x.set][i].title, lang: SETS[x.set][i].lang, tierName: TIERS[a.tier].name })) } });
        if (m === 'DELETE') { byToken.delete(x.token); delete db.participants[mm[1]]; save(); return send(res, 200, { ok: true }) }
      }
      if (p === '/api/admin/export.csv') {
        const rows = [['Rank', 'Player #', 'Name', 'Registration', 'College', 'Branch', 'Email', 'Mobile', 'Set', 'Status', 'Score', 'Correct', 'Accuracy %', 'Total seconds', 'Penalty seconds', 'Started', 'Finished', ...Array.from({ length: NQ }, (_, i) => 'Q' + (i + 1) + ' points')]];
        for (const r of ranked()) rows.push([r.rank, r.playerNo, r.name, r.reg, r.college, r.branch, r.email, r.mobile, r.set, r.status, r.score, r.correct, r.accuracy, r.seconds, r.penaltySec, r.startedAt ? new Date(r.startedAt).toISOString() : '', r.completedAt ? new Date(r.completedAt).toISOString() : '', ...Array.from({ length: NQ }, (_, i) => r.questions[i] ? r.questions[i].points : '')]);
        res.writeHead(200, { ...SEC, 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="final_semicolon_results.csv"' }); return res.end(rows.map(r => r.map(csvCell).join(',')).join('\n'));
      }
      if (p === '/api/admin/sync-sheet' && m === 'POST') {
        if (!SHEET_WEBHOOK) return send(res, 400, { error: 'SHEET_NOT_CONFIGURED' });
        const all = Object.values(db.participants).map(x => sheetRow(x, 'manual_sync'));
        const out = await syncToSheet(all);
        return out.ok ? send(res, 200, { ok: true, count: all.length }) : send(res, 502, { error: 'SHEET_SYNC_FAILED', detail: out.error || ('HTTP ' + out.status) });
      }
      if (p === '/api/admin/game' && m === 'POST') {
        const b = await body(req), g = G(), a = b.action;
        if (a === 'start' && g.status === 'lobby') { g.status = 'running'; setLight('green', g.greenSec) }
        else if (a === 'pause' && g.status === 'running') { g.status = 'paused'; g.pausedAt = Date.now() }
        else if (a === 'resume' && g.status === 'paused') { g.pausedTotal += Date.now() - g.pausedAt; g.pausedAt = 0; g.status = 'running' }
        else if (a === 'light' && g.status === 'running' && ['green', 'red'].includes(b.light)) { setLight(b.light, b.light === 'green' ? g.greenSec : g.redSec); clearCustomLights() }
        else if (a === 'config') { const n = x => Math.min(600, Math.max(3, Math.round(+x))); if (b.greenSec != null) g.greenSec = n(b.greenSec); if (b.redSec != null) g.redSec = n(b.redSec); if (b.penaltySec != null) g.penaltySec = Math.min(60, Math.max(0, Math.round(+b.penaltySec))); if (b.auto != null) { g.auto = !!b.auto; g.lightEndsAt = g.auto && g.status === 'running' ? vnow() + (g.light === 'green' ? g.greenSec : g.redSec) * 1000 : 0; clearCustomLights() } }
        else if (a === 'reopen' && g.status === 'closed') { g.status = 'lobby'; g.light = 'green'; g.pausedTotal = 0; g.pausedAt = 0; g.lightEndsAt = 0; g.lightSince = 0; clearCustomLights() }
        else if (a === 'close' && g.status !== 'closed') { if (g.status === 'paused') { g.pausedTotal += Date.now() - g.pausedAt; g.pausedAt = 0 } g.status = 'closed'; clearCustomLights(); for (const x of Object.values(db.participants)) if (x.status === 'active') { grade(x, true); finish(x, 'closed') } }
        else return send(res, 409, { error: 'INVALID_ACTION', game: gameView() });
        save(); broadcast(); return send(res, 200, { game: gameView() });
      }
      return send(res, 404, { error: 'NOT_FOUND' });
    }

    // ----- participant
    if (p === '/api/register' && m === 'POST') {
      const b = await body(req), name = clean(b.name).slice(0, 60), reg = clean(b.reg).toUpperCase().replace(/\s+/g, '');
      const college = clean(b.college).slice(0, 100), branch = clean(b.branch).slice(0, 40), email = clean(b.email).toLowerCase().slice(0, 100), mobile = clean(b.mobile).replace(/\s+/g, '').slice(0, 20);
      if (name.length < 2) return send(res, 400, { error: 'INVALID_NAME' });
      if (!/^[A-Z0-9_\-\/.]{3,30}$/.test(reg) || reg.replace(/[^A-Z0-9]/g, '').length < 3) return send(res, 400, { error: 'INVALID_REG' }); // needs at least 3 letters or digits
      if (college.length < 2) return send(res, 400, { error: 'INVALID_COLLEGE' });
      if (branch.length < 2) return send(res, 400, { error: 'INVALID_BRANCH' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: 'INVALID_EMAIL' });
      const mobileDigits = mobile.replace(/\D/g, '');
      if (!/^[+\d\-()]{10,20}$/.test(mobile) || mobileDigits.length < 10 || mobileDigits.length > 15) return send(res, 400, { error: 'INVALID_MOBILE' });
      const rk = t => t.replace(/[^A-Z0-9]/g, ''), ex = Object.values(db.participants).find(x => rk(x.reg) === rk(reg)); // 22CS001, 22-cs-001 and 22 CS 001 are the same number
      if (ex) {
        const norm = t => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
        if (ex.status === 'completed' || ex.status === 'closed') return send(res, 409, { error: 'ALREADY_PLAYED' }); // one game per registration number
        if (ex.status === 'registered') { Object.assign(ex, { name, college, branch, email, mobile }); save(); return send(res, 200, { token: ex.token, me: meView(ex), resumed: true }) } // never started: let the newest registration in
        if (norm(ex.name) === norm(name)) { settle(ex); if (ex.status === 'active') { let ch = false; if (!ex.college) { ex.college = college; ch = true } if (!ex.branch) { ex.branch = branch; ch = true } if (!ex.email) { ex.email = email; ch = true } if (!ex.mobile) { ex.mobile = mobile; ch = true } if (ch) save(); return send(res, 200, { token: ex.token, me: meView(ex), resumed: true }) } return send(res, 409, { error: 'ALREADY_PLAYED' }) } // same player returning mid-game (refresh, other device)
        return send(res, 409, { error: 'REG_ALREADY_REGISTERED' }); // someone else is playing under this number: the organiser can delete that record
      }
      const cnt = Object.fromEntries(Object.keys(SETS).map(k => [k, 0])); for (const x of Object.values(db.participants)) cnt[x.set]++;
      const min = Math.min(...Object.values(cnt)), pool = Object.keys(cnt).filter(k => cnt[k] === min);
      const np = { id: randomUUID(), token: randomBytes(24).toString('hex'), name, reg, college, branch, email, mobile, playerNo: nextPlayerNo(), set: pool[Math.floor(Math.random() * pool.length)], status: 'registered', registeredAt: Date.now(), qi: 0, answers: [] };
      db.participants[np.id] = np; byToken.set(np.token, np); save(); syncToSheet(sheetRow(np, 'registered')).catch(() => {}); return send(res, 201, { token: np.token, me: meView(np) });
    }
    const me = participant(req);
    if (p.startsWith('/api/') && !me) return send(res, 401, { error: 'UNAUTHORIZED' });
    settle(me);
    if (p === '/api/me' && m === 'GET') return send(res, 200, meView(me));
    if (m !== 'POST') return send(res, 404, { error: 'NOT_FOUND' });
    const g = G();
    if (p === '/api/start') {
      if (me.status !== 'registered') return send(res, 409, { error: 'ALREADY_STARTED' });
      if (g.status !== 'running') return send(res, 409, { error: 'EVENT_NOT_RUNNING' });
      me.status = 'active'; me.startedAt = Date.now(); me.startV = vnow(); me.qi = 0; me.order = shuffled(qOf(me));
      if (g.auto) me.customLight = { light: 'green', since: me.startV, endsAt: me.startV + g.greenSec * 1000, redPenaltyMs: 0 };
      save(); return send(res, 200, meView(me));
    }
    if (p === '/api/move' || p === '/api/submit') {
      if (g.status !== 'running') return send(res, 423, { error: g.status === 'paused' ? 'EVENT_PAUSED' : 'EVENT_NOT_RUNNING' });
      if (me.status !== 'active') return send(res, 409, { error: 'NOT_PLAYING' });
      const now = vnow(), el = effectiveLight(me, now), sec = g.penaltySec ?? 5;
      if (el.light !== 'green') { // any attempt on red adds penalty on top of remaining red light time and gives this player a fresh full greenSec after
        let pen = false;
        if (now - el.since > GRACE && now - (me.lastViolation || 0) > 1000) {
          if (sec > 0) {
            const redEnd = g.auto && el.endsAt > now ? el.endsAt : now;
            const baseExtra = g.auto && el.personal && el.light === 'red' ? el.redPenaltyMs : Math.max(0, (me.lockUntil || 0) - redEnd);
            if (baseExtra < 30000) {
              const addMs = Math.min(sec * 1000, 30000 - baseExtra);
              const newEnd = Math.max(now, redEnd, me.lockUntil || 0) + addMs;
              me.lockUntil = newEnd;
              if (g.auto) me.customLight = { light: 'red', since: el.since, endsAt: newEnd, redPenaltyMs: baseExtra + addMs };
              me.penaltyTotal = (me.penaltyTotal || 0) + sec;
              me.penaltyPending = 0;
              me.lastViolation = now;
              pen = true;
              save();
            }
          }
        }
        return send(res, 423, { error: 'RED_LIGHT', penalty: pen, penaltyMs: Math.max(0, (me.lockUntil || 0) - now), penaltyAddedSec: pen ? sec : 0 });
      }
      if ((me.lockUntil || 0) > vnow()) return send(res, 423, { error: 'PENALTY', lockMs: me.lockUntil - vnow() });
      const b = await body(req);
      if (p === '/api/submit') { if (b.n !== me.qi) return send(res, 409, { error: 'STALE_SUBMIT' }); submitCurrent(me); return send(res, 200, meView(me)) }
      const n = me.order.length, f = b.from, t = b.to;
      if (!Number.isInteger(f) || !Number.isInteger(t) || f < 0 || t < 0 || f >= n || t >= n) return send(res, 400, { error: 'BAD_MOVE' });
      const [x] = me.order.splice(f, 1); me.order.splice(t, 0, x); saveLazy(); return send(res, 200, meView(me));
    }
    return send(res, 404, { error: 'NOT_FOUND' });
  } catch (e) { if (!res.headersSent) send(res, e.message === 'big' ? 413 : 400, { error: 'BAD_REQUEST' }) }
});
server.on('error', async e => {
  if (e.code !== 'EADDRINUSE') throw e;
  let ours = false; try { const r = await fetch('http://localhost:' + PORT + '/healthz'); ours = r.ok && (await r.json()).ok === true } catch { }
  console.error(ours ? `\nTHE FINAL SEMICOLON is already running on port ${PORT} (an earlier window is still open).\nUse it at http://localhost:${PORT}/ , or close that window (Ctrl+C) before starting again.` : `\nPort ${PORT} is already used by another program.`);
  console.error(`\nTo free the port on Windows (PowerShell):\n  netstat -ano | findstr :${PORT}\n  taskkill /PID <number shown in the last column> /F\nOr start on another port:\n  $env:PORT=3002; npm start\nRun only ONE copy of the server per event: two copies would overwrite each other's results.`);
  process.exit(1);
});
server.listen(PORT, () => console.log(`THE FINAL SEMICOLON server on http://localhost:${PORT}`));
async function shutdown() {
  try { await saveNow(); if (mongoClient) await mongoClient.close(); } catch { }
  process.exit(0);
}
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
