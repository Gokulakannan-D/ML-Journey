/* One shared copy for the website (phone and laptop): progress lives in a free Firebase Firestore database.
   Everyone with the link can read it. Only the owner, signed in, can change it, and that is checked by the
   database's own rules (see site/SYNC-SETUP.md), not by this page. The two values in sync-config.js
   (apiKey, projectId) are public by design: they name the project, they do not open it.
   Plain web requests, no library: nothing extra is loaded from another site. */
(function () {
  const J = window.J = window.J || {};
  const C = window.MLJ_SYNC || {};
  const on = typeof C.apiKey === 'string' && C.apiKey.length > 10 && typeof C.projectId === 'string' && /^[a-z0-9-]{4,40}$/.test(C.projectId);
  const AUTH_KEY = 'mlj:auth:v1';
  const DOCS = C.base || ('https://firestore.googleapis.com/v1/projects/' + C.projectId + '/databases/(default)/documents');
  const SIGN_IN = C.authBase || 'https://identitytoolkit.googleapis.com/v1';
  const TOKEN = C.tokenBase || 'https://securetoken.googleapis.com/v1';

  function readAuth() { try { const a = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); return a && a.refresh && a.uid ? a : null; } catch (e) { return null; } }
  function saveAuth(a) { try { if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a)); else localStorage.removeItem(AUTH_KEY); } catch (e) { /* storage off: you sign in again next time */ } }
  let auth = on ? readAuth() : null;
  let refreshing = null;
  const listeners = [];
  function emit() { listeners.slice().forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }

  /* ---------- Firestore values <-> plain JSON ---------- */
  function toFS(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (typeof v === 'string') return { stringValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(toFS) } };
    const fields = {};
    Object.keys(v).forEach(k => { fields[k] = toFS(v[k]); });
    return { mapValue: { fields: fields } };
  }
  function fromFS(f) {
    if (!f || typeof f !== 'object') return null;
    if ('stringValue' in f) return f.stringValue;
    if ('booleanValue' in f) return !!f.booleanValue;
    if ('integerValue' in f) return Number(f.integerValue);
    if ('doubleValue' in f) return Number(f.doubleValue);
    if ('nullValue' in f) return null;
    if ('timestampValue' in f) return f.timestampValue;
    if ('arrayValue' in f) return ((f.arrayValue && f.arrayValue.values) || []).map(fromFS);
    if ('mapValue' in f) return fieldsToObj((f.mapValue && f.mapValue.fields) || {});
    return null;
  }
  function fieldsToObj(fields) { const o = {}; Object.keys(fields || {}).forEach(k => { o[k] = fromFS(fields[k]); }); return o; }

  /* ---------- requests ---------- */
  function call(url, opts) {
    return fetch(url, Object.assign({ cache: 'no-store' }, opts)).catch(function () { throw { code: 'offline' }; }).then(function (r) {
      return r.text().then(function (t) {
        let body = null;
        try { body = t ? JSON.parse(t) : null; } catch (e) { body = null; }
        if (r.ok) return body;
        const msg = body && body.error ? (body.error.message || body.error.status || '') : '';
        throw { code: r.status === 401 ? 'expired' : r.status === 403 ? 'denied' : r.status === 404 ? 'missing' : r.status === 429 ? 'busy' : 'failed', status: r.status, msg: String(msg) };
      });
    });
  }

  /* ---------- the owner's sign-in (email and password, made by the owner in the Firebase console) ---------- */
  const SAY = {
    INVALID_LOGIN_CREDENTIALS: 'That email or password is not right.', INVALID_PASSWORD: 'That email or password is not right.',
    EMAIL_NOT_FOUND: 'That email or password is not right.', INVALID_EMAIL: 'That email does not look right.',
    USER_DISABLED: 'This account is switched off.', TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes.'
  };
  function signIn(email, password) {
    if (!on) return Promise.reject({ code: 'off' });
    return call(SIGN_IN + '/accounts:signInWithPassword?key=' + encodeURIComponent(C.apiKey), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: String(email || '').trim(), password: String(password || ''), returnSecureToken: true })
    }).then(function (b) {
      auth = { uid: b.localId, email: b.email, id: b.idToken, refresh: b.refreshToken, exp: Date.now() + (Number(b.expiresIn) || 3600) * 1000 };
      saveAuth(auth);
      emit();
      return auth;
    }, function (err) {
      const key = String(err.msg || '').split(':')[0].trim();
      throw { code: err.code === 'offline' ? 'offline' : 'auth', say: err.code === 'offline' ? 'No internet right now.' : (SAY[key] || 'Sign-in did not work.') };
    });
  }
  function signOut() { auth = null; saveAuth(null); emit(); }
  /* a fresh id token (they last an hour); the refresh token keeps you signed in on this device */
  function token(force) {
    if (!auth) return Promise.resolve(null);
    if (!force && auth.id && auth.exp - Date.now() > 5 * 60000) return Promise.resolve(auth.id);
    if (refreshing) return refreshing;
    refreshing = call(TOKEN + '/token?key=' + encodeURIComponent(C.apiKey), {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(auth.refresh)
    }).then(function (b) {
      auth = Object.assign({}, auth, { id: b.id_token, refresh: b.refresh_token || auth.refresh, exp: Date.now() + (Number(b.expires_in) || 3600) * 1000 });
      saveAuth(auth);
      return auth.id;
    }, function (err) {
      if (err.code !== 'offline' && err.code !== 'busy') signOut();          // the sign-in was withdrawn: sign in again
      throw err;
    }).finally(function () { refreshing = null; });
    return refreshing;
  }
  /* a write with the owner's token; one retry with a new token if the old one has just run out */
  function authed(url, opts, again) {
    return token(again).then(function (t) {
      if (!t) throw { code: 'denied' };
      return call(url, Object.assign({}, opts, { headers: Object.assign({}, opts.headers || {}, { Authorization: 'Bearer ' + t }) }));
    }).catch(function (err) {
      if (err && err.code === 'expired' && !again) return authed(url, opts, true);
      throw err;
    });
  }

  /* ---------- the four collections ---------- */
  const okColl = c => ['ticks', 'days', 'cards', 'caps'].includes(c);
  const okId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id);
  function list(coll) {
    if (!okColl(coll)) return Promise.reject({ code: 'failed' });
    const out = {};
    function page(tokenStr) {
      const url = DOCS + '/' + coll + '?pageSize=300' + (tokenStr ? '&pageToken=' + encodeURIComponent(tokenStr) : '');
      return call(url, { method: 'GET' }).then(function (b) {
        ((b && b.documents) || []).forEach(function (d) {
          const id = String(d.name || '').split('/').pop();
          if (okId(id)) out[id] = fieldsToObj(d.fields || {});
        });
        return b && b.nextPageToken ? page(b.nextPageToken) : out;
      });
    }
    return page(null);
  }
  function put(coll, id, data) {
    if (!okColl(coll) || !okId(id)) return Promise.reject({ code: 'failed' });
    const fields = {};
    Object.keys(data).forEach(k => { fields[k] = toFS(data[k]); });
    return authed(DOCS + '/' + coll + '/' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: fields }) });
  }
  function del(coll, id) {
    if (!okColl(coll) || !okId(id)) return Promise.reject({ code: 'failed' });
    return authed(DOCS + '/' + coll + '/' + id, { method: 'DELETE' });
  }

  J.sync = {
    on: on,
    user: () => (auth ? { uid: auth.uid, email: auth.email } : null),
    signedIn: () => !!auth,
    signIn: signIn, signOut: signOut,
    list: list, put: put, del: del,
    onChange: fn => listeners.push(fn)
  };
})();
