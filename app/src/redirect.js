import qrcode from 'qrcode-generator';
import { escapeHtml, uuid } from './lib.js';
import { gate, visitor , makeHandshake } from './detect.js';
import { landing, overlayDecision } from './landing.js';


export const cacheKey = (code) => `link:${code}`;

/** KV first, then D1. Every edit deletes the key; the TTL is only a safety net. */
async function findLink(env, ctx, code,userData) {
  // const cached = await env.LINKS.get(cacheKey(code), 'json');
  // console.log("🚀 ~ findLink ~ cached:", cached)
  // if (cached) { cached.short_code = code; return cached; }
  const row = await env.DB.prepare(`SELECT l.id, l.user_id, l.short_code, l.original_url, l.expires_at, l.is_active, l.rules, l.fallback_config,
      r.enabled AS routing, r.destination_pool_id, r.asset_pool_id, r.ad_config_id, r.template_ids,
      r.param_key, r.param_value, r.referrer_whitelist, r.auto_refresh_enabled, r.auto_refresh_min, r.auto_refresh_max,
      r.ad_delay_enabled, r.ad_delay_min, r.ad_delay_max, r.handshake_mode
    FROM links l LEFT JOIN link_routing r ON r.link_id = l.id WHERE l.short_code = ?`).bind(code).first();
  if (!row) return null;
  const link = { ...row, short_code: code, rules: JSON.parse(row.rules), fallback_config: JSON.parse(row.fallback_config), template_ids: JSON.parse(row.template_ids ?? '[]'), referrer_whitelist: JSON.parse(row.referrer_whitelist ?? '[]') };
  ctx.waitUntil(env.LINKS.put(cacheKey(code), JSON.stringify(link), { expirationTtl: 3600 }).catch((e) => console.error('KV put failed', e)));
  return link;
}

const go = (location) => new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'private, no-store' } });

export function page(status, title, message, extra = '') {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title><style>
:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif}main{max-width:26rem;padding:2rem;text-align:center}h1{font-size:1.5rem;margin:0 0 .5rem}p{margin:0 0 1rem;opacity:.75;overflow-wrap:anywhere}svg{width:14rem;height:14rem;background:#fff;border-radius:.75rem}
</style></head><body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p>${extra}</main></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Frame-Options': 'DENY' } });
}

function qr(url) {
  const q = qrcode(0, 'M');
  q.addData(url); q.make();
  return q.createSvgTag({ scalable: true, margin: 8 });
}

/** What a visitor who fails a rule sees. Meta/bots/paid-filtered always go to the global fallback. */
function rejected(reason, link, url, req) {
  const fb = link.fallback_config;
  if (reason === 'meta_blocked' || reason === 'bot_detected' || reason === 'paid_filter') {
    if (fb.global_fallback_url) return go(fb.global_fallback_url);
    else if (fb.wrong_device?.url) return go(fb.wrong_device?.url);
    return page(403, 'Not available', 'This link is not available right now.');
  }
  if (reason === 'proxy_detected') {
    const proxy = link.rules.proxy_detection ?? {};
    if (proxy.action === 'redirect' && proxy.fallback_url) return go(proxy.fallback_url);
    if (proxy.action === 'redirect' && fb.global_fallback_url) return go(fb.global_fallback_url);
    return page(403, 'Access blocked', proxy.custom_message || 'This link cannot be opened through a VPN, proxy or datacenter network.');
  }
  if (reason === 'device_not_allowed' || reason === 'geo_not_allowed') {
    if (fb.global_fallback_url) return go(fb.global_fallback_url);
    const isDevice = reason === 'device_not_allowed', rule = (isDevice ? fb.wrong_device : fb.wrong_geo) ?? {};
    if (rule.action === 'redirect' && rule.url) return go(rule.url);
    if (rule.action === 'show_qr') return page(200, 'Open this link on another device', rule.message || 'Scan the code to continue.', qr(url.origin + url.pathname));
    return page(403, 'Not available', rule.message || (isDevice ? 'This link does not work on this type of device.' : 'This link is not available in your country.'));
  }
  return page(403, 'Access blocked', link.rules.proxy_detection?.custom_message || 'This link cannot be opened through a VPN, proxy or datacenter network.');
}

