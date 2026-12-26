import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';

const root = fileURLToPath(new URL('..', import.meta.url));
export const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
export const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
export const REVIEWER = 'facebookexternalhit/1.1';

/** A real local D1, KV and R2 in a temporary folder. Queues are captured in `sent`. */
export async function start(vars = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shortlink-test-'));
  execFileSync(process.execPath, [path.join(root, 'node_modules/wrangler/bin/wrangler.js'), 'd1', 'migrations', 'apply', 'shortlink', '--local', '--persist-to', dir], { cwd: root, stdio: 'pipe' });
  const proxy = await getPlatformProxy({ configPath: path.join(root, 'wrangler.jsonc'), persist: { path: path.join(dir, 'v3') } });
  const sent = [], waiting = [];
  const env = { ...proxy.env, AUTH_LIMIT: { limit: async () => ({ success: true }) }, CLICKS: { send: async (m) => sent.push(['shortlink-clicks', m]) }, JOBS: { send: async (m) => sent.push(['shortlink-jobs', m]) }, ...vars };
  const ctx = { waitUntil: (p) => waiting.push(p) };
  const t = {
    env, sent,
    async fetch(address, { cf = { country: 'IN', asn: 55836 }, ua = PC, ...init } = {}) {
      const req = new Request(new URL(address, 'https://app.test'), { redirect: 'manual', ...init, headers: { 'User-Agent': ua, 'Accept-Language': 'en', 'CF-Connecting-IP': '1.2.3.4', ...init.headers } });
      Object.defineProperty(req, 'cf', { value: cf });
      const res = await worker.fetch(req, env, ctx);
      while (waiting.length) await waiting.pop();
      return res;
    },
    async drain() {
      while (sent.length) { const [queue, body] = sent.shift(); await worker.queue({ queue, messages: [{ body }] }, env); }
    },
    cron: (scheduledTime = Date.now()) => worker.scheduled({ scheduledTime }, env),
    async signUp(username) {
      const code = `code-${username}`;
      await env.DB.prepare("INSERT INTO invite_codes (code_hash, created_at) VALUES (?, 'x')").bind(createHash('sha256').update(code).digest('hex')).run();
      const res = await t.fetch('/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ username, password: 'password1', registration_code: code }) });
      const Cookie = res.headers.get('Set-Cookie').split(';')[0];
      return async (method, address, body) => {
        const r = await t.fetch(`/api/v1/${address}`, { method, headers: { Cookie }, body: body && JSON.stringify(body) });
        return { status: r.status, body: await r.json(), headers: r.headers };
      };
    },
    async stop() { await proxy.dispose(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); },
  };
  return t;
}
