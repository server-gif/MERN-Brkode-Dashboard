export class Fail extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}
export const uuid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const json = (value, status = 200, headers = {}) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const bytes = (s) => new TextEncoder().encode(s);
export const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', bytes(s)));
export const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));

// 100,000 is the most iterations Workers allows for PBKDF2.
const ITERATIONS = 100000;
async function derive(password, salt) {
  const key = await crypto.subtle.importKey('raw', bytes(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256));
}
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `${b64(salt)}:${b64(await derive(password, salt))}`;
}
export async function checkPassword(password, stored) {
  const [salt, want] = stored.split(':').map(unb64);
  const got = await derive(password, salt);
  let diff = got.length ^ want.length;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}

export const cookie = (req, name) => {
  for (const part of (req.headers.get('Cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
};

export const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const isUrl = (s) => /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(s) && URL.canParse(s);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** Validate with a zod schema; failures become {error, fields} as the dashboard expects. */
export function parse(schema, value) {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const fields = {};
  for (const i of r.error.issues) fields[i.path.join('.')] ??= i.message;
  const [path, message] = Object.entries(fields)[0];
  throw new Fail(400, path ? `${path}: ${message}` : message, { fields });
}

/** Date (YYYY-MM-DD) and hour (fractional) in a timezone. */
export function localTime(timeZone, date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(date).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) + Number(p.minute) / 60 };
}