export async function redirect(req, env, ctx, url, code, isPrimary) {
  const link = await findLink(env, ctx, code,req.userDataset);
  if (!link) return page(404, 'Link not found', 'Check the address and try again.');
  if (!link.is_active) return page(410, 'Link disabled', 'The owner has turned this link off.');
  if (link.expires_at && Date.parse(link.expires_at) <= Date.now()) return page(410, 'Link expired', 'This link is no longer available.');

  const v = visitor(req);
  const reason = gate(link.rules, v, url);

  const res = reason === 'allowed' ? await destination(env, link, req, url, isPrimary) : rejected(reason, link, url, req);
  if (req.method === 'GET') ctx.waitUntil(record(env, url, req, link, v, reason, null));
  return req.method === 'HEAD' ? new Response(null, res) : res;
}

// async function destination(env, link, req, url, isPrimary) {
//   if (!link.routing) return go(link.original_url);
//   const pooled = link.destination_pool_id && await env.DB.prepare('SELECT url FROM destination_urls WHERE destination_id = ? ORDER BY RANDOM() LIMIT 1').bind(link.destination_pool_id).first();
//   const target = pooled?.url ?? link.original_url;
//   const wantsPage = link.template_ids.length || link.asset_pool_id || link.ad_config_id;
//   if (!wantsPage) return go(target);
//   const decision = await overlayDecision(link, req, url);
//   if (!decision.show) {
//     const pf = link.rules.paid_filter;
//     if (pf?.enabled) {
//       // Paid filter is on: the trigger param is present (gate passed) but the
//       // visitor is not coming from Meta. Send to the real destination —
//       // matching brotherkode.com where non-Meta paid traffic reaches the offer.
//       return go(target);
//     }
//     // No paid filter: show the clean (ad-free) template for direct/manual visits.
//   }
//   return landing(env, link, target, req, url, isPrimary, decision);
// }



async function destination(env, link, req, url, isPrimary) {
  if (!link.routing) return go(link.original_url);

  const pooled = link.destination_pool_id &&
    await env.DB.prepare(
      'SELECT url FROM destination_urls WHERE destination_id = ? ORDER BY RANDOM() LIMIT 1'
    ).bind(link.destination_pool_id).first();

  const target = pooled?.url ?? link.original_url;
  const decision = await overlayDecision(link, req, url);

  if (decision.show) {
    const t = new URL(target);
    // Trigger param
    t.searchParams.set(link.param_key || 'design', link.param_value || 'mojok');
    // configId (link નો UUID)
    t.searchParams.set('cid', link.id);
    // Handshake token
    try {
      const bkt = await makeHandshake(env, link, req);
      if (bkt) t.searchParams.set('bkt', bkt);
    } catch (e) {
      console.warn('Handshake generation failed:', e.message);
    }
    return go(t.href);
  }

  return go(target);
}

async function record(env, url, req, link, v, reason, handshakeOutcome) {
  const bots = link.rules.bot_detection !== false;
  const click = {
    id: uuid(), link_id: link.id, user_id: link.user_id, ts: Date.now(), host: url.host,
    visitor: await visitorId(v), ip_address: v.ip, country: v.country, city: v.city, asn: v.asn, network: v.network,
    device_type: v.device_type, os: v.os, browser: v.browser,
    referer: req.headers.get('Referer')?.slice(0, 500) ?? null, campaign_id: url.searchParams.get('utm_id')?.slice(0, 200) ?? null, reason,
    is_proxy: +v.is_proxy, proxy_type: v.proxy_type, is_bot: +(bots && v.is_bot),
    is_suspect: +v.is_suspect, suspect_reason: v.suspect_reason,
    handshake_outcome: handshakeOutcome ?? null,
  };
  try { await env.CLICKS.send(click); } catch (e) {
    console.error('Click queue unavailable, writing directly', e);
    await saveClicks(env, [click]);
  }
}
async function visitorId(v) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${v.ip}|${v.ua}`));
  return [...new Uint8Array(d).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const COLS = ['id', 'link_id', 'user_id', 'ts', 'host', 'visitor', 'ip_address', 'country', 'city', 'asn', 'network', 'device_type', 'os', 'browser', 'referer', 'campaign_id', 'reason', 'is_proxy', 'proxy_type', 'is_bot', 'is_suspect', 'suspect_reason', 'handshake_outcome'];
/** One statement for the whole batch. The join drops clicks whose link was deleted while they were queued. */
export async function saveClicks(env, clicks) {
  await env.DB.prepare(`INSERT OR IGNORE INTO clicks (${COLS}) SELECT ${COLS.map((c) => `j.value ->> '${c}'`)} FROM json_each(?) j JOIN links l ON l.id = j.value ->> 'link_id'`)
    .bind(JSON.stringify(clicks)).run();
}

