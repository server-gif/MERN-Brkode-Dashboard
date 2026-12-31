// Networks that rent servers. People rarely browse from them, VPN exits often do.
// Google's own network (15169) and Meta's are left out on purpose, see REVIEWERS.
const CLOUD = new Set([
  16509, 14618, // Amazon
  396982, // Google Cloud
  8075, // Microsoft
  16276, // OVH
  24940, 213230, // Hetzner
  14061, // DigitalOcean
  63949, // Linode / Akamai
  51167, // Contabo
  20473, // Vultr
  12876, // Scaleway
  60781, 28753, // Leaseweb
  9009, 212238, 60068, // M247, Datacamp
  13335, // Cloudflare (WARP and Workers)
  31898, // Oracle
  45102, // Alibaba
  132203, // Tencent
]);

// Meta / Facebook networks. When block_meta is on these go to the fallback URL.
const META = new Set([32934, 63293, 54115, 149642]);

// Ad platforms and search engines that check pages. Non-Meta reviewers always get
// the same page a visitor gets: proxy/datacenter rules never apply to them.
const REVIEWERS = new Set([
  ...META,
  15169, 19527, 36040, 43515, // Google
  8068, // Microsoft / Bing
  13414, 35995, // X
  396986, 138699, // ByteDance / TikTok
  13238, // Yandex
  714, // Apple
]);
export const isReviewerAsn = (asn) => REVIEWERS.has(Number(asn));
export const isCloudAsn = (asn) => CLOUD.has(Number(asn));
const isMetaAsn = (asn) => META.has(Number(asn));

const META_BOT = /facebookexternalhit|facebookcatalog|facebot|meta-external/i;
const PLATFORM_BOT = /googlebot|google-|adsbot|mediapartners|googleother|storebot|apis-google|facebookexternalhit|facebookcatalog|facebot|meta-external|bingbot|bingpreview|adidxbot|msnbot|twitterbot|tiktok(?:spider|bot)|bytespider|pinterestbot|linkedinbot|applebot|yandex(?:bot|direct)|duckduckbot|snap url preview|slackbot|telegrambot|whatsapp\/|discordbot/i;
const BOT = /bot\b|crawl|spider|slurp|preview|curl\/|wget|python-|java\/|go-http|okhttp|axios|node-fetch|headless|phantomjs|puppeteer|playwright|scrapy|httpclient/i;

