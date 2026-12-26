import { Fail, b64, cookie, now, token, unb64, uuid } from './lib.js';
import { currentUser } from './auth.js';

const GSC = 'https://www.googleapis.com/auth/webmasters.readonly', BLOGGER = 'https://www.googleapis.com/auth/blogger';
const configured = (env) => env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.TOKEN_ENCRYPTION_KEY;
const callbackUrl = (url) => `${url.origin}/api/v1/google/oauth/callback`;

const aes = (env) => crypto.subtle.importKey('raw', unb64(env.TOKEN_ENCRYPTION_KEY), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function encrypt(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(env), new TextEncoder().encode(text)))}`;
}
export async function decrypt(env, stored) {
  const [iv, data] = stored.split('.').map(unb64);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await aes(env), data));
}

export async function google(env, user, method, [, a, b, c, d], _q, _body, url, headers) {
  if (method !== 'GET') throw new Fail(404, 'Not found');
  if (a === 'oauth' && b === 'url') {
    if (!configured(env)) throw new Fail(503, 'Google is not set up on this server: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and TOKEN_ENCRYPTION_KEY are needed.');
    const state = token();
    headers.append('Set-Cookie', `gstate=${state}; Path=/api/v1/google; HttpOnly; SameSite=Lax; Max-Age=600${url.protocol === 'https:' ? '; Secure' : ''}`);
    return { url: `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: callbackUrl(url), response_type: 'code', access_type: 'offline', prompt: 'consent', scope: `openid email ${BLOGGER} ${GSC}`, state })}` };
  }
  if (a !== 'accounts') throw new Fail(404, 'Not found');
  if (!b) {
    const { results } = await env.DB.prepare('SELECT id, email, status, search_console, created_at FROM google_accounts WHERE user_id = ? ORDER BY email').bind(user.id).all();
    return results.map((r) => ({ ...r, search_console: !!r.search_console }));
  }
  if (c === 'blogs') return ((await call(env, user.id, b, 'https://www.googleapis.com/blogger/v3/users/self/blogs')).items ?? []).map((x) => ({ id: x.id, name: x.name, url: x.url }));
  if (c === 'search-console' && d === 'sites') {
    const { siteEntry = [] } = await call(env, user.id, b, 'https://www.googleapis.com/webmasters/v3/sites', { gsc: true });
    return siteEntry.filter((x) => x.permissionLevel !== 'siteUnverifiedUser').map((x) => ({ url: x.siteUrl, permission: x.permissionLevel }));
  }
  throw new Fail(404, 'Not found');
}

/** Google sends the browser back here. Always ends in a redirect to the dashboard. */
export async function oauthCallback(req, env, url) {
  const back = (query) => new Response(null, { status: 302, headers: { Location: `/dashboard/settings?${query}`, 'Set-Cookie': 'gstate=; Path=/api/v1/google; Max-Age=0' } });
  const fail = (reason, e) => { if (e) console.error('Google sign-in:', reason, e); return back(`google_error=${reason}`); };
  const user = await currentUser(req, env), state = cookie(req, 'gstate');
  if (!user || !state || state !== url.searchParams.get('state')) return fail('state');
  if (url.searchParams.get('error')) return fail(url.searchParams.get('error') === 'access_denied' ? 'denied' : 'invalid');
  if (!configured(env)) return fail('invalid');

  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code: url.searchParams.get('code') ?? '', client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: callbackUrl(url), grant_type: 'authorization_code' }) });
  const t = await r.json().catch(() => ({}));
  if (!r.ok || !t.refresh_token) return fail('exchange', t.error);
  const info = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${t.access_token}` } });
  const { email } = await info.json().catch(() => ({}));
  if (!info.ok || !email) return fail('userinfo');
  let secret;
  try { secret = await encrypt(env, t.refresh_token); } catch (e) { return fail('crypto', e); }
  try {
    await env.DB.prepare(`INSERT INTO google_accounts (id, user_id, email, refresh_token, search_console, created_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT (user_id, email) DO UPDATE SET refresh_token = excluded.refresh_token, search_console = excluded.search_console, status = 'active'`)
      .bind(uuid(), user.id, email, secret, +(t.scope ?? '').split(' ').includes(GSC), now()).run();
  } catch (e) { return fail('store', e); }
  return back('google_connected=1');
}

