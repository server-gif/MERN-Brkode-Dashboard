import { z } from 'zod';
import { Fail, isUrl, now, parse, uuid } from './lib.js';

const name = z.string().trim().min(1, 'Name is required').max(200);
const lines = z.array(z.string().trim().min(1).max(1000)).max(500).default([]);
const urls = z.array(z.string().trim().refine(isUrl, 'Every line must be a full URL')).max(500).default([]);
const px = z.number().int().min(0).max(5000);
const s = (max) => z.string().max(max).default('');

const KINDS = {
  assets: { table: 'assets', schema: z.object({ name, titles: lines, media_titles: lines, images: urls, videos: urls }) },
  templates: {
    table: 'templates',
    schema: z.object({ name, html_content: z.string().trim().min(1, 'The template needs some HTML').max(500000), thumbnail_url: z.string().trim().refine((u) => !u || isUrl(u), 'Enter a full URL').default(''), is_default: z.boolean().default(false) }),
  },
  'ad-configs': {
    table: 'ad_configs',
    schema: z.object({
      name, ad_type: z.enum(['slot', 'cse', 'afs']), ca_pub_id: z.string().trim().regex(/^ca-pub-\d{6,}$/, 'Looks like ca-pub-1234567890123456'),
      opacity: z.number().int().min(0).max(100).default(100),
      ad_slot_1: s(20000), ad_slot_2: s(20000), display_width_1: px.default(500), display_width_2: px.default(500), display_top_1: px.default(5), display_top_2: s(50),
      cx_code: s(200), hpk: s(500), hpk_cse: s(500), cse_width_1: px.default(600), cse_width_2: px.default(600), cse_top_1: px.default(7), cse_top_2: s(50),
    }).refine((a) => a.ad_type !== 'cse' || a.cx_code, { path: ['cx_code'], message: 'Custom Search Engine ID is required' })
      .refine((a) => a.ad_type !== 'slot' || a.ad_slot_1.trim(), { path: ['ad_slot_1'], message: 'Add the AdSense unit HTML' }),
  },
};
export const isLibrary = (kind) => Object.hasOwn(KINDS, kind);
const shape = (r) => ({ ...JSON.parse(r.data), id: r.id, created_at: r.created_at, ...('is_default' in r ? { is_default: !!r.is_default } : {}) });

export async function library(env, user, method, [kind, id], _q, body) {
  const { table, schema } = KINDS[kind];
  if (!id && method === 'GET') return (await env.DB.prepare(`SELECT * FROM ${table} WHERE user_id = ? ORDER BY created_at DESC`).bind(user.id).all()).results.map(shape);
  if (id && !(await env.DB.prepare(`SELECT 1 FROM ${table} WHERE id = ? AND user_id = ?`).bind(id, user.id).first())) throw new Fail(404, 'Not found');
  if (id && method === 'DELETE') { await env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run(); return { success: true }; }
  if (method !== (id ? 'PUT' : 'POST')) throw new Fail(404, 'Not found');

  const v = parse(schema, body), key = id ?? uuid(), data = JSON.stringify(v);
  const todo = [id
    ? env.DB.prepare(`UPDATE ${table} SET name = ?, data = ? WHERE id = ?`).bind(v.name, data, id)
    : env.DB.prepare(`INSERT INTO ${table} (id, user_id, name, data, created_at) VALUES (?,?,?,?,?)`).bind(key, user.id, v.name, data, now())];
  if (kind === 'templates') todo.push(v.is_default
    ? env.DB.prepare('UPDATE templates SET is_default = (id = ?) WHERE user_id = ?').bind(key, user.id)
    : env.DB.prepare('UPDATE templates SET is_default = 0 WHERE id = ?').bind(key));
  await env.DB.batch(todo);
  return shape(await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(key).first());
}
