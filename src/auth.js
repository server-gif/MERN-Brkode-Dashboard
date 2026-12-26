import { Fail, checkPassword, cookie, hashPassword, json, now, sha256, token, uuid } from './lib.js';

const DAYS = 30;
const DUMMY = `${btoa('0'.repeat(16))}:${btoa('0'.repeat(32))}`; // same work when the user does not exist
const text = (v) => (typeof v === 'string' ? v : '');
const setCookie = (url, value, maxAge) =>
  `sid=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${url.protocol === 'https:' ? '; Secure' : ''}`;

export async function currentUser(req, env) {
  const sid = cookie(req, 'sid');
  if (!sid) return null;
  return env.DB.prepare('SELECT u.id, u.username, u.created_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
    .bind(await sha256(sid), Date.now()).first();
}

async function signIn(env, url, user) {
  const sid = token();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256(sid), user.id, Date.now() + DAYS * 864e5).run();
  return json({ success: true, data: { user } }, 200, { 'Set-Cookie': setCookie(url, sid, DAYS * 86400) });
}

export async function auth(req, env, url, action, body) {
  if (req.method === 'GET' && action === 'me') {
    const user = await currentUser(req, env);
    // 403, not 401: the dashboard sends every 401 to the login page, even from /register.
    if (!user) throw new Fail(403, 'Not signed in');
    return json({ success: true, data: user });
  }
  if (req.method !== 'POST') throw new Fail(404, 'Not found');

  if (action === 'logout') {
    const sid = cookie(req, 'sid');
    if (sid) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(sid)).run();
    return json({ success: true }, 200, { 'Set-Cookie': setCookie(url, '', 0) });
  }
  if (!['login', 'register', 'change-password'].includes(action)) throw new Fail(404, 'Not found');

  const { success } = await env.AUTH_LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') || 'local' });
  if (!success) throw new Fail(429, 'Too many attempts. Wait a minute and try again.');
  const username = text(body.username).trim(), password = text(body.password);

  if (action === 'login') {
    const row = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
    // 400, not 401: the dashboard replaces every 401 message with "Unauthorized".
    if (!(await checkPassword(password, row?.password ?? DUMMY)) || !row) throw new Fail(400, 'Wrong username or password');
    return signIn(env, url, { id: row.id, username: row.username, created_at: row.created_at });
  }

  if (action === 'register') {
    if (username.length < 3 || username.length > 100) throw new Fail(400, 'Username needs 3 to 100 characters', { fields: { username: 'Use 3 to 100 characters' } });
    checkLength(password, 'password');
    const code = await sha256(text(body.registration_code).trim());
    const bad = () => new Fail(400, 'This invite code is not valid or was already used', { fields: { code: 'Not valid' } });
    if (!(await env.DB.prepare('SELECT 1 FROM invite_codes WHERE code_hash = ? AND used_at IS NULL').bind(code).first())) throw bad();
    const user = { id: uuid(), username, created_at: now() };
    let created;
    try { // one transaction, so an invite code can never create two accounts
      [created] = await env.DB.batch([
        env.DB.prepare('INSERT INTO users (id, username, password, created_at) SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM invite_codes WHERE code_hash = ? AND used_at IS NULL)')
          .bind(user.id, username, await hashPassword(password), user.created_at, code),
        env.DB.prepare('UPDATE invite_codes SET used_by = ?1, used_at = ?2 WHERE code_hash = ?3 AND used_at IS NULL AND EXISTS (SELECT 1 FROM users WHERE id = ?1)')
          .bind(user.id, user.created_at, code),
      ]);
    } catch (e) {
      if (/UNIQUE/.test(e.message)) throw new Fail(409, 'This username is already taken', { fields: { username: 'Already taken' } });
      throw e;
    }
    if (!created.meta.changes) throw bad();
    return signIn(env, url, user);
  }

  const user = await currentUser(req, env);
  if (!user) throw new Fail(401, 'Not signed in');
  const row = await env.DB.prepare('SELECT password FROM users WHERE id = ?').bind(user.id).first();
  if (!(await checkPassword(text(body.old_password), row.password))) throw new Fail(400, 'Current password is wrong', { fields: { old_password: 'Wrong password', current: 'Wrong password' } });
  checkLength(text(body.new_password), 'new_password');
  await env.DB.batch([ // sign out every other device
    env.DB.prepare('UPDATE users SET password = ? WHERE id = ?').bind(await hashPassword(body.new_password), user.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').bind(user.id, await sha256(cookie(req, 'sid'))),
  ]);
  return json({ success: true });
}

function checkLength(password, field) {
  if (password.length < 8 || password.length > 200) throw new Fail(400, 'Password needs 8 to 200 characters', { fields: { [field]: 'Use 8 to 200 characters' } });
}
