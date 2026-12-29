import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { PC, PHONE, REVIEWER, start } from './helper.mjs';
let t, api;
before(async () => { t = await start(); api = await t.signUp('anna'); });
after(() => t.stop());
const AWS = { country: 'US', asn: 16509 }, META = { country: 'US', asn: 32934 };
const make = async (extra = {}) => { const r = await api('POST', 'urls', { original_url: 'https://site.test/real', ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.data; };
const visit = async (code, o) => { const r = await t.fetch(`/${code}`, o); return [r.status, r.headers.get('Location')]; };
const REAL = [302, 'https://site.test/real'];

test('create, find, edit, toggle, delete', async () => {
  const l = await make();
  assert.match(l.short_code, /^[a-z0-9]{6}$/);
  assert.deepEqual(await visit(l.short_code), REAL);
  await api('PUT', `urls/${l.id}`, { original_url: 'https://site.test/new', custom_alias: 'promo' });
  assert.deepEqual(await visit('promo'), [302, 'https://site.test/new']);
  assert.equal((await visit(l.short_code))[0], 404);
  await api('PUT', `urls/${l.id}/toggle`, { is_active: false });
  assert.equal((await visit('promo'))[0], 410);
  assert.equal((await api('GET', 'urls?search=PROMO')).body.pagination.total, 1);
  await api('DELETE', `urls/${l.id}`);
  assert.equal((await visit('promo'))[0], 404);
});
test('alias rules and expiry', async () => {
  await make({ custom_alias: 'dup' });
  assert.equal((await api('POST', 'urls', { original_url: 'https://a.test', custom_alias: 'dup' })).body.fields.custom_alias, 'Already taken');
  assert.equal((await api('POST', 'urls', { original_url: 'https://a.test', custom_alias: 'dashboard' })).status, 400);
  assert.equal((await api('POST', 'urls', { original_url: 'javascript:alert(1)' })).status, 400);
  const l = await make({ expires_at: '2020-01-01T00:00:00Z' });
  assert.equal((await visit(l.short_code))[0], 410);
});
test('device and country rules with every fallback', async () => {
  const mobile = { devices: ['mobile'] };
  const qr = await make({ rules: mobile, fallback_config: { wrong_device: { action: 'show_qr' } } });
  const r = await t.fetch(`/${qr.short_code}`, { ua: PC });
  assert.match(await r.text(), /<svg/);
  assert.deepEqual(await visit(qr.short_code, { ua: PHONE }), REAL);
  const geo = { geo_targeting: { enabled: true, countries: ['IN'], action: 'allow' } };
  const g = await make({ rules: geo, fallback_config: { wrong_geo: { action: 'redirect', url: 'https://site.test/other' } } });
  assert.deepEqual(await visit(g.short_code), REAL);
  assert.deepEqual(await visit(g.short_code, { cf: { country: 'US' } }), [302, 'https://site.test/other']);
  const b = await make({ rules: { geo_targeting: { enabled: true, countries: ['US'], action: 'block' } }, fallback_config: { wrong_geo: { action: 'block', message: '<b>no</b>' } } });
  const page = await t.fetch(`/${b.short_code}`, { cf: { country: 'US' } });
  assert.equal(page.status, 403); assert.match(await page.text(), /&lt;b&gt;no/);
  const f = await make({ rules: mobile, fallback_config: { global_fallback_url: 'https://site.test/all' } });
  assert.deepEqual(await visit(f.short_code), [302, 'https://site.test/all']);
});
test('ad reviewers and crawlers always get what visitors get', async () => {
  const l = await make({
    rules: { proxy_detection: { enabled: true, action: 'block' }, datacenter_block: { enabled: true, block_cloud: true, extra_asns: '64500' } },
    fallback_config: { global_fallback_url: 'https://site.test/decoy' },
  });
  assert.deepEqual(await visit(l.short_code), REAL);
  assert.deepEqual(await visit(l.short_code, { ua: REVIEWER, cf: META }), REAL);
  assert.deepEqual(await visit(l.short_code, { ua: PHONE, cf: META }), REAL);
  assert.deepEqual(await visit(l.short_code, { ua: 'AdsBot-Google (+http://www.google.com/adsbot.html)', cf: AWS }), REAL);
  // others on rented servers get the block page, never the fallback URL
  assert.deepEqual(await visit(l.short_code, { cf: AWS }), [403, null]);
  assert.deepEqual(await visit(l.short_code, { cf: { country: 'IN', asn: 64500 } }), [403, null]);
  assert.deepEqual(await visit(l.short_code, { cf: { country: 'T1', asn: 1 } }), [403, null]);
});
test('section 2 protection settings are accepted and enforced', async () => {
  const post = async (rules) => (await api('POST', 'urls', { original_url: 'https://a.test', rules })).status;
  // These are now allowed by policy.
  assert.equal(await post({ datacenter_block: { enabled: true, block_meta: true } }), 200);
  assert.equal(await post({ datacenter_block: { enabled: true, extra_asns: '32934, 63293' } }), 200);
  // Paid traffic filter still needs its marker key/value.
  assert.equal(await post({ paid_filter: { enabled: true } }), 400);
  assert.equal(await post({ paid_filter: { enabled: true, marker_key: 'gclid', marker_value: 'x' } }), 200);
  // Proxy redirect still needs a fallback URL.
  assert.equal(await post({ proxy_detection: { enabled: true, action: 'redirect' } }), 400);
  assert.equal(await post({ proxy_detection: { enabled: true, action: 'redirect', fallback_url: 'https://site.test/fb' } }), 200);
  // Behaviour: Meta crawlers and unmarked paid traffic go to the global fallback.
  const l = await make({
    rules: { datacenter_block: { enabled: true, block_meta: true }, paid_filter: { enabled: true, marker_key: 'gclid', marker_value: '123' } },
    fallback_config: { global_fallback_url: 'https://site.test/clean' },
  });
  assert.deepEqual(await visit(l.short_code, { ua: REVIEWER, cf: META }), [302, 'https://site.test/clean']);
  assert.deepEqual(await visit(l.short_code), [302, 'https://site.test/clean']); // no gclid marker
  // Non-Meta browser with the marker still goes to the fallback (cloaking requires Meta).
  assert.deepEqual(await visit(`${l.short_code}?gclid=123`), [302, 'https://site.test/clean']);
  // A real Meta in-app browser with the marker reaches the destination.
  const FB_APP = 'Mozilla/5.0 (Linux; Android 12; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 FBAN/FB4A FBAV/400.0.0.0';
  assert.deepEqual(await visit(`${l.short_code}?gclid=123`, { ua: FB_APP }), REAL);
});
test('pool redirect, landing page and overlay options', async () => {
  const d = (await api('POST', 'destinations', { name: 'site', source_type: 'manual', urls: ['https://site.test/a', 'https://site.test/b'] })).body;
  assert.equal(d.urls.length, 2);
  const l = await make({ custom_alias: 'pool' });
  assert.deepEqual((await api('GET', `urls/${l.id}/arbitrage`)).body, {
    id: '', enabled: false, param_key: 'gas', param_value: 'mrd', referrer_whitelist: [],
    auto_refresh_enabled: false, auto_refresh_min: 5, auto_refresh_max: 15,
    ad_delay_enabled: false, ad_delay_min: 3, ad_delay_max: 8, handshake_mode: 'monitor',
  });
  await visit('pool'); // cached before routing exists: saving must clear it
  const base = { enabled: true, destination_pool_id: d.id };
  // Overlay/handshake options are now accepted.
  for (const ok of [{ auto_refresh_enabled: true }, { handshake_mode: 'enforce' }, { referrer_whitelist: ['facebook.com'] }, { ad_delay_enabled: true }]) {
    assert.equal((await api('POST', `urls/${l.id}/arbitrage`, { ...base, ...ok })).status, 200);
  }
  assert.equal((await api('POST', `urls/${l.id}/arbitrage`, base)).status, 200);
  assert.match((await visit('pool'))[1], /site\.test\/[ab]$/);
  const tpl = (await api('POST', 'templates', { name: 't', html_content: '<h1>{{TITLE}}</h1>', is_default: true })).body;
  const pack = (await api('POST', 'assets', { name: 'p', titles: ['A < B $& x'] })).body;
  const adBody = { name: 'ad', ad_type: 'slot', ca_pub_id: 'ca-pub-1234567890', ad_slot_1: '<ins class="adsbygoogle"></ins>' };
  assert.equal((await api('POST', 'ad-configs', { ...adBody, opacity: 0 })).status, 200);
  const ad = (await api('POST', 'ad-configs', { ...adBody, opacity: 100 })).body;
  await api('POST', `urls/${l.id}/arbitrage`, { ...base, template_ids: [tpl.id], asset_pool_id: pack.id, ad_config_id: ad.id });
  const pages = await Promise.all([{}, { ua: REVIEWER, cf: META }].map(async (o) => { const r = await t.fetch('/pool', o); return [r, (await r.text()).replace(/site\.test\/[ab]/g, 'X')]; }));
  assert.equal(pages[0][1], pages[1][1]);
  assert.match(pages[0][1], /<h1>A &lt; B \$&amp; x<\/h1>/);
  assert.match(pages[0][1], /Advertisement/); assert.match(pages[0][1], /Continue to site\.test/);
  assert.match(pages[0][0].headers.get('Content-Security-Policy'), /^sandbox (?!.*same-origin)/);
  await api('DELETE', `destinations/${d.id}`); await api('DELETE', `urls/${l.id}/arbitrage`);
  assert.deepEqual(await visit('pool'), REAL);
});
