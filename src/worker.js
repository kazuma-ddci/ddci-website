const MAX_BODY_BYTES = 32768;
const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/;
const UNAVAILABLE = '現在フォームを利用できません。時間をおいて再度お試しいただくか、contact@ddci-inc.co.jp へご連絡ください。';

function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
}
function error(message, status, headers) { return json({ ok: false, message }, status, headers); }
function origins(env) { return new Set((env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)); }
function ready(env) {
  return env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET && EMAIL.test(env.CONTACT_FROM || '') &&
    EMAIL.test(env.CONTACT_TO || '') && typeof env.CONTACT_EMAIL?.send === 'function' &&
    typeof env.CONTACT_LIMITER?.limit === 'function' && origins(env).size > 0;
}

async function readBody(request) {
  if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) throw Object.assign(new Error(), { status: 413 });
  if (!request.body) throw new Error();
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw Object.assign(new Error(), { status: 413 });
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

function validate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const limits = { company: 120, person: 80, email: 200, message: 5000, token: 2048 };
  const value = {};
  for (const [key, max] of Object.entries(limits)) {
    const input = data[key] ?? (key === 'company' ? '' : null);
    if (typeof input !== 'string' || input.length > max) return null;
    value[key] = input.trim();
    if (key !== 'company' && !value[key]) return null;
    if (key !== 'message' && /[\u0000-\u001f\u007f]/.test(value[key])) return null;
  }
  if (!EMAIL.test(value.email) || /\u0000/.test(value.message) || data.privacy !== true) return null;
  return value;
}

async function submit(request, env) {
  if (request.method !== 'POST') return error('この操作にはPOSTを使用してください。', 405, { Allow: 'POST' });
  const origin = request.headers.get('Origin');
  if (!origins(env).has(origin)) return error('このページからは送信できません。', 403);
  if (!ready(env)) return error(UNAVAILABLE, 503);
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) return error('送信形式を確認してください。', 415);

  let data;
  try { data = await readBody(request); }
  catch (e) { return error(e.status === 413 ? '入力内容が長すぎます。' : '入力内容を確認してください。', e.status === 413 ? 413 : 400); }
  const value = validate(data);
  if (!value) return error('必須項目、文字数、メールアドレス、プライバシーポリシーへの同意を確認してください。', 400);

  const ip = request.headers.get('CF-Connecting-IP');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip || 'unavailable'));
  const key = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  let allowed;
  try { allowed = await env.CONTACT_LIMITER.limit({ key }); }
  catch { return error(UNAVAILABLE, 503); }
  if (!allowed.success) return error('送信が続いています。1分ほどおいて再度お試しください。', 429, { 'Retry-After': '60' });

  let verification;
  try {
    const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: value.token });
    if (ip) body.set('remoteip', ip);
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body, signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error();
    verification = await response.json();
  } catch { return error('確認処理に接続できませんでした。時間をおいて再度お試しください。', 503); }
  if (verification.success !== true || verification.action !== 'contact' || verification.hostname !== new URL(origin).hostname) {
    return error('送信前の確認をもう一度行ってください。', 403);
  }

  const reference = crypto.randomUUID();
  const text = [
    'ホームページからご相談が届きました。', '',
    `受付番号：${reference}`, `受付日時：${new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}（日本時間）`,
    `会社名：${value.company || '未記入'}`, `お名前：${value.person}`, `メールアドレス：${value.email}`, '',
    'ご相談内容：', value.message, '', 'このメールに返信すると、ご相談者のメールアドレスに届きます。'
  ].join('\n');
  try {
    await env.CONTACT_EMAIL.send({
      to: env.CONTACT_TO, from: { email: env.CONTACT_FROM, name: 'DDCI お問い合わせフォーム' },
      replyTo: value.email, subject: '【DDCI】ホームページからのご相談', text
    });
  } catch {
    console.error(JSON.stringify({ event: 'contact_send_failed', reference }));
    return error('送信を完了できませんでした。入力内容は残っています。時間をおいて再度お試しください。', 502);
  }
  return json({ ok: true, reference });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    try {
      if (path === '/api/contact') return await submit(request, env);
      if (path === '/api/contact-config') {
        if (request.method !== 'GET') return error('この操作にはGETを使用してください。', 405, { Allow: 'GET' });
        return ready(env) ? json({ sitekey: env.TURNSTILE_SITE_KEY }) : error(UNAVAILABLE, 503);
      }
      if (path.startsWith('/api/')) return error('見つかりません。', 404);
      return await env.ASSETS.fetch(request);
    } catch { return error(UNAVAILABLE, 503); }
  }
};
