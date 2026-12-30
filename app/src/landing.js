import { escapeHtml, pick } from './lib.js';

const BASIC = '<main style="max-width:40rem;margin:0 auto;padding:2rem 1rem;font:16px/1.6 system-ui,sans-serif"><h1>{{TITLE}}</h1><img src="{{IMAGE}}" alt="" style="width:100%;border-radius:.75rem"></main>';

/** Decide whether the cloaking template should be shown.
 *  The overlay trigger can be either:
 *   1. The paid-filter marker (when the paid filter is on). On brotherkode.com
 *      the server appends the overlay trigger to the destination URL for paid
 *      Meta traffic; here the paid marker itself is the signal.
 *   2. The explicit arbitrage param (param_key=param_value) for direct visits.
 *  For paid traffic, gate() has already verified Meta, so we skip the check.
 *  For non-paid trigger traffic we verify Meta here. */
export async function overlayDecision(link, req, url) {
  const key = link.param_key || 'gas';
  const value = link.param_value || 'mrd';
  const ua = req.headers.get('User-Agent') || '';

  const pf = link.rules.paid_filter;
  const paidMarkerOk = pf?.enabled && pf.marker_key && url.searchParams.get(pf.marker_key) === pf.marker_value;
  const triggerOk = url.searchParams.get(key) === value;

  if (!paidMarkerOk && !triggerOk) return { show: false, overlay: false };

  // Paid traffic already passed the Meta check inside gate(); only non-paid
  // trigger traffic needs a Meta verification here.
  if (!paidMarkerOk) {
    const wl = (link.referrer_whitelist || []).map((d) => d.toLowerCase());
    let referrerOk = !wl.length;
    if (wl.length) {
      const ref = (req.headers.get('Referer') || '').toLowerCase();
      referrerOk = wl.some((d) => ref.includes(d));
    }
    const isMetaApp = /FBAN|FBAV|Instagram|WhatsApp\//.test(ua);
    const metaOk = referrerOk || isMetaApp;
    if (!metaOk) return { show: false, overlay: false };
  }

  // Meta + trigger: always show the cloaking template with ads overlaid.
  return { show: true, overlay: true };
}

/**
 * A page at the short link's own address: template, ads (optionally overlaid on top of
 * the content), and a visible link to the destination.
 */
