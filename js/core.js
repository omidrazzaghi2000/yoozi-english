// هسته‌ی منطق برنامه: ساخت درس‌ها و پرسش‌ها از روی محتوا، و محاسبه‌ی آمار پیشرفت.
// این فایل به صفحه (DOM) وابسته نیست تا بشود جداگانه آزمایشش کرد.
(function (root) {
  'use strict';
  const YZ = (root.YZ = root.YZ || {});

  /* ---------- ابزارهای کوچک ---------- */
  YZ.fa = (n) => Number(n).toLocaleString('fa-IR', { useGrouping: false, maximumFractionDigits: 0 });
  YZ.esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  YZ.dateKey = (d) => {
    const x = new Date(d);
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  };
  YZ.uuid = () => {
    if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  };

  YZ.SKILLS = {
    reading: { fa: 'خواندن', icon: 'book', color: 'blue', tip: 'کلمه‌ها و جمله‌ها را ببین و معنی‌شان را پیدا کن' },
    listening: { fa: 'شنیدن', icon: 'headphones', color: 'purple', tip: 'گوش کن و جواب درست را انتخاب کن' },
    writing: { fa: 'نوشتن', icon: 'pencil', color: 'pink', tip: 'حرف‌ها را کنار هم بچین و کلمه بنویس' },
    speaking: { fa: 'صحبت کردن', icon: 'mic', color: 'mint', tip: 'بشنو و با صدای بلند تکرار کن' },
    test: { fa: 'آزمون فصل', icon: 'award', color: 'amber', tip: 'صحیح و غلط، جای خالی، تستی و وصل‌کردنی' },
  };
  YZ.SKILL_ORDER = ['reading', 'listening', 'writing', 'speaking', 'test'];
  YZ.PASS = 0.5; // نمره‌ی قبولی هر درس
  YZ.LEVELS = ['تازه‌وارد', 'کنجکاو', 'کاوشگر', 'زبان‌آموز', 'ستاره', 'قهرمان', 'استاد کوچک'];
  YZ.XP_PER_LEVEL = 250;

  /* ---------- عدد تصادفیِ قابل تکرار ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(rng, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function cycler(list) {
    let i = 0;
    return () => list[i++ % list.length];
  }
  YZ._shuffle = shuffle;
  YZ._rng = mulberry32;

  /* ---------- ساخت پرسش‌ها ---------- */
  const ABC = 'abcdefghijklmnopqrstuvwxyz';
  const isSingle = (w) => /^[a-z]{3,8}$/.test(w.en);

  function others(rng, W, w, n, key) {
    const seen = new Set([w[key]]);
    const out = [];
    for (const x of shuffle(rng, W)) {
      if (x.id === w.id || seen.has(x[key])) continue;
      seen.add(x[key]);
      out.push(x);
      if (out.length === n) break;
    }
    return out;
  }
  function mcq(rng, W, w, o) {
    const key = o.optKey;
    const opts = shuffle(rng, [w].concat(others(rng, W, w, o.n || 3, key)));
    return {
      type: 'mcq',
      word_id: w.id,
      prompt: o.prompt,
      show: o.show || null,
      say: o.say || null,
      options: opts.map((x) => o.fmt(x)),
      answer: opts.indexOf(w),
      correct_text: o.fmt(w).t,
    };
  }
  const fmtFa = (x) => ({ t: x.fa });
  const fmtEn = (x) => ({ t: x.en, ltr: true });
  const fmtPic = (x) => ({ t: x.fa, e: x.emoji });
  const fmtSfa = (x) => ({ t: x.sfa });

  const Q = {
    meaning: (rng, W, w) =>
      mcq(rng, W, w, { prompt: 'معنی این کلمه چیست؟', show: { e: w.emoji, en: w.en }, optKey: 'fa', fmt: fmtFa }),
    word: (rng, W, w) =>
      mcq(rng, W, w, { prompt: 'انگلیسیِ این کلمه کدام است؟', show: { e: w.emoji, fa: w.fa }, optKey: 'en', fmt: fmtEn }),
    sentence: (rng, W, w) =>
      mcq(rng, W, w, { prompt: 'معنی این جمله چیست؟', show: { en: w.sen }, optKey: 'sfa', fmt: fmtSfa, n: 2 }),
    listenPic: (rng, W, w) =>
      mcq(rng, W, w, { prompt: 'گوش کن و جواب درست را انتخاب کن', say: w.en, optKey: 'fa', fmt: fmtPic }),
    listenWord: (rng, W, w) =>
      mcq(rng, W, w, { prompt: 'گوش کن؛ کدام کلمه را شنیدی؟', say: w.en, optKey: 'en', fmt: fmtEn }),
    listenSentence: (rng, W, w) =>
      mcq(rng, W, w, { prompt: 'گوش کن؛ معنی جمله‌ای که شنیدی کدام است؟', say: w.sen, optKey: 'sfa', fmt: fmtSfa, n: 2 }),
    firstLetter: (rng, W, w) => {
      const L = w.en[0].toUpperCase();
      const pool = shuffle(rng, ABC.toUpperCase().split('').filter((c) => c !== L)).slice(0, 3);
      const opts = shuffle(rng, [L].concat(pool));
      return {
        type: 'mcq', word_id: w.id, prompt: 'این کلمه با کدام حرف شروع می‌شود؟',
        show: { e: w.emoji, en: w.en }, say: null,
        options: opts.map((c) => ({ t: c, ltr: true, big: true })), answer: opts.indexOf(L), correct_text: L,
      };
    },
    smallLetter: (rng, W, w) => {
      const L = w.letter;
      const l = L.toLowerCase();
      const pool = shuffle(rng, ABC.split('').filter((c) => c !== l)).slice(0, 3);
      const opts = shuffle(rng, [l].concat(pool));
      return {
        type: 'mcq', word_id: w.id, prompt: 'حرف کوچکِ این حرف بزرگ کدام است؟',
        show: { en: L, huge: true }, say: null,
        options: opts.map((c) => ({ t: c, ltr: true, big: true })), answer: opts.indexOf(l), correct_text: l,
      };
    },
    tf: (rng, W, w) => {
      const truth = rng() < 0.5;
      const fa = truth ? w.fa : others(rng, W, w, 1, 'fa')[0].fa;
      return {
        type: 'tf', word_id: w.id, prompt: 'درست است یا غلط؟',
        show: { e: w.emoji, en: w.en, fa: fa }, answer: truth, correct_text: w.en + ' = ' + w.fa,
      };
    },
    blank: (rng, W, w) => {
      const pos = Math.floor(rng() * w.en.length);
      const letter = w.en[pos];
      const pool = shuffle(rng, ABC.split('').filter((c) => c !== letter)).slice(0, 3);
      return {
        type: 'blank', word_id: w.id, prompt: 'حرف جاافتاده را پیدا کن',
        show: { e: w.emoji, fa: w.fa }, masked: w.en.slice(0, pos) + '_' + w.en.slice(pos + 1),
        options: shuffle(rng, [letter].concat(pool)), answer: letter, correct_text: w.en,
      };
    },
    unscramble: (rng, W, w, dictation) => {
      let letters = w.en.split('');
      if (dictation) letters = letters.concat(shuffle(rng, ABC.split('').filter((c) => !w.en.includes(c))).slice(0, 2));
      let mixed = shuffle(rng, letters);
      for (let i = 0; i < 6 && mixed.join('') === letters.join(''); i++) mixed = shuffle(rng, letters);
      return {
        type: 'unscramble', word_id: w.id,
        prompt: dictation ? 'گوش کن و کلمه را با حرف‌ها بساز (دو حرف اضافه است)' : 'حرف‌ها را مرتّب کن و کلمه را بساز',
        show: dictation ? { e: w.emoji } : { e: w.emoji, fa: w.fa },
        say: dictation ? w.en : null, letters: mixed, answer: w.en, correct_text: w.en,
      };
    },
    type: (rng, W, w) => ({
      type: 'type', word_id: w.id, prompt: 'این کلمه را با صفحه‌کلید بنویس',
      show: { e: w.emoji, en: w.en, fa: w.fa }, answer: w.en, correct_text: w.en,
    }),
    speak: (rng, W, w, sentence) => ({
      type: 'speak', word_id: w.id,
      prompt: sentence ? 'گوش کن و جمله را با صدای بلند بگو' : 'گوش کن و کلمه را با صدای بلند بگو',
      show: { e: w.emoji, en: sentence ? w.sen : w.en, fa: sentence ? w.sfa : w.fa },
      say: sentence ? w.sen : w.en, answer: 'ok', correct_text: sentence ? w.sen : w.en,
    }),
    match: (rng, W, list) => ({
      type: 'match', word_id: null, word_ids: list.map((w) => w.id),
      prompt: 'هر کلمه را به معنی‌اش وصل کن',
      pairs: list.map((w) => ({ l: w.en, r: w.emoji + ' ' + w.fa })),
      right_order: shuffle(rng, list.map((_, i) => i)), answer: 'ok', correct_text: '',
    }),
  };

  const GEN = {
    reading(rng, W, alpha) {
      const next = cycler(shuffle(rng, W));
      const qs = [];
      if (alpha) {
        for (let i = 0; i < 3; i++) qs.push(Q.smallLetter(rng, W, next()));
        const starters = W.filter((w) => w.letter && w.en[0].toUpperCase() === w.letter);
        const ns = cycler(shuffle(rng, starters));
        for (let i = 0; i < 2; i++) qs.push(Q.firstLetter(rng, W, ns()));
      }
      for (let i = 0; i < 4; i++) qs.push(Q.meaning(rng, W, next()));
      for (let i = 0; i < 3; i++) qs.push(Q.word(rng, W, next()));
      for (let i = 0; i < (alpha ? 2 : 3); i++) qs.push(Q.sentence(rng, W, next()));
      return qs;
    },
    listening(rng, W) {
      const next = cycler(shuffle(rng, W));
      const qs = [];
      for (let i = 0; i < 4; i++) qs.push(Q.listenPic(rng, W, next()));
      for (let i = 0; i < 3; i++) qs.push(Q.listenWord(rng, W, next()));
      for (let i = 0; i < 3; i++) qs.push(Q.listenSentence(rng, W, next()));
      return qs;
    },
    writing(rng, W) {
      const next = cycler(shuffle(rng, W.filter(isSingle)));
      const qs = [];
      for (let i = 0; i < 3; i++) qs.push(Q.blank(rng, W, next()));
      for (let i = 0; i < 3; i++) qs.push(Q.unscramble(rng, W, next(), false));
      for (let i = 0; i < 2; i++) qs.push(Q.unscramble(rng, W, next(), true));
      for (let i = 0; i < 2; i++) qs.push(Q.type(rng, W, next()));
      return qs;
    },
    speaking(rng, W) {
      const next = cycler(shuffle(rng, W));
      const qs = [];
      for (let i = 0; i < 6; i++) qs.push(Q.speak(rng, W, next(), false));
      for (let i = 0; i < 2; i++) qs.push(Q.speak(rng, W, next(), true));
      return qs;
    },
    test(rng, W) {
      const next = cycler(shuffle(rng, W));
      const nextS = cycler(shuffle(rng, W.filter(isSingle)));
      const qs = [];
      for (let i = 0; i < 3; i++) qs.push(Q.tf(rng, W, next()));
      for (let i = 0; i < 2; i++) qs.push(Q.blank(rng, W, nextS()));
      for (let i = 0; i < 2; i++) qs.push(Q.meaning(rng, W, next()));
      for (let i = 0; i < 2; i++) qs.push(Q.listenWord(rng, W, next()));
      qs.push(Q.match(rng, W, shuffle(rng, W).slice(0, 5)));
      for (let i = 0; i < 2; i++) qs.push(Q.unscramble(rng, W, nextS(), false));
      return qs;
    },
  };

  /** از روی محتوا (COURSE) جدول‌های پایگاه‌داده را می‌سازد. */
  YZ.buildCourse = function (COURSE) {
    const units = [], lessons = [], words = [], questions = [];
    COURSE.units.forEach((u, ui) => {
      const uid = ui + 1;
      const W = u.words.map((w, i) => ({
        id: uid * 100 + i + 1, unit_id: uid, en: w[0], fa: w[1], emoji: w[2], sen: w[3], sfa: w[4], letter: w[5] || null,
      }));
      words.push.apply(words, W);
      units.push({
        id: uid, order: uid, emoji: u.emoji, color: u.color, title_fa: u.title_fa, title_en: u.title_en,
        desc_fa: u.desc_fa, word_count: W.length,
      });
      const rng = mulberry32(uid * 7919 + COURSE.version);
      const alpha = W.every((w) => w.letter);
      YZ.SKILL_ORDER.forEach((skill, k) => {
        const lid = uid * 10 + k + 1;
        const qs = GEN[skill](rng, W, alpha);
        qs.forEach((q, i) => {
          q.id = lid * 100 + i + 1;
          q.lesson_id = lid;
          q.order = i + 1;
          questions.push(q);
        });
        lessons.push({ id: lid, unit_id: uid, order: k + 1, skill: skill, title_fa: YZ.SKILLS[skill].fa, q_count: qs.length });
      });
    });
    return { units, lessons, words, questions };
  };

  /* ---------- آمار پیشرفت ---------- */
  YZ.starsFor = (ratio) => (ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : ratio >= YZ.PASS ? 1 : 0);

  /**
   * course: {units, lessons, words}  attempts: آرایه‌ی تلاش‌ها
   * خروجی: همه‌ی چیزی که داشبورد و کارنامه نشان می‌دهند.
   */
  YZ.computeStats = function (course, attempts, now) {
    now = now || new Date();
    const lessonsById = {}, unitsById = {};
    course.lessons.forEach((l) => (lessonsById[l.id] = l));
    course.units.forEach((u) => (unitsById[u.id] = u));

    const best = {}; // lesson_id → {ratio, stars, tries}
    const ws = {}; // word_id → {seen, ok}
    const days = {}; // dateKey → {lessons, seconds, xp}
    let xp = 0, seconds = 0;
    const sorted = attempts.slice().sort((a, b) => String(a.finished_at).localeCompare(String(b.finished_at)));

    for (const a of sorted) {
      if (!lessonsById[a.lesson_id] || !a.total) continue;
      const ratio = a.score / a.total;
      const b = best[a.lesson_id] || (best[a.lesson_id] = { ratio: 0, stars: 0, tries: 0 });
      b.tries++;
      if (ratio > b.ratio) b.ratio = ratio;
      b.stars = Math.max(b.stars, YZ.starsFor(ratio));
      xp += a.xp || 0;
      seconds += a.duration_sec || 0;
      const k = YZ.dateKey(a.finished_at);
      const d = days[k] || (days[k] = { lessons: 0, seconds: 0, xp: 0 });
      d.lessons++;
      d.seconds += a.duration_sec || 0;
      d.xp += a.xp || 0;
      for (const ans of a.answers || []) {
        const ids = ans.word_ids || (ans.word_id ? [ans.word_id] : []);
        for (const id of ids) {
          const s = ws[id] || (ws[id] = { seen: 0, ok: 0 });
          s.seen++;
          if (ans.correct) s.ok++;
        }
      }
    }

    const ratioOf = (id) => (best[id] ? best[id].ratio : 0);
    const avg = (list) => (list.length ? list.reduce((s, x) => s + x, 0) / list.length : 0);
    const pct = (x) => Math.round(x * 100);

    const skills = {};
    YZ.SKILL_ORDER.forEach((sk) => {
      const ls = course.lessons.filter((l) => l.skill === sk);
      skills[sk] = {
        pct: pct(avg(ls.map((l) => ratioOf(l.id)))),
        done: ls.filter((l) => ratioOf(l.id) >= YZ.PASS).length,
        total: ls.length,
      };
    });

    const units = course.units.map((u) => {
      const ls = course.lessons.filter((l) => l.unit_id === u.id).sort((a, b) => a.order - b.order);
      return {
        id: u.id, emoji: u.emoji, color: u.color, title_fa: u.title_fa, title_en: u.title_en,
        pct: pct(avg(ls.map((l) => ratioOf(l.id)))),
        stars: ls.reduce((s, l) => s + (best[l.id] ? best[l.id].stars : 0), 0),
        max_stars: ls.length * 3,
        done: ls.filter((l) => ratioOf(l.id) >= YZ.PASS).length,
        total: ls.length,
        lessons: ls.map((l) => ({
          id: l.id, skill: l.skill, title_fa: l.title_fa, q_count: l.q_count,
          pct: pct(ratioOf(l.id)), stars: best[l.id] ? best[l.id].stars : 0, tries: best[l.id] ? best[l.id].tries : 0,
          passed: ratioOf(l.id) >= YZ.PASS,
        })),
      };
    });

    // کلمه‌ها
    const wordList = course.words.map((w) => {
      const s = ws[w.id] || { seen: 0, ok: 0 };
      const acc = s.seen ? s.ok / s.seen : 0;
      const state = s.ok >= 2 && acc >= 0.6 ? 'learned' : s.seen >= 2 && acc < 0.6 ? 'weak' : s.seen ? 'seen' : 'new';
      return { id: w.id, unit_id: w.unit_id, en: w.en, fa: w.fa, emoji: w.emoji, seen: s.seen, ok: s.ok, acc: pct(acc), state: state };
    });
    const learned = wordList.filter((w) => w.state === 'learned').length;
    const weak = wordList.filter((w) => w.state === 'weak').sort((a, b) => a.acc - b.acc).slice(0, 12);

    // روزهای پیاپی
    const dayMs = 86400000;
    const has = (d) => !!days[YZ.dateKey(d)];
    let streak = 0;
    let cursor = new Date(now);
    if (!has(cursor)) cursor = new Date(cursor.getTime() - dayMs);
    while (has(cursor)) {
      streak++;
      cursor = new Date(cursor.getTime() - dayMs);
    }
    let longest = 0, run = 0, prev = null;
    Object.keys(days).sort().forEach((k) => {
      const t = new Date(k + 'T12:00:00').getTime();
      run = prev !== null && Math.round((t - prev) / dayMs) === 1 ? run + 1 : 1;
      longest = Math.max(longest, run);
      prev = t;
    });

    const weekly = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * dayMs);
      const k = YZ.dateKey(d);
      const x = days[k] || { lessons: 0, seconds: 0, xp: 0 };
      weekly.push({ date: k, lessons: x.lessons, minutes: Math.ceil(x.seconds / 60), xp: x.xp, today: i === 0 });
    }

    const allLessons = course.lessons.slice().sort((a, b) => a.id - b.id);
    const lessonsDone = allLessons.filter((l) => ratioOf(l.id) >= YZ.PASS).length;
    const starsTotal = allLessons.reduce((s, l) => s + (best[l.id] ? best[l.id].stars : 0), 0);
    const nextL = allLessons.find((l) => ratioOf(l.id) < YZ.PASS) || null;

    const level = Math.floor(xp / YZ.XP_PER_LEVEL) + 1;
    const unitsDone = units.filter((u) => u.done === u.total).length;
    const fourSkills = ['reading', 'listening', 'writing', 'speaking'];
    const badges = [
      { id: 'first', t: 'اوّلین قدم', d: 'اوّلین درس را تمام کردی', on: lessonsDone >= 1 },
      { id: 'star3', t: 'سه‌ستاره', d: 'در یک درس سه ستاره گرفتی', on: Object.values(best).some((b) => b.stars === 3) },
      { id: 'all4', t: 'همه‌فن‌حریف', d: 'از هر چهار مهارت یک درس قبول شدی', on: fourSkills.every((s) => skills[s].done >= 1) },
      { id: 'streak3', t: 'سه روز پیاپی', d: 'سه روز پشت سر هم تمرین کردی', on: longest >= 3 },
      { id: 'streak7', t: 'یک هفته‌ی طلایی', d: 'هفت روز پشت سر هم تمرین کردی', on: longest >= 7 },
      { id: 'w25', t: '۲۵ کلمه', d: '۲۵ کلمه یاد گرفتی', on: learned >= 25 },
      { id: 'w50', t: '۵۰ کلمه', d: '۵۰ کلمه یاد گرفتی', on: learned >= 50 },
      { id: 'w100', t: '۱۰۰ کلمه', d: '۱۰۰ کلمه یاد گرفتی', on: learned >= 100 },
      { id: 'unit1', t: 'فصل کامل', d: 'همه‌ی درس‌های یک فصل را قبول شدی', on: unitsDone >= 1 },
      { id: 'unit5', t: 'نیمه‌ی راه', d: 'پنج فصل را کامل کردی', on: unitsDone >= 5 },
      { id: 'speaker', t: 'سخنگو', d: 'سه درس صحبت‌کردن را قبول شدی', on: skills.speaking.done >= 3 },
      { id: 'champ', t: 'قهرمان دوره', d: 'همه‌ی درس‌ها را قبول شدی', on: lessonsDone === allLessons.length && allLessons.length > 0 },
    ];

    const recent = sorted.slice(-12).reverse().map((a) => {
      const l = lessonsById[a.lesson_id];
      const u = l ? unitsById[l.unit_id] : null;
      return {
        at: a.finished_at, lesson_id: a.lesson_id, skill: l ? l.skill : a.skill,
        unit: u ? u.title_fa : '', emoji: u ? u.emoji : '', title: l ? l.title_fa : '',
        score: a.score, total: a.total, stars: YZ.starsFor(a.total ? a.score / a.total : 0),
        minutes: Math.max(1, Math.round((a.duration_sec || 0) / 60)),
      };
    });

    return {
      at: now.toISOString(),
      overall: pct(avg(allLessons.map((l) => ratioOf(l.id)))),
      lessons_done: lessonsDone, lessons_total: allLessons.length,
      stars: starsTotal, stars_max: allLessons.length * 3,
      xp: xp, level: level, level_title: YZ.LEVELS[Math.min(level, YZ.LEVELS.length) - 1],
      level_pct: Math.round(((xp % YZ.XP_PER_LEVEL) / YZ.XP_PER_LEVEL) * 100),
      xp_to_next: YZ.XP_PER_LEVEL - (xp % YZ.XP_PER_LEVEL),
      minutes: Math.ceil(seconds / 60), attempts: sorted.length,
      streak: streak, longest_streak: longest, active_days: Object.keys(days).length,
      words_learned: learned, words_total: wordList.length,
      skills: skills, units: units, weekly: weekly, badges: badges, recent: recent, weak: weak,
      next: nextL ? { id: nextL.id, skill: nextL.skill, unit: unitsById[nextL.unit_id].title_fa, emoji: unitsById[nextL.unit_id].emoji, title: nextL.title_fa } : null,
      wordList: wordList,
    };
  };

  /* ---------- گزارش قابل ارسال (داخل پیوند) ---------- */
  const b64e = (obj) => {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const b64d = (str) => {
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  };
  /** خلاصه‌ی فشرده‌ی پیشرفت که داخل یک پیوند جا می‌شود. */
  YZ.encodeSnapshot = function (stats, name) {
    const L = {};
    stats.units.forEach((u) => u.lessons.forEach((l) => { if (l.tries) L[l.id] = [l.pct, l.stars, l.tries]; }));
    return b64e({
      v: 1, n: name, at: stats.at, x: stats.xp, m: stats.minutes, a: stats.attempts,
      s: stats.streak, g: stats.longest_streak, d: stats.active_days, wl: stats.words_learned, L: L,
      W: stats.weekly.map((w) => [w.lessons, w.minutes]),
      R: stats.recent.slice(0, 8).map((r) => [r.at, r.lesson_id, r.score, r.total, r.minutes]),
      K: stats.weak.map((w) => w.id),
      B: stats.badges.filter((b) => b.on).map((b) => b.id),
    });
  };
  /** از روی خلاصه‌ی فشرده، همان شکل آمار داشبورد را دوباره می‌سازد. */
  YZ.statsFromSnapshot = function (course, str) {
    let c;
    try { c = b64d(str); } catch (e) { return null; }
    if (!c || c.v !== 1 || typeof c.L !== 'object' || !Array.isArray(c.W)) return null;
    const at = new Date(c.at);
    if (isNaN(at)) return null;
    const fake = Object.keys(c.L).map((id) => ({
      id: 's' + id, lesson_id: Number(id), finished_at: c.at, score: Number(c.L[id][0]) || 0, total: 100, xp: 0, duration_sec: 0, answers: [],
    }));
    const s = YZ.computeStats(course, fake, at);
    const num = (v) => Number(v) || 0;
    s.name = String(c.n || '');
    s.shared = true;
    s.xp = num(c.x);
    s.level = Math.floor(s.xp / YZ.XP_PER_LEVEL) + 1;
    s.level_title = YZ.LEVELS[Math.min(s.level, YZ.LEVELS.length) - 1];
    s.level_pct = Math.round(((s.xp % YZ.XP_PER_LEVEL) / YZ.XP_PER_LEVEL) * 100);
    s.xp_to_next = YZ.XP_PER_LEVEL - (s.xp % YZ.XP_PER_LEVEL);
    s.minutes = num(c.m); s.attempts = num(c.a); s.streak = num(c.s); s.longest_streak = num(c.g);
    s.active_days = num(c.d); s.words_learned = num(c.wl);
    s.units.forEach((u) => u.lessons.forEach((l) => { if (c.L[l.id]) l.tries = num(c.L[l.id][2]); }));
    s.weekly.forEach((w, i) => { const x = c.W[i] || [0, 0]; w.lessons = num(x[0]); w.minutes = num(x[1]); });
    const lessons = {}, units = {};
    course.lessons.forEach((l) => (lessons[l.id] = l));
    course.units.forEach((u) => (units[u.id] = u));
    s.recent = (c.R || []).filter((r) => lessons[r[1]]).map((r) => {
      const l = lessons[r[1]], u = units[l.unit_id];
      return { at: r[0], lesson_id: l.id, skill: l.skill, unit: u.title_fa, emoji: u.emoji, title: l.title_fa,
        score: num(r[2]), total: num(r[3]), stars: YZ.starsFor(num(r[3]) ? num(r[2]) / num(r[3]) : 0), minutes: num(r[4]) };
    });
    const weakIds = new Set(c.K || []);
    s.weak = course.words.filter((w) => weakIds.has(w.id)).map((w) => ({ id: w.id, en: w.en, fa: w.fa, emoji: w.emoji, acc: 0 }));
    const on = new Set(c.B || []);
    s.badges.forEach((b) => (b.on = on.has(b.id)));
    return s;
  };

  /* ---------- آیکون‌های SVG ---------- */
  const P = {
    home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    map: '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    chart: '<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>',
    mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
    headphones: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>',
    award: '<circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    play: '<polygon points="5 3 19 12 5 21 5 3"/>',
    next: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
    back: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    cloud: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
    message: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
    type: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>',
    turtle: '<circle cx="12" cy="12" r="10"/><line x1="8" y1="12" x2="16" y2="12"/>',
    heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  };
  YZ.icon = (name, cls) =>
    '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    (P[name] || '') + '</svg>';
  YZ.stars = (n, max) => {
    let s = '<span class="stars" role="img" aria-label="' + YZ.fa(n) + ' ستاره از ' + YZ.fa(max || 3) + '">';
    for (let i = 0; i < (max || 3); i++) s += YZ.icon('star', i < n ? 'on' : 'off');
    return s + '</span>';
  };
})(typeof window !== 'undefined' ? window : globalThis);
