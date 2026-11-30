// برنامه‌ی اصلی بعد از ورود: داشبورد پیشرفت، نقشه‌ی درس‌ها، تمرین‌ها، کلمه‌ها و کارنامه.
(async function () {
  'use strict';
  const YZ = window.YZ;
  const CFG = window.APP_CONFIG;
  const { esc, fa, icon } = YZ;
  if (!YZ.auth.session()) return location.replace('index.html#login');

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const view = $('#view');
  const NAME = CFG.student.name;
  const NAV = [['/', 'home', 'پیشرفت من'], ['/units', 'map', 'درس‌ها'], ['/words', 'type', 'کلمه‌ها'], ['/report', 'chart', 'کارنامه']];
  const POSE = { reading: 'read', listening: 'listen', writing: 'write', speaking: 'speak', test: 'think' };
  let L = null; // وضعیت درسِ در حال اجرا
  let recog = null;

  /* ---------- ابزارها ---------- */
  function toast(msg) {
    $$('.toast').forEach((t) => t.remove());
    const t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }
  let actx = null;
  function tone(ok) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const notes = ok ? [660, 880] : [220];
      notes.forEach((f, i) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = ok ? 'sine' : 'triangle';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, actx.currentTime + i * 0.12);
        g.gain.exponentialRampToValueAtTime(0.18, actx.currentTime + i * 0.12 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + i * 0.12 + 0.22);
        o.connect(g).connect(actx.destination);
        o.start(actx.currentTime + i * 0.12);
        o.stop(actx.currentTime + i * 0.12 + 0.25);
      });
    } catch (e) { /* بدون صدا */ }
  }
  function animate() {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$('[data-off]', view).forEach((c) => (c.style.strokeDashoffset = c.dataset.off));
      $$('[data-w]', view).forEach((b) => (b.style.width = b.dataset.w + '%'));
      $$('[data-h]', view).forEach((b) => (b.style.height = b.dataset.h + '%'));
    }));
  }
  function ring(pct, label, cls) {
    const R = 96, C = 2 * Math.PI * R;
    return `<div class="ring ${cls || ''}" role="img" aria-label="${esc(label)}: ${fa(pct)} درصد">
      <svg viewBox="0 0 230 230" aria-hidden="true"><defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563eb"/><stop offset="1" stop-color="#ec4899"/></linearGradient></defs>
      <circle class="track" cx="115" cy="115" r="${R}"/><circle class="bar" cx="115" cy="115" r="${R}" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-off="${C * (1 - pct / 100)}"/></svg>
      <div class="mid"><b>${fa(pct)}٪</b><span>${esc(label)}</span></div></div>`;
  }
  const bar = (pct, cls) => `<div class="bar ${cls || ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i data-w="${pct}"></i></div>`;

  /* ---------- قطعه‌های مشترک داشبورد و کارنامه ---------- */
  function cOverall(s) {
    const tiles = [
      ['amber', 'zap', fa(s.streak), 'روز پیاپی تمرین'],
      ['blue', 'check', `${fa(s.lessons_done)} از ${fa(s.lessons_total)}`, 'درس قبول‌شده'],
      ['mint', 'type', `${fa(s.words_learned)} از ${fa(s.words_total)}`, 'کلمه‌ی یادگرفته'],
      ['pink', 'star', `${fa(s.stars)} از ${fa(s.stars_max)}`, 'ستاره'],
    ];
    return `<section class="clay" aria-labelledby="t-all">
      <h2 id="t-all">پیشرفت کل دوره</h2>
      <div class="big-progress">${ring(s.overall, 'کل دوره')}
        <div>
          <div class="tiles">${tiles.map((t) => `<div class="tile c-${t[0]}"><span class="blob sm">${icon(t[1])}</span><div><b>${t[2]}</b><span>${t[3]}</span></div></div>`).join('')}</div>
          <div class="level c-purple">
            <div class="row"><span>سطح ${fa(s.level)}: ${esc(s.level_title)}</span><span>${fa(s.xp)} امتیاز · ${fa(s.xp_to_next)} تا سطح بعد</span></div>
            ${bar(s.level_pct)}
          </div>
        </div>
      </div></section>`;
  }
  function cSkills(s) {
    return `<section aria-labelledby="t-sk"><h2 id="t-sk">پیشرفت در هر مهارت</h2>
      <div class="skills-5">${YZ.SKILL_ORDER.map((k) => {
        const m = YZ.SKILLS[k], x = s.skills[k];
        return `<div class="clay tint skill-tile c-${m.color}">
          <div class="top"><span class="blob sm">${icon(m.icon)}</span><span class="pct">${fa(x.pct)}٪</span></div>
          <h3>${m.fa}</h3>${bar(x.pct, 'thin')}
          <small>${fa(x.done)} از ${fa(x.total)} درس قبول شده</small></div>`;
      }).join('')}</div></section>`;
  }
  function cWeek(s) {
    const max = Math.max(10, ...s.weekly.map((d) => d.minutes));
    const total = s.weekly.reduce((a, d) => a + d.minutes, 0);
    const lessons = s.weekly.reduce((a, d) => a + d.lessons, 0);
    return `<section class="clay" aria-labelledby="t-wk"><h2 id="t-wk">تمرین هفت روز گذشته</h2>
      <p class="muted" style="margin:0">جمع: ${fa(total)} دقیقه در ${fa(lessons)} درس</p>
      <div class="week" role="img" aria-label="نمودار دقیقه‌های تمرین در هفت روز گذشته">${s.weekly.map((d) => `<div class="d ${d.minutes ? '' : 'zero'} ${d.today ? 'today' : ''}">
        <span class="v">${d.minutes ? fa(d.minutes) + '′' : '–'}</span>
        <span class="col" style="height:0" data-h="${d.minutes ? Math.max(8, Math.round((d.minutes / max) * 100)) : 4}"></span>
        <span class="n">${d.today ? 'امروز' : YZ.when.day(d.date)}</span></div>`).join('')}</div></section>`;
  }
  function cUnits(s, link) {
    return `<section class="clay" aria-labelledby="t-un"><h2 id="t-un">پیشرفت فصل‌ها</h2>
      ${s.units.map((u) => `<${link ? 'a href="#/units"' : 'div'} class="unit-row c-${u.color}">
        <span class="blob sm" aria-hidden="true">${u.emoji}</span>
        <div><div class="t">فصل ${fa(u.id)}: ${esc(u.title_fa)} <span class="muted" style="font-weight:600">(${fa(u.done)} از ${fa(u.total)} درس)</span></div>${bar(u.pct, 'thin')}</div>
        <span class="p">${fa(u.pct)}٪</span></${link ? 'a' : 'div'}>`).join('')}</section>`;
  }
  function cBadges(s) {
    const on = s.badges.filter((b) => b.on).length;
    return `<section class="clay" aria-labelledby="t-bd"><h2 id="t-bd">نشان‌ها <span class="chip c-amber">${fa(on)} از ${fa(s.badges.length)}</span></h2>
      <div class="badges">${s.badges.map((b) => `<div class="badge ${b.on ? '' : 'off'}">${icon(b.on ? 'award' : 'lock')}<b>${esc(b.t)}</b><small>${esc(b.d)}</small></div>`).join('')}</div></section>`;
  }
  function cRecent(s) {
    return `<section class="clay" aria-labelledby="t-rc"><h2 id="t-rc">آخرین فعالیت‌ها</h2>
      ${s.recent.length ? s.recent.slice(0, 6).map((r) => `<div class="act c-${YZ.SKILLS[r.skill].color}">
        <span class="blob sm">${icon(YZ.SKILLS[r.skill].icon)}</span>
        <div><div class="t">${esc(r.unit)}: ${esc(r.title)}</div><small class="muted">${YZ.when.date(r.at)} · ساعت ${YZ.when.time(r.at)} · ${fa(r.minutes)} دقیقه</small></div>
        <div class="end"><span class="s">${fa(r.score)} از ${fa(r.total)}</span> ${YZ.stars(r.stars)}</div></div>`).join('')
        : '<p class="empty">هنوز درسی انجام نشده است. اوّلین درس را شروع کن!</p>'}</section>`;
  }
  function cWeak(s) {
    return `<section class="clay" aria-labelledby="t-wk2"><h2 id="t-wk2">کلمه‌هایی که تمرین بیشتر می‌خواهند</h2>
      ${s.weak.length ? `<div class="words-chips">${s.weak.map((w) => `<button type="button" class="wchip c-coral" data-say="${esc(w.en)}"><span aria-hidden="true">${w.emoji}</span><span class="en">${esc(w.en)}</span><span>${esc(w.fa)}</span></button>`).join('')}</div>
        <p class="muted" style="margin:12px 0 0">روی هر کلمه بزن تا صدایش را بشنوی.</p>`
        : '<p class="empty">فعلاً کلمه‌ی سختی نداریم. عالی است!</p>'}</section>`;
  }
  view.addEventListener('click', (e) => {
    const b = e.target.closest('[data-say]');
    if (b) YZ.say(b.dataset.say, b.hasAttribute('data-slow'));
  });

  /* ---------- داشبورد ---------- */
  async function pageDash() {
    const s = await YZ.db.stats();
    const first = !s.attempts;
    const msg = first ? 'من یوزی هستم، پشتیبان تو. بیا اوّلین درس را با هم شروع کنیم!'
      : s.streak >= 2 ? `${fa(s.streak)} روز پشت سر هم تمرین کرده‌ای. همین‌طور ادامه بده!`
      : s.weekly[6].lessons ? 'امروز تمرین کرده‌ای. آفرین!' : 'امروز هنوز تمرین نکرده‌ای. یک درس کوتاه بخوانیم؟';
    view.innerHTML = `<div class="stack">
      <section class="clay hello">${YZ.mascot(first ? 'hello' : 'cheer')}
        <div><h1>سلام ${esc(NAME)}!</h1><p>${msg}</p>
        ${s.next ? `<a class="btn btn-amber btn-lg" href="#/lesson/${s.next.id}">${icon('play')}<span>${first ? 'شروع' : 'ادامه'}: ${esc(s.next.unit)}، ${esc(s.next.title)}</span></a>`
          : `<a class="btn btn-amber btn-lg" href="#/units">${icon('award')}<span>همه‌ی درس‌ها را قبول شدی! مرور کن</span></a>`}</div>
      </section>
      ${cOverall(s)}${cSkills(s)}
      <div class="grid-2">${cWeek(s)}${cUnits(s, true)}</div>
      ${cBadges(s)}
      <div class="grid-2">${cRecent(s)}${cWeak(s)}</div>
    </div>`;
    animate();
  }

  /* ---------- نقشه‌ی درس‌ها ---------- */
  async function pageUnits() {
    const s = await YZ.db.stats();
    const nextId = s.next ? s.next.id : 0;
    view.innerHTML = `<div class="page-title"><h1>نقشه‌ی درس‌ها</h1><span class="chip c-blue">${fa(s.lessons_done)} از ${fa(s.lessons_total)} درس قبول شده</span></div>
      <div class="stack">${s.units.map((u) => `<section class="clay tint unit-card c-${u.color}" aria-labelledby="u${u.id}">
        <div class="head"><span class="blob" aria-hidden="true">${u.emoji}</span>
          <div><h2 id="u${u.id}">فصل ${fa(u.id)}: ${esc(u.title_fa)}</h2><span class="en" style="font-weight:700">${esc(u.title_en)}</span></div>
          <div class="p">${fa(u.pct)}٪<br>${YZ.stars(Math.round(u.stars / u.total), 3)}</div></div>
        ${bar(u.pct, 'thin')}
        <div class="lesson-list">${u.lessons.map((l) => {
          const m = YZ.SKILLS[l.skill];
          return `<a class="lesson-btn c-${m.color} ${l.passed ? 'done' : ''} ${l.id === nextId ? 'next' : ''}" href="#/lesson/${l.id}">
            <span class="blob sm">${icon(m.icon)}</span><span>${m.fa}</span>${YZ.stars(l.stars)}
            <small>${l.tries ? 'بهترین نمره: ' + fa(l.pct) + '٪' : l.id === nextId ? 'درس بعدی تو' : fa(l.q_count) + ' سؤال'}</small></a>`;
        }).join('')}</div></section>`).join('')}</div>`;
    animate();
  }

  /* ---------- دفترچه‌ی کلمه‌ها ---------- */
  async function pageWords(unitFilter) {
    const s = await YZ.db.stats();
    const course = await YZ.db.course();
    const uid = Number(unitFilter) || 0;
    const list = s.wordList.filter((w) => !uid || w.unit_id === uid);
    const count = (st) => s.wordList.filter((w) => w.state === st).length;
    const letters = {};
    course.words.forEach((w) => (letters[w.id] = w.letter));
    view.innerHTML = `<div class="page-title"><h1>دفترچه‌ی کلمه‌ها</h1>
        <span class="chip c-mint">یادگرفته: ${fa(count('learned'))}</span><span class="chip c-amber">در حال یادگیری: ${fa(count('seen') + count('weak'))}</span><span class="chip c-blue">تازه: ${fa(count('new'))}</span></div>
      <div class="words-chips" style="margin-bottom:20px" role="group" aria-label="انتخاب فصل">
        <a class="wchip c-${uid ? 'sky' : 'blue'}" href="#/words" ${uid ? '' : 'aria-current="true"'}>همه</a>
        ${course.units.map((u) => `<a class="wchip c-${u.id === uid ? 'blue' : 'sky'}" href="#/words?u=${u.id}" ${u.id === uid ? 'aria-current="true"' : ''}><span aria-hidden="true">${u.emoji}</span>${esc(u.title_fa)}</a>`).join('')}
      </div>
      <p class="muted">روی هر کارت بزن تا تلفّظش را بشنوی. سه نقطه‌ی سبز یعنی کلمه را یاد گرفته‌ای.</p>
      <div class="word-grid">${list.map((w) => `<button type="button" class="word-card ${w.state}" data-say="${esc(w.en)}" aria-label="${esc(w.en)}، یعنی ${esc(w.fa)}">
        ${letters[w.id] ? `<span class="letter">${letters[w.id]}${letters[w.id].toLowerCase()}</span>` : ''}
        <span class="e" aria-hidden="true">${w.emoji}</span><span class="en">${esc(w.en)}</span><span class="fa">${esc(w.fa)}</span>
        <span class="lvl" aria-hidden="true"><i></i><i></i><i></i></span></button>`).join('')}</div>`;
  }

  /* ---------- درس ---------- */
  function stopLesson() {
    L = null;
    if (recog) { try { recog.abort(); } catch (e) { /* */ } recog = null; }
    if (YZ.canSpeak) speechSynthesis.cancel();
  }
  async function pageLesson(id) {
    const data = await YZ.db.lesson(id);
    if (!data) {
      view.innerHTML = `<div class="clay center"><h1>این درس پیدا نشد</h1><a class="btn" href="#/units">برگشت به درس‌ها</a></div>`;
      return;
    }
    L = { data: data, i: 0, answers: [], started: Date.now(), self: !SR };
    const { lesson, unit, words, questions } = data;
    const m = YZ.SKILLS[lesson.skill];
    view.innerHTML = `<div class="lesson-wrap stack">
      <div class="page-title"><a class="btn btn-sm btn-white" href="#/units">${icon('back')}<span>درس‌ها</span></a>
        <h1>فصل ${fa(unit.order)}: ${esc(unit.title_fa)}، ${m.fa}</h1></div>
      <section class="clay c-${m.color}">
        <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">${YZ.mascot(POSE[lesson.skill], '', '')}
          <div style="flex:1;min-width:200px"><h2 style="margin-bottom:4px">اوّل کلمه‌ها را مرور کن</h2>
          <p class="muted" style="margin:0">${m.tip}. روی هر کارت بزن تا صدایش را بشنوی.</p></div></div>
        <div class="word-grid">${words.map((w) => `<button type="button" class="word-card" data-say="${esc(w.en)}" aria-label="${esc(w.en)}، یعنی ${esc(w.fa)}">
          ${w.letter ? `<span class="letter">${w.letter}${w.letter.toLowerCase()}</span>` : ''}
          <span class="e" aria-hidden="true">${w.emoji}</span><span class="en">${esc(w.en)}</span><span class="fa">${esc(w.fa)}</span></button>`).join('')}</div>
        <details><summary style="font-weight:800;cursor:pointer;min-height:44px;display:flex;align-items:center">جمله‌های این فصل</summary>
          <div style="display:grid;gap:8px;margin-top:8px">${words.map((w) => `<div class="sentence-box"><button type="button" class="linkbtn" data-say="${esc(w.sen)}" aria-label="شنیدن جمله">${icon('volume')}</button>
            <span class="en" style="font-weight:700">${esc(w.sen)}</span><br><span class="muted">${esc(w.sfa)}</span></div>`).join('')}</div></details>
        <div class="btn-row" style="margin-top:20px"><button type="button" class="btn btn-lg btn-pink" id="start">${icon('play')}<span>شروع تمرین (${fa(questions.length)} سؤال)</span></button></div>
      </section></div>`;
    const img = $('.lesson-wrap .mascot');
    if (img) { img.style.width = '110px'; img.style.height = 'auto'; }
    $('#start').addEventListener('click', renderQ);
  }

  function showHTML(q) {
    const s = q.show;
    let h = '';
    if (s) {
      h += '<div class="q-show">';
      if (s.e) h += `<span class="e" aria-hidden="true">${s.e}</span>`;
      if (q.type === 'tf') h += `<span class="eq"><span class="en" style="color:var(--primary-d)">${esc(s.en)}</span> = ${esc(s.fa)}</span>`;
      else {
        if (s.en) h += `<span class="en ${s.huge ? 'huge' : ''} ${s.en.length > 14 ? 'long' : ''}">${esc(s.en)}</span>`;
        if (s.fa) h += `<span class="fa">${esc(s.fa)}</span>`;
      }
      h += '</div>';
    }
    if (q.say) h += `<div class="listen-row">
      <button type="button" class="btn btn-round big" data-say="${esc(q.say)}" aria-label="پخش صدا">${icon('volume')}</button>
      <button type="button" class="btn btn-sm btn-white" data-say="${esc(q.say)}" data-slow>آهسته‌تر</button></div>`;
    return h;
  }
  function bodyHTML(q) {
    if (q.type === 'mcq') return `<div class="options ${q.options.length === 3 ? 'one' : ''}">${q.options.map((o, i) =>
      `<button type="button" class="opt ${o.big ? 'big' : ''}" ${o.ltr ? 'dir="ltr"' : ''} data-i="${i}">${o.e ? `<span class="e" aria-hidden="true">${o.e}</span>` : ''}<span>${esc(o.t)}</span></button>`).join('')}</div>`;
    if (q.type === 'tf') return `<div class="tf-row options two"><button type="button" class="opt" data-v="true">${icon('check')}<span>درست</span></button><button type="button" class="opt" data-v="false">${icon('x')}<span>غلط</span></button></div>`;
    if (q.type === 'blank') return `<div class="letters" aria-label="کلمه با یک حرف جاافتاده">${q.masked.split('').map((c) => c === '_' ? '<span class="ltr-tile blankslot" id="slot">?</span>' : `<span class="ltr-tile fixed">${c}</span>`).join('')}</div>
      <div class="letters" role="group" aria-label="حرف‌ها">${q.options.map((c) => `<button type="button" class="ltr-tile" data-c="${c}" aria-label="حرف ${c}">${c}</button>`).join('')}</div>`;
    if (q.type === 'unscramble') return `<div class="letters slots" id="slots" aria-label="کلمه‌ی تو" aria-live="polite"></div>
      <div class="letters" id="pool" role="group" aria-label="حرف‌ها">${q.letters.map((c, i) => `<button type="button" class="ltr-tile" data-k="${i}" aria-label="حرف ${c}">${c}</button>`).join('')}</div>
      <div class="btn-row"><button type="button" class="btn btn-sm btn-white" id="clear">پاک کردن</button><button type="button" class="btn" id="check" disabled>بررسی</button></div>`;
    if (q.type === 'type') return `<div class="field" style="max-width:360px;margin-inline:auto;width:100%"><label for="ans">اینجا بنویس</label>
      <input id="ans" dir="ltr" autocomplete="off" autocapitalize="none" spellcheck="false" inputmode="text" style="text-align:center;font-size:1.6rem;font-weight:800">
      <span class="hint" id="kb-hint">صفحه‌کلید باید روی انگلیسی باشد.</span></div>
      <div class="btn-row"><button type="button" class="btn" id="check">بررسی</button></div>`;
    if (q.type === 'match') return `<div class="match"><div class="col l">${q.pairs.map((p, i) => `<button type="button" class="opt" dir="ltr" data-l="${i}">${esc(p.l)}</button>`).join('')}</div>
      <div class="col r">${q.right_order.map((i) => `<button type="button" class="opt" data-r="${i}">${esc(q.pairs[i].r)}</button>`).join('')}</div></div>
      <p class="muted" style="margin:0">اوّل یک کلمه‌ی انگلیسی را بزن، بعد معنی‌اش را.</p>`;
    if (q.type === 'speak') return `<p class="mic-state" id="mic-state" aria-live="polite"></p><div class="btn-row" id="speak-row"></div>`;
    return '';
  }

  function renderQ() {
    if (!L) return;
    const qs = L.data.questions, q = qs[L.i], n = qs.length;
    view.innerHTML = `<div class="lesson-wrap">
      <div class="lesson-top"><a class="btn btn-sm btn-white btn-round" href="#/units" aria-label="خروج از درس">${icon('x')}</a>
        <div class="bar c-mint" role="progressbar" aria-label="پیشرفت درس" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${L.i}"><i style="width:${(L.i / n) * 100}%"></i></div>
        <span class="count">${fa(L.i + 1)} از ${fa(n)}</span></div>
      <section class="clay q-card" id="q"><h1 class="q-prompt" tabindex="-1">${esc(q.prompt)}</h1>${showHTML(q)}${bodyHTML(q)}<div id="fb"></div></section></div>`;
    window.scrollTo(0, 0);
    bindQ(q);
    if (q.say && q.type !== 'speak') setTimeout(() => L && YZ.say(q.say), 400);
  }

  function done(q, correct, given) {
    if (!L || L.locked) return;
    L.locked = true;
    L.answers.push({ q: q.id, word_id: q.word_id || null, word_ids: q.word_ids || null, given: String(given), correct: !!correct });
    tone(correct);
    $$('#q button:not([data-say]), #q input').forEach((b) => (b.disabled = true));
    const w = L.data.words.find((x) => x.id === q.word_id);
    if (w && q.type !== 'speak') setTimeout(() => L && YZ.say(q.type === 'mcq' && q.say && q.say !== w.en ? q.say : w.en), 250);
    const last = L.i === L.data.questions.length - 1;
    const good = ['آفرین!', 'عالی بود!', 'درست گفتی!', 'چه خوب!', 'Good job!'];
    $('#fb').innerHTML = `<div class="feedback ${correct ? 'ok' : 'no'}" role="status">
      <span class="blob sm ${correct ? 'c-mint' : 'c-coral'}">${icon(correct ? 'check' : 'x')}</span>
      <div class="msg"><b>${correct ? good[L.i % good.length] : 'اشکالی ندارد، یاد می‌گیری!'}</b>
        ${!correct && q.correct_text ? `جواب درست: <span class="en" style="font-weight:800">${esc(q.correct_text)}</span>` : ''}
        ${w && q.type !== 'tf' ? `<span class="muted"> ${w.emoji} <span class="en">${esc(w.en)}</span> یعنی ${esc(w.fa)}</span>` : ''}</div>
      <button type="button" class="btn ${correct ? 'btn-mint' : 'btn-pink'}" id="next"><span>${last ? 'پایان درس' : 'بعدی'}</span>${icon('next')}</button></div>`;
    const nx = $('#next');
    nx.focus();
    nx.addEventListener('click', () => {
      if (!L) return;
      L.locked = false;
      L.i++;
      if (L.i >= L.data.questions.length) finish(); else renderQ();
    });
  }

  function bindQ(q) {
    const box = $('#q');
    if (q.type === 'mcq') {
      $$('.opt', box).forEach((b) => b.addEventListener('click', () => {
        const i = Number(b.dataset.i), ok = i === q.answer;
        b.classList.add(ok ? 'ok' : 'no');
        if (!ok) $(`.opt[data-i="${q.answer}"]`, box).classList.add('ok');
        done(q, ok, i);
      }));
    } else if (q.type === 'tf') {
      $$('.opt', box).forEach((b) => b.addEventListener('click', () => {
        const v = b.dataset.v === 'true', ok = v === q.answer;
        b.classList.add(ok ? 'ok' : 'no');
        done(q, ok, v);
      }));
    } else if (q.type === 'blank') {
      $$('button.ltr-tile', box).forEach((b) => b.addEventListener('click', () => {
        const ok = b.dataset.c === q.answer;
        const slot = $('#slot');
        slot.textContent = q.answer;
        slot.classList.remove('blankslot');
        slot.classList.add('fixed');
        b.style.background = ok ? 'var(--ok-soft)' : 'var(--no-soft)';
        done(q, ok, b.dataset.c);
      }));
    } else if (q.type === 'unscramble') {
      const slots = $('#slots'), check = $('#check');
      const picked = [];
      const paint = () => {
        slots.innerHTML = picked.map((k, i) => `<button type="button" class="ltr-tile" data-p="${i}" aria-label="برداشتن حرف ${q.letters[k]}">${q.letters[k]}</button>`).join('');
        $$('#pool .ltr-tile').forEach((t) => t.classList.toggle('used', picked.includes(Number(t.dataset.k))));
        check.disabled = picked.length !== q.answer.length;
      };
      $('#pool').addEventListener('click', (e) => {
        const t = e.target.closest('.ltr-tile');
        if (!t || L.locked || picked.length >= q.answer.length) return;
        picked.push(Number(t.dataset.k));
        paint();
      });
      slots.addEventListener('click', (e) => {
        const t = e.target.closest('.ltr-tile');
        if (!t || L.locked) return;
        picked.splice(Number(t.dataset.p), 1);
        paint();
      });
      $('#clear').addEventListener('click', () => { picked.length = 0; paint(); });
      check.addEventListener('click', () => {
        const word = picked.map((k) => q.letters[k]).join('');
        done(q, word === q.answer, word);
      });
    } else if (q.type === 'type') {
      const inp = $('#ans');
      const go = () => {
        const v = inp.value.trim().toLowerCase();
        if (!v) return inp.focus();
        done(q, v === q.answer, v);
      };
      inp.addEventListener('input', () => {
        const persian = /[؀-ۿ]/.test(inp.value);
        $('#kb-hint').textContent = persian ? 'صفحه‌کلید روی فارسی است! آن را انگلیسی کن.' : 'صفحه‌کلید باید روی انگلیسی باشد.';
        $('#kb-hint').style.color = persian ? 'var(--no)' : '';
      });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      $('#check').addEventListener('click', go);
      inp.focus();
    } else if (q.type === 'match') {
      let sel = null, mistakes = 0, left = q.pairs.length;
      $$('[data-l]', box).forEach((b) => b.addEventListener('click', () => {
        $$('[data-l]', box).forEach((x) => x.classList.remove('sel'));
        b.classList.add('sel');
        sel = b;
        YZ.say(q.pairs[Number(b.dataset.l)].l);
      }));
      $$('[data-r]', box).forEach((b) => b.addEventListener('click', () => {
        if (!sel) return toast('اوّل یک کلمه‌ی انگلیسی را انتخاب کن');
        if (sel.dataset.l === b.dataset.r) {
          [sel, b].forEach((x) => { x.classList.remove('sel'); x.classList.add('gone'); x.disabled = true; });
          sel = null;
          left--;
          if (!left) done(q, mistakes <= 1, mistakes);
        } else {
          mistakes++;
          b.classList.add('no');
          setTimeout(() => b.classList.remove('no'), 450);
        }
      }));
    } else if (q.type === 'speak') bindSpeak(q);
  }

  /* ---------- صحبت کردن ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
  function similar(a, b) {
    a = norm(a); b = norm(b);
    if (!a || !b) return 0;
    if (a === b || (' ' + a + ' ').includes(' ' + b + ' ')) return 1;
    const m = a.length, n = b.length, d = [];
    for (let i = 0; i <= m; i++) d[i] = [i];
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return 1 - d[m][n] / Math.max(m, n);
  }
  function bindSpeak(q) {
    const state = $('#mic-state'), row = $('#speak-row');
    let tries = 0;
    const selfUI = (why) => {
      L.self = true;
      state.textContent = why || 'گوش کن، با صدای بلند تکرار کن و بعد دکمه را بزن.';
      row.innerHTML = `<button type="button" class="btn btn-mint" id="said">${icon('check')}<span>گفتم!</span></button>
        <button type="button" class="btn btn-sm btn-white" id="skip">بلد نبودم</button>`;
      $('#said').addEventListener('click', () => done(q, true, 'self'));
      $('#skip').addEventListener('click', () => done(q, false, 'skip'));
    };
    const micUI = () => {
      state.textContent = 'اوّل گوش کن، بعد دکمه‌ی میکروفون را بزن و بگو.';
      row.innerHTML = `<button type="button" class="btn btn-pink btn-lg" id="mic">${icon('mic')}<span>حالا تو بگو</span></button>
        <button type="button" class="btn btn-sm btn-white" id="skip">رد شو</button>
        <button type="button" class="linkbtn" id="nomic">میکروفون ندارم</button>`;
      $('#nomic').addEventListener('click', () => selfUI());
      $('#skip').addEventListener('click', () => done(q, false, 'skip'));
      $('#mic').addEventListener('click', () => {
        if (YZ.canSpeak) speechSynthesis.cancel();
        const mic = $('#mic');
        let settled = false;
        try {
          recog = new SR();
          recog.lang = 'en-US';
          recog.maxAlternatives = 5;
          recog.interimResults = false;
          recog.onresult = (e) => {
            settled = true;
            const alts = Array.from(e.results[0]).map((a) => a.transcript);
            const best = Math.max(...alts.map((a) => similar(a, q.say)));
            if (best >= 0.72) return done(q, true, 'ok');
            tries++;
            state.innerHTML = `شنیدم: <span class="en" style="font-weight:800">${esc(alts[0])}</span>. ${tries >= 3 ? 'سه بار تلاش کردی؛ می‌توانی رد شوی یا باز هم امتحان کنی.' : 'دوباره تلاش کن!'}`;
          };
          recog.onerror = (e) => {
            settled = true;
            if (['not-allowed', 'service-not-allowed', 'network', 'audio-capture', 'language-not-supported'].includes(e.error))
              selfUI('میکروفون یا سرویس تشخیص صدا در دسترس نیست. خودت با صدای بلند بگو و دکمه را بزن.');
            else state.textContent = 'صدایی نشنیدم. دوباره دکمه‌ی میکروفون را بزن.';
          };
          recog.onend = () => {
            if (mic.isConnected) { mic.classList.remove('mic-on'); mic.disabled = !!(L && L.locked); }
            if (!settled && state.isConnected) state.textContent = 'صدایی نشنیدم. دوباره دکمه‌ی میکروفون را بزن.';
          };
          recog.start();
          mic.classList.add('mic-on');
          mic.disabled = true;
          state.textContent = 'دارم گوش می‌کنم… بگو!';
        } catch (err) {
          selfUI('میکروفون در دسترس نیست. خودت با صدای بلند بگو و دکمه را بزن.');
        }
      });
    };
    if (L.self) selfUI(); else micUI();
    setTimeout(() => L && YZ.say(q.say), 400);
  }

  /* ---------- پایان درس ---------- */
  async function finish() {
    const { lesson, unit } = L.data;
    const total = L.answers.length;
    const score = L.answers.filter((a) => a.correct).length;
    const ratio = total ? score / total : 0;
    const stars = YZ.starsFor(ratio);
    const xp = score * 10 + stars * 5;
    const wrong = L.answers.filter((a) => !a.correct).map((a) => L.data.questions.find((q) => q.id === a.q)).filter((q) => q && q.correct_text);
    const attempt = {
      id: YZ.uuid(), lesson_id: lesson.id, unit_id: unit.id, skill: lesson.skill,
      started_at: new Date(L.started).toISOString(), finished_at: new Date().toISOString(),
      duration_sec: Math.min(3600, Math.round((Date.now() - L.started) / 1000)),
      score: score, total: total, stars: stars, xp: xp, answers: L.answers,
    };
    L = null;
    await YZ.db.addAttempt(attempt);
    YZ.cloud.sync().then(paintSync);
    const s = await YZ.db.stats();
    const passed = ratio >= YZ.PASS;
    const pose = stars === 3 ? 'trophy' : passed ? 'cheer' : 'sad';
    const text = stars === 3 ? 'فوق‌العاده بود! سه ستاره‌ی کامل!' : stars === 2 ? 'خیلی خوب بود! فقط کمی مانده تا سه ستاره.' : passed ? 'قبول شدی! با یک بار تمرین دیگر بهتر هم می‌شود.' : 'این بار نشد، ولی هر تمرین تو را قوی‌تر می‌کند. دوباره امتحان کن!';
    view.innerHTML = `<div class="lesson-wrap"><section class="clay result">
      ${YZ.mascot(pose)}
      <h1 style="margin:0" tabindex="-1" id="res-title">${text}</h1>
      ${YZ.stars(stars)}
      <div class="score">${fa(score)} از ${fa(total)}</div>
      <p class="muted" style="margin:0">فصل ${fa(unit.order)}: ${esc(unit.title_fa)}، ${esc(lesson.title_fa)} · ${fa(xp)} امتیاز گرفتی · پیشرفت کل دوره: ${fa(s.overall)}٪</p>
      ${wrong.length ? `<div style="width:100%"><h2 style="font-size:1.15rem">این‌ها را یک بار دیگر ببین</h2><div class="words-chips" style="justify-content:center">${wrong.slice(0, 8).map((q) => `<button type="button" class="wchip c-coral" data-say="${esc(q.correct_text.split(' = ')[0])}">${icon('volume')}<span class="en">${esc(q.correct_text)}</span></button>`).join('')}</div></div>` : ''}
      <div class="btn-row" style="margin-top:8px">
        ${passed && s.next ? `<a class="btn btn-lg btn-pink" href="#/lesson/${s.next.id}"><span>درس بعدی</span>${icon('next')}</a>` : ''}
        <button type="button" class="btn ${passed ? 'btn-white' : 'btn-lg btn-pink'}" id="again">${icon('refresh')}<span>دوباره همین درس</span></button>
        <a class="btn btn-white" href="#/">${icon('home')}<span>پیشرفت من</span></a>
      </div></section></div>`;
    window.scrollTo(0, 0);
    tone(passed);
    $('#res-title').focus();
    $('#again').addEventListener('click', () => pageLesson(lesson.id));
  }

  /* ---------- کارنامه ---------- */
  async function pageReport(snap) {
    const course = await YZ.db.course();
    let s, shared = false;
    if (snap) {
      s = YZ.statsFromSnapshot(course, snap);
      if (!s) {
        view.innerHTML = `<div class="clay center"><h1>این پیوند گزارش خراب است</h1><p class="muted">از فرستنده بخواهید پیوند را دوباره بفرستد.</p><a class="btn" href="#/report">کارنامه‌ی این دستگاه</a></div>`;
        return;
      }
      shared = true;
    } else s = await YZ.db.stats();
    const who = shared && s.name ? s.name : NAME;
    const notes = shared ? [] : await YZ.db.notes();
    const lastSync = await YZ.db.meta.get('lastSync', null);
    const rows = [
      ['پیشرفت کل دوره', fa(s.overall) + '٪'], ['درس‌های قبول‌شده', `${fa(s.lessons_done)} از ${fa(s.lessons_total)}`],
      ['کلمه‌های یادگرفته', `${fa(s.words_learned)} از ${fa(s.words_total)}`], ['ستاره‌ها', `${fa(s.stars)} از ${fa(s.stars_max)}`],
      ['کل زمان تمرین', fa(s.minutes) + ' دقیقه'], ['تعداد دفعات تمرین', fa(s.attempts)],
      ['روزهای فعّال', fa(s.active_days)], ['روزهای پیاپی (الان / بیشترین)', `${fa(s.streak)} / ${fa(s.longest_streak)}`],
      ['سطح', `${fa(s.level)} (${s.level_title})، ${fa(s.xp)} امتیاز`],
    ];
    view.innerHTML = `<div class="page-title"><h1>کارنامه‌ی ${esc(who)}</h1>
        <div class="tools no-print">
          <button type="button" class="btn btn-sm btn-white" id="print">${icon('printer')}<span>چاپ</span></button>
          ${shared ? `<a class="btn btn-sm" href="#/report">کارنامه‌ی این دستگاه</a>` : `<button type="button" class="btn btn-sm btn-pink" id="share">${icon('share')}<span>ارسال گزارش به مامان و بابا</span></button>`}
        </div></div>
      <div class="stack">
        ${shared ? `<div class="banner">${icon('link')}<span>این گزارش از دستگاه دیگری فرستاده شده و وضعیت ${YZ.when.full(s.at)}، ساعت ${YZ.when.time(s.at)} را نشان می‌دهد.</span></div>`
          : `<p class="muted" style="margin:0">${CFG.student.grade} · ${YZ.when.full(s.at)}</p>`}
        <section class="clay" aria-labelledby="r-sum"><h2 id="r-sum">خلاصه</h2>
          <div class="big-progress">${ring(s.overall, 'کل دوره')}
            <div class="tbl-scroll"><table class="tbl"><tbody>${rows.map((r) => `<tr><th scope="row">${r[0]}</th><td style="font-weight:800">${r[1]}</td></tr>`).join('')}</tbody></table></div></div></section>
        ${cSkills(s)}
        <section class="clay" aria-labelledby="r-un"><h2 id="r-un">ریز نمره‌ی فصل‌ها</h2>
          <div class="tbl-scroll"><table class="tbl"><thead><tr><th scope="col">فصل</th>${YZ.SKILL_ORDER.map((k) => `<th scope="col" class="num">${YZ.SKILLS[k].fa}</th>`).join('')}<th scope="col" class="num">میانگین</th></tr></thead>
          <tbody>${s.units.map((u) => `<tr><th scope="row"><span aria-hidden="true">${u.emoji}</span> ${fa(u.id)}. ${esc(u.title_fa)}</th>
            ${u.lessons.map((l) => `<td class="num" style="color:${l.tries ? (l.passed ? 'var(--ok)' : 'var(--no)') : 'var(--muted)'}">${l.tries ? fa(l.pct) + '٪' : '–'}</td>`).join('')}
            <td class="num">${fa(u.pct)}٪</td></tr>`).join('')}</tbody></table></div>
          <p class="muted" style="margin:12px 0 0">عددها بهترین نمره‌ی هر درس هستند. سبز یعنی قبول (۵۰٪ به بالا)، قرمز یعنی نیاز به تکرار، خط تیره یعنی هنوز انجام نشده.</p></section>
        <div class="grid-2">${cWeek(s)}${cWeak(s)}</div>
        <section class="clay" aria-labelledby="r-rc"><h2 id="r-rc">آخرین تمرین‌ها</h2>
          ${s.recent.length ? `<div class="tbl-scroll"><table class="tbl"><thead><tr><th scope="col">تاریخ</th><th scope="col">درس</th><th scope="col" class="num">نمره</th><th scope="col" class="num">ستاره</th><th scope="col" class="num">مدّت</th></tr></thead>
          <tbody>${s.recent.map((r) => `<tr><td>${YZ.when.date(r.at)}، ${YZ.when.time(r.at)}</td><td>${esc(r.unit)}: ${esc(r.title)}</td><td class="num">${fa(r.score)} از ${fa(r.total)}</td><td class="num">${YZ.stars(r.stars)}</td><td class="num">${fa(r.minutes)} دقیقه</td></tr>`).join('')}</tbody></table></div>`
            : '<p class="empty">هنوز تمرینی ثبت نشده است.</p>'}</section>
        ${cBadges(s)}
        ${shared ? '' : `<section class="clay no-print" aria-labelledby="r-nt"><h2 id="r-nt">دیوار تشویق خانواده</h2>
          <p class="muted">پیامی که اینجا بنویسید در صفحه‌ی اوّل سایت به ${esc(NAME)} نشان داده می‌شود.</p>
          <form class="note-form" id="note-form">
            <div class="field"><label for="n-name">نام شما</label><input id="n-name" maxlength="30" placeholder="مثلاً مامان" required></div>
            <div class="field"><label for="n-text">پیام تشویقی</label><input id="n-text" maxlength="200" required></div>
            <button class="btn" type="submit">${icon('heart')}<span>ثبت پیام</span></button>
          </form>
          <div id="note-list" style="margin-top:16px">${notes.length ? notes.map((n) => `<div class="note-item"><span class="blob sm c-pink">${icon('heart')}</span>
            <div><b>${esc(n.name)}</b> <small class="muted">${YZ.when.date(n.at)}</small><br>${esc(n.text)}</div>
            <button type="button" class="btn btn-sm btn-white btn-round" data-del="${esc(n.id)}" aria-label="پاک کردن پیام ${esc(n.name)}">${icon('trash')}</button></div>`).join('') : '<p class="empty">هنوز پیامی نوشته نشده است.</p>'}</div></section>
        <section class="clay no-print" aria-labelledby="r-bk"><h2 id="r-bk">ذخیره و همگام‌سازی</h2>
          <p class="muted">${YZ.cloud.enabled ? `همگام‌سازی ابری روشن است؛ پیشرفت روی همه‌ی دستگاه‌ها یکی می‌شود.${lastSync ? ' آخرین همگام‌سازی: ' + YZ.when.date(lastSync) + '، ' + YZ.when.time(lastSync) + '.' : ''}`
            : 'پیشرفت در پایگاه‌داده‌ی همین مرورگر ذخیره می‌شود. برای دیدن روی دستگاه دیگر، «ارسال گزارش» را بزنید یا یک فایل پشتیبان بگیرید و آنجا وارد کنید.'}</p>
          <div class="btn-row" style="justify-content:flex-start">
            ${YZ.cloud.enabled ? `<button type="button" class="btn btn-sm" id="sync-now">${icon('refresh')}<span>همگام‌سازی الان</span></button>` : ''}
            <button type="button" class="btn btn-sm btn-white" id="export">${icon('cloud')}<span>گرفتن فایل پشتیبان</span></button>
            <label class="btn btn-sm btn-white" style="cursor:pointer">${icon('refresh')}<span>وارد کردن فایل پشتیبان</span><input type="file" id="import" accept="application/json,.json" class="sr"></label>
          </div></section>`}
      </div>`;
    animate();
    $('#print').addEventListener('click', () => window.print());
    if (shared) return;
    $('#share').addEventListener('click', async () => {
      const url = location.origin + location.pathname + '#/report?d=' + YZ.encodeSnapshot(s, NAME);
      const text = `کارنامه‌ی انگلیسی ${NAME}: پیشرفت ${fa(s.overall)}٪`;
      try {
        if (navigator.share) await navigator.share({ title: text, text: text, url: url });
        else { await navigator.clipboard.writeText(url); toast('پیوند گزارش کپی شد. آن را برای مامان و بابا بفرست.'); }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        window.prompt('این پیوند را کپی کنید:', url);
      }
    });
    $('#note-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('#n-name').value.trim(), text = $('#n-text').value.trim();
      if (!name || !text) return;
      await YZ.db.addNote({ id: YZ.uuid(), name: name, text: text, at: new Date().toISOString() });
      YZ.cloud.sync().then(paintSync);
      toast('پیام ثبت شد');
      pageReport();
    });
    $('#note-list').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-del]');
      if (!b || !window.confirm('این پیام پاک شود؟')) return;
      await YZ.db.deleteNote(b.dataset.del);
      YZ.cloud.sync().then(paintSync);
      pageReport();
    });
    const sn = $('#sync-now');
    if (sn) sn.addEventListener('click', async () => {
      sn.disabled = true;
      const r = await YZ.cloud.sync();
      paintSync(r);
      toast(r.ok ? 'همگام‌سازی انجام شد' : r.reason === 'no_token' ? 'برای همگام‌سازی یک بار خارج شوید و دوباره وارد شوید' : 'اتّصال به اینترنت برقرار نشد');
      pageReport();
    });
    $('#export').addEventListener('click', async () => {
      const blob = new Blob([JSON.stringify(await YZ.db.exportState())], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'yoozi-backup-' + YZ.dateKey(new Date()) + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    $('#import').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const n = await YZ.db.mergeState(JSON.parse(await f.text()));
        toast(n ? fa(n) + ' مورد تازه اضافه شد' : 'چیز تازه‌ای در این فایل نبود');
        pageReport();
      } catch (x) { toast('این فایل پشتیبانِ درست نیست'); }
    });
  }

  /* ---------- مسیرها و سربرگ ---------- */
  function paintSync(r) {
    const el = $('#sync');
    if (!el) return;
    if (!YZ.cloud.enabled) { el.className = 'sync'; el.innerHTML = '<span class="dot"></span>ذخیره روی همین دستگاه'; return; }
    const ok = r && r.ok;
    el.className = 'sync ' + (ok ? 'on' : 'err');
    el.innerHTML = '<span class="dot"></span>' + (ok ? 'همگام با ابر' : 'ابر: بدون اتّصال');
  }
  function setNav(path) {
    const cur = NAV.find((n) => n[0] !== '/' && path.startsWith(n[0])) || (path.startsWith('/lesson') ? NAV[1] : NAV[0]);
    const html = NAV.map((n) => `<a href="#${n[0]}" ${n === cur ? 'aria-current="page"' : ''}>${icon(n[1])}<span>${n[2]}</span></a>`).join('');
    $('#nav').innerHTML = html;
    $('#bnav').innerHTML = html;
  }
  async function route() {
    stopLesson();
    const h = location.hash.replace(/^#/, '') || '/';
    const cut = h.indexOf('?');
    const path = cut < 0 ? h : h.slice(0, cut);
    const q = new URLSearchParams(cut < 0 ? '' : h.slice(cut + 1));
    setNav(path);
    window.scrollTo(0, 0);
    try {
      if (path === '/units') await pageUnits();
      else if (path.startsWith('/lesson/')) await pageLesson(Number(path.split('/')[2]));
      else if (path === '/words') await pageWords(q.get('u'));
      else if (path === '/report') await pageReport(q.get('d'));
      else await pageDash();
    } catch (e) {
      console.error(e);
      view.innerHTML = `<div class="clay center"><h1>مشکلی پیش آمد</h1><p class="muted">صفحه را دوباره باز کن. اگر درست نشد، مرورگر را به‌روز کن.</p><button type="button" class="btn" onclick="location.reload()">تلاش دوباره</button></div>`;
    }
  }

  $('#logout').innerHTML = icon('logout') + '<span>خروج</span>';
  $('#logout').addEventListener('click', () => { YZ.auth.logout(); location.href = 'index.html'; });
  try {
    await YZ.db.init();
  } catch (e) {
    view.innerHTML = `<div class="clay center"><h1>پایگاه‌داده‌ی مرورگر در دسترس نیست</h1><p class="muted">حالت خصوصی (Private) مرورگر را ببندید و دوباره وارد شوید.</p></div>`;
    return;
  }
  window.addEventListener('hashchange', route);
  paintSync();
  await route();
  YZ.cloud.sync().then((r) => {
    paintSync(r);
    if (r.ok && r.added && !L) route();
  });
})();
