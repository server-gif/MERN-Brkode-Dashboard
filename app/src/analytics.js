import { Fail } from './lib.js';

const DAY = 864e5, HALF_HOUR = 18e5, HOUR = 36e5;
const pct = (n, total) => (total ? (n / total) * 100 : 0);
const COUNTS = `COUNT(*) AS total, COUNT(DISTINCT visitor) AS visitors, COALESCE(SUM(is_proxy),0) AS proxy, COALESCE(SUM(is_bot),0) AS bot,
  COALESCE(SUM(is_suspect),0) AS suspect, COALESCE(SUM(device_type='mobile'),0) AS mobile, COALESCE(SUM(device_type='desktop'),0) AS desktop, COALESCE(SUM(device_type='tablet'),0) AS tablet`;

/** Days are UTC. */
export async function dashboard(env, user, q) {
  const today = Math.floor(Date.now() / DAY) * DAY;
  const [from, to] = { today: [today, today + DAY], yesterday: [today - DAY, today], '30d': [today - 29 * DAY, today + DAY] }[q.get('range')] ?? [today - 6 * DAY, today + DAY];
  const date = (t) => new Date(t).toISOString().slice(0, 10);
  const [links, stats, daily] = await env.DB.batch([
    env.DB.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(is_active),0) AS active FROM links WHERE user_id = ?').bind(user.id),
    env.DB.prepare(`SELECT ${COUNTS} FROM clicks WHERE user_id = ? AND ts >= ? AND ts < ?`).bind(user.id, from, to),
    env.DB.prepare('SELECT date, SUM(clicks) AS clicks FROM click_daily WHERE user_id = ? AND date >= ? AND date < ? GROUP BY date').bind(user.id, date(from), date(to)),
  ]);
  const l = links.results[0], s = stats.results[0], by = new Map(daily.results.map((r) => [r.date, r.clicks]));
  const series = [];
  for (let t = from; t < to; t += DAY) series.push({ date: date(t), clicks: by.get(date(t)) ?? 0 });
  return { data: {
    total_links: l.total, active_links: l.active, total_clicks: s.total, unique_visitors: s.visitors,
    proxy_percentage: pct(s.proxy, s.total), suspect_percentage: pct(s.suspect, s.total),
    clicks_7_days: series, device_distribution: { mobile: s.mobile, desktop: s.desktop, tablet: s.tablet },
  } };
}

export async function analytics(env, user, code, q) {
  const link = await env.DB.prepare('SELECT id FROM links WHERE short_code = ? AND user_id = ?').bind(code ?? '', user.id).first();
  if (!link) throw new Fail(404, 'Link not found');
  const since = Date.now() - Math.min(365, Math.max(1, parseInt(q.get('days'), 10) || 30)) * DAY;
  const query = (sql) => env.DB.prepare(sql).bind(link.id, since), W = 'FROM clicks WHERE link_id = ? AND ts >= ?';
  const blocked = "SUM(reason <> 'allowed') AS blocked_clicks";
  const [stats, countries, gates, domains, campaigns, recent] = (await env.DB.batch([
    query(`SELECT ${COUNTS} ${W}`),
    query(`SELECT COALESCE(country,'') AS country, COUNT(*) AS clicks ${W} GROUP BY country ORDER BY clicks DESC LIMIT 10`),
    query(`SELECT 'redirect' AS layer, reason, COUNT(*) AS clicks ${W} GROUP BY reason`),
    query(`SELECT host, COUNT(*) AS clicks, ${blocked} ${W} GROUP BY host ORDER BY clicks DESC LIMIT 20`),
    query(`SELECT campaign_id, COUNT(*) AS clicks, ${blocked} ${W} AND campaign_id IS NOT NULL GROUP BY campaign_id ORDER BY clicks DESC LIMIT 20`),
    query(`SELECT * ${W} ORDER BY ts DESC LIMIT 50`),
  ])).map((r) => r.results);
  const s = stats[0];
  return { data: {
    stats: {
      total_clicks: s.total, unique_visitors: s.visitors, proxy_clicks: s.proxy, proxy_percentage: pct(s.proxy, s.total),
      bot_clicks: s.bot, bot_percentage: pct(s.bot, s.total), suspect_clicks: s.suspect, suspect_percentage: pct(s.suspect, s.total),
      mobile_clicks: s.mobile, desktop_clicks: s.desktop, tablet_clicks: s.tablet,
    },
    top_countries: countries, gate_funnel: gates, domains, campaigns,
    recent_clicks: recent.map(({ user_id, link_id, visitor, ts, ...c }) => ({ ...c, clicked_at: new Date(ts).toISOString(), is_proxy: !!c.is_proxy, is_bot: !!c.is_bot, is_suspect: !!c.is_suspect })),
  } };
}

/** Clicks per hostname over 24 rolling hours, compared with the 24 before. */
export async function domainActivity(env, user, t = Date.now()) {
  const bin = Math.floor(t / HALF_HOUR), startHour = Math.floor(t / HOUR) - 23;
  const { results } = await env.DB.prepare(`SELECT host, ts / ${HALF_HOUR} AS bin, COUNT(*) AS n, MAX(ts) AS last FROM clicks WHERE user_id = ? AND ts >= ? GROUP BY host, bin`)
    .bind(user.id, (startHour - 25) * HOUR).all();
  const hosts = new Map();
  for (const { host, bin: b, n, last } of results) {
    const h = hosts.get(host) ?? { host, clicks_24h: 0, clicks_prev_24h: 0, recent_clicks: 0, baseline_clicks: 0, last: 0, hourly: Array(24).fill(0), hourly_start: new Date(startHour * HOUR).toISOString() };
    hosts.set(host, h);
    const hour = Math.floor(b / 2) - startHour;
    if (hour >= 0) { h.clicks_24h += n; h.hourly[Math.min(hour, 23)] += n; } else if (hour >= -24) h.clicks_prev_24h += n;
    if (b === bin - 1) h.recent_clicks = n;
    if (b === bin - 49) h.baseline_clicks = n;
    h.last = Math.max(h.last, last);
  }
  return { data: { hosts: [...hosts.values()].map(({ last, ...h }) => ({
    ...h, last_click_at: new Date(last).toISOString(),
    // Below 10 clicks a drop is just noise.
    status: h.baseline_clicks >= 10 && h.recent_clicks < h.baseline_clicks / 5 ? 'dropped' : t - last < HOUR ? 'active' : h.clicks_24h ? 'quiet' : 'idle',
  })) } };
}