/** Call a Google API as a connected account. Failures carry the codes the dashboard knows. */
export async function call(env, userId, accountId, address, { gsc, method = 'GET', body } = {}) {
  const acc = await env.DB.prepare('SELECT * FROM google_accounts WHERE id = ? AND user_id = ?').bind(accountId, userId).first();
  if (!acc) throw new Fail(404, 'Google account not found');
  const revoked = () => new Fail(409, 'Google access was revoked. Reconnect Google in Settings.', { code: 'revoked' });
  if (acc.status !== 'active') throw revoked();
  if (gsc && !acc.search_console) throw new Fail(409, 'This account has not allowed Search Console. Reconnect Google in Settings.', { code: 'scope_missing' });
  if (!configured(env)) throw new Fail(503, 'Google is not set up on this server.');

  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: await decrypt(env, acc.refresh_token), grant_type: 'refresh_token' }) });
  const t = await r.json().catch(() => ({}));
  if (t.error === 'invalid_grant') {
    await env.DB.prepare("UPDATE google_accounts SET status = 'revoked' WHERE id = ?").bind(accountId).run();
    throw revoked();
  }
  if (!r.ok) throw new Fail(502, 'Google did not issue an access token. Try again.');
  const res = await fetch(address, { method, headers: { Authorization: `Bearer ${t.access_token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 403) throw new Fail(409, gsc ? 'This account cannot read that property.' : 'Google refused this request.', { code: 'no_access' });
  if (!res.ok) throw new Fail(502, `Google answered ${res.status}: ${data.error?.message ?? 'unknown error'}`);
  return data;
}

const ZERO = { clicks: 0, impressions: 0, ctr: 0, position: 0 };
export async function searchConsole(env, user, method, dest, sub, body) {
  if (!sub && method === 'GET') {
    const [link, stats, pages] = await env.DB.batch([
      env.DB.prepare('SELECT google_account_id, property, last_sync_at, last_error FROM search_console_links WHERE destination_id = ?').bind(dest.id),
      env.DB.prepare("SELECT type, kind, key AS query, clicks, impressions, ctr, position FROM search_console_stats WHERE destination_id = ? AND kind IN ('total','query') ORDER BY clicks DESC, impressions DESC").bind(dest.id),
      env.DB.prepare("SELECT COUNT(*) AS n FROM search_console_stats WHERE destination_id = ? AND kind = 'page' AND type = 'web'").bind(dest.id),
    ]);
    const total = (type) => stats.results.find((r) => r.kind === 'total' && r.type === type) ?? ZERO;
    return { link: link.results[0] ?? null, totals: { web: total('web'), discover: total('discover'), pages: pages.results[0].n }, top_queries: stats.results.filter((r) => r.kind === 'query').slice(0, 10), days: 28 };
  }
  if (!sub && method === 'PUT') {
    const sites = await google(env, user, 'GET', ['google', 'accounts', String(body.google_account_id ?? ''), 'search-console', 'sites']);
    if (!sites.some((x) => x.url === body.property)) throw new Fail(409, 'This account cannot read that property.', { code: 'no_access' });
    await env.DB.batch([
      env.DB.prepare('DELETE FROM search_console_stats WHERE destination_id = ? AND NOT EXISTS (SELECT 1 FROM search_console_links WHERE destination_id = ?1 AND property = ?2)').bind(dest.id, body.property),
      env.DB.prepare('INSERT INTO search_console_links (destination_id, google_account_id, property) VALUES (?,?,?) ON CONFLICT (destination_id) DO UPDATE SET google_account_id = excluded.google_account_id, property = excluded.property, last_error = NULL').bind(dest.id, body.google_account_id, body.property),
    ]);
    await env.JOBS.send({ type: 'search-console', id: dest.id });
    return { success: true };
  }
  if (!sub && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM search_console_links WHERE destination_id = ?').bind(dest.id).run();
    return { success: true };
  }
  if (sub === 'sync' && method === 'POST') {
    if (!(await env.DB.prepare('SELECT 1 FROM search_console_links WHERE destination_id = ?').bind(dest.id).first())) throw new Fail(409, 'Link a property first.');
    await env.JOBS.send({ type: 'search-console', id: dest.id });
    return { success: true };
  }
  throw new Fail(404, 'Not found');
}

export async function syncSearchConsole(env, destinationId) {
  const link = await env.DB.prepare('SELECT s.*, d.user_id FROM search_console_links s JOIN destinations d ON d.id = s.destination_id WHERE s.destination_id = ?').bind(destinationId).first();
  if (!link) return;
  try {
    const day = (ago) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);
    const ask = async (type, dimensions, rowLimit) => (await call(env, link.user_id, link.google_account_id,
      `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(link.property)}/searchAnalytics/query`,
      { gsc: true, method: 'POST', body: { startDate: day(28), endDate: day(1), type, dimensions, rowLimit } })).rows ?? [];
    const sets = [['web', 'total', await ask('web', [], 1)], ['discover', 'total', await ask('discover', [], 1)], ['web', 'page', await ask('web', ['page'], 1000)], ['web', 'query', await ask('web', ['query'], 100)]];
    const rows = sets.flatMap(([type, kind, list]) => list.map((r) => [type, kind, r.keys?.[0] ?? '', r.clicks, r.impressions, r.ctr, r.position ?? 0]));
    await env.DB.batch([ // one transaction: readers never see a half-replaced set
      env.DB.prepare('DELETE FROM search_console_stats WHERE destination_id = ?').bind(destinationId),
      env.DB.prepare(`INSERT OR REPLACE INTO search_console_stats (destination_id, type, kind, key, clicks, impressions, ctr, position)
        SELECT ?, ${[0, 1, 2, 3, 4, 5, 6].map((i) => `value ->> ${i}`)} FROM json_each(?)`).bind(destinationId, JSON.stringify(rows)),
      env.DB.prepare('UPDATE search_console_links SET last_sync_at = ?, last_error = NULL WHERE destination_id = ?').bind(now(), destinationId),
    ]);
  } catch (e) {
    console.error('Search Console sync failed', destinationId, e);
    await env.DB.prepare('UPDATE search_console_links SET last_error = ?, last_sync_at = ? WHERE destination_id = ?').bind(e instanceof Fail ? e.message : 'The sync failed. It will be tried again tomorrow.', now(), destinationId).run();
  }
}
