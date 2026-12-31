import { z } from 'zod';
import { Fail, isUrl, now, parse, uuid } from './lib.js';
import { cacheKey } from './redirect.js';

const RESERVED = new Set(['dashboard', 'api', 'health', 'home', 'assets', 'admin', 'about', 'privacy', 'terms']);
const url = z.string().trim().max(4000).refine(isUrl, 'Enter a full URL including http:// or https://');
const optionalUrl = z.string().trim().max(4000).refine((s) => !s || isUrl(s), 'Enter a full URL including http:// or https://').default('');
const text = z.string().trim().max(1000).default('');
const fallback = z.object({ action: z.enum(['show_qr', 'block', 'redirect']).default('block'), url: optionalUrl, message: text })
  .refine((f) => f.action !== 'redirect' || f.url, { path: ['url'], message: 'A redirect needs a URL' }).prefault({});

const asnList = z.union([
  z.array(z.number().int().positive()),
  z.string().trim().default(''),
]).transform((v) => Array.isArray(v) ? v : v.split(',').map((x) => x.trim()).filter(Boolean).map(Number))
  .refine((a) => a.every((n) => Number.isInteger(n) && n > 0), 'Enter ASN numbers separated by commas');

const Link = z.object({
  original_url: url,
  custom_alias: z.string().trim().regex(/^[A-Za-z0-9]{1,50}$/, 'Letters and digits only, up to 50 characters').nullish().or(z.literal('').transform(() => null)),
  expires_at: z.iso.datetime({ offset: true }).nullish(),
  domain_id: z.string().nullish(),
  rules: z.object({
    devices: z.array(z.enum(['all', 'mobile', 'desktop', 'tablet'])).default(['all']),
    geo_targeting: z.object({ enabled: z.boolean().default(false), countries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(250).default([]), action: z.enum(['block', 'allow']).default('block') }).prefault({}),
    proxy_detection: z.object({ enabled: z.boolean().default(false), action: z.enum(['block', 'allow', 'redirect']).default('block'), fallback_url: optionalUrl, custom_message: text }).prefault({}),
    bot_detection: z.boolean().default(true),
    datacenter_block: z.object({ enabled: z.boolean().default(false), block_meta: z.boolean().default(false), block_cloud: z.boolean().default(false), extra_asns: asnList }).prefault({}),
    paid_filter: z.object({ enabled: z.boolean().default(false), marker_key: text, marker_value: text }).prefault({}),
  }).prefault({}),
  fallback_config: z.object({ global_fallback_url: optionalUrl, wrong_device: fallback, wrong_geo: fallback }).prefault({}),
});

const refuse = (field, message) => { throw new Fail(400, message, { fields: { [field]: message } }); };

/** Validate that marker key/value are both set when the paid filter is on. */
function checkRules(r) {
  if (r.paid_filter.enabled && (!r.paid_filter.marker_key || !r.paid_filter.marker_value)) {
    refuse('rules.paid_filter.marker_key', 'Set both the marker key and value for the paid traffic filter.');
  }
  if (r.proxy_detection.enabled && r.proxy_detection.action === 'redirect' && !r.proxy_detection.fallback_url) {
    refuse('rules.proxy_detection.fallback_url', 'A fallback URL is required when redirecting proxies.');
  }
}

const SELECT = 'SELECT l.*, d.host AS domain_host FROM links l LEFT JOIN domains d ON d.id = l.domain_id';
const shape = ({ user_id, ...l }) => ({ ...l, rules: JSON.parse(l.rules), fallback_config: JSON.parse(l.fallback_config), is_active: !!l.is_active });
const ownLink = async (env, user, id) => (await env.DB.prepare(`${SELECT} WHERE l.id = ? AND l.user_id = ?`).bind(id, user.id).first()) ?? (() => { throw new Fail(404, 'Link not found'); })();
const purge = (env, code) => env.LINKS.delete(cacheKey(code));

function randomCode() { // no look-alike characters
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  while (s.length < 6) for (const b of crypto.getRandomValues(new Uint8Array(12))) if (b < 248 && s.length < 6) s += chars[b % 31];
  return s;
}

