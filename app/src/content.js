import { z } from 'zod';
import { Fail, escapeHtml, localTime, now, parse, uuid } from './lib.js';
import { aiReady, detectNiche, drawCover, researchTopics, reviewArticle, writeArticle } from './ai.js';
import { call } from './google.js';

const PASS = 70; // review score an article needs to publish on its own
const validZone = (tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };
const Settings = z.object({
  enabled: z.boolean(), niche: z.string().trim().max(2000).default(''), language: z.enum(['en', 'id']).default('en'),
  auto_publish_mode: z.enum(['manual', 'auto']).default('manual'), daily_quota: z.number().int().min(1).max(50).default(3),
  publish_every_days: z.number().int().min(1).max(30).default(1), image_enabled: z.boolean().default(true), default_category: z.string().max(100).default(''),
  categories: z.array(z.string().trim().min(1).max(100)).max(8, 'At most 8 categories').default([]), schedule_enabled: z.boolean().default(false),
  timezone: z.string().refine(validZone, 'Unknown timezone').default('UTC'),
  active_hour_start: z.number().int().min(0).max(23).default(8), active_hour_end: z.number().int().min(1).max(24).default(22),
}).refine((s) => s.active_hour_end > s.active_hour_start, { path: ['active_hour_end'], message: 'End must be later than start' });

export async function getSettings(env, id) {
  const row = await env.DB.prepare('SELECT data FROM content_settings WHERE destination_id = ?').bind(id).first();
  return row ? JSON.parse(row.data) : null;
}
const jobsToday = async (env, id, s) => (await env.DB.prepare('SELECT COUNT(*) AS n FROM content_jobs WHERE destination_id = ? AND local_date = ?').bind(id, localTime(s?.timezone ?? 'UTC').date).first()).n;
const topicKey = (t) => t.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').sort().join(' ');
const topicShape = (t) => ({ ...t, keywords: JSON.parse(t.keywords), topic_key: undefined });

export async function destinationContent(env, user, method, dest, [sub, sub2], body) {
  const id = dest.id;
  if (sub === 'content-settings') {
    if (method === 'PUT') {
      const s = parse(Settings, body);
      await env.DB.prepare('INSERT INTO content_settings (destination_id, enabled, schedule_enabled, data) VALUES (?,?,?,?) ON CONFLICT (destination_id) DO UPDATE SET enabled=excluded.enabled, schedule_enabled=excluded.schedule_enabled, data=excluded.data')
        .bind(id, +s.enabled, +s.schedule_enabled, JSON.stringify(s)).run();
    } else if (method !== 'GET') throw new Fail(404, 'Not found');
    const settings = await getSettings(env, id);
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM topics WHERE destination_id = ? AND status = 'queued'").bind(id).first();
    // The WordPress plugin was not part of the project, so there is nothing to hand credentials to yet.
    return { settings, jobs_today: await jobsToday(env, id, settings), queued_topics: n, credentials: [] };
  }
  if (sub === 'topics' && !sub2) {
    if (method === 'POST') {
      const t = parse(z.object({ topic: z.string().trim().min(3, 'Enter a topic').max(300), keywords: z.array(z.string().trim().max(100)).max(20).default([]) }), body);
      const row = await addTopic(env, id, t, 'manual');
      if (!row) throw new Fail(409, 'This topic is already in the list.');
      return topicShape(row);
    }
    if (method === 'GET') return (await env.DB.prepare('SELECT * FROM topics WHERE destination_id = ? ORDER BY created_at DESC').bind(id).all()).results.map(topicShape);
  }
  if (sub === 'topics' && sub2 === 'research' && method === 'POST') {
    aiReady(env); needNiche(await getSettings(env, id));
    await env.JOBS.send({ type: 'research', id, count: Math.min(20, Math.max(1, Number(body.count) || 10)) });
    return { success: true };
  }
  if (sub === 'topics' && sub2 && method === 'PUT') {
    const { status } = parse(z.object({ status: z.enum(['queued', 'disabled']) }), body);
    const row = await env.DB.prepare("UPDATE topics SET status = ? WHERE id = ? AND destination_id = ? AND status <> 'consumed' RETURNING *").bind(status, sub2, id).first();
    if (!row) throw new Fail(404, 'Topic not found');
    return topicShape(row);
  }
  if (sub === 'detect-niche' && method === 'POST') {
    const { results } = await env.DB.prepare('SELECT url FROM destination_urls WHERE destination_id = ? LIMIT 100').bind(id).all();
    if (!results.length) throw new Fail(400, 'Sync the sitemap first so there are URLs to analyse.');
    return { niche: await detectNiche(env, results.map((r) => r.url)) };
  }
  if (sub === 'generate' && method === 'POST') {
    aiReady(env);
    const s = needNiche(await getSettings(env, id));
    const left = s.daily_quota - await jobsToday(env, id, s);
    if (left <= 0) throw new Fail(409, 'The daily quota is reached.');
    const enqueued = await enqueueArticles(env, dest, s, Math.min(left, Math.max(1, Number(body.count) || 1)));
    if (!enqueued) throw new Fail(400, 'The topic queue is empty. Add a topic or use "Research topics".');
    return { enqueued, remaining: left - enqueued };
  }
  throw new Fail(404, 'Not found');
}
const needNiche = (s) => { if (!s?.niche) throw new Fail(400, 'Set the niche and save first.'); return s; };
const addTopic = (env, dest, t, source) => env.DB.prepare('INSERT OR IGNORE INTO topics (id, destination_id, topic, topic_key, keywords, source, created_at) VALUES (?,?,?,?,?,?,?) RETURNING *')
  .bind(uuid(), dest, t.topic, topicKey(t.topic), JSON.stringify(t.keywords), source, now()).first();

