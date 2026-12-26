import { Fail, now, uuid } from './lib.js';
import { domainActivity } from './analytics.js';

export async function domains(env, user, method, [, id, sub], _q, body, url) {
  const primary = env.PRIMARY_HOST || url.host;
  if (!id && method === 'GET') {
    const { results } = await env.DB.prepare('SELECT d.id, d.host, d.verified_at, d.created_at, (SELECT COUNT(*) FROM links WHERE domain_id = d.id) AS link_count FROM domains d WHERE d.user_id = ? ORDER BY d.host').bind(user.id).all();
    return { data: { primary_host: primary, domains: results } };
  }
  if (id === 'activity' && method === 'GET') return domainActivity(env, user);
  if (!id && method === 'POST') {
    const host = String(body.host ?? '').trim().replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0].replace(/:\d+$/, '').toLowerCase();
    const bad = (message, status = 400) => { throw new Fail(status, message, { fields: { host: message } }); };
    if (host.length > 253 || !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(host)) bad('Enter a hostname like short.example.com');
    if (host === primary) bad('This is already the primary domain');
    const d = { id: uuid(), host, verified_at: null, created_at: now() };
    try {
      await env.DB.prepare('INSERT INTO domains (id, user_id, host, created_at) VALUES (?,?,?,?)').bind(d.id, user.id, host, d.created_at).run();
    } catch (e) { if (/UNIQUE/.test(e.message)) bad('This domain already exists', 409); throw e; }
    return { data: d };
  }
  const d = id && await env.DB.prepare('SELECT id, host, verified_at, created_at FROM domains WHERE id = ? AND user_id = ?').bind(id, user.id).first();
  if (!d) throw new Fail(404, 'Not found');
  if (sub === 'verify' && method === 'POST') {
    const reason = await unreachable(d.host, await instanceId(env));
    if (reason) return { data: { verified: false, reason, domain: d } };
    d.verified_at = now();
    await env.DB.prepare('UPDATE domains SET verified_at = ? WHERE id = ?').bind(d.verified_at, id).run();
    return { data: { verified: true, domain: d } };
  }
  if (!sub && method === 'DELETE') {
    if (await env.DB.prepare('SELECT 1 FROM links WHERE domain_id = ?').bind(id).first()) throw new Fail(409, 'Links still use this domain. Move them to another domain first.');
    await env.DB.prepare('DELETE FROM domains WHERE id = ?').bind(id).run();
    return { success: true };
  }
  throw new Fail(404, 'Not found');
}

/** Random id of this installation, shown by /health so a domain can be checked against it. */
export async function instanceId(env) {
  let id = await env.LINKS.get('instance-id', { cacheTtl: 3600 });
  if (!id) await env.LINKS.put('instance-id', id = uuid());
  return id;
}

async function unreachable(host, id) {
  try {
    const r = await fetch(`https://${host}/health`, { redirect: 'manual', signal: AbortSignal.timeout(10000) });
    if (r.status !== 200) return `https://${host}/health answered ${r.status}. Add the domain to this Worker in Cloudflare, then try again.`;
    const body = await r.json().catch(() => null);
    return body?.instance === id ? null : 'The domain answers, but not as this app. Check where its DNS points.';
  } catch {
    return `https://${host} could not be reached. DNS and SSL can take a few minutes after you add the domain in Cloudflare.`;
  }
}
