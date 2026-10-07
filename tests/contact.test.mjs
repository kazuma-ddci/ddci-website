import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

const valid = { company: 'DDCIテスト', person: '山田 太郎', email: 'visitor@example.com', message: 'フォームの動作を確認します。\n2行目', privacy: true, token: 'fresh-token' };
function request(data = valid, headers = {}) {
  return new Request('https://ddci-inc.co.jp/api/contact', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://ddci-inc.co.jp', 'CF-Connecting-IP': '192.0.2.1', ...headers }, body: JSON.stringify(data)
  });
}
function setup(t, options = {}) {
  const sent = [];
  const checks = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    checks.push(new URLSearchParams(init.body));
    if (options.verifyError) throw new Error('network unavailable');
    return Response.json(options.verification || { success: true, hostname: 'ddci-inc.co.jp', action: 'contact', 'error-codes': [] });
  });
  const env = {
    TURNSTILE_SITE_KEY: 'public-site-key', TURNSTILE_SECRET: 'private-test-value',
    ALLOWED_ORIGINS: 'https://ddci-inc.co.jp', CONTACT_FROM: 'website@forms.ddci-inc.co.jp', CONTACT_TO: 'contact@ddci-inc.co.jp',
    CONTACT_LIMITER: { limit: async () => ({ success: options.limited !== true }) },
    CONTACT_EMAIL: { send: async message => { if (options.sendError) throw new Error('sensitive provider failure'); sent.push(message); return { messageId: 'test-message' }; } },
    ASSETS: { fetch: async () => new Response('existing page') }
  };
  return { env, sent, checks };
}

test('valid submission notifies only the configured inbox and replies to the visitor', async t => {
  const { env, sent, checks } = setup(t);
  const response = await worker.fetch(request({ ...valid, to: 'attacker@example.com' }), env);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.ok, true);
  assert.ok(result.reference);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'contact@ddci-inc.co.jp');
  assert.equal(sent[0].from.email, 'website@forms.ddci-inc.co.jp');
  assert.equal(sent[0].replyTo, 'visitor@example.com');
  assert.ok(sent[0].text.includes('山田 太郎'));
  assert.ok(sent[0].text.includes(valid.message));
  assert.equal(checks[0].get('response'), 'fresh-token');
  assert.equal(checks[0].get('secret'), 'private-test-value');
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});

for (const [name, change] of [
  ['blank name', { person: '   ' }], ['invalid email', { email: 'not-an-email' }],
  ['header injection', { email: 'a@example.com\r\nBcc:evil@example.com' }],
  ['long message', { message: 'あ'.repeat(5001) }], ['no consent', { privacy: false }],
  ['wrong type', { company: {} }], ['missing message', { message: '' }],
  ['missing token', { token: '' }], ['oversized token', { token: 't'.repeat(2049) }],
]) test(`rejects ${name} before sending`, async t => {
  const { env, sent, checks } = setup(t);
  const r = await worker.fetch(request({ ...valid, ...change }), env);
  assert.equal(r.status, 400);
  assert.equal(sent.length, 0);
  assert.equal(checks.length, 0);
});

test('foreign and missing origins cannot send email', async t => {
  const { env, sent } = setup(t);
  for (const origin of ['https://evil.example', 'null', '']) {
    assert.equal((await worker.fetch(request(valid, { Origin: origin }), env)).status, 403);
  }
  assert.equal(sent.length, 0);
});

for (const result of [
  { success: false, hostname: 'ddci-inc.co.jp', action: 'contact', 'error-codes': ['timeout-or-duplicate'] },
  { success: true, hostname: 'evil.example', action: 'contact' },
  { success: true, hostname: 'localhost', action: 'contact' },
  { success: true, hostname: 'ddci-inc.co.jp', action: 'login' },
  { success: 'true', hostname: 'ddci-inc.co.jp', action: 'contact' },
]) test(`rejects invalid bot verification ${JSON.stringify(result)}`, async t => {
  const { env, sent } = setup(t, { verification: result });
  assert.equal((await worker.fetch(request(), env)).status, 403);
  assert.equal(sent.length, 0);
});

test('verification service outage fails closed', async t => {
  const { env, sent } = setup(t, { verifyError: true });
  assert.equal((await worker.fetch(request(), env)).status, 503);
  assert.equal(sent.length, 0);
});

test('provider failure cannot be reported as successful or leak provider details', async t => {
  const { env } = setup(t, { sendError: true });
  const r = await worker.fetch(request(), env);
  assert.equal(r.status, 502);
  const body = await r.json();
  assert.equal(body.ok, false);
  assert.equal(JSON.stringify(body).includes('sensitive'), false);
});

test('rate limited requests cannot send and include retry guidance', async t => {
  const { env, sent, checks } = setup(t, { limited: true });
  const r = await worker.fetch(request(), env);
  assert.equal(r.status, 429);
  assert.equal(r.headers.get('Retry-After'), '60');
  assert.equal(sent.length, 0);
  assert.equal(checks.length, 0);
});

test('incomplete configuration fails closed and never reveals the secret', async t => {
  const { env, sent } = setup(t);
  for (const key of ['TURNSTILE_SECRET', 'CONTACT_EMAIL', 'CONTACT_LIMITER']) {
    const missing = { ...env, [key]: undefined };
    assert.equal((await worker.fetch(request(), missing)).status, 503);
  }
  const config = await worker.fetch(new Request('https://ddci-inc.co.jp/api/contact-config'), env);
  assert.deepEqual(await config.json(), { sitekey: 'public-site-key' });
  assert.equal(sent.length, 0);
});

test('oversized body is rejected even without Content-Length', async t => {
  const { env, sent } = setup(t);
  const r = await worker.fetch(request({ ...valid, extra: 'x'.repeat(33000) }), env);
  assert.equal(r.status, 413);
  assert.equal(sent.length, 0);
});

test('unexpected API paths and methods never reach static pages or email', async t => {
  const { env, sent } = setup(t);
  assert.equal((await worker.fetch(new Request('https://ddci-inc.co.jp/api/contact'), env)).status, 405);
  assert.equal((await worker.fetch(new Request('https://ddci-inc.co.jp/api/unknown'), env)).status, 404);
  assert.equal(await (await worker.fetch(new Request('https://ddci-inc.co.jp/philosophy'), env)).text(), 'existing page');
  assert.equal(sent.length, 0);
});
