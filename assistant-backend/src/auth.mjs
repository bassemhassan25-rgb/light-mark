const encoder = new TextEncoder(), decoder = new TextDecoder();
export const now = () => Math.floor(Date.now() / 1000);
export function b64(bytes) { return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''); }
export function unb64(value) { return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)); }
export const random = (size = 24) => b64(crypto.getRandomValues(new Uint8Array(size)));
export async function digest(text) { return b64(await crypto.subtle.digest('SHA-256', encoder.encode(text))); }
export function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i); return diff === 0;
}
async function hmacKey(env) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) throw new Error('Service configuration incomplete');
  return crypto.subtle.importKey('raw', encoder.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
export async function mac(env, text) { return b64(await crypto.subtle.sign('HMAC', await hmacKey(env), encoder.encode(text))); }
export async function issue(env, role = 'visitor') {
  const payload = { id: random(), role, issued: now(), expires: now() + (role === 'admin' ? 8 * 3600 : 2 * 3600) };
  const text = b64(encoder.encode(JSON.stringify(payload))); return { token: `${text}.${await mac(env, text)}`, payload };
}
export async function verify(env, token, role) {
  if (typeof token !== 'string' || token.length > 1200) return null;
  try {
    const [part, signature, extra] = token.split('.'); if (extra || !part || !signature) return null;
    if (!await crypto.subtle.verify('HMAC', await hmacKey(env), unb64(signature), encoder.encode(part))) return null;
    const data = JSON.parse(decoder.decode(unb64(part)));
    if (data.role !== role || typeof data.id !== 'string' || data.id.length < 20 || data.issued > now() + 5 || data.expires <= now()) return null;
    return data;
  } catch { return null; }
}
async function aesKey(env) {
  const bytes = unb64(env.DATA_ENCRYPTION_KEY || '');
  if (bytes.length !== 32) throw new Error('Service encryption unavailable');
  return crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
export async function encrypt(env, value, context) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(context) }, await aesKey(env), encoder.encode(JSON.stringify(value)));
  return `${b64(iv)}.${b64(data)}`;
}
export async function decrypt(env, value, context) {
  const [iv, data] = value.split('.');
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: encoder.encode(context) }, await aesKey(env), unb64(data));
  return JSON.parse(decoder.decode(bytes));
}
export function cookie(request) {
  const item = (request.headers.get('Cookie') || '').split(';').map(s => s.trim()).find(s => s.startsWith('basmat_admin='));
  return item ? item.slice('basmat_admin='.length) : '';
}
export function adminCookie(token, request, clear = false) {
  return `basmat_admin=${clear ? '' : token}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : 28800}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;
}
