// npm run invite            one invite code for the local database
// npm run invite -- --remote   the same for the live database
import { createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const code = randomBytes(9).toString('base64url');
const sql = `INSERT INTO invite_codes (code_hash, created_at) VALUES ('${createHash('sha256').update(code).digest('hex')}', '${new Date().toISOString()}')`;
const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
const r = spawnSync(process.execPath, [wrangler, 'd1', 'execute', 'shortlink', process.argv.includes('--remote') ? '--remote' : '--local', '--command', sql], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' });
if (r.status !== 0) { console.error(r.stdout + r.stderr); process.exit(1); }
console.log(`Invite code (works once): ${code}`);
