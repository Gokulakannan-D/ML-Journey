/* AI for the page, behind one small adapter, so the same code runs in two places.

   On a hosted page answers come from the host's own AI (the page's "sample" ability).
                    No key, and no network call from the page.
   As a plain site  answers come from Chrome's built-in model when it is ready, or from a key the
                    owner saved in this browser: Gemini, Claude, or any OpenAI-compatible address
                    (which also covers a local Ollama).

   The key lives only in this browser's storage (mlj:ai). It is never logged and never put in a URL.
   Whatever a model returns is untrusted text: callers show it with textContent only. */
(function () {
  'use strict';
  const J = window.J = window.J || {};
  const STORE_KEY = 'mlj:ai';
  /* where the page runs: only host.js answers that (it loads first). Without it this counts as a plain site. */
  const HOST = J.host && typeof J.host.use === 'function' ? J.host : null;
  const HOSTED = !!(HOST && HOST.present);

  /* the same short brief goes in front of every request that has room for a system line */
  const VOICE = 'You help one learner who is studying to become a machine learning engineer. They are new to IT and English is not their first language. Use simple everyday words and short sentences. No praise words, no emojis, no markdown.';
  const JSON_ONLY = ' Reply with only one JSON value and no other text.';

  /* the services a saved key can talk to */
  const KINDS = {
    gemini: { name: 'Gemini', model: 'gemini-flash-latest', models: ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-pro-latest'], key: true, url: false },
    anthropic: { name: 'Claude', model: 'claude-opus-5-6', models: ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'], key: true, url: false },
    openai: { name: 'OpenAI-compatible', model: '', models: [], key: false, url: true }
  };

  const listeners = [];
  const host = { fn: null, state: HOSTED ? 'wait' : 'none', textOnly: false };       // wait | ready | none | denied
  const chrome = { state: 'unknown', progress: 0, asked: false };                      // unknown | none | downloadable | downloading | available
  let cfg = null, stored = true, booted = null;

  /* ---------- errors: one shape, a code to branch on and a line a person can read ---------- */
  const MSG = {
    no_provider: 'AI is off here.',
    not_allowed: 'AI is not allowed here.',
    rate_limited: 'Too many requests just now. Try again in a little while.',
    network: 'The AI did not answer. Check your connection and try again.',
    bad_reply: 'The answer came back unclear. Try again.',
    stopped: 'Stopped.'
  };
  function fail(code, message, extra) {
    const e = new Error(message || MSG[code] || MSG.network);
    e.name = 'AiError';
    e.code = MSG[code] ? code : 'network';
    if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    return e;
  }
  function offError() {
    if (!HOSTED) return fail('no_provider', 'AI is off. Add a key in Settings to turn it on.');
    if (host.state === 'wait') return fail('no_provider', 'AI is still starting. Try again in a few seconds.');
    return fail('no_provider', 'AI is not available in this view.');
  }

  /* ---------- saved settings (only on a plain site) ---------- */
  function tidy(o) {
    if (!o || typeof o !== 'object') return null;
    if (o.provider !== 'chrome' && !KINDS[o.provider]) return null;
    const s = function (v) { return typeof v === 'string' ? v.trim() : ''; };
    return { provider: o.provider, key: s(o.key), model: s(o.model), baseUrl: s(o.baseUrl) };
  }
  function readCfg() {
    if (HOSTED) return null;
    try { const raw = localStorage.getItem(STORE_KEY); return raw ? tidy(JSON.parse(raw)) : null; }
    catch (e) { return null; }
  }
  function writeCfg() {
    try {
      if (cfg) localStorage.setItem(STORE_KEY, JSON.stringify(cfg)); else localStorage.removeItem(STORE_KEY);
      return true;
    } catch (e) { return false; }           // storage is blocked: the setting lasts for this visit only
  }
  function usable(c) {
    const k = c && KINDS[c.provider];
    if (!k) return false;
    return !!c.model && (!k.key || !!c.key) && (!k.url || !!c.baseUrl);
  }
  /* an address is https, or plain http only when it is this computer */
  function normalUrl(v) {
    const s = String(v == null ? '' : v).trim().replace(/\/+$/, '');
    if (!s) throw fail('no_provider', 'Type the address of the AI service.');
    let u;
    try { u = new URL(s); } catch (e) { throw fail('no_provider', 'That address does not look right. It should start with https://'); }
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]';
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) throw fail('no_provider', 'Use an https:// address. Plain http:// is only for this computer (localhost).');
    if (u.username || u.password) throw fail('no_provider', 'Do not put a name or a password in the address.');
    if (u.search || u.hash) throw fail('no_provider', 'Leave out everything after ? or # in the address.');
    return s;
  }

  function configure(input) {
    if (HOSTED) throw fail('not_allowed', 'AI is built in on this page. No key is needed.');
    const o = input && typeof input === 'object' ? input : {};
    if (o.provider !== 'chrome' && !KINDS[o.provider]) throw fail('no_provider', 'Pick where the answers should come from.');
    const next = { provider: o.provider, key: '', model: '', baseUrl: '' };
    if (o.provider !== 'chrome') {
      const kind = KINDS[o.provider], prev = cfg && cfg.provider === o.provider ? cfg : null;
      const typed = typeof o.key === 'string' ? o.key.replace(/\s+/g, '') : '';
      next.model = (typeof o.model === 'string' && o.model.trim()) || (prev && prev.model) || kind.model;
      if (kind.url) next.baseUrl = normalUrl(o.baseUrl != null && String(o.baseUrl).trim() ? o.baseUrl : (prev ? prev.baseUrl : ''));
      /* an empty box keeps the saved key (the form never shows it), but a saved key never follows to a new address */
      const site = function (v) { try { return new URL(v).origin; } catch (e) { return ''; } };
      const keep = !!prev && (!kind.url || site(prev.baseUrl) === site(next.baseUrl));
      next.key = typed || (keep ? prev.key : '');
      if (kind.key && !next.key) throw fail('no_provider', 'Paste your key first.');
      if (!next.model) throw fail('no_provider', 'Type the model name.');
    }
    cfg = next;
    stored = writeCfg();
    emit();
    return status();
  }
  function clear() {
    cfg = null;
    stored = writeCfg();
    emit();
    return status();
  }
  /* what the settings form may show: never the key itself */
  function config() {
    if (!cfg) return { provider: null, model: '', baseUrl: '', hasKey: false, keyTail: '', stored: stored };
    return { provider: cfg.provider, model: cfg.model, baseUrl: cfg.baseUrl, hasKey: !!cfg.key, keyTail: cfg.key.length >= 12 ? cfg.key.slice(-4) : '', stored: stored };
  }

  /* ---------- which provider answers ---------- */
  function hostName(u) { try { return new URL(u).host; } catch (e) { return 'your address'; } }
  function pick() {
    if (host.state === 'ready') return { id: 'host', kind: null, model: '', label: 'Built-in AI', call: hostCall };
    if (!HOSTED && usable(cfg)) {
      const k = KINDS[cfg.provider];
      return { id: 'byok', kind: cfg.provider, model: cfg.model, label: (k.url ? hostName(cfg.baseUrl) : k.name) + ' · ' + cfg.model, call: keyCall };
    }
    if (chrome.state === 'available') return { id: 'chrome', kind: null, model: '', label: 'Chrome built-in AI', call: chromeCall };
    return null;
  }
  function status() {
    const p = pick();
    return {
      ready: !!p,
      provider: p ? p.id : null,                 // 'host' | 'chrome' | 'byok' | null
      kind: p ? p.kind : null,                   // for 'byok': 'gemini' | 'anthropic' | 'openai'
      model: p ? p.model : '',
      label: p ? p.label : 'AI is off',
      canSetup: !HOSTED,                      // a key or the browser model can be set up in Settings
      hosted: HOSTED,
      starting: host.state === 'wait' || chrome.state === 'unknown',
      chrome: chrome.state,
      progress: chrome.progress
    };
  }
  function emit() {
    const st = status();
    listeners.slice().forEach(function (fn) { try { fn(st); } catch (e) { console.error(e); } });
  }
  function on(fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.push(fn);
    return function () { const i = listeners.indexOf(fn); if (i !== -1) listeners.splice(i, 1); };
  }

  /* ---------- reading JSON out of a reply, kindly ---------- */
  function isObj(v) { return v !== null && typeof v === 'object'; }
  function tryParse(s) { try { return JSON.parse(s); } catch (e) { return undefined; } }
  function looseParse(text) {
    if (typeof text !== 'string') return undefined;
    const t = text.trim();
    if (!t) return undefined;
    let v = tryParse(t);
    if (v !== undefined) return v;
    const fence = t.match(/```[a-zA-Z]*\s*([\s\S]*?)```/);                   // the body of one code fence
    if (fence) { v = tryParse(fence[1].trim()); if (v !== undefined) return v; }
    const a = t.search(/[[{]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (a === -1 || b <= a) return undefined;
    const cut = t.slice(a, b + 1);                                           // first { or [ to the last } or ]
    v = tryParse(cut);
    if (v !== undefined) return v;
    return tryParse(cut.replace(/[\u201c\u201d]/g, '"').replace(/,\s*([}\]])/g, '$1'));   // curly quotes, a trailing comma
  }
  /* for providers that answer in text: parse, and ask one more time if the first reply was not JSON */
  async function asJson(ask, prompt, o) {
    let v = looseParse(await ask(prompt));
    if (isObj(v)) return v;
    if (o.signal && o.signal.aborted) throw fail('stopped');
    v = looseParse(await ask(prompt + '\n\nYour last reply was not valid JSON. Reply again with only the JSON value and nothing else.'));
    if (isObj(v)) return v;
    throw fail('bad_reply');
  }

  /* ---------- provider 1: the host's own AI ---------- */
  const HOST_GONE = { not_granted: 1, sampling_disabled: 1, not_declared: 1, capability_disabled: 1, capability_removed: 1 };
  function hostError(e) {
    const code = e && e.code;
    if (code === 'cancelled') return fail('stopped');
    if (HOST_GONE[code]) {                              // not for this view: put it away and let the next provider try
      host.state = 'denied';
      host.fn = null;
      Promise.resolve().then(emit);
      return fail('not_allowed', 'AI is not allowed on this page right now.', { gone: true });
    }
    if (code === 'rate_limited') return fail('rate_limited', e.reason === 'usage_limit' ? 'Your AI limit is used up for now. Try again later.' : '');
    if (code === 'session_expired') return fail('not_allowed', 'Please sign in again, then try.');
    if (code === 'refused') return fail('bad_reply', 'The AI would not answer this. Try different words.');
    if (code === 'prompt_too_large') return fail('bad_reply', 'That is too long for the AI. Make it shorter.');
    if (code === 'invalid_json' || code === 'empty_completion') return fail('bad_reply');
    if (code === 'invalid_request' || code === 'transform_error' || code === 'queue_overflow') return fail('bad_reply', 'That did not go through. Try again.');
    return fail('network');
  }
  function hostOpts(o) {
    const opts = {};
    if (o.signal) opts.signal = o.signal;
    if (o.fresh) opts.cache = false;                    // "Again" must really ask again
    if (o.tier === 'quick') opts.modelTier = 'quick';   // only for tags and one-line rewrites
    return opts;
  }
  async function hostText(prompt, o) {
    const opts = hostOpts(o);
    if (typeof o.onText === 'function') opts.onText = function (u) { try { o.onText(String(u.text)); } catch (e) { /* the page's own handler failed: the call goes on */ } };
    const out = await host.fn(prompt, opts);
    return String(out && out.text != null ? out.text : '');
  }
  async function hostCall(kind, prompt, o) {
    try {
      if (kind !== 'json') return await hostText(prompt, o);
      if (host.textOnly || typeof host.fn.json !== 'function') {
        const v = looseParse(await hostText(prompt, o));
        if (isObj(v)) return v;
        throw { code: 'invalid_json' };
      }
      try {
        const val = await host.fn.json(prompt, hostOpts(o));
        if (isObj(val)) return val;
        throw { code: 'invalid_json' };
      } catch (e) {
        if (e && e.code === 'capability_removed') {      // an older viewer app without json(): read the text ourselves
          host.textOnly = true;
          const v = looseParse(await hostText(prompt, o));
          if (isObj(v)) return v;
          throw { code: 'invalid_json' };
        }
        if (e && e.code === 'invalid_json') {            // not a retry: one more kind look at the same reply
          const v = looseParse(e.text);
          if (isObj(v)) return v;
        }
        throw e;
      }
    } catch (e) {
      throw e && e.name === 'AiError' ? e : hostError(e);
    }
  }
  function bootHost() {
    if (!HOSTED) return Promise.resolve();
    let p;
    try { p = Promise.resolve(HOST.use('sample')); } catch (e) { p = Promise.resolve(null); }
    return p.then(function (fn) {
      if (typeof fn === 'function') { host.fn = fn; host.state = 'ready'; } else host.state = 'none';
    }, function () { host.state = 'none'; });
  }

  /* ---------- provider 2: the model built into Chrome (runs on this computer) ---------- */
  const LM_OPTS = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };
  function lm() {
    try { return typeof window.LanguageModel !== 'undefined' && window.LanguageModel ? window.LanguageModel : null; } catch (e) { return null; }
  }
  function chromeAllowed() {
    try {
      const pol = document.permissionsPolicy || document.featurePolicy;
      if (pol && typeof pol.allowsFeature === 'function' && pol.features && pol.features().indexOf('language-model') !== -1) return pol.allowsFeature('language-model');
    } catch (e) { /* not told: ask the model itself */ }
    return true;
  }
  /* asking if it is available never starts a download */
  function chromeCheck() {
    const LM = lm();
    chrome.asked = true;
    if (!LM || typeof LM.availability !== 'function' || !chromeAllowed()) { chrome.state = 'none'; return Promise.resolve(); }
    let p;
    try { p = Promise.resolve(LM.availability(LM_OPTS)); } catch (e) { p = Promise.resolve('unavailable'); }
    return p.then(function (a) {
      chrome.state = a === 'available' || a === 'downloadable' || a === 'downloading' ? a : 'none';
    }, function () { chrome.state = 'none'; });
  }
  function chromeError(e) {
    const n = e && e.name;
    if (n === 'AbortError') return fail('stopped');
    if (n === 'NotAllowedError' || n === 'SecurityError') {
      chrome.state = 'none';
      Promise.resolve().then(emit);
      return fail('not_allowed', 'This page may not use the browser\'s AI.', { gone: true });
    }
    if (n === 'QuotaExceededError') return fail('bad_reply', 'That is too long for the AI. Make it shorter.');
    return fail('bad_reply', 'The browser\'s AI could not answer. Try again.');
  }
  async function chromeCall(kind, prompt, o) {
    const LM = lm();
    if (!LM) throw fail('no_provider');
    const ask = async function (text) {
      let session = null;
      try {
        const make = Object.assign({ initialPrompts: [{ role: 'system', content: VOICE + (kind === 'json' ? JSON_ONLY : '') }] }, LM_OPTS);
        if (o.signal) make.signal = o.signal;
        session = await LM.create(make);
        const po = {};
        if (o.signal) po.signal = o.signal;
        if (kind === 'json') po.responseConstraint = isObj(o.schema) ? o.schema : { type: 'object' };
        return String(await session.prompt(text, po));
      } catch (e) {
        if (o.signal && o.signal.aborted) throw fail('stopped');
        throw e && e.name === 'AiError' ? e : chromeError(e);
      } finally {
        try { if (session) session.destroy(); } catch (e) { /* already gone */ }
      }
    };
    return kind === 'json' ? asJson(ask, prompt, o) : ask(prompt);
  }
  /* Call this straight from a click: the browser only starts the one-time download for a person's own action. */
  function chromeDownload(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const LM = lm();
    if (!LM || chrome.state === 'none' || chrome.state === 'unknown') return Promise.reject(fail('no_provider', 'This browser has no built-in AI.'));
    if (chrome.state === 'available') return Promise.resolve(status());
    let p;
    try {
      const make = Object.assign({}, LM_OPTS, {
        monitor: function (m) {
          m.addEventListener('downloadprogress', function (e) {
            chrome.progress = Math.max(0, Math.min(1, Number(e && e.loaded) || 0));
            if (typeof o.onProgress === 'function') { try { o.onProgress(chrome.progress); } catch (err) { /* the page's handler failed */ } }
            emit();
          });
        }
      });
      if (o.signal) make.signal = o.signal;
      p = Promise.resolve(LM.create(make));              // nothing is awaited before this line
    } catch (e) { p = Promise.reject(e); }
    chrome.state = 'downloading';
    chrome.progress = 0;
    emit();
    return p.then(function (session) {
      try { session.destroy(); } catch (e) { /* fine */ }
      chrome.state = 'available';
      chrome.progress = 1;
      emit();
      return status();
    }, function (e) {
      const err = o.signal && o.signal.aborted ? fail('stopped') : chromeError(e);
      return chromeCheck().then(function () { emit(); throw err; });
    });
  }

  /* ---------- provider 3: the owner's own key, saved in this browser ---------- */
  async function post(url, headers, body, signal) {
    let res;
    try {
      res = await fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(body), signal: signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
    } catch (e) {
      throw fail(signal && signal.aborted ? 'stopped' : 'network');
    }
    let data = null;
    try { data = await res.json(); } catch (e) { if (signal && signal.aborted) throw fail('stopped'); }
    return { status: res.status, ok: res.ok, data: data };
  }
  function httpError(status) {
    if (status === 401 || status === 403) return fail('not_allowed', 'The key was not accepted. Check it in Settings.');
    if (status === 402) return fail('not_allowed', 'The AI account needs billing set up. Check it, then try again.');
    if (status === 404) return fail('bad_reply', 'The model name or the address was not found. Check it in Settings.');
    if (status === 413) return fail('bad_reply', 'That is too long for the AI. Make it shorter.');
    if (status === 429) return fail('rate_limited');
    if (status >= 500) return fail('network', 'The AI service is busy. Try again in a minute.');
    return fail('bad_reply', 'The AI service did not accept the request. Check the key and the model name in Settings.');
  }

  /* Gemini: generateContent. The key goes in a header, never in the address. */
  async function geminiAsk(c, kind, text, o) {
    const body = {
      systemInstruction: { parts: [{ text: VOICE + (kind === 'json' ? JSON_ONLY : '') }] },
      contents: [{ role: 'user', parts: [{ text: text }] }]
    };
    if (kind === 'json') body.generationConfig = { responseMimeType: 'application/json' };
    const r = await post('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(c.model) + ':generateContent',
      { 'content-type': 'application/json', 'x-goog-api-key': c.key }, body, o.signal);
    if (!r.ok) {
      const det = r.data && r.data.error && Array.isArray(r.data.error.details) ? r.data.error.details : [];
      if (det.some(function (d) { return d && d.reason === 'API_KEY_INVALID'; })) throw httpError(401);
      throw httpError(r.status);
    }
    const cand = r.data && Array.isArray(r.data.candidates) ? r.data.candidates[0] : null;
    const parts = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts : [];
    const out = parts.filter(function (p) { return p && typeof p.text === 'string' && p.thought !== true; }).map(function (p) { return p.text; }).join('');
    if (!out.trim()) {
      const blocked = (r.data && r.data.promptFeedback && r.data.promptFeedback.blockReason) || (cand && cand.finishReason && cand.finishReason !== 'STOP' && cand.finishReason !== 'MAX_TOKENS');
      throw fail('bad_reply', blocked ? 'The AI would not answer this. Try different words.' : '');
    }
    return out;
  }

  /* Claude: the Messages API, called straight from the browser with the owner's key. */
  const FALLBACK_OK = /^claude-(fable-5-[12]|opus-5(-[56])?|sonnet-5-[56])$/;         // models that take the server-side fallback
  const EFFORT_OK = /^claude-(fable|mythos|opus-(4-[5-9]|[5-9])|sonnet-(4-6|[5-9])|haiku-[5-9])/;
  async function claudeAsk(c, kind, text, o) {
    const send = function (withFallback) {
      const headers = {
        'content-type': 'application/json',
        'x-api-key': c.key,
        'anthropic-version': '2026-10-21',
        'anthropic-dangerous-direct-browser-access': 'true'
      };
      const body = {
        model: c.model,
        max_tokens: 16000,
        system: VOICE + (kind === 'json' ? JSON_ONLY : ''),
        messages: [{ role: 'user', content: text }]
      };
      if (EFFORT_OK.test(c.model)) body.output_config = { effort: o.tier === 'quick' ? 'low' : 'medium' };
      if (withFallback) { headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; body.fallbacks = 'default'; }
      return post('https://api.anthropic.com/v1/messages', headers, body, o.signal);
    };
    const fb = FALLBACK_OK.test(c.model);
    let r = await send(fb);
    if (fb && r.status === 400) r = await send(false);         // the fallback option may be off for this account: ask once without it
    if (!r.ok) throw httpError(r.status === 529 ? 503 : r.status);
    const d = r.data || {};
    if (d.stop_reason === 'refusal') throw fail('bad_reply', 'The AI would not answer this. Try different words.');
    const out = (Array.isArray(d.content) ? d.content : []).filter(function (b) { return b && b.type === 'text' && typeof b.text === 'string'; }).map(function (b) { return b.text; }).join('');
    if (!out.trim()) throw fail('bad_reply');
    return out;
  }

  /* Any OpenAI-compatible address: /chat/completions. An empty key is fine for a local Ollama. */
  async function openaiAsk(c, kind, text, o) {
    const url = /\/chat\/completions$/.test(c.baseUrl) ? c.baseUrl : c.baseUrl + '/chat/completions';
    const headers = { 'content-type': 'application/json' };
    if (c.key) headers.authorization = 'Bearer ' + c.key;
    const send = function (jsonMode) {
      const body = { model: c.model, messages: [{ role: 'system', content: VOICE + (kind === 'json' ? JSON_ONLY : '') }, { role: 'user', content: text }] };
      if (jsonMode) body.response_format = { type: 'json_object' };
      return post(url, headers, body, o.signal);
    };
    let r = await send(kind === 'json');
    if (kind === 'json' && r.status === 400) r = await send(false);   // some servers do not know JSON mode: ask once without it
    if (!r.ok) throw httpError(r.status);
    const msg = r.data && Array.isArray(r.data.choices) && r.data.choices[0] ? r.data.choices[0].message : null;
    let out = msg ? msg.content : '';
    if (Array.isArray(out)) out = out.map(function (p) { return p && typeof p.text === 'string' ? p.text : ''; }).join('');
    if (typeof out !== 'string' || !out.trim()) throw fail('bad_reply', msg && msg.refusal ? 'The AI would not answer this. Try different words.' : '');
    return out;
  }

  function keyCall(kind, prompt, o) {
    const c = cfg;
    if (!usable(c)) return Promise.reject(offError());
    const fn = c.provider === 'gemini' ? geminiAsk : c.provider === 'anthropic' ? claudeAsk : openaiAsk;
    const ask = function (text) { return fn(c, kind, text, o); };
    return kind === 'json' ? asJson(ask, prompt, o) : ask(prompt);
  }

  /* ---------- the two calls the page uses ---------- */
  /* wait (at most 15 s) for start-up to finish, so a click in the first second still works */
  function settle(signal) {
    if (host.state !== 'wait' && chrome.state !== 'unknown') return Promise.resolve();
    return new Promise(function (resolve, reject) {
      const t = setTimeout(done, 15000);
      function done() { clearTimeout(t); if (signal) signal.removeEventListener('abort', stop); resolve(); }
      function stop() { clearTimeout(t); reject(fail('stopped')); }
      if (signal) signal.addEventListener('abort', stop, { once: true });
      booted.then(done, done);
    });
  }
  async function run(kind, prompt, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    if (typeof prompt !== 'string' || !prompt.trim()) throw fail('bad_reply', 'There is nothing to ask yet.');
    if (o.signal && o.signal.aborted) throw fail('stopped');
    await settle(o.signal);
    const tried = {};
    for (let i = 0; i < 3; i++) {                       // at most once per provider: never a retry loop
      const p = pick();
      if (!p || tried[p.id]) break;
      tried[p.id] = true;
      try { return await p.call(kind, prompt, o); }
      catch (e) {
        const err = e && e.name === 'AiError' ? e : fail(o.signal && o.signal.aborted ? 'stopped' : 'network');
        if (err.code !== 'not_allowed' || !err.gone) throw err;
        /* that provider was put away: the next one may answer (the browser's model is looked at now, if it never was) */
        if (!chrome.asked) await chromeCheck();
      }
    }
    throw offError();
  }
  /* look again at what is available (for example after the browser's model finished downloading in another tab) */
  function refresh() {
    const p = HOSTED && host.state === 'ready' ? Promise.resolve() : chromeCheck();
    return p.then(function () { emit(); return status(); });
  }

  J.ai = {
    status: status,
    /* json(prompt, { signal, fresh, tier, schema }) -> a parsed object (or array) */
    json: function (prompt, opts) { return run('json', prompt, opts); },
    /* text(prompt, { signal, fresh, tier, onText }) -> a string */
    text: function (prompt, opts) { return run('text', prompt, opts).then(function (t) { return String(t); }); },
    configure: configure,
    clear: clear,
    config: config,
    on: on,
    kinds: KINDS,
    chromeDownload: chromeDownload,
    refresh: refresh,
    ready: function () { return booted; }
  };

  cfg = readCfg();
  booted = Promise.all([
    bootHost().then(function () {
      /* on a hosted page the browser's own model is only looked at when the host's AI is not there */
      if (HOSTED && host.state === 'ready') { chrome.state = 'none'; return null; }
      return chromeCheck();
    })
  ]).then(emit, emit);
})();
