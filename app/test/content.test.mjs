import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helper.mjs';
import { decrypt, encrypt } from '../src/google.js';
import { dueByNow } from '../src/content.js';
import { readSitemap } from '../src/destinations.js';

let t, api, realFetch, claude = [], gscRows, tokenReply;
const article = { title: 'How to clean a keyboard', meta_description: 'm', key_insight: 'k', category: 'Tech', image_prompt: 'a keyboard', sections: [{ heading: 'Steps <b>', paragraphs: ['Do <script>x</script>'], steps: ['One'], bullets: [], table: [['A', 'B'], ['1', '2']] }] };
const requests = [];
// Stands in for Anthropic and Google, so nothing leaves the machine.
async function fakeFetch(input, init) {
  const url = String(input.url ?? input), body = init?.body && String(init.body);
  requests.push([url, body]);
  if (url.startsWith('https://api.anthropic.com/')) {
    const msg = { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } };
    const events = [{ type: 'message_start', message: msg }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: JSON.stringify(claude.shift()) } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } }, { type: 'message_stop' }];
    return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'Content-Type': 'text/event-stream' } });
  }
  if (url === 'https://oauth2.googleapis.com/token') return tokenReply();
  if (url.endsWith('/userinfo')) return Response.json({ email: 'a@g.test' });
  if (url.endsWith('/webmasters/v3/sites')) return Response.json({ siteEntry: [{ siteUrl: 'sc-domain:a.test', permissionLevel: 'siteOwner' }] });
  if (url.includes('/searchAnalytics/query')) return Response.json({ rows: gscRows(JSON.parse(body)) });
  if (url.includes('/blogger/v3/blogs/')) return Response.json({ url: 'https://blog.test/post' });
  throw new Error(`Unexpected request to ${url}`);
}
const key = Buffer.alloc(32, 7).toString('base64');
before(async () => {
  t = await start({ ANTHROPIC_API_KEY: 'test', GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 's', TOKEN_ENCRYPTION_KEY: key });
  api = await t.signUp('anna');
  tokenReply = () => Response.json({ access_token: 'at', refresh_token: 'secret-refresh', scope: 'https://www.googleapis.com/auth/webmasters.readonly' });
  realFetch = globalThis.fetch; globalThis.fetch = fakeFetch;
});
after(async () => { globalThis.fetch = realFetch; await t.stop(); });
const settings = { enabled: true, niche: 'keyboards', image_enabled: true, daily_quota: 2, timezone: 'Asia/Kolkata' };
const job = async (id) => (await api('GET', `content-jobs/${id}`)).body;
const only = async () => (await api('GET', 'content-jobs?summary=1')).body[0].id;

test('research, write, review, retry the cover, approve', async () => {
  const d = (await api('POST', 'destinations', { name: 'wp', source_type: 'manual', urls: ['https://a.test/1'] })).body;
  assert.equal((await api('POST', `destinations/${d.id}/generate`, { count: 1 })).status, 400); // no niche yet
  await api('PUT', `destinations/${d.id}/content-settings`, settings);
  claude = [{ topics: [{ topic: 'Clean a keyboard', keywords: ['clean a keyboard'] }, { topic: 'keyboard, a CLEAN', keywords: [] }], categories: ['Tech'] }];
  await api('POST', `destinations/${d.id}/topics/research`, { count: 5 }); await t.drain();
  assert.equal((await api('GET', `destinations/${d.id}/topics`)).body.length, 1); // same words = duplicate
  assert.deepEqual((await api('GET', `destinations/${d.id}/content-settings`)).body.settings.categories, ['Tech']);
  assert.deepEqual((await api('POST', `destinations/${d.id}/generate`, { count: 1 })).body, { enqueued: 1, remaining: 1 });
  claude = [article, { score: 90, problems: [] }];
  t.sent.push(t.sent[0]); // delivered twice: written once
  await t.drain();
  const id = await only(); let j = await job(id);
  assert.deepEqual([j.status, j.image_status, j.review_score], ['awaiting_approval', 'failed', 90]);
  assert.match(j.generated_html, /<h2>Steps &lt;b&gt;<\/h2><p>Do &lt;script&gt;/); assert.match(j.generated_html, /<th>A<\/th>/);
  t.env.AI = { run: async () => new Response(new Uint8Array([1, 2, 3])).body };
  await api('POST', `content-jobs/${id}/retry-image`); await t.drain();
  const img = await t.fetch(`/api/public/content-image/${id}.png`);
  assert.deepEqual([img.status, (await img.arrayBuffer()).byteLength], [200, 3]);
  assert.equal((await api('POST', `content-jobs/${id}/approve`)).body.status, 'ready');
  assert.deepEqual((await api('GET', 'content-jobs/counts')).body, { ready: 1 });
  assert.equal((await api('GET', 'content-quality')).body.cohorts[0].pct_steps_or_table, 100);
  assert.equal((await api('DELETE', `content-jobs/${id}`)).status, 200);
});