export function visitor(req) {
  const cf = req.cf ?? {}, h = req.headers, ua = h.get('User-Agent') || '';
  const asn = Number(cf.asn) || null, country = cf.country || null;
  const platformBot = PLATFORM_BOT.test(ua);
  const metaBot = META_BOT.test(ua);
  const tor = country === 'T1', cloud = isCloudAsn(asn);
  const isMeta = metaBot || isMetaAsn(asn);
  const reviewer = platformBot || isReviewerAsn(asn);
  const suspect = [];
  if (!ua) suspect.push('No User-Agent');
  if (!h.get('Accept-Language')) suspect.push('No Accept-Language');
  if (cloud) suspect.push('Datacenter network');
  const is_bot = platformBot || BOT.test(ua) || !ua;
  const is_proxy = !reviewer && (tor || cloud);
  const userData = req.userDataset;
  return {
    ua, asn, country, city: cf.city || null, network: cf.asOrganization || null,
    ip: h.get('CF-Connecting-IP'), device_type: device(ua), os: os(ua), browser: browser(ua),
    isMeta, reviewer, is_bot, is_proxy, proxy_type: is_proxy ? (tor ? 'Tor' : 'Datacenter') : null,
    is_suspect: !is_bot && suspect.length > 0, suspect_reason: !is_bot && suspect.length ? suspect.join(', ') : null,userData,
  };
}
const device = (ua) => (/iPad|Tablet|Silk|Android(?!.*Mobile)/i.test(ua) ? 'tablet' : /Mobi|iPhone|iPod|Android/i.test(ua) ? 'mobile' : 'desktop');
const first = (table) => (ua) => table.find(([re]) => re.test(ua))?.[1] ?? null;
const os = first([[/iPhone|iPad|iPod/, 'iOS'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/CrOS/, 'ChromeOS'], [/Mac OS X/, 'macOS'], [/Linux/, 'Linux']]);
const browser = first([[/FBAN|FBAV/, 'Facebook app'], [/Instagram/, 'Instagram app'], [/musical_ly|TikTok/i, 'TikTok app'], [/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]);

/** First rule the visitor fails, or 'allowed'. */
export function gate(rules, v, url) {
  //// device check
  const devices = rules.devices ?? [];
  if (devices.length && !devices.includes('all') && !devices.includes(v.device_type)) return 'device_not_allowed';

  const geo = rules.geo_targeting;
  if (geo?.enabled && geo.countries?.length && geo.countries.includes(v.country) !== (geo.action === 'allow')) return 'geo_not_allowed';

  // Datacenter block configuration
  const dc = rules.datacenter_block;

  if (dc?.enabled) {
    const asn = Number(v.asn);

    // Meta network block
    if (dc.block_meta && v.isMeta) {
      return "meta_blocked";
    }

    // Reviewers bypass datacenter checks
    if (!v.reviewer) {

      // Cloud / Datacenter ASN block
      if (dc.block_cloud && isCloudAsn(asn)) {
        return "datacenter_blocked";
      }

      // Custom ASN block
      const extraASNs = (dc.extra_asns ?? []).map(Number);

      if (extraASNs.includes(asn)) {
        return "datacenter_blocked";
      }
    }
  }


  // Reviewers and ad crawlers always see what visitors see: bypass the rest of the gate.
  if (v.reviewer) return 'allowed';
  // Paid traffic filter: only clicks carrying the marker reach the money page.
  const pf = rules.paid_filter;
  if (pf?.enabled && pf.marker_key) {
    const ok = url && url.searchParams.get(pf.marker_key) === pf.marker_value;
    if (!ok) return 'paid_filter';
  }

  // Meta detection only applies when the paid filter (cloaking) is active.
  // Without it the link is a normal redirect and non-Meta traffic must pass.
  if (pf?.enabled) {
    // 2. Meta detection checks
    const meta = v?.userData;
    // નવી અને સરળ Condition Check:
    // 1. meta.allowed true હોવું જોઈએ (જેમાં Mobile Hints, UA, અને Meta Evidence ચેક થઈ ચૂક્યા છે)
    // 2. meta.metaBrowser ચોક્કસપણે Facebook, Instagram કે WhatsApp હોવું જોઈએ
    const isAllowed = meta?.allowed === true && ["Facebook", "Instagram", "WhatsApp"].includes(meta?.metaBrowser);

  // // If detection fails, do not provide external targets
  if (!isAllowed) {
    return "meta_blocked";
  }
  }

  // Bot detection: bots go to the fallback URL.
  if (rules.bot_detection !== false && v.is_bot) return 'bot_detected';
  const proxy = rules.proxy_detection;
  if (proxy?.enabled && proxy.action !== 'allow' && v.is_proxy) return 'proxy_detected';
  return 'allowed';
}



// Helper for local/production secret
async function getSecret(env) {
  if (!env.SECRETS) {
    if (!globalThis.__localSecret) {
      globalThis.__localSecret = 'local-dev-secret-' + crypto.randomUUID();
    }
    return globalThis.__localSecret;
  }
  let secret = await env.SECRETS.get('handshake_secret');
  if (!secret) {
    secret = crypto.randomUUID() + crypto.randomUUID();
    await env.SECRETS.put('handshake_secret', secret);
  }
  return secret;
}

export async function makeHandshake(env, link, req) {
  try {
    const secret = await getSecret(env);
    const ip = req.headers.get('CF-Connecting-IP') || '127.0.0.1';
    const exp = Date.now() + 10 * 60 * 1000; // 10 min valid
    const payload = `${link.id}.${exp}.${ip}`;
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
    const sigHex = [...new Uint8Array(sig)]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `${exp}.${sigHex}`;
  } catch (e) {
    console.error('handshake fail', e);
    return '';
  }
}

export async function verifyHandshake(env, token, linkId, ip) {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [expStr, sigHex] = parts;
  const exp = Number(expStr);
  if (!exp || Date.now() > exp) return false;

  const secret = await getSecret(env);
  const payload = `${linkId}.${exp}.${ip}`;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const expected = [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return expected === sigHex;
}

// ✅ API: Render Data (Called by destination site)
export async function publicRender(req, env, url, configId) {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  };
  const ip = req.headers.get('CF-Connecting-IP') || '';

  // 1. Link data fetch કરો
  const linkRow = await env.DB.prepare(`
    SELECT l.id, l.user_id, l.rules, l.fallback_config,
           r.enabled AS routing, r.param_key, r.param_value,
           r.handshake_mode, r.ad_config_id, r.asset_pool_id, r.template_ids,
           r.auto_refresh_enabled, r.auto_refresh_min, r.auto_refresh_max,
           r.ad_delay_enabled, r.ad_delay_min, r.ad_delay_max,
           a.data AS ad_data, s.data AS asset_data,
           (SELECT t.data FROM templates t WHERE t.user_id = l.user_id AND t.id IN (
             SELECT value FROM json_each(r.template_ids)
           ) ORDER BY COALESCE(t.is_default, 0) DESC, RANDOM() LIMIT 1) AS template_data
    FROM links l LEFT JOIN link_routing r ON r.link_id = l.id
    LEFT JOIN ad_configs a ON a.id = r.ad_config_id
    LEFT JOIN assets s ON s.id = r.asset_pool_id
    WHERE l.id = ? AND l.is_active = 1`).bind(configId).first();

  if (!linkRow) {
    console.log('[API] Link not found:', configId);
    return Response.json({ error: 'not found' }, { status: 404, headers });
  }

  const link = {
    ...linkRow,
    rules: JSON.parse(linkRow.rules),
    fallback_config: JSON.parse(linkRow.fallback_config || '{}'),
    template_ids: JSON.parse(linkRow.template_ids || '[]'),
  };

  // 2. Handshake verify
  const bkt = url.searchParams.get('t') || '';
  if (link.handshake_mode && !(await verifyHandshake(env, bkt, configId, ip))) {
    return Response.json(
      { error: 'blocked', redirect_url: link.fallback_config.global_fallback_url || null },
      { status: 403, headers }
    );
  }

  // 3. Meta UA verify
  const ua = req.headers.get('User-Agent') || '';
  const isMetaUA = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp\//i.test(ua);
  if (!isMetaUA) {
    return Response.json(
      { error: 'not meta', redirect_url: link.fallback_config.global_fallback_url || null },
      { status: 403, headers }
    );
  }

  // 4. Ad Config parse કરો
  let adConfig = null;
  if (linkRow.ad_data) {
    try {
      adConfig = JSON.parse(linkRow.ad_data);
      console.log('[API] Ad Config loaded:', {
        ca_pub_id: adConfig.ca_pub_id,
        has_slot_1: !!adConfig.ad_slot_1,
        has_slot_2: !!adConfig.ad_slot_2,
        opacity: adConfig.opacity,
        ad_type: adConfig.ad_type || 'default'
      });
    } catch (e) {
      console.error('[API] Failed to parse ad_data:', e);
    }
  } else {
    console.log('[API] No ad_data found for this link');
  }

  // 5. Assets parse
  const pack = linkRow.asset_data ? JSON.parse(linkRow.asset_data) : {};
  const tpl = linkRow.template_data ? JSON.parse(linkRow.template_data) : null;

  // 6. Auto-refresh check
  const isAutoRefreshOn = (link.auto_refresh_enabled === 1 || link.auto_refresh_enabled === true);

  // 7. Response બનાવો
  const response = {
    template: tpl ? { html_content: tpl.html_content } : null,
    assets: {
      title: (pack.titles || [])[0] || '',
      image: (pack.images || [])[0] || '',
    },
    ad_config: adConfig,  // ← અહીં ad_config આવવું જોઈએ
    ad_delay: link.ad_delay_enabled
      ? { enabled: true, min: link.ad_delay_min || 3, max: link.ad_delay_max || 8 }
      : null,
    auto_refresh: isAutoRefreshOn
      ? {
          enabled: true,
          min: link.auto_refresh_min || 5,
          max: link.auto_refresh_max || 15,
          config_id: configId,
        }
      : null,
  };

  return Response.json(response, { headers });
}

// ✅ API: Next Clean URL (For auto-refresh)
export async function nextCleanUrl(env, url, configId) {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const r = await env.DB.prepare(`
    SELECT d.url FROM destination_urls d
    JOIN link_routing r ON r.destination_pool_id = d.destination_id
    WHERE r.link_id = ? ORDER BY RANDOM() LIMIT 1`).bind(configId).first();

  const t = r ? new URL(r.url) : null;
  if (t) {
    t.searchParams.set('design', 'mojok');
    t.searchParams.set('cid', configId);
  }

  return Response.json(
    { redirect_url: t ? t.href : null },
    { headers }
  );
}