export async function links(env, user, method, [, id, sub], q, body) {
  if (!id) {
    if (method === 'GET') return list(env, user, q);
    if (method === 'POST') return { data: await create(env, user, body) };
  }
  if (id) {
    const link = await ownLink(env, user, id);
    if (sub === 'arbitrage' || sub === 'handshake') return routing(env, user, link, sub, method, body);
    if (sub === 'toggle' && method === 'PUT') {
      await env.DB.prepare('UPDATE links SET is_active = ? WHERE id = ?').bind(body.is_active ? 1 : 0, id).run();
      await purge(env, link.short_code);
      return { data: shape({ ...link, is_active: body.is_active }) };
    }
    if (!sub && method === 'GET') return { data: { url: shape(link) } };
    if (!sub && method === 'PUT') return { data: await update(env, user, link, body) };
    if (!sub && method === 'DELETE') {
      await env.DB.prepare('DELETE FROM links WHERE id = ?').bind(id).run();
      await purge(env, link.short_code);
      return { success: true };
    }
  }
  throw new Fail(404, 'Not found');
}

async function list(env, user, q) {
  const sort = ['short_code', 'original_url', 'click_count', 'created_at', 'is_active', 'expires_at'].includes(q.get('sort')) ? q.get('sort') : 'created_at';
  const order = q.get('order') === 'asc' ? 'ASC' : 'DESC';
  const int = (k, d, max) => Math.min(max, Math.max(1, parseInt(q.get(k), 10) || d));
  const page = int('page', 1, 1e6), limit = int('limit', 10, 100), search = (q.get('search') || '').slice(0, 200).toLowerCase();
  const where = 'WHERE l.user_id = ?1 AND (?2 = \'\' OR instr(lower(l.short_code), ?2) OR instr(lower(l.original_url), ?2))';
  const [rows, count] = await env.DB.batch([
    env.DB.prepare(`${SELECT} ${where} ORDER BY l.${sort} ${order}, l.id LIMIT ?3 OFFSET ?4`).bind(user.id, search, limit, (page - 1) * limit),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM links l ${where}`).bind(user.id, search),
  ]);
  return { data: rows.results.map(shape), pagination: { page, limit, total: count.results[0].n } };
}

async function check(env, user, body) {
  const v = parse(Link, body);
  checkRules(v.rules);
  if (v.custom_alias && RESERVED.has(v.custom_alias.toLowerCase())) refuse('custom_alias', 'This alias is reserved');
  if (v.domain_id && !(await env.DB.prepare('SELECT 1 FROM domains WHERE id = ? AND user_id = ?').bind(v.domain_id, user.id).first())) refuse('domain_id', 'Pick a domain from the list');
  return v;
}
const taken = (e) => (/UNIQUE/.test(e.message) ? new Fail(409, 'This alias is already taken', { fields: { custom_alias: 'Already taken' } }) : e);

async function create(env, user, body) {
  const v = await check(env, user, body), id = uuid();
  for (let attempt = 0; ; attempt++) {
    try {
      await env.DB.prepare('INSERT INTO links (id, user_id, short_code, custom_alias, original_url, domain_id, expires_at, rules, fallback_config, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .bind(id, user.id, v.custom_alias || randomCode(), v.custom_alias ?? null, v.original_url, v.domain_id ?? null, v.expires_at ?? null, JSON.stringify(v.rules), JSON.stringify(v.fallback_config), now()).run();
      break;
    } catch (e) { if (v.custom_alias || attempt >= 4 || !/UNIQUE/.test(e.message)) throw taken(e); }
  }
  return shape(await ownLink(env, user, id));
}

async function update(env, user, link, body) {
  const v = await check(env, user, body), code = v.custom_alias || link.short_code;
  try {
    await env.DB.prepare('UPDATE links SET short_code=?, custom_alias=?, original_url=?, domain_id=?, expires_at=?, rules=?, fallback_config=? WHERE id=?')
      .bind(code, v.custom_alias ?? null, v.original_url, v.domain_id ?? null, v.expires_at ?? null, JSON.stringify(v.rules), JSON.stringify(v.fallback_config), link.id).run();
  } catch (e) { throw taken(e); }
  await Promise.all([purge(env, link.short_code), purge(env, code)]);
  return shape(await ownLink(env, user, link.id));
}

// ✅ Boolean coercion — true/false, 1/0, "1"/"0", "true"/"false" બધું ચાલશે
const bool = z
  .union([z.boolean(), z.number(), z.string()])
  .transform((v) => {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    return ['1', 'true', 'on', 'yes'].includes(String(v).trim().toLowerCase());
  });

// ✅ handshake_mode — 'enforce'/'monitor' અથવા boolean બંને accept કરે
const handshakeMode = z
  .union([z.enum(['monitor', 'enforce']), bool])
  .transform((v) => (v === 'enforce' || v === true ? 'enforce' : 'monitor'));

const Routing = z.object({
  enabled: bool,
  destination_pool_id: z.string().nullish(),
  asset_pool_id: z.string().nullish(),
  ad_config_id: z.string().nullish(),
  template_ids: z.array(z.string()).max(50).default([]),
  param_key: z.string().trim().max(100).default('gas'),
  param_value: z.string().trim().max(100).default('mrd'),
  referrer_whitelist: z.array(z.string().trim().min(1).max(200)).max(200).default([]),
  auto_refresh_enabled: bool.default(false),
  auto_refresh_min: z.coerce.number().int().min(1).max(3600).default(5),
  auto_refresh_max: z.coerce.number().int().min(1).max(3600).default(15),
  ad_delay_enabled: bool.default(false),
  ad_delay_min: z.coerce.number().int().min(1).max(600).default(3),
  ad_delay_max: z.coerce.number().int().min(1).max(600).default(8),
  handshake_mode: handshakeMode.default('monitor'),
})
  .refine((r) => !r.enabled || r.destination_pool_id, { path: ['destination_pool_id'], message: 'Pick a destination pool' })
  .refine((r) => !r.auto_refresh_enabled || r.auto_refresh_max >= r.auto_refresh_min, { path: ['auto_refresh_max'], message: 'Max must be at least the min' })
  .refine((r) => !r.ad_delay_enabled || r.ad_delay_max >= r.ad_delay_min, { path: ['ad_delay_max'], message: 'Max must be at least the min' });

async function routing(env, user, link, sub, method, body) {
  if (sub === 'handshake' && method === 'GET') return handshakeCoverage(env, link);
  if (method === 'POST') {
    const r = parse(Routing, body);
    const ids = [...new Set(r.template_ids)];
    const [dest, asset, ad, tpl] = await env.DB.batch([
      env.DB.prepare('SELECT 1 FROM destinations WHERE id = ? AND user_id = ?').bind(r.destination_pool_id ?? null, user.id),
      env.DB.prepare('SELECT 1 FROM assets WHERE id = ? AND user_id = ?').bind(r.asset_pool_id ?? null, user.id),
      env.DB.prepare('SELECT 1 FROM ad_configs WHERE id = ? AND user_id = ?').bind(r.ad_config_id ?? null, user.id),
      env.DB.prepare(`SELECT id FROM templates WHERE user_id = ? AND id IN (${ids.map(() => '?').join() || 'NULL'})`).bind(user.id, ...ids),
    ]);
    if (r.destination_pool_id && !dest.results.length) refuse('destination_pool_id', 'This destination no longer exists');
    if (r.asset_pool_id && !asset.results.length) refuse('asset_pool_id', 'This asset pack no longer exists');
    if (r.ad_config_id && !ad.results.length) refuse('ad_config_id', 'This ad config no longer exists');
    if (tpl.results.length !== ids.length) refuse('template_ids', 'One of these templates no longer exists');
    await env.DB.prepare(`INSERT INTO link_routing
        (link_id, id, enabled, destination_pool_id, asset_pool_id, ad_config_id, template_ids,
         param_key, param_value, referrer_whitelist, auto_refresh_enabled, auto_refresh_min, auto_refresh_max,
         ad_delay_enabled, ad_delay_min, ad_delay_max, handshake_mode)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT (link_id) DO UPDATE SET
        enabled=excluded.enabled, destination_pool_id=excluded.destination_pool_id,
        asset_pool_id=excluded.asset_pool_id, ad_config_id=excluded.ad_config_id, template_ids=excluded.template_ids,
        param_key=excluded.param_key, param_value=excluded.param_value, referrer_whitelist=excluded.referrer_whitelist,
        auto_refresh_enabled=excluded.auto_refresh_enabled, auto_refresh_min=excluded.auto_refresh_min, auto_refresh_max=excluded.auto_refresh_max,
        ad_delay_enabled=excluded.ad_delay_enabled, ad_delay_min=excluded.ad_delay_min, ad_delay_max=excluded.ad_delay_max,
        handshake_mode=excluded.handshake_mode`)
      .bind(
        link.id, uuid(),
        r.enabled ? 1 : 0,
        r.destination_pool_id ?? null,
        r.asset_pool_id ?? null,
        r.ad_config_id ?? null,
        JSON.stringify(ids),
        r.param_key, r.param_value, JSON.stringify(r.referrer_whitelist),
        r.auto_refresh_enabled ? 1 : 0, r.auto_refresh_min, r.auto_refresh_max,
        r.ad_delay_enabled ? 1 : 0, r.ad_delay_min, r.ad_delay_max,
        r.handshake_mode
      ).run();
    await purge(env, link.short_code);
  } else if (method === 'DELETE') {
    await env.DB.prepare('DELETE FROM link_routing WHERE link_id = ?').bind(link.id).run();
    await purge(env, link.short_code);
    return { success: true };
  } else if (method !== 'GET') throw new Fail(404, 'Not found');

  const row = await env.DB.prepare('SELECT * FROM link_routing WHERE link_id = ?').bind(link.id).first();

  // ✅ FIX: no-row default પણ boolean સાથે
  if (!row) return {
    id: '', enabled: false,
    destination_pool_id: null, asset_pool_id: null, ad_config_id: null,
    template_ids: [], param_key: 'gas', param_value: 'mrd', referrer_whitelist: [],
    auto_refresh_enabled: false, auto_refresh_min: 5, auto_refresh_max: 15,
    ad_delay_enabled: false, ad_delay_min: 3, ad_delay_max: 8,
    handshake_mode: 'monitor', require_handshake: false,
  };

  const { link_id, ...rest } = row;
  // ✅ FIX: બધા integer fields → boolean (toggle નું મુખ્ય કારણ)
  return {
    ...rest,
    enabled: !!row.enabled,
    auto_refresh_enabled: !!row.auto_refresh_enabled,   // ← 1/0 → true/false
    ad_delay_enabled: !!row.ad_delay_enabled,           // ← 1/0 → true/false
    require_handshake: row.handshake_mode === 'enforce', // ← toggle માટે boolean alias
    template_ids: JSON.parse(row.template_ids),
    referrer_whitelist: JSON.parse(row.referrer_whitelist),
  };
}

/** Aggregate handshake outcomes for the coverage widget. */
async function handshakeCoverage(env, link) {
  const row = await env.DB.prepare('SELECT * FROM link_routing WHERE link_id = ?').bind(link.id).first();
  const server_mode = row?.handshake_mode ?? 'monitor';
  const r = await env.DB.prepare(
    `SELECT COALESCE(handshake_outcome,'missing') AS outcome, COUNT(*) AS n FROM clicks WHERE link_id = ? AND reason = 'allowed' GROUP BY handshake_outcome`
  ).bind(link.id).all();
  const total = r.results.reduce((s, x) => s + x.n, 0);
  const valid = r.results.find((x) => x.outcome === 'valid')?.n ?? 0;
  return {
    total, valid, server_mode,
    outcomes: r.results.filter((x) => x.outcome !== 'valid').map((x) => ({ reason: x.outcome, count: x.n })),
  };
}
