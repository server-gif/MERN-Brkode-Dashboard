import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { PC, PHONE, start } from './helper.mjs';

let t, api;
before(async () => { t = await start(); api = await t.signUp('anna'); });
after(() => t.stop());

const FB_APP = 'Mozilla/5.0 (Linux; Android 12; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 FBAN/FB4A FBAV/400.0.0.0';

test('paid + Meta + routing shows overlay template (not redirect)', async () => {
  const d = (await api('POST', 'destinations', { name: 'site', source_type: 'manual', urls: ['https://site.test/a'] })).body;
  const tpl = (await api('POST', 'templates', { name: 'overlay-tpl', html_content: '<h1>OVERLAY {{TITLE}}</h1>', is_default: true })).body;
  const pack = (await api('POST', 'assets', { name: 'p', titles: ['MyTitle'] })).body;
  const adBody = { name: 'ad', ad_type: 'slot', ca_pub_id: 'ca-pub-1234567890', ad_slot_1: '<ins class="adsbygoogle"></ins>', opacity: 10 };
  const ad = (await api('POST', 'ad-configs', adBody)).body;

  const l = await (await api('POST', 'urls', {
    original_url: 'https://site.test/real',
    custom_alias: 'paidmeta',
    rules: { paid_filter: { enabled: true, marker_key: 'utm_medium', marker_value: 'paid' } },
    fallback_config: { global_fallback_url: 'https://site.test/fallback' },
  })).body.data;

  await api('POST', `urls/${l.id}/arbitrage`, {
    enabled: true, destination_pool_id: d.id,
    template_ids: [tpl.id], asset_pool_id: pack.id, ad_config_id: ad.id,
    ad_delay_enabled: true, ad_delay_min: 5, ad_delay_max: 10,
  });

  // 1. No marker -> global fallback
  const r1 = await t.fetch('/paidmeta', { ua: FB_APP });
  assert.equal(r1.status, 302);
  assert.equal(r1.headers.get('Location'), 'https://site.test/fallback');

  // 2. Marker + non-Meta (PC) -> global fallback (cloaking requires Meta)
  const r2 = await t.fetch('/paidmeta?utm_medium=paid', { ua: PC });
  assert.equal(r2.status, 302);
  assert.equal(r2.headers.get('Location'), 'https://site.test/fallback');

  // 3. Marker + Meta in-app browser -> overlay template shown (200, not 302)
  const r3 = await t.fetch('/paidmeta?utm_medium=paid', { ua: FB_APP });
  assert.equal(r3.status, 200, 'Expected overlay page, got redirect');
  const html3 = await r3.text();
  assert.match(html3, /OVERLAY MyTitle/, 'Overlay template should be rendered');
  assert.match(html3, /Advertisement/, 'Ad should be present');
  // Ad overlay: position fixed + low opacity
  assert.match(html3, /position:fixed/, 'Ad should be overlaid (position:fixed)');
  assert.match(html3, /opacity:0\.1/, 'Ad should have low opacity for overlay');
  // ad_delay script: pointer-events:none initially, unlocked after delay
  assert.match(html3, /pointer-events:none/, 'Ad should start non-clickable');
  assert.match(html3, /bk-ad-slot/, 'Ad wrapper should have bk-ad-slot class');
  assert.match(html3, /setTimeout/, 'ad_delay script should be present');

  // 4. Direct trigger param (gas=mrd) without paid filter also works
  const l2 = await (await api('POST', 'urls', {
    original_url: 'https://site.test/real2',
    custom_alias: 'trigger',
  })).body.data;
  await api('POST', `urls/${l2.id}/arbitrage`, {
    enabled: true, destination_pool_id: d.id,
    template_ids: [tpl.id], asset_pool_id: pack.id, ad_config_id: ad.id,
  });
  const r4 = await t.fetch('/trigger?gas=mrd', { ua: FB_APP });
  assert.equal(r4.status, 200);
  const html4 = await r4.text();
  assert.match(html4, /OVERLAY/);
});
