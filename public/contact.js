(() => {
  const form = document.getElementById('contact-form');
  if (!form) return;
  const button = form.querySelector('button[type="submit"]');
  const status = document.getElementById('form-status');
  const retry = document.getElementById('contact-retry');
  const inputs = [...form.querySelectorAll('input:not([type="hidden"]), textarea')];
  let widgetId = null;
  let token = '';
  let sending = false;
  let setupRunning = false;
  let widgetScript;

  function show(message, kind = '') {
    status.textContent = message;
    status.dataset.state = kind;
  }
  function updateButton() { button.disabled = sending || !token; }
  function loadWidget() {
    if (window.turnstile) return Promise.resolve();
    if (widgetScript) return widgetScript;
    widgetScript = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      const timer = setTimeout(() => { script.remove(); reject(new Error()); }, 15000);
      script.onload = () => { clearTimeout(timer); window.turnstile ? resolve() : reject(new Error()); };
      script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error()); };
      document.head.append(script);
    }).catch(error => { widgetScript = undefined; throw error; });
    return widgetScript;
  }

  async function setup() {
    if (setupRunning || sending) return;
    setupRunning = true;
    retry.hidden = true;
    token = '';
    updateButton();
    show('送信前の確認を準備しています。');
    try {
      const response = await fetch('/api/contact-config', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      const config = await response.json();
      if (!response.ok || !config.sitekey) throw new Error();
      await loadWidget();
      if (widgetId !== null) window.turnstile.remove(widgetId);
      widgetId = window.turnstile.render('#contact-verification', {
        sitekey: config.sitekey, action: 'contact', language: 'ja', theme: 'dark', size: 'flexible',
        callback: value => { token = value; updateButton(); if (status.dataset.state !== 'success' && status.dataset.state !== 'error') show(''); },
        'expired-callback': () => { token = ''; updateButton(); show('確認の有効期限が切れました。もう一度確認してください。'); window.turnstile.reset(widgetId); },
        'error-callback': () => { token = ''; updateButton(); show('送信前の確認を読み込めませんでした。「再読み込み」をお試しください。', 'error'); retry.hidden = false; }
      });
    } catch {
      show('現在フォームを利用できません。「再読み込み」をお試しいただくか、info@ddci-inc.co.jp へご連絡ください。', 'error');
      retry.hidden = false;
    } finally { setupRunning = false; }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || !form.reportValidity()) return;
    if (!token) { show('送信前の確認が完了するまでお待ちください。', 'error'); return; }
    const fields = new FormData(form);
    const payload = {
      company: fields.get('company'), person: fields.get('person'), email: fields.get('email'),
      message: fields.get('message'), privacy: fields.get('privacy') === 'on', token
    };
    sending = true;
    inputs.forEach(input => { input.disabled = true; });
    updateButton();
    form.setAttribute('aria-busy', 'true');
    button.textContent = '送信しています…';
    show('画面を閉じずにお待ちください。');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(30000)
      });
      const result = await response.json();
      if (!response.ok || result.ok !== true) {
        show(result.message || '送信を完了できませんでした。入力内容をご確認のうえ、再度お試しください。', 'error');
      } else {
        form.reset();
        show('ご相談を受け付けました。内容を確認し、担当者よりご連絡いたします。', 'success');
        status.focus();
      }
    } catch {
      show('送信結果を確認できませんでした。入力内容は残っています。すぐに再送せず、時間をおいてご確認いただくか、info@ddci-inc.co.jp へご連絡ください。', 'error');
    } finally {
      sending = false;
      inputs.forEach(input => { input.disabled = false; });
      token = '';
      form.removeAttribute('aria-busy');
      button.textContent = '相談内容を送信';
      updateButton();
      if (widgetId !== null) window.turnstile.reset(widgetId);
    }
  });
  retry.addEventListener('click', setup);
  setup();
})();
