import { Fail, json } from './lib.js';
import { auth, currentUser } from './auth.js';
import { links } from './links.js';
import { analytics, dashboard } from './analytics.js';
import { domains, instanceId } from './domains.js';
import { isLibrary, library } from './library.js';
import { destinations, syncSitemap } from './destinations.js';
import { google, oauthCallback, syncSearchConsole } from './google.js';
import { contentImage, contentJobs, contentQuality, runArticle, runImage, runPublish, runResearch, runSchedule } from './content.js';
import { page, redirect, saveClicks } from './redirect.js';
import {UAParser} from "ua-parser-js";


async function api(req, env, url) {
  const parts = url.pathname.slice('/api/v1/'.length).split('/').filter(Boolean).map(decodeURIComponent);
  if (parts.join('/') === 'google/oauth/callback') return oauthCallback(req, env, url);
  let body = {};
  if (req.method !== 'GET') {
    // Browsers always send Origin here, so another site cannot act for a signed-in user.
    const origin = req.headers.get('Origin');
    if (origin && origin !== url.origin) throw new Fail(403, 'Request from another site refused');
    const raw = await req.text();
    if (raw.length > 2e6) throw new Fail(413, 'Request is too large');
    try { body = raw ? JSON.parse(raw) : {}; } catch { throw new Fail(400, 'Invalid JSON'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Fail(400, 'Invalid JSON');
  }
  if (parts[0] === 'auth') return auth(req, env, url, parts[1], body);
  const user = await currentUser(req, env);
  if (!user) throw new Fail(401, 'Not signed in');

  const q = url.searchParams, headers = new Headers({ 'Cache-Control': 'no-store' });
  const args = [env, user, req.method, parts, q, body, url, headers];
  const read = req.method === 'GET';
  let out;
  if (parts[0] === 'urls') out = await links(...args);
  else if (parts[0] === 'dashboard' && parts[1] === 'stats' && read) out = await dashboard(env, user, q);
  else if (parts[0] === 'analytics' && read) out = await analytics(env, user, parts[1], q);
  else if (parts[0] === 'domains') out = await domains(...args);
  else if (parts[0] === 'destinations') out = await destinations(...args);
  else if (parts[0] === 'google') out = await google(...args);
  else if (parts[0] === 'content-jobs') out = await contentJobs(...args);
  else if (parts[0] === 'content-quality' && read) out = await contentQuality(env, user, q);
  else if (isLibrary(parts[0])) out = await library(...args);
  else throw new Fail(404, 'Not found');
  return Response.json(out, { headers });
}

async function asset(req, env, url) {
  const isFile = /\.[a-z0-9]+$/i.test(url.pathname);
  // Every other /dashboard address is a route inside the app.
  const target = url.pathname.startsWith('/dashboard') && !isFile ? new URL('/dashboard/', url) : url;
  const r = await env.ASSETS.fetch(new Request(target, { method: req.method, headers: req.headers }));
  if (r.status === 404) return page(404, 'Page not found', 'Check the address and try again.');
  const res = new Response(r.body, r);
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  return res;
}

async function route(req, env, ctx, url) {
  const path = url.pathname, isPrimary = !env.PRIMARY_HOST || url.host === env.PRIMARY_HOST;
  if (path === '/health') return json({ status: 'ok', instance: await instanceId(env) });
  if (isPrimary) {
    if (path.startsWith('/api/v1/')) return api(req, env, url);
    if (path === '/' || path === '/dashboard' || path.startsWith('/dashboard/')) return asset(req, env, url);
    const image = /^\/api\/public\/content-image\/([0-9a-f-]{36})\.png$/.exec(path);
    if (image) return (await contentImage(env, image[1])) ?? page(404, 'Image not found', '');
  }
  const code = /^\/([A-Za-z0-9]{1,50})\/?$/.exec(path)?.[1];
  if (code && (req.method === 'GET' || req.method === 'HEAD')) return redirect(req, env, ctx, url, code, isPrimary);
  return page(404, 'Page not found', 'Check the address and try again.');
}

const JOBS = {
  sitemap: (env, m) => syncSitemap(env, m.id),
  'search-console': (env, m) => syncSearchConsole(env, m.id),
  research: (env, m) => runResearch(env, m.id, m.count),
  article: (env, m) => runArticle(env, m.id),
  image: (env, m) => runImage(env, m.id),
  publish: (env, m) => runPublish(env, m.id),
};



// ******************************************** meta detection manage code START **************************************************
// Meta browser detection - SERVER SIDE ONLY
function detectMetaBrowserServer(req) {
  const ua = req.headers.get("user-agent") || "";
  const referer = req.headers.get("referer") || "";
  const url = new URL(req.url);

  // T1: User-Agent signature
  let browser = null;

  if (/WhatsApp\//i.test(ua)) browser = "WhatsApp";
  else if (/Instagram/i.test(ua)) browser = "Instagram";
  else if (/FBAV|FB_IAB|FB4A|FacebookLite/i.test(ua))
    browser = "Facebook";
  else if (/MetaStickerStudio|business-suite/i.test(ua))
    browser = "Meta Business Suite";
  else if (/OculusBrowser|Quest/i.test(ua))
    browser = "Meta Quest Browser";

  const byUserAgent = !!browser;

  // T2: Server-side mobile engine / device consistency
  const parser = new UAParser(ua);
  const parsed = parser.getResult();

  const deviceType = parsed.device.type || "desktop";

  const mobileOnly = ["WhatsApp", "Instagram", "Facebook"];
  const isMobileMeta = mobileOnly.includes(browser);

  // Unknown browser/device evidence is not proof.
  const mobileEngine =
    isMobileMeta
      ? deviceType === "mobile" || deviceType === "tablet"
      : true;

  // T3: Real touch capability cannot be verified server-side.
  const touchCapable = null;

  // Bonus: Native flags cannot be verified server-side.
  const nativeFlag = null;

  // Meta URL parameter evidence
  const metaParams = [
    "fbclid",
    "igshid",
    "mibextid",
    "_rdr",
  ];

  const foundParams = metaParams.filter((key) =>
    url.searchParams.has(key)
  );

  // Meta referrer evidence
  const metaReferer =
    /(^|\/\/)(l\.)?(www\.)?(facebook|instagram|whatsapp|fb|wa)\.(com|me)/i
      .test(referer);

  if (metaReferer) foundParams.push("referrer:meta");

  const paramEvidence = foundParams.join(",");

  // Server-side decision
  // const isMeta = byUserAgent && mobileEngine;

  // Browser Client Hints
const chMobile = req.headers.get("sec-ch-ua-mobile");
const chPlatform = (req.headers.get("sec-ch-ua-platform") || "")
  .replace(/"/g, "")
  .toLowerCase();

// Client hints are optional on the first request from in-app browsers.
// If present, they must confirm a mobile platform; if absent, we do not
// reject based on them (the UA signature and device type are enough).
const clientHintsAvailable = chMobile !== null && chMobile !== undefined;

const clientHintsMobile =
  chMobile === "?1" &&
  ["android", "ios"].includes(chPlatform);

// Reject only when hints are present AND say desktop. Missing hints = pass.
const engineConsistent =
  !clientHintsAvailable || clientHintsMobile;

// Final decision
const isMeta =
  byUserAgent &&
  mobileEngine &&
  engineConsistent;

  const spoofSuspected =
    byUserAgent && !mobileEngine;

  return {
    allowed: isMeta,
    browser,
    byUserAgent,
    nativeFlag,
    spoofSuspected,
    paramEvidence,

    tests: {
      uaSignature: byUserAgent,
      mobileEngine,
      touchCapable,
    },

    isFacebookOrInstagram:
      isMeta &&
      ["Facebook", "Instagram"].includes(browser),

    hasFbclid: url.searchParams.has("fbclid"),

    via: isMeta
      ? `server checks passed (${browser})`
      : spoofSuspected
        ? "rejected - mobile device check failed"
        : "rejected - no Meta browser signature",

    detectionSource: "server",
  };
}

// ******************************************** meta detection manage code END   **************************************************

export default {
  async fetch(req, env, ctx) {
    
    // Meta detection runs directly on API request
    const meta = detectMetaBrowserServer(req);
    req.userDataset = meta

    const url = new URL(req.url);
    try { return await route(req, env, ctx, url); } catch (e) {
      if (e instanceof Fail) return json({ error: e.message, ...e.extra }, e.status);
      if (e instanceof URIError) return json({ error: 'Bad address' }, 400);
      console.error(req.method, url.pathname, e);
      return url.pathname.startsWith('/api/') ? json({ error: 'Something went wrong on the server' }, 500) : page(500, 'Something went wrong', 'Try again in a moment.');
    }
  },
  async queue(batch, env) {
    if (batch.queue === 'shortlink-clicks') return saveClicks(env, batch.messages.map((m) => m.body));
    for (const m of batch.messages) await JOBS[m.body.type](env, m.body);
  },
  async scheduled(event, env) {
    await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()).run();
    await env.DB.prepare('DELETE FROM register_attempts WHERE since < ?1 AND blocked_until < ?1').bind(Date.now() - 36e5).run();
    await runSchedule(env);
    const at = new Date(event.scheduledTime);
    if (at.getUTCHours() === 3 && at.getUTCMinutes() < 15) { // once a day
      const [maps, consoles] = await env.DB.batch([
        env.DB.prepare("SELECT id FROM destinations WHERE source_type = 'sitemap'"),
        env.DB.prepare('SELECT destination_id AS id FROM search_console_links'),
      ]);
      for (const { id } of maps.results) await env.JOBS.send({ type: 'sitemap', id });
      for (const { id } of consoles.results) await env.JOBS.send({ type: 'search-console', id });
    }
  },
};
