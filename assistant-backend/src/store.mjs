import { mac, now, encrypt, decrypt, random } from './auth.mjs';
export const defaults = {
  enabled: true, character: true, scope: 'home', pages: [],
  greeting: 'أهلًا بك في بصمة الضوء 👋 كيف يمكنني مساعدتك في التصوير أو صناعة المحتوى أو إدارة حسابات التواصل الاجتماعي؟',
  quickQuestions: ['خدمات التصوير', 'تصوير المنتجات', 'تصوير الفعاليات', 'إدارة السوشيال ميديا', 'صناعة المحتوى', 'تصميم الإعلانات', 'الباقات والأسعار', 'طلب عرض سعر', 'التحدث عبر واتساب'],
  whatsapp: 'https://wa.me/96560979388', position: 'left', characterSize: 280,
  autoRotate: true, modelURL: '', fallbackURL: '', model: 'gpt-4.1-mini', knowledge: '', dailyLimit: 300, retentionDays: 0,
};
export async function settings(env) {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE name = ?').bind('configuration').first();
  return { ...defaults, ...(row ? JSON.parse(row.value) : {}) };
}
export function publicSettings(config) {
  const { model, knowledge, dailyLimit, ...visible } = config; return visible;
}
export async function saveSettings(env, value) {
  await env.DB.prepare('INSERT INTO settings (name, value) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value').bind('configuration', JSON.stringify(value)).run();
}
export async function key(env) {
  if (env.OPENAI_API_KEY) return env.OPENAI_API_KEY;
  const row = await env.DB.prepare('SELECT value FROM settings WHERE name = ?').bind('openai_key').first();
  return row ? await decrypt(env, row.value, 'setting:openai') : '';
}
export async function saveKey(env, value) {
  const data = await encrypt(env, value, 'setting:openai');
  await env.DB.prepare('INSERT INTO settings (name, value) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value').bind('openai_key', data).run();
}
export async function rate(env, scope, identity, max, window) {
  const expires = (Math.floor(now() / window) + 1) * window;
  const bucket = await mac(env, `limit:${scope}:${identity}:${expires}`);
  const row = await env.DB.prepare('INSERT INTO rate_limits (bucket, hits, expires) VALUES (?, 1, ?) ON CONFLICT(bucket) DO UPDATE SET hits = hits + 1 RETURNING hits').bind(bucket, expires).first();
  return !!row && row.hits <= max;
}
export async function saveLead(env, session, details) {
  const dedupe = await mac(env, `lead:${session.id}:${JSON.stringify(details)}`);
  const existing = await env.DB.prepare('SELECT id FROM leads WHERE dedupe = ? LIMIT 1').bind(dedupe).first();
  if (existing) return { reference: existing.id, duplicate: true };
  const id = `BD-${random(9)}`, time = now();
  const cipher = await encrypt(env, details, `lead:${id}`);
  const result = await env.DB.prepare('INSERT INTO leads (id, details_enc, created_at, consent_at, consent_version, dedupe) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(dedupe) DO NOTHING RETURNING id').bind(id, cipher, time, time, '2026-11-05', dedupe).first();
  if (result) return { reference: id, duplicate: false };
  const duplicate=await env.DB.prepare('SELECT id FROM leads WHERE dedupe = ?').bind(dedupe).first();
  if(!duplicate)throw new Error('Save failed');return {reference:duplicate.id,duplicate:true};
}
export async function leads(env, cursor = null, limit = 50) {
  const time=cursor?.time??Number.MAX_SAFE_INTEGER,id=cursor?.id??'';
  const data = await env.DB.prepare('SELECT id, details_enc, created_at, consent_at FROM leads WHERE created_at < ? OR (created_at = ? AND id < ?) ORDER BY created_at DESC, id DESC LIMIT ?').bind(time,time,id,limit).all();
  return Promise.all(data.results.map(async row => ({ id: row.id, createdAt: row.created_at, consentAt: row.consent_at, details: await decrypt(env, row.details_enc, `lead:${row.id}`) })));
}
export async function cleanup(env) {
  await env.DB.prepare('DELETE FROM rate_limits WHERE expires < ?').bind(now()).run();
  const config = await settings(env);
  if (config.retentionDays > 0) await env.DB.prepare('DELETE FROM leads WHERE created_at < ?').bind(now() - config.retentionDays * 86400).run();
}