test('Google: connect, publish to Blogger, Search Console numbers, revoked access', async () => {
  const { body, headers } = await api('GET', 'google/oauth/url');
  const state = new URL(body.url).searchParams.get('state');
  assert.match(headers.get('Set-Cookie'), new RegExp(`gstate=${state}`));
  const login = await t.fetch('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ username: 'anna', password: 'password1' }) });
  const sid = login.headers.get('Set-Cookie').split(';')[0];
  const back = async (cookie) => (await t.fetch(`/api/v1/google/oauth/callback?code=c&state=${state}`, { headers: { Cookie: cookie } })).headers.get('Location');
  assert.match(await back(sid), /google_error=state/);
  assert.match(await back(`${sid}; gstate=${state}`), /google_connected=1/);
  const stored = await t.env.DB.prepare('SELECT refresh_token FROM google_accounts').first();
  assert.ok(!stored.refresh_token.includes('secret-refresh'));
  const [acc] = (await api('GET', 'google/accounts')).body;
  assert.equal(acc.search_console, true); assert.equal(acc.refresh_token, undefined);

  const d = (await api('POST', 'destinations', { name: 'blog', platform: 'blogger', google_account_id: acc.id, blogger_blog_id: '9', source_type: 'manual', urls: ['https://blog.test/old'] })).body;
  await api('PUT', `destinations/${d.id}/content-settings`, { ...settings, image_enabled: false, auto_publish_mode: 'auto' });
  await api('POST', `destinations/${d.id}/topics`, { topic: 'First topic' }); await api('POST', `destinations/${d.id}/topics`, { topic: 'Second topic' });
  claude = [article, { score: 40, problems: ['invented'] }, article, { score: 95, problems: [] }];
  assert.equal((await api('POST', `destinations/${d.id}/generate`, { count: 2 })).body.remaining, 0);
  assert.equal((await api('POST', `destinations/${d.id}/generate`, { count: 1 })).status, 409); // quota
  await t.drain();
  assert.deepEqual((await api('GET', 'content-jobs/counts')).body, { awaiting_approval: 1, published: 1 }); // the weak one waits
  assert.ok((await api('GET', 'destinations')).body.find((x) => x.id === d.id).urls.includes('https://blog.test/post'));

  gscRows = ({ dimensions: [dim] }) => [{ keys: dim ? [dim === 'page' ? 'https://blog.test/post' : 'clean keyboard'] : undefined, clicks: 5, impressions: 100, ctr: 0.05, position: 7.5 }];
  assert.equal((await api('PUT', `destinations/${d.id}/search-console`, { google_account_id: acc.id, property: 'sc-domain:other.test' })).body.code, 'no_access');
  assert.equal((await api('PUT', `destinations/${d.id}/search-console`, { google_account_id: acc.id, property: 'sc-domain:a.test' })).status, 200);
  await t.drain();
  const sc = (await api('GET', `destinations/${d.id}/search-console`)).body;
  assert.deepEqual([sc.link.last_error, sc.totals.web.clicks, sc.totals.pages, sc.top_queries[0].query], [null, 5, 1, 'clean keyboard']);
  assert.equal((await api('GET', 'content-jobs?status=published&sort=clicks')).body[0].search.position, 7.5);
  tokenReply = () => Response.json({ error: 'invalid_grant' }, { status: 400 });
  assert.equal((await api('GET', `google/accounts/${acc.id}/blogs`)).body.code, 'revoked');
  assert.equal((await api('GET', 'google/accounts')).body[0].status, 'revoked');
});

test('schedule spreads the quota and frees stuck jobs', async () => {
  const s = { daily_quota: 4, active_hour_start: 8, active_hour_end: 16 };
  assert.deepEqual([7.9, 8, 10, 15.9, 16].map((h) => dueByNow(s, h)), [0, 1, 2, 4, 0]);
  const d = (await api('POST', 'destinations', { name: 'auto', source_type: 'manual', urls: ['https://b.test/1'] })).body;
  await api('PUT', `destinations/${d.id}/content-settings`, { ...settings, schedule_enabled: true, active_hour_start: 0, active_hour_end: 24 });
  await api('POST', `destinations/${d.id}/topics`, { topic: 'Scheduled topic' });
  await t.env.DB.prepare("UPDATE content_jobs SET status = 'generating', updated_at = 0 WHERE status = 'awaiting_approval'").run();
  await t.cron();
  assert.deepEqual(t.sent.map(([, m]) => m.type).sort(), ['article', 'research']);
  assert.equal((await api('GET', 'content-jobs/counts')).body.failed, 1);
  t.sent.length = 0;
});

test('sitemap index, token encryption', async () => {
  const files = { 'https://s.test/i.xml': '<sitemapindex><loc>https://s.test/1.xml</loc><loc>https://s.test/i.xml</loc></sitemapindex>', 'https://s.test/1.xml': '<urlset><loc> https://s.test/a?x=1&amp;y=2 </loc><loc><![CDATA[https://s.test/b]]></loc></urlset>' };
  assert.deepEqual(await readSitemap('https://s.test/i.xml', async (u) => new Response(files[u])), ['https://s.test/a?x=1&y=2', 'https://s.test/b']);
  assert.equal(await decrypt(t.env, await encrypt(t.env, 'hello')), 'hello');
});
