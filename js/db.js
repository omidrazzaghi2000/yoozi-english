// لایه‌ی داده: پایگاه‌داده‌ی مرورگر (IndexedDB)، ورود، و همگام‌سازی ابری اختیاری.
(function () {
  'use strict';
  const YZ = window.YZ;
  const CFG = window.APP_CONFIG;
  const DB_NAME = 'yoozi-english';
  const DB_VERSION = 1;
  const CONTENT = ['units', 'lessons', 'words', 'questions'];
  let dbp = null;

  /* ---------- IndexedDB ---------- */
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        d.createObjectStore('units', { keyPath: 'id' });
        d.createObjectStore('lessons', { keyPath: 'id' }).createIndex('unit_id', 'unit_id');
        d.createObjectStore('words', { keyPath: 'id' }).createIndex('unit_id', 'unit_id');
        d.createObjectStore('questions', { keyPath: 'id' }).createIndex('lesson_id', 'lesson_id');
        const a = d.createObjectStore('attempts', { keyPath: 'id' });
        a.createIndex('lesson_id', 'lesson_id');
        a.createIndex('finished_at', 'finished_at');
        d.createObjectStore('notes', { keyPath: 'id' });
        d.createObjectStore('meta', { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }
  const wrap = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  async function store(name, mode) { return (await open()).transaction(name, mode || 'readonly').objectStore(name); }
  const all = async (name) => wrap((await store(name)).getAll());
  const get = async (name, key) => wrap((await store(name)).get(key));
  const byIndex = async (name, index, value) => wrap((await store(name)).index(index).getAll(value));
  const put = async (name, value) => wrap((await store(name, 'readwrite')).put(value));
  const del = async (name, key) => wrap((await store(name, 'readwrite')).delete(key));
  async function bulk(names, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const tx = d.transaction(names, 'readwrite');
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error);
      fn(tx);
    });
  }
  const meta = {
    get: async (k, dflt) => { const r = await get('meta', k); return r ? r.value : dflt; },
    set: (k, v) => put('meta', { key: k, value: v }),
  };

  async function seedIfNeeded() {
    const v = await meta.get('contentVersion', 0);
    if (v === window.COURSE.version) return false;
    const c = YZ.buildCourse(window.COURSE);
    await bulk(CONTENT.concat('meta'), (tx) => {
      CONTENT.forEach((n) => {
        const s = tx.objectStore(n);
        s.clear();
        c[n].forEach((row) => s.put(row));
      });
      tx.objectStore('meta').put({ key: 'contentVersion', value: window.COURSE.version });
    });
    return true;
  }

  let courseCache = null;
  async function course() {
    if (!courseCache) {
      const [units, lessons, words] = await Promise.all([all('units'), all('lessons'), all('words')]);
      courseCache = { units: units.sort((a, b) => a.order - b.order), lessons: lessons, words: words };
    }
    return courseCache;
  }

  YZ.db = {
    async init() { await open(); if (await seedIfNeeded()) courseCache = null; },
    course: course,
    meta: meta,
    async lesson(id) {
      const l = await get('lessons', id);
      if (!l) return null;
      const [unit, questions, words] = await Promise.all([get('units', l.unit_id), byIndex('questions', 'lesson_id', id), byIndex('words', 'unit_id', l.unit_id)]);
      return { lesson: l, unit: unit, questions: questions.sort((a, b) => a.order - b.order), words: words };
    },
    attempts: () => all('attempts'),
    addAttempt: (a) => put('attempts', a),
    async stats() { return YZ.computeStats(await course(), await all('attempts')); },
    async notes() { return (await all('notes')).sort((a, b) => String(b.at).localeCompare(String(a.at))); },
    addNote: (n) => put('notes', n),
    async deleteNote(id) {
      await del('notes', id);
      const gone = await meta.get('deletedNotes', []);
      if (!gone.includes(id)) gone.push(id);
      await meta.set('deletedNotes', gone);
    },
    /** همه‌ی داده‌های شخصی (برای پشتیبان‌گیری و همگام‌سازی). */
    async exportState() {
      return { v: 1, attempts: await all('attempts'), notes: await all('notes'), deletedNotes: await meta.get('deletedNotes', []), updated_at: new Date().toISOString() };
    },
    /** داده‌های دستگاه دیگر را با داده‌های این دستگاه یکی می‌کند (چیزی پاک نمی‌شود). */
    async mergeState(state) {
      if (!state || typeof state !== 'object') return 0;
      const mine = new Set((await all('attempts')).map((a) => a.id));
      const myNotes = new Set((await all('notes')).map((n) => n.id));
      const gone = new Set((await meta.get('deletedNotes', [])).concat(Array.isArray(state.deletedNotes) ? state.deletedNotes : []));
      const newA = (Array.isArray(state.attempts) ? state.attempts : []).filter((a) => a && a.id && a.lesson_id && !mine.has(a.id));
      const newN = (Array.isArray(state.notes) ? state.notes : []).filter((n) => n && n.id && !myNotes.has(n.id) && !gone.has(n.id));
      await bulk(['attempts', 'notes', 'meta'], (tx) => {
        newA.forEach((a) => tx.objectStore('attempts').put(a));
        newN.forEach((n) => tx.objectStore('notes').put(n));
        gone.forEach((id) => { if (myNotes.has(id)) tx.objectStore('notes').delete(id); });
        tx.objectStore('meta').put({ key: 'deletedNotes', value: Array.from(gone) });
      });
      return newA.length + newN.length;
    },
    async resetProgress() {
      await bulk(['attempts'], (tx) => tx.objectStore('attempts').clear());
    },
  };

  /* ---------- ورود ---------- */
  const SESSION_KEY = 'yz_session';
  const SESSION_DAYS = 30;
  const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  const unhex = (s) => new Uint8Array(s.match(/.{2}/g).map((h) => parseInt(h, 16)));

  async function pbkdf2(password) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(CFG.auth.salt), iterations: CFG.auth.iterations }, key, 256);
    return hex(bits);
  }
  function sameText(a, b) {
    if (a.length !== b.length) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  }
  // قفل ساده در برابر حدس زدن پی‌درپی رمز
  const FAIL_KEY = 'yz_fails';
  function lockedFor() {
    try {
      const f = JSON.parse(localStorage.getItem(FAIL_KEY) || '{}');
      return f.until && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 1000) : 0;
    } catch (e) { return 0; }
  }
  function noteFail(ok) {
    try {
      if (ok) return localStorage.removeItem(FAIL_KEY);
      const f = JSON.parse(localStorage.getItem(FAIL_KEY) || '{}');
      f.n = (f.n || 0) + 1;
      if (f.n >= 5) { f.until = Date.now() + 60000; f.n = 0; }
      localStorage.setItem(FAIL_KEY, JSON.stringify(f));
    } catch (e) { /* بدون حافظه هم کار می‌کند */ }
  }

  YZ.auth = {
    session() {
      try {
        const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
        return s && s.u === CFG.auth.username && s.exp > Date.now() ? s : null;
      } catch (e) { return null; }
    },
    /** نتیجه: {ok:true} یا {ok:false, error:'wrong'|'locked'|'unsupported', wait} */
    async login(username, password) {
      const wait = lockedFor();
      if (wait) return { ok: false, error: 'locked', wait: wait };
      const u = String(username || '').trim().toLowerCase();
      let ok = null;
      if (YZ.cloud.enabled) {
        try { ok = await YZ.cloud.login(u, password); } catch (e) { ok = null; /* اینترنت نیست: بررسی محلّی */ }
      }
      if (ok === null) {
        if (!(window.crypto && crypto.subtle)) return { ok: false, error: 'unsupported' };
        ok = u === CFG.auth.username && sameText(await pbkdf2(String(password || '')), CFG.auth.hash);
      }
      noteFail(ok);
      if (!ok) return { ok: false, error: 'wrong' };
      localStorage.setItem(SESSION_KEY, JSON.stringify({ u: u, exp: Date.now() + SESSION_DAYS * 86400000 }));
      return { ok: true };
    },
    logout() {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(YZ.cloud.TOKEN_KEY);
    },
  };

  /* ---------- همگام‌سازی ابری (Supabase) ---------- */
  const cloudCfg = CFG.cloud || {};
  const base = String(cloudCfg.supabaseUrl || '').replace(/\/+$/, '');
  async function rpc(fn, args) {
    const r = await fetch(base + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cloudCfg.supabaseAnonKey, Authorization: 'Bearer ' + cloudCfg.supabaseAnonKey },
      body: JSON.stringify(args),
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) {
      const err = new Error((body && body.message) || 'cloud_error');
      err.status = r.status;
      throw err;
    }
    return body;
  }
  let syncing = null;
  YZ.cloud = {
    TOKEN_KEY: 'yz_cloud_token',
    enabled: !!(base && cloudCfg.supabaseAnonKey),
    get token() { return localStorage.getItem(this.TOKEN_KEY); },
    /** true = رمز درست، false = رمز غلط؛ اگر شبکه قطع باشد خطا می‌دهد. */
    async login(username, password) {
      try {
        const token = await rpc('app_login', { p_username: username, p_password: password });
        if (!token) return false;
        localStorage.setItem(this.TOKEN_KEY, token);
        return true;
      } catch (e) {
        if (e.status && /too_many_attempts/.test(e.message)) return false;
        throw e;
      }
    },
    /** نتیجه: {ok, added, at} یا {ok:false, reason} */
    sync() {
      if (!this.enabled) return Promise.resolve({ ok: false, reason: 'off' });
      if (!this.token) return Promise.resolve({ ok: false, reason: 'no_token' });
      if (syncing) return syncing;
      const token = this.token;
      syncing = (async () => {
        try {
          const remote = await rpc('app_pull', { p_token: token });
          const added = await YZ.db.mergeState(remote);
          await rpc('app_push', { p_token: token, p_data: await YZ.db.exportState() });
          const at = new Date().toISOString();
          await meta.set('lastSync', at);
          return { ok: true, added: added, at: at };
        } catch (e) {
          if (/invalid_token/.test(e.message)) localStorage.removeItem(YZ.cloud.TOKEN_KEY);
          return { ok: false, reason: /invalid_token/.test(e.message) ? 'no_token' : 'network' };
        } finally {
          syncing = null;
        }
      })();
      return syncing;
    },
  };

  /* ---------- صدای انگلیسی ---------- */
  let voice = null;
  function pickVoice() {
    if (!('speechSynthesis' in window)) return null;
    const vs = speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang));
    const prefer = ['Samantha', 'Google US English', 'Microsoft Aria', 'Microsoft Jenny', 'Karen', 'Daniel'];
    voice = vs.find((v) => prefer.some((p) => v.name.includes(p))) || vs.find((v) => /en[-_]US/i.test(v.lang)) || vs[0] || null;
    return voice;
  }
  if ('speechSynthesis' in window) {
    pickVoice();
    speechSynthesis.addEventListener && speechSynthesis.addEventListener('voiceschanged', pickVoice);
  }
  YZ.canSpeak = 'speechSynthesis' in window;
  YZ.say = function (text, slow) {
    if (!YZ.canSpeak || !text) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text).replace(/[\u{1F000}-\u{1FFFF}]/gu, ''));
      u.lang = 'en-US';
      u.rate = slow ? 0.55 : 0.85;
      if (voice || pickVoice()) u.voice = voice;
      speechSynthesis.speak(u);
    } catch (e) { /* صدا در این مرورگر در دسترس نیست */ }
  };

  /* ---------- تصویر پشتیبان (یوزی) ----------
     اگر تصویر یک حالت هنوز ساخته نشده باشد، اوّل hello.png و بعد طرح ساده نشان داده می‌شود. */
  YZ.mascot = (pose, cls, alt) =>
    '<img class="mascot ' + (cls || '') + '" src="img/mascot/' + pose + '.png" alt="' + YZ.esc(alt || 'یوزی، پشتیبان مهربان تو') +
    '" onerror="if(!this.dataset.f){this.dataset.f=1;this.src=\'img/mascot/hello.png\'}else{this.onerror=null;this.src=\'img/mascot/fallback.svg\'}" width="320" height="320" decoding="async">';

  /* ---------- تاریخ ---------- */
  const fmt = (opts) => { try { return new Intl.DateTimeFormat('fa-IR', opts); } catch (e) { return new Intl.DateTimeFormat('fa', opts); } };
  const F = { day: fmt({ weekday: 'short' }), date: fmt({ month: 'long', day: 'numeric' }), full: fmt({ year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }), time: fmt({ hour: '2-digit', minute: '2-digit' }) };
  YZ.when = {
    day: (d) => F.day.format(new Date(d.length === 10 ? d + 'T12:00:00' : d)),
    date: (d) => F.date.format(new Date(d)),
    full: (d) => {
      const p = F.full.formatToParts(new Date(d));
      const g = (t) => (p.find((x) => x.type === t) || {}).value || '';
      return g('weekday') + ' ' + g('day') + ' ' + g('month') + ' ' + g('year');
    },
    time: (d) => F.time.format(new Date(d)),
  };
})();
