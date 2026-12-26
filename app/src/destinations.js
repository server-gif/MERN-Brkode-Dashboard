import { z } from 'zod';
import { Fail, isUrl, now, parse, uuid } from './lib.js';
import { searchConsole } from './google.js';
import { destinationContent } from './content.js';

const MAX_URLS = 2000;
const opt = z.string().trim().max(500).nullish();
const Destination = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200), platform: z.enum(['wordpress', 'blogger']).default('wordpress'),
  google_account_id: opt, blogger_blog_id: opt, source_type: z.enum(['sitemap', 'manual']), source_url: opt, base_domain: opt,
  urls: z.array(z.string().trim().refine(isUrl, 'Not a full URL')).max(MAX_URLS, `At most ${MAX_URLS} URLs`).nullish(),
})
  .refine((d) => d.source_type !== 'sitemap' || (d.source_url && isUrl(d.source_url)), { path: ['source_url'], message: 'Enter the full sitemap URL' })
  .refine((d) => d.source_type !== 'manual' || d.urls?.length, { path: ['urlsRaw'], message: 'Add at least one URL' })
  .refine((d) => d.platform !== 'blogger' || d.google_account_id, { path: ['google_account_id'], message: 'Pick the Google account that owns the blog' })
  .refine((d) => d.platform !== 'blogger' || d.blogger_blog_id, { path: ['blogger_blog_id'], message: 'Pick a blog' });

export async function destinations(env, user, method, [, id, sub, sub2, sub3], _q, body) {
  if (!id && method === 'GET') return list(env, user);
  if (!id && method === 'POST') return save(env, user, null, body);
  const dest = id && await env.DB.prepare('SELECT * FROM destinations WHERE id = ? AND user_id = ?').bind(id, user.id).first();
  if (!dest) throw new Fail(404, 'Destination not found');
  if (!sub && method === 'PUT') return save(env, user, dest, body);
  if (!sub && method === 'DELETE') { await env.DB.prepare('DELETE FROM destinations WHERE id = ?').bind(id).run(); return { success: true }; }
  if (sub === 'sync' && method === 'POST') {
    if (dest.source_type !== 'sitemap') throw new Fail(400, 'This destination has a manual URL list.');
    await env.JOBS.send({ type: 'sitemap', id });
    return { success: true };
  }
  if (sub === 'search-console') return searchConsole(env, user, method, dest, sub2, body);
  return destinationContent(env, user, method, dest, [sub, sub2, sub3], body);
}

async function list(env, user, id = null) {
  const [rows, urls] = await env.DB.batch([
    env.DB.prepare('SELECT d.*, COALESCE(c.enabled,0) AS content_enabled, COALESCE(c.schedule_enabled,0) AS schedule_enabled FROM destinations d LEFT JOIN content_settings c ON c.destination_id = d.id WHERE d.user_id = ?1 AND (?2 IS NULL OR d.id = ?2) ORDER BY d.name').bind(user.id, id),
    env.DB.prepare('SELECT u.destination_id, u.url FROM destination_urls u JOIN destinations d ON d.id = u.destination_id WHERE d.user_id = ?1 AND (?2 IS NULL OR d.id = ?2) ORDER BY u.rowid').bind(user.id, id),
  ]);
  const by = Map.groupBy(urls.results, (u) => u.destination_id);
  return rows.results.map(({ user_id, ...d }) => ({ ...d, content_enabled: !!d.content_enabled, schedule_enabled: !!d.schedule_enabled, urls: (by.get(d.id) ?? []).map((u) => u.url) }));
}

async function save(env, user, old, body) {
  const v = parse(Destination, body), id = old?.id ?? uuid(), blogger = v.platform === 'blogger';
  if (blogger && !(await env.DB.prepare('SELECT 1 FROM google_accounts WHERE id = ? AND user_id = ?').bind(v.google_account_id, user.id).first())) throw new Fail(400, 'This Google account is not connected', { fields: { google_account_id: 'Not connected' } });
  await env.DB.prepare(`INSERT INTO destinations (id, user_id, name, platform, source_type, source_url, base_domain, google_account_id, blogger_blog_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT (id) DO UPDATE SET name=excluded.name, platform=excluded.platform, source_type=excluded.source_type, source_url=excluded.source_url, base_domain=excluded.base_domain, google_account_id=excluded.google_account_id, blogger_blog_id=excluded.blogger_blog_id`)
    .bind(id, user.id, v.name, v.platform, v.source_type, v.source_url || null, v.base_domain || null, blogger ? v.google_account_id : null, blogger ? v.blogger_blog_id : null, now()).run();
  if (v.source_type === 'manual') await replaceUrls(env, id, v.urls, true);
  else if (old?.source_type !== 'sitemap' || old.source_url !== v.source_url) await env.JOBS.send({ type: 'sitemap', id });
  return (await list(env, user, id))[0];
}

/** Published articles stay in the pool, unless the owner edits a manual list and leaves them out. */
async function replaceUrls(env, id, urls, all = false) {
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM destination_urls WHERE destination_id = ? ${all ? '' : "AND source = 'list'"}`).bind(id),
    env.DB.prepare('INSERT OR IGNORE INTO destination_urls (destination_id, url) SELECT ?, value FROM json_each(?)').bind(id, JSON.stringify(urls)),
  ]);
}

export async function syncSitemap(env, id) {
  const dest = await env.DB.prepare("SELECT * FROM destinations WHERE id = ? AND source_type = 'sitemap'").bind(id).first();
  if (!dest) return;
  const urls = await readSitemap(dest.source_url);
  if (!urls.length) throw new Error(`No URLs found in ${dest.source_url}`); // keep the old pool
  await replaceUrls(env, id, urls);
  await env.DB.prepare('UPDATE destinations SET last_sync_at = ? WHERE id = ?').bind(now(), id).run();
}

export async function readSitemap(start, get = fetch) {
  const queue = [start], seen = new Set(), urls = new Set();
  while (queue.length && seen.size < 30 && urls.size < MAX_URLS) {
    const address = queue.shift();
    if (seen.has(address) || !isUrl(address)) continue;
    seen.add(address);
    const r = await get(address, { headers: { 'User-Agent': 'ShortLink-Sitemap/1.0' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) { if (address === start) throw new Error(`Sitemap answered ${r.status}`); continue; }
    const body = address.endsWith('.gz') ? r.body.pipeThrough(new DecompressionStream('gzip')) : r.body;
    const xml = await new Response(body).text();
    const locs = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*(.*?)\s*(?:\]\]>)?\s*<\/loc>/gs)].map((m) => m[1].replace(/&amp;/g, '&'));
    if (/<sitemapindex[\s>]/.test(xml)) queue.push(...locs);
    else for (const u of locs) if (isUrl(u) && urls.size < MAX_URLS) urls.add(u);
  }
  return [...urls];
}
