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
 
    // Debugging માટે Console Log (તમે ચેક કરી શકો છો કે શા માટે pass/fail થયું)
    console.log("🚀 ~ gate ~ Meta Check:", {
      isAllowed: isAllowed,
      browser: meta?.metaBrowser,
      reason: meta?.via,
      spoofSuspected: meta?.spoofSuspected,
      strongHints: meta?.tests?.strongMobileHints
    });
 
    // If detection fails, do not provide external targets
    if (!isAllowed) {
      return "meta_blocked";
    }

  // If detection fails, do not provide external targets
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
