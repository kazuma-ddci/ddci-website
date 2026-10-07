import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const script = await readFile(new URL('../public/contact.js', import.meta.url), 'utf8');
const homepageScript = await readFile(new URL('../public/homepage.js', import.meta.url), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

async function page(t, submit) {
  const dom = new JSDOM(html, { url: 'https://ddci-inc.co.jp/', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  const calls = [];
  let options;
  let resets = 0;
  window.AbortSignal.timeout = () => undefined;
  window.turnstile = {
    render: (_selector, callbacks) => { options = callbacks; return 'widget-1'; },
    remove() {}, reset: () => { resets++; }
  };
  window.fetch = async (url, init) => {
    if (url === '/api/contact-config') return { ok: true, json: async () => ({ sitekey: 'test' }) };
    calls.push(JSON.parse(init.body));
    return submit();
  };
  window.eval(homepageScript);
  window.eval(script);
  await settle();
  const form = window.document.getElementById('contact-form');
  const status = window.document.getElementById('form-status');
  const button = form.querySelector('[type=submit]');
  form.elements.company.value = 'テスト会社';
  form.elements.person.value = '山田 太郎';
  form.elements.email.value = 'visitor@example.com';
  form.elements.message.value = '相談の内容です。';
  form.elements.privacy.checked = true;
  return { form, status, button, calls, options, window, resets: () => resets };
}
function send(p) { p.form.dispatchEvent(new p.window.Event('submit', { cancelable: true })); }

test('failure keeps entered values and requires a fresh verification token', async t => {
  const p = await page(t, async () => ({ ok: false, json: async () => ({ ok: false, message: '送信を完了できませんでした。' }) }));
  assert.equal(p.button.disabled, true);
  p.options.callback('token-one');
  send(p);
  await settle();
  assert.equal(p.form.elements.person.value, '山田 太郎');
  assert.equal(p.form.elements.message.value, '相談の内容です。');
  assert.equal(p.status.dataset.state, 'error');
  assert.equal(p.button.disabled, true);
  assert.equal(p.resets(), 1);
  p.options.callback('token-two');
  send(p);
  await settle();
  assert.equal(p.calls[1].token, 'token-two');
});

test('success clears the form and announces completion only after acceptance', async t => {
  const p = await page(t, async () => ({ ok: true, json: async () => ({ ok: true, reference: 'reference' }) }));
  p.options.callback('token');
  send(p);
  await settle();
  assert.equal(p.status.dataset.state, 'success');
  assert.equal(p.form.elements.message.value, '');
  assert.equal(p.form.elements.privacy.checked, false);
  assert.equal(p.window.document.activeElement, p.status);
  assert.equal(p.calls[0].privacy, true);
});

test('while sending, duplicate clicks and edits cannot lose a visitors new message', async t => {
  let resolve;
  const p = await page(t, () => new Promise(r => { resolve = r; }));
  p.options.callback('token');
  send(p); send(p);
  assert.equal(p.calls.length, 1);
  assert.equal(p.button.disabled, true);
  assert.equal(p.form.elements.message.disabled, true);
  resolve({ ok: false, json: async () => ({ ok: false }) });
  await settle();
  assert.equal(p.form.elements.message.disabled, false);
  assert.equal(p.form.elements.message.value, '相談の内容です。');
});

test('network failure preserves input and never displays a successful receipt', async t => {
  const p = await page(t, async () => { throw new Error('network'); });
  p.options.callback('token');
  send(p);
  await settle();
  assert.equal(p.status.dataset.state, 'error');
  assert.equal(p.form.elements.message.value, '相談の内容です。');
  assert.equal(p.resets(), 1);
});
