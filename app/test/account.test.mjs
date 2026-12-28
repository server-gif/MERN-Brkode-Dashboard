import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { REVIEWER, start } from './helper.mjs';
import { domainActivity } from '../src/analytics.js';
let t, a, b;
before(async () => { t = await start(); a = await t.signUp('anna'); b = await t.signUp('bela'); });
after(() => t.stop());
const post = (path, body, headers = {}) => t.fetch(`/api/v1/${path}`, { method: 'POST', body: JSON.stringify(body), headers });

test('sign-in, invites, password change', async () => {
  assert.equal((await t.fetch('/api/v1/urls')).status, 401);
  assert.equal((await post('auth/register', { username: 'carl', password: 'password1', registration_code: 'code-anna' })).status, 400); // used
  assert.equal((await post('auth/login', { username: 'anna', password: 'nope' })).status, 400);
  assert.equal((await post('auth/login', { username: 'ghost', password: 'nope' })).status, 400);
  const res = await post('auth/login', { username: 'ANNA', password: 'password1' });
  assert.match(res.headers.get('Set-Cookie'), /HttpOnly; SameSite=Lax.*Secure/);
  const Cookie = res.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await post('auth/change-password', { old_password: 'x', new_password: 'password2' }, { Cookie })).status, 400);
  assert.equal((await post('auth/change-password', { old_password: 'password1', new_password: 'password2' }, { Cookie })).status, 200);
  assert.equal((await a('GET', 'urls')).status, 401); // other session ended
  const row = await t.env.DB.prepare("SELECT password FROM users WHERE username='anna'").first();
  assert.ok(!row.password.includes('password2'));
  assert.equal((await post('urls', {}, { Cookie, Origin: 'https://evil.test' })).status, 403);
  assert.equal((await post('auth/logout', {}, { Cookie })).status, 200);
  assert.equal((await t.fetch('/api/v1/auth/me', { headers: { Cookie } })).status, 403);
  a = await t.signUp('anna2');
});
test('five wrong invite codes block registration for an hour', async () => {
  const from = (ip, code, username) => post('auth/register', { username, password: 'password1', registration_code: code }, { 'CF-Connecting-IP': ip });
  const add = (code) => t.env.DB.prepare("INSERT INTO invite_codes (code_hash, created_at) VALUES (?, 'x')").bind(createHash('sha256').update(code).digest('hex')).run();
  await add('good-1'); await add('good-2'); await add('good-3');
  for (let i = 0; i < 4; i++) assert.equal((await from('9.9.9.9', 'wrong', 'dora')).status, 400);
  const fifth = await from('9.9.9.9', 'wrong', 'dora'), { error, ...rest } = await fifth.json();
  assert.equal(fifth.status, 403);
  assert.deepEqual(rest, {});
  const until = /^registration not allowed: registration blocked until (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)$/.exec(error)?.[1];
  assert.ok(Math.abs(Date.parse(until) - Date.now() - 36e5) < 1e4, error);
  const valid = await from('9.9.9.9', 'good-1', 'dora'); // a valid code does not lift the block, or extend it
  assert.deepEqual([valid.status, (await valid.json()).error], [403, error]);
  assert.equal((await from('8.8.4.4', 'good-1', 'dora')).status, 200); // other addresses are not affected
  assert.equal((await post('auth/login', { username: 'dora', password: 'password1' }, { 'CF-Connecting-IP': '9.9.9.9' })).status, 200);
  await t.env.DB.prepare("UPDATE register_attempts SET since = since - 3601000, blocked_until = blocked_until - 3601000 WHERE ip = '9.9.9.9'").run();
  assert.equal((await from('9.9.9.9', 'wrong', 'emil')).status, 400); // an hour later the count starts again
  assert.equal((await from('9.9.9.9', 'good-2', 'emil')).status, 200);
  assert.equal(await t.env.DB.prepare("SELECT 1 FROM register_attempts WHERE ip = '9.9.9.9'").first(), null); // success clears it
});
test('one account cannot reach another account\'s data', async () => {
  const made = { urls: { original_url: 'https://a.test' }, destinations: { name: 'd', source_type: 'manual', urls: ['https://a.test/1'] }, templates: { name: 't', html_content: 'x' }, assets: { name: 'a' }, 'ad-configs': { name: 'c', ad_type: 'cse', cx_code: 'x', ca_pub_id: 'ca-pub-123456' }, domains: { host: 'go.a.test' } };
  const ids = {};
  for (const [kind, body] of Object.entries(made)) {
    const r = await a('POST', kind, body); assert.equal(r.status, 200, kind + JSON.stringify(r.body));
    ids[kind] = (r.body.data ?? r.body).id;
    for (const m of ['PUT', 'DELETE']) assert.equal((await b(m, `${kind}/${ids[kind]}`, body)).status, 404, `${m} ${kind}`);
  }
  const mine = (await b('POST', 'urls', made.urls)).body.data;
  assert.equal((await b('POST', `urls/${mine.id}/arbitrage`, { enabled: true, destination_pool_id: ids.destinations })).status, 400);
  assert.equal((await b('POST', 'urls', { ...made.urls, domain_id: ids.domains })).status, 400);
  assert.equal((await b('GET', `destinations/${ids.destinations}/topics`)).status, 404);
  assert.equal((await b('GET', 'destinations')).body.length, 0);
});
test('clicks are counted once and split by kind', async () => {
  const l = (await a('POST', 'urls', { original_url: 'https://a.test', custom_alias: 'stat', rules: { proxy_detection: { enabled: true, action: 'block' } } })).body.data;
  await t.fetch('/stat?utm_id=c1'); await t.fetch('/stat', { ua: REVIEWER, cf: { country: 'US', asn: 32934 } }); await t.fetch('/stat', { cf: { country: 'US', asn: 16509 } });
  await t.fetch('/stat', { method: 'HEAD' });
  assert.equal(t.sent.length, 3);
  t.sent.push(t.sent[0]); // delivered twice
  await t.drain();
  const { data: d } = (await a('GET', 'analytics/stat?days=7')).body;
  assert.deepEqual([d.stats.total_clicks, d.stats.unique_visitors, d.stats.bot_clicks, d.stats.proxy_clicks], [3, 2, 1, 1]);
  assert.deepEqual(d.campaigns, [{ campaign_id: 'c1', clicks: 1, blocked_clicks: 0 }]);
  assert.equal(d.gate_funnel.find((g) => g.reason === 'proxy_detected').clicks, 1);
  assert.equal(d.recent_clicks.length, 3);
  assert.equal((await a('GET', `urls/${l.id}`)).body.data.url.click_count, 3);
  for (const [range, days, clicks] of [['today', 1, 3], ['yesterday', 1, 0], ['7d', 7, 3], ['30d', 30, 3]]) {
    const s = (await a('GET', `dashboard/stats?range=${range}`)).body.data;
    assert.deepEqual([s.clicks_7_days.length, s.total_clicks, s.clicks_7_days.at(-1).clicks], [days, clicks, clicks], range);
  }
  assert.equal((await b('GET', 'analytics/stat')).status, 404);
  const h = (await a('GET', 'domains/activity')).body.data.hosts[0];
  assert.deepEqual([h.host, h.clicks_24h, h.hourly.length, h.hourly.at(-1) + h.hourly.at(-2), h.status], ['app.test', 3, 24, 3, 'active']);
});
test('a domain whose traffic stops is reported', async () => {
  const user = await t.env.DB.prepare("SELECT id FROM users WHERE username='bela'").first();
  const link = await t.env.DB.prepare('SELECT id FROM links WHERE user_id = ?').bind(user.id).first();
  const at = Date.UTC(2026, 5, 2, 12, 10);
  const put = t.env.DB.prepare("INSERT INTO clicks (id, link_id, user_id, ts, host, reason) VALUES (?,?,?,?,'x.test','allowed')");
  await t.env.DB.batch(Array.from({ length: 20 }, (_, i) => put.bind(`old${i}`, link.id, user.id, at - 864e5 - 18e5 + i)));
  const [h] = (await domainActivity(t.env, user, at)).data.hosts;
  assert.deepEqual([h.status, h.baseline_clicks, h.recent_clicks, h.clicks_prev_24h, h.clicks_24h], ['dropped', 20, 0, 20, 0]);
});
test('only the primary hostname has the dashboard and API', async () => {
  t.env.PRIMARY_HOST = 'app.test';
  for (const p of ['/', '/dashboard', '/api/v1/auth/me']) assert.equal((await t.fetch(`https://go.a.test${p}`)).status, 404, p);
  assert.equal((await t.fetch('https://go.a.test/stat')).status, 302);
  assert.equal((await t.fetch('https://go.a.test/health')).status, 200);
  t.env.PRIMARY_HOST = '';
});