export async function landing(env, link, target, req, url, isPrimary, decision) {
  const marks = link.template_ids.map(() => '?').join();
  const [templates, assets, ads] = await env.DB.batch([
    link.template_ids.length
      ? env.DB.prepare(`SELECT data FROM templates WHERE user_id = ? AND id IN (${marks})`).bind(link.user_id, ...link.template_ids)
      : env.DB.prepare('SELECT data FROM templates WHERE user_id = ? AND is_default = 1').bind(link.user_id),
    env.DB.prepare('SELECT data FROM assets WHERE id = ?').bind(link.asset_pool_id),
    env.DB.prepare('SELECT data FROM ad_configs WHERE id = ?').bind(link.ad_config_id),
  ]);
  const data = (r) => r.results.map((x) => JSON.parse(x.data));
  const pack = data(assets)[0] ?? {}, ad = data(ads)[0];
  const template = pick(data(templates))?.html_content ?? BASIC;

  const title = pick(pack.titles ?? []) ?? new URL(target).hostname;
  const any = (list) => () => escapeHtml(pick(list ?? []) ?? '');
  const body = template
    .replaceAll('{{TITLE}}', () => escapeHtml(title))
    .replaceAll('{{MEDIA_TITLE}}', any(pack.media_titles))
    .replaceAll('{{IMAGE}}', any(pack.images))
    .replaceAll('{{VIDEO}}', any(pack.videos))
    .replaceAll('{{URL}}', () => escapeHtml(target));
  const next = template.includes('{{URL}}') ? '' : `<p style="text-align:center;margin:2rem 1rem"><a href="${escapeHtml(target)}" style="display:inline-block;padding:.75rem 1.5rem;border-radius:.5rem;background:#1d4ed8;color:#fff;font:600 16px system-ui,sans-serif;text-decoration:none">Continue to ${escapeHtml(new URL(target).hostname)}</a></p>`;

  if (!decision) decision = await overlayDecision(link, req, url);
  const overlay = decision.overlay ?? decision.show;
  const [top, bottom] = ad ? adBlocks(ad, overlay) : ['', ''];

  // Auto-refresh: reload after a random delay in the configured range.
  // The trigger param is kept in the URL (not stripped) so a manual refresh
  // keeps showing the cloaking page — matching brotherkode.com.
  let refresh = '';
  if (decision.show && link.auto_refresh_enabled) {
    const min = link.auto_refresh_min || 5, max = link.auto_refresh_max || 15;
    const sec = Math.floor(Math.random() * (max - min + 1)) + min;
    refresh = `<meta http-equiv="refresh" content="${sec}; url=${url.pathname}${url.search}">`;
  }

  // Ad clickable delay: ads are visible immediately but only become clickable
  // after a random delay (matching brotherkode.com's ad_delay feature).
  let adDelay = '';
  if (ad && overlay && link.ad_delay_enabled) {
    const min = link.ad_delay_min || 3, max = link.ad_delay_max || 8;
    const delayMs = (Math.floor(Math.random() * (max - min + 1)) + min) * 1000;
    adDelay = `<script>(function(){setTimeout(function(){var s=document.querySelectorAll('.bk-ad-slot');for(var i=0;i<s.length;i++){s[i].style.setProperty('pointer-events','auto','important');var ins=s[i].querySelector('ins.adsbygoogle');if(ins)ins.style.setProperty('pointer-events','auto','important');}},${delayMs});})();<\/script>`;
  }

  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  // Templates are user HTML with scripts. On the dashboard's hostname they must not
  // reach the dashboard's session, so the page runs in an isolated origin there.
  if (isPrimary) headers['Content-Security-Policy'] = 'sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation';
  return new Response(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>${refresh}</head><body style="margin:0">${top}${body}${next}${bottom}${adDelay}</body></html>`, { headers });
}

/** Ad blocks. When `overlay` is true the ad sits on top of the content at the
 * configured opacity; otherwise it flows in the page at full opacity.
 * Overlay ads start non-clickable (pointer-events:none) and are unlocked by
 * the ad_delay script a few seconds later — matching brotherkode.com. */
function adBlocks(ad, overlay) {
  const opacity = overlay && ad.opacity != null ? ad.opacity / 100 : 1;
  const pos = (top) => overlay ? `position:fixed;left:50%;transform:translateX(-50%);top:${Number(top) || 0}px;z-index:9999` : '';
  const pe = overlay ? 'pointer-events:none' : '';
  const wrap = (html, width, top) => html?.trim() ? `<aside class="bk-ad-slot" aria-label="Advertisement" style="${pos(top)}max-width:${Number(width) || 500}px;margin:1rem auto;padding:0 1rem;box-sizing:border-box;opacity:${opacity};${pe}"><div style="font:12px system-ui,sans-serif;opacity:.7;text-align:center">Advertisement</div>${html}</aside>` : '';
  if (ad.ad_type === 'cse') {
    const search = `<script async src="https://cse.google.com/cse.js?cx=${encodeURIComponent(ad.cx_code)}"></script><div class="gcse-search" data-as_q="${escapeHtml(ad.hpk_cse)}"></div>`;
    return [wrap(search, ad.cse_width_1, ad.cse_top_1), ''];
  }
  if (ad.ad_type === 'afs') {
    const options = JSON.stringify({ pubId: ad.ca_pub_id.replace(/^ca-/, 'partner-'), query: ad.hpk || '' }).replace(/</g, '\\u003c');
    return [wrap(`<div id="afs1"></div><script async src="https://www.google.com/adsense/search/ads.js"></script><script>(function(g,o){g[o]=g[o]||function(){(g[o].q=g[o].q||[]).push(arguments)};g[o].t=1*new Date})(window,'_googCsa');_googCsa('ads',${options},{container:'afs1'});</script>`, ad.display_width_1, ad.display_top_1), ''];
  }
  const loader = `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ad.ca_pub_id)}" crossorigin="anonymous"></script>`;
  const unit = (html, width, top) => (html?.trim() ? wrap(`${html}${/adsbygoogle\s*=/.test(html) ? '' : '<script>(adsbygoogle=window.adsbygoogle||[]).push({})</script>'}`, width, top) : '');
  return [loader + unit(ad.ad_slot_1, ad.display_width_1, ad.display_top_1), unit(ad.ad_slot_2, ad.display_width_2, ad.display_top_2)];
}