export async function enqueueArticles(env, dest, s, count) {
  let n = 0;
  for (; n < count; n++) {
    const t = await env.DB.prepare("UPDATE topics SET status = 'consumed' WHERE id = (SELECT id FROM topics WHERE destination_id = ? AND status = 'queued' ORDER BY created_at LIMIT 1) RETURNING *").bind(dest.id).first();
    if (!t) break;
    const id = uuid();
    await env.DB.prepare('INSERT INTO content_jobs (id, user_id, destination_id, topic, keywords, local_date, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .bind(id, dest.user_id, dest.id, t.topic, t.keywords, localTime(s.timezone).date, now(), Date.now()).run();
    await env.JOBS.send({ type: 'article', id });
  }
  return n;
}

// ---- Dashboard: Content page ----

const JOB = `SELECT j.*, d.name AS destination_name, d.platform, s.clicks AS s_clicks, s.impressions AS s_impressions, s.ctr AS s_ctr, s.position AS s_position
  FROM content_jobs j JOIN destinations d ON d.id = j.destination_id
  LEFT JOIN search_console_stats s ON s.destination_id = j.destination_id AND s.type = 'web' AND s.kind = 'page' AND s.key = j.published_url`;
function jobShape({ user_id, s_clicks, s_impressions, s_ctr, s_position, platform, local_date, updated_at, ...j }, summary) {
  if (summary) delete j.generated_html;
  return { ...j, keywords: JSON.parse(j.keywords), meta: JSON.parse(j.meta), search: s_clicks === null ? null : { clicks: s_clicks, impressions: s_impressions, ctr: s_ctr, position: s_position } };
}
const setJob = (env, id, values) => {
  const keys = Object.keys(values);
  return env.DB.prepare(`UPDATE content_jobs SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).bind(...Object.values(values), Date.now(), id).run();
};
const FILTER = "j.user_id = ?1 AND (?2 = '' OR j.destination_id = ?2) AND (?3 = '' OR instr(lower(COALESCE(j.generated_title,'') || ' ' || j.topic), ?3))";

export async function contentJobs(env, user, method, [, id, action], q, body) {
  const filter = [user.id, q.get('destination_id') || '', (q.get('search') || '').slice(0, 200).toLowerCase()];
  if (!id && method === 'GET') {
    const statuses = (q.get('status') || '').split(',').filter(Boolean).slice(0, 10);
    const sort = { clicks: 's_clicks', impressions: 's_impressions', ctr: 's_ctr', position: 's_position' }[q.get('sort')] ?? 'j.created_at';
    const { results } = await env.DB.prepare(`${JOB} WHERE ${FILTER} ${statuses.length ? `AND j.status IN (${statuses.map((_, i) => `?${i + 6}`)})` : ''} ORDER BY ${sort} ${q.get('order') === 'asc' ? 'ASC' : 'DESC'} NULLS LAST, j.id LIMIT ?4 OFFSET ?5`)
      .bind(...filter, Math.min(100, Math.max(1, Number(q.get('limit')) || 15)), Math.max(0, Number(q.get('offset')) || 0), ...statuses).all();
    return results.map((r) => jobShape(r, q.get('summary') === '1'));
  }
  if (id === 'counts' && method === 'GET') {
    const { results } = await env.DB.prepare(`SELECT status, COUNT(*) AS n FROM content_jobs j WHERE ${FILTER} GROUP BY status`).bind(...filter).all();
    return Object.fromEntries(results.map((r) => [r.status, r.n]));
  }
  const job = id && await env.DB.prepare(`${JOB} WHERE j.id = ? AND j.user_id = ?`).bind(id, user.id).first();
  if (!job) throw new Fail(404, 'Article not found');
  if (!action && method === 'GET') return jobShape(job);
  if (!action && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM content_jobs WHERE id = ?').bind(id).run();
    if (env.IMAGES) await env.IMAGES.delete(id);
    return { success: true };
  }
  if (method !== 'POST') throw new Fail(404, 'Not found');
  const need = (ok, message) => { if (!ok) throw new Fail(409, message); };
  if (action === 'approve') {
    need(job.status === 'awaiting_approval', 'Only an article that waits for review can be approved.');
    return { status: await release(env, job) };
  }
  if (action === 'reject') {
    need(['awaiting_approval', 'ready'].includes(job.status), 'This article can no longer be rejected.');
    await setJob(env, id, { status: 'rejected', error: String(body.reason ?? '').slice(0, 500) || null });
    return { status: 'rejected' };
  }
  if (action === 'retry') {
    need(job.status === 'failed', 'Only a failed article can be retried.');
    if (job.generated_html) return { status: await release(env, job) };
    aiReady(env);
    await setJob(env, id, { status: 'pending', error: null });
    await env.JOBS.send({ type: 'article', id });
    return { status: 'pending' };
  }
  if (action === 'retry-image') {
    need(job.image_status === 'failed', 'The cover image has not failed.');
    await setJob(env, id, { image_status: 'pending' });
    await env.JOBS.send({ type: 'image', id });
    return { status: job.status };
  }
  throw new Fail(404, 'Not found');
}

/** An approved article: Blogger gets it pushed, WordPress waits for the plugin to pull it. */
async function release(env, job) {
  const status = job.platform === 'blogger' ? 'publishing' : 'ready';
  await setJob(env, job.id, { status, error: null });
  if (status === 'publishing') await env.JOBS.send({ type: 'publish', id: job.id });
  return status;
}

export async function contentImage(env, id) {
  if (!env.IMAGES) return null;
  const img = await env.IMAGES.get(id);
  return img ? new Response(img.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' } }) : null;
}

const FILLER = /in today's (?:digital|fast-paced)|it is important to note|in conclusion|di era digital|tidak dapat dipungkiri|lebih dari sekadar/i;
export async function contentQuality(env, user, q) {
  const { results } = await env.DB.prepare(`${JOB} WHERE ${FILTER} AND j.generated_title IS NOT NULL ORDER BY j.created_at DESC LIMIT 300`).bind(user.id, q.get('destination_id') || '', '').all();
  const targets = { pct_trigger: 60, pct_title_within_60: 100, pct_keyword_longtail: 80 };
  if (!results.length) return { cohorts: [], targets, max_title_chars: 60 };
  const share = (test) => (results.filter(test).length / results.length) * 100, html = (r) => r.generated_html ?? '';
  const sum = (k) => results.reduce((n, r) => n + (r[k] ?? 0), 0), impressions = sum('s_impressions');
  return { targets, max_title_chars: 60, cohorts: [{
    cohort: 'v2', articles: results.length, body_articles: results.length,
    pct_trigger: share((r) => /\d|\?|^(how|why|what|when|cara|mengapa|kenapa|apa)\b/i.test(r.generated_title)),
    pct_title_within_60: share((r) => r.generated_title.length <= 60),
    pct_keyword_longtail: share((r) => (JSON.parse(r.keywords)[0] ?? '').split(/\s+/).length >= 3),
    pct_keyword_searched: 0, // keywords come from the model, not from search data
    avg_title_length: results.reduce((n, r) => n + r.generated_title.length, 0) / results.length,
    pct_colon: share((r) => r.generated_title.includes(':')),
    pct_steps_or_table: share((r) => /<ol>|<table>/.test(html(r))), pct_filler_free: share((r) => !FILLER.test(html(r))),
    pct_generic_headings: share((r) => /<h2>(introduction|conclusion|pengantar|pendahuluan|kesimpulan)<\/h2>/i.test(html(r))),
    search_impressions: impressions, search_ctr: impressions ? (sum('s_clicks') / impressions) * 100 : 0,
    search_position: impressions ? results.reduce((n, r) => n + (r.s_position ?? 0) * (r.s_impressions ?? 0), 0) / impressions : 0,
  }] };
}

// ---- Background jobs ----

/** The model returns plain text only; every tag comes from here. */
export function renderArticle(a) {
  const e = escapeHtml, items = (tag, list) => (list.length ? `<${tag}>${list.map((x) => `<li>${e(x)}</li>`).join('')}</${tag}>` : '');
  return a.sections.map((s) => {
    const [head, ...rows] = s.table;
    const cells = (tag, r) => `<tr>${r.map((c) => `<${tag}>${e(c)}</${tag}>`).join('')}</tr>`;
    return `<h2>${e(s.heading)}</h2>${s.paragraphs.map((p) => `<p>${e(p)}</p>`).join('')}${items('ol', s.steps)}${items('ul', s.bullets)}${rows.length ? `<table><thead>${cells('th', head)}</thead><tbody>${rows.map((r) => cells('td', r)).join('')}</tbody></table>` : ''}`;
  }).join('\n');
}
const loadJob = (env, id) => env.DB.prepare(`${JOB} WHERE j.id = ?`).bind(id).first();

export async function runArticle(env, id) {
  // Only one delivery of the message can move the job out of "pending".
  const claimed = await env.DB.prepare("UPDATE content_jobs SET status = 'generating', updated_at = ? WHERE id = ? AND status = 'pending'").bind(Date.now(), id).run();
  if (!claimed.meta.changes) return;
  try {
    const row = await loadJob(env, id), job = { ...row, keywords: JSON.parse(row.keywords) };
    const s = needNiche(await getSettings(env, job.destination_id));
    const a = await writeArticle(env, s, job), html = renderArticle(a);
    const meta = { key_insight: a.key_insight, category: a.category, image_prompt: a.image_prompt };
    await setJob(env, id, { status: 'reviewing', generated_title: a.title, generated_html: html, meta_description: a.meta_description, meta: JSON.stringify(meta) });
    const review = await reviewArticle(env, s, job, `${a.title}\n\n${html}`);
    const image = s.image_enabled ? await makeCover(env, id, a.image_prompt) : 'none';
    const score = Math.round(Math.min(100, Math.max(0, review.score)));
    await setJob(env, id, { review_score: score, image_status: image, meta: JSON.stringify({ ...meta, problems: review.problems }) });
    if (s.auto_publish_mode === 'auto' && score >= PASS && image !== 'failed') await release(env, job);
    else await setJob(env, id, { status: 'awaiting_approval' });
  } catch (e) { await failJob(env, id, e); }
}
async function failJob(env, id, e) {
  console.error('Article job failed', id, e);
  await setJob(env, id, { status: 'failed', error: String(e.message ?? e).slice(0, 500) });
}
async function makeCover(env, id, prompt) {
  if (!env.IMAGES) return 'none';
  try {
    await env.IMAGES.put(id, await drawCover(env, prompt), { httpMetadata: { contentType: 'image/png' } });
    return 'ready';
  } catch (e) { console.error('Cover image failed', id, e); return 'failed'; }
}
export async function runImage(env, id) {
  const job = await loadJob(env, id);
  if (job?.image_status === 'pending') await setJob(env, id, { image_status: await makeCover(env, id, JSON.parse(job.meta).image_prompt ?? job.topic) });
}

export async function runPublish(env, id) {
  const job = await loadJob(env, id);
  if (job?.status !== 'publishing') return;
  try {
    const d = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(job.destination_id).first();
    const meta = JSON.parse(job.meta);
    const img = job.image_status === 'ready' && env.PRIMARY_HOST ? `<p><img src="https://${env.PRIMARY_HOST}/api/public/content-image/${id}.png" alt="" width="1280" height="720"></p>` : '';
    const post = await call(env, job.user_id, d.google_account_id, `https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(d.blogger_blog_id)}/posts/`,
      { method: 'POST', body: { title: job.generated_title, content: img + job.generated_html, labels: meta.category ? [meta.category] : [] } });
    await setJob(env, id, { status: 'published', published_url: post.url, error: null });
    await env.DB.prepare("INSERT OR IGNORE INTO destination_urls (destination_id, url, source) VALUES (?, ?, 'article')").bind(d.id, post.url).run();
  } catch (e) { await failJob(env, id, e); }
}

export async function runResearch(env, id, count) {
  const s = needNiche(await getSettings(env, id));
  const { results } = await env.DB.prepare('SELECT topic FROM topics WHERE destination_id = ? ORDER BY created_at DESC LIMIT 300').bind(id).all();
  const found = await researchTopics(env, s, count, results.map((r) => r.topic));
  for (const t of found.topics.slice(0, count)) if (t.topic.trim()) await addTopic(env, id, { topic: t.topic.trim().slice(0, 300), keywords: t.keywords.slice(0, 5) }, 'ai');
  if (!s.categories.length && found.categories.length) {
    s.categories = found.categories.map((c) => c.trim().slice(0, 100)).filter(Boolean).slice(0, 8);
    await env.DB.prepare("UPDATE content_settings SET data = json_set(data, '$.categories', json(?)) WHERE destination_id = ? AND json_array_length(data, '$.categories') = 0").bind(JSON.stringify(s.categories), id).run();
  }
}

/** How many articles should exist by now, spread evenly over the active hours. */
export function dueByNow(s, hour) {
  if (hour < s.active_hour_start || hour >= s.active_hour_end) return 0;
  return Math.min(s.daily_quota, Math.floor(((hour - s.active_hour_start) / (s.active_hour_end - s.active_hour_start)) * s.daily_quota) + 1);
}

export async function runSchedule(env) {
  // A worker that died mid-article leaves its job behind.
  await env.DB.prepare("UPDATE content_jobs SET status = 'failed', error = 'Stopped unexpectedly. Try again.' WHERE status IN ('pending','generating','reviewing','publishing') AND updated_at < ?").bind(Date.now() - 36e5).run();
  if (!env.ANTHROPIC_API_KEY) return;
  const { results } = await env.DB.prepare('SELECT c.data, c.research_at, d.* FROM content_settings c JOIN destinations d ON d.id = c.destination_id WHERE c.enabled = 1 AND c.schedule_enabled = 1').all();
  for (const d of results) {
    const s = JSON.parse(d.data);
    if (!s.niche) continue;
    const { date, hour } = localTime(s.timezone);
    const { queued } = await env.DB.prepare("SELECT COUNT(*) AS queued FROM topics WHERE destination_id = ? AND status = 'queued'").bind(d.id).first();
    if (queued < s.daily_quota && d.research_at < Date.now() - 6 * 36e5) {
      await env.DB.prepare('UPDATE content_settings SET research_at = ? WHERE destination_id = ?').bind(Date.now(), d.id).run();
      await env.JOBS.send({ type: 'research', id: d.id, count: Math.min(20, s.daily_quota * 2) });
    }
    const since = new Date(Date.parse(date) - (s.publish_every_days - 1) * 864e5).toISOString().slice(0, 10);
    const { today, before } = await env.DB.prepare('SELECT COALESCE(SUM(local_date = ?1),0) AS today, COALESCE(SUM(local_date < ?1),0) AS before FROM content_jobs WHERE destination_id = ?2 AND local_date >= ?3').bind(date, d.id, since).first();
    if (!before && today < dueByNow(s, hour)) await enqueueArticles(env, d, s, 1);
  }
}
