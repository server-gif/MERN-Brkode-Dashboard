// Local preview server. Serves the original dashboard build unmodified and
// answers its /api/v1 calls from data.json (sample data). No dependencies.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(ROOT, 'dashboard');
const DB = path.join(ROOT, 'data.json');
const PORT = Number(process.env.PORT) || 5173;
const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();

function seed() {
  const dest = randomUUID(), asset = randomUUID(), tpl = randomUUID(), ad = randomUUID(), link = randomUUID();
  return {
    user: { id: randomUUID(), username: 'preview', created_at: ago(2400) }, // becomes db.users below
    domains: [{ id: randomUUID(), host: 'short.example.com', verified_at: ago(200), created_at: ago(300) }],
    destinations: [{ id: dest, name: 'example.com', platform: 'wordpress', source_type: 'manual', source_url: '', base_domain: 'example.com', urls: ['https://example.com/article-1', 'https://example.com/article-2'], last_sync_at: null, content_enabled: false, schedule_enabled: false, created_at: ago(300) }],
    assets: [{ id: asset, name: 'Sample asset pack', titles: ['Sample title'], media_titles: ['Sample media'], images: [], videos: [], created_at: ago(300) }],
    templates: [{ id: tpl, name: 'Sample template', html_content: '<div style="padding:24px;font-family:sans-serif"><h1>Sample template</h1></div>', is_default: true, created_at: ago(300) }],
    'ad-configs': [{ id: ad, name: 'Sample ad config', ad_type: 'slot', ca_pub_id: '', opacity: 1, created_at: ago(300) }],
    urls: [{ id: link, short_code: 'demo2026', custom_alias: 'demo2026', original_url: 'https://example.com/article-1', domain_id: null, expires_at: null, rules: {}, fallback_config: {}, is_active: true, click_count: 0, created_at: ago(48) }],
    arbitrage: {}, settings: {}, topics: {},
  };
}
let db = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB, 'utf8')) : seed();
const save = () => fs.writeFileSync(DB, JSON.stringify(db, null, 2));

// Accounts and sessions. Passwords are stored hashed. Sessions live in memory,
// so restarting the server signs everyone out.
const hash = (password, salt = randomUUID()) => `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
const matches = (password, stored) => timingSafeEqual(Buffer.from(hash(password, stored.split(':')[0])), Buffer.from(stored));
const sessions = new Map(); // session id -> user id
if (!db.users) { // first run: turn the old single user into a real account
  db.users = [{ ...db.user, password: hash('preview123') }];
  delete db.user;
}
save();
const publicUser = ({ password, ...u }) => u;
const sessionId = (req) => /(?:^|;\s*)sid=([^;]+)/.exec(req.headers.cookie || '')?.[1];
const currentUser = (req) => db.users.find((u) => u.id === sessions.get(sessionId(req)));

class Fail extends Error { constructor(status, message, fields) { super(message); this.status = status; this.fields = fields; } }
const find = (list, id) => list.find((x) => x.id === id) ?? (() => { throw new Fail(404, 'Not found'); })();
const newCode = () => randomUUID().replace(/-/g, '').slice(0, 6);
const zero = { clicks: 0, impressions: 0, ctr: 0, position: 0, pages: 0 };
const NOT_IN_PREVIEW = 'Not available in the local preview (needs the real server).';

function withHost(u) { return { ...u, domain_host: db.domains.find((d) => d.id === u.domain_id)?.host ?? null }; }
function checkAlias(alias, id) {
  if (alias && db.urls.some((u) => u.short_code === alias && u.id !== id)) throw new Fail(409, 'This alias is already taken');
}
function days(n) {
  return Array.from({ length: n }, (_, i) => ({ date: ago((n - 1 - i) * 24).slice(0, 10), clicks: 0 }));
}

function auth(method, action, body, req, res) {
  const text = (v) => (typeof v === 'string' ? v : '');
  const username = text(body.username).trim(), password = text(body.password);
  const signIn = (user) => {
    const sid = randomUUID();
    sessions.set(sid, user.id);
    res.setHeader('Set-Cookie', `sid=${sid}; Path=/; HttpOnly; SameSite=Lax`);
    return { success: true, data: { user: publicUser(user) } };
  };
  if (method === 'GET' && action === 'me') {
    const user = currentUser(req);
    if (!user) throw new Fail(401, 'Not signed in');
    return { success: true, data: publicUser(user) };
  }
  if (method !== 'POST') throw new Fail(404, 'Not found');
  if (action === 'login') {
    const user = db.users.find((u) => u.username === username);
    // 400, not 401: the dashboard replaces every 401 message with "Unauthorized".
    if (!user || !matches(password, user.password)) throw new Fail(400, 'Wrong username or password');
    return signIn(user);
  }
  if (action === 'register') { // any invite code is accepted locally
    if (!username || !password) throw new Fail(400, 'Username and password are required');
    if (db.users.some((u) => u.username === username)) throw new Fail(409, 'This username is already taken', { username: 'Already taken' });
    const user = { id: randomUUID(), username, created_at: ago(0), password: hash(password) };
    db.users.push(user); save(); return signIn(user);
  }
  if (action === 'logout') {
    sessions.delete(sessionId(req));
    res.setHeader('Set-Cookie', 'sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    return { success: true };
  }
  if (action === 'change-password') {
    const user = currentUser(req);
    if (!user) throw new Fail(401, 'Not signed in');
    if (!matches(text(body.old_password), user.password)) throw new Fail(400, 'Current password is wrong', { old_password: 'Wrong password' });
    if (!text(body.new_password)) throw new Fail(400, 'New password is required');
    user.password = hash(body.new_password); save(); return { success: true };
  }
  throw new Fail(404, 'Not found');
}

function api(method, parts, q, body) {
  const [a, id, sub, subId] = parts;
  const is = (m, len) => method === m && parts.length === len;

  if (a === 'dashboard') {
    const total = db.urls.reduce((s, u) => s + u.click_count, 0);
    return { data: { total_links: db.urls.length, active_links: db.urls.filter((u) => u.is_active).length, total_clicks: total, unique_visitors: 0, proxy_percentage: 0, suspect_percentage: 0, clicks_7_days: days(q.get('range') === '30d' ? 30 : 7), device_distribution: { mobile: 0, desktop: 0, tablet: 0 } } };
  }
  if (a === 'analytics') {
    if (!db.urls.some((u) => u.short_code === id)) throw new Fail(404, 'Link not found');
    return { data: { stats: { total_clicks: 0, unique_visitors: 0, proxy_clicks: 0, proxy_percentage: 0, bot_clicks: 0, bot_percentage: 0, suspect_clicks: 0, suspect_percentage: 0, mobile_clicks: 0, desktop_clicks: 0, tablet_clicks: 0 }, top_countries: [], gate_funnel: [], domains: [], campaigns: [], recent_clicks: [] } };
  }
  if (a === 'google') {
    if (id === 'oauth') throw new Fail(501, NOT_IN_PREVIEW);
    return [];
  }
  if (a === 'content-jobs') {
    if (is('GET', 1)) return [];
    if (id === 'counts') return {};
    throw new Fail(404, 'Not found');
  }
  if (a === 'content-quality') return { cohorts: [], targets: {}, max_title_chars: 60 };

  if (a === 'domains') {
    if (is('GET', 1)) return { data: { primary_host: `localhost:${PORT}`, domains: db.domains.map((d) => ({ ...d, link_count: db.urls.filter((u) => u.domain_id === d.id).length })) } };
    if (id === 'activity') return { data: { hosts: [] } };
    if (is('POST', 1)) {
      const host = body.host.replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
      if (db.domains.some((d) => d.host === host)) throw new Fail(409, 'This domain already exists', { host: 'Already added' });
      const d = { id: randomUUID(), host, verified_at: null, created_at: ago(0) };
      db.domains.push(d); save(); return { data: d };
    }
    const d = find(db.domains, id);
    if (sub === 'verify') return { data: { verified: false, reason: NOT_IN_PREVIEW, domain: d } };
    if (method === 'DELETE') {
      if (db.urls.some((u) => u.domain_id === id)) throw new Fail(409, 'Links still use this domain');
      db.domains = db.domains.filter((x) => x !== d); save(); return { success: true };
    }
  }

  if (a === 'urls') {
    if (is('GET', 1)) {
      const s = (q.get('search') || '').toLowerCase(), key = q.get('sort') || 'created_at', dir = q.get('order') === 'asc' ? 1 : -1;
      const page = Number(q.get('page')) || 1, limit = Number(q.get('limit')) || 10;
      const all = db.urls.filter((u) => u.short_code.toLowerCase().includes(s) || u.original_url.toLowerCase().includes(s))
        .sort((x, y) => (x[key] > y[key] ? 1 : x[key] < y[key] ? -1 : 0) * dir);
      return { data: all.slice((page - 1) * limit, page * limit).map(withHost), pagination: { page, limit, total: all.length } };
    }
    if (is('POST', 1)) {
      checkAlias(body.custom_alias);
      const u = { ...body, id: randomUUID(), short_code: body.custom_alias || newCode(), is_active: true, click_count: 0, created_at: ago(0) };
      db.urls.push(u); save(); return { data: withHost(u) };
    }
    const u = find(db.urls, id);
    if (sub === 'arbitrage') {
      if (method === 'POST') { db.arbitrage[id] = { ...db.arbitrage[id], ...body, id: db.arbitrage[id]?.id ?? randomUUID() }; save(); }
      if (method === 'DELETE') { delete db.arbitrage[id]; save(); }
      return db.arbitrage[id] ?? { id: '', enabled: false };
    }
    if (sub === 'handshake') return { total: 0, valid: 0, outcomes: [], breaker_open: 0, server_mode: 'enforce' };
    if (sub === 'toggle') { u.is_active = !!body.is_active; save(); return { data: withHost(u) }; }
    if (method === 'GET') return { data: { url: withHost(u) } };
    if (method === 'PUT') {
      checkAlias(body.custom_alias, id);
      Object.assign(u, body, body.custom_alias ? { short_code: body.custom_alias } : {}); save(); return { data: withHost(u) };
    }
    if (method === 'DELETE') { db.urls = db.urls.filter((x) => x !== u); delete db.arbitrage[id]; save(); return { success: true }; }
  }

  if (a === 'destinations' && sub) {
    const d = find(db.destinations, id);
    if (sub === 'content-settings') {
      if (method === 'PUT') { db.settings[id] = body; save(); }
      return { settings: db.settings[id] ?? null, jobs_today: 0, queued_topics: (db.topics[id] ?? []).length };
    }
    if (sub === 'topics' && subId !== 'research') {
      const list = (db.topics[id] ??= []);
      if (method === 'POST') { const t = { id: randomUUID(), status: 'queued', created_at: ago(0), keywords: [], ...body }; list.push(t); save(); return t; }
      if (method === 'PUT') { const t = find(list, subId); Object.assign(t, body); save(); return t; }
      return list;
    }
    if (sub === 'search-console' && method === 'GET') return { link: null, totals: { web: zero, discover: zero, pages: 0 }, top_queries: [], days: 28 };
    if (sub === 'sync') { d.last_sync_at = ago(0); save(); return { success: true }; }
    throw new Fail(501, NOT_IN_PREVIEW);
  }

  if (['destinations', 'assets', 'templates', 'ad-configs'].includes(a)) {
    if (is('GET', 1)) return db[a];
    const only = (x) => { if (a === 'templates' && x.is_default) db[a].forEach((t) => { if (t !== x) t.is_default = false; }); };
    if (is('POST', 1)) { const x = { ...body, id: randomUUID(), created_at: ago(0) }; db[a].push(x); only(x); save(); return x; }
    const x = find(db[a], id);
    if (method === 'PUT') { Object.assign(x, body); only(x); save(); return x; }
    if (method === 'DELETE') { db[a] = db[a].filter((y) => y !== x); save(); return { success: true }; }
  }
  throw new Fail(404, `No preview handler for ${method} ${parts.join('/')}`);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const json = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };
  try {
    if (url.pathname.startsWith('/api/v1/')) {
      let raw = ''; for await (const c of req) raw += c;
      const parts = url.pathname.slice(8).split('/').filter(Boolean).map(decodeURIComponent), body = raw ? JSON.parse(raw) : {};
      if (parts[0] === 'auth') return json(200, auth(req.method, parts[1], body, req, res));
      if (!currentUser(req)) throw new Fail(401, 'Not signed in');
      return json(200, api(req.method, parts, url.searchParams, body));
    }
    if (url.pathname === '/') { res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(fs.readFileSync(path.join(ROOT, 'home', 'index.html'))); }
    if (url.pathname !== '/dashboard' && !url.pathname.startsWith('/dashboard/')) return json(404, { error: 'Not found' });
    let file = path.join(APP, decodeURIComponent(url.pathname.slice('/dashboard'.length)));
    const inside = file === APP || file.startsWith(APP + path.sep);
    if (!inside) return json(404, { error: 'Not found' });
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      if (path.extname(file)) return json(404, { error: 'Not found' });
      file = path.join(APP, 'index.html'); // client-side route
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(fs.readFileSync(file));
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e);
    json(e.status || 500, { error: e.message, ...(e.fields ? { fields: e.fields } : {}) });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Preview: http://localhost:${PORT}/`));
