// صفحه‌ی فرود: نمایش درس‌ها از پایگاه‌داده، دیوار تشویق و پنجره‌ی ورود.
(async function () {
  'use strict';
  const YZ = window.YZ;
  const { esc, fa, icon } = YZ;
  const $ = (s) => document.querySelector(s);
  const logged = !!YZ.auth.session();

  $('#hero-mascot').outerHTML = YZ.mascot('hello');
  $('#cta-mascot').outerHTML = YZ.mascot('cheer');
  $('#login-mascot').outerHTML = YZ.mascot('hello');
  $('#login-close').innerHTML = icon('x');
  $('#toggle-pass').innerHTML = icon('eye');
  ['chart', 'zap', 'type', 'printer'].forEach((n, i) => ($('#i' + (i + 1)).innerHTML = icon(n)));
  if (logged) {
    document.querySelectorAll('[data-login-label]').forEach((e) => (e.textContent = 'داشبورد من'));
    document.querySelectorAll('[data-cta-label]').forEach((e) => (e.textContent = 'ادامه‌ی یادگیری'));
  }

  // داده‌ها از پایگاه‌داده‌ی مرورگر خوانده می‌شود؛ اگر در دسترس نبود از خود محتوا.
  let course, notes = [];
  try {
    await YZ.db.init();
    course = await YZ.db.course();
    notes = await YZ.db.notes();
  } catch (e) {
    course = YZ.buildCourse(window.COURSE);
  }

  const facts = [
    [course.units.length, 'فصل', 'blue'], [course.lessons.length, 'درس', 'pink'],
    [course.words.length, 'کلمه‌ی تصویری', 'mint'], [4, 'مهارت زبانی', 'amber'],
  ];
  $('#facts').innerHTML = facts.map((f) => `<div class="clay tint fact c-${f[2]}"><b>${fa(f[0])}</b><span>${f[1]}</span></div>`).join('');

  $('#skill-cards').innerHTML = ['reading', 'writing', 'listening', 'speaking'].map((k) => {
    const s = YZ.SKILLS[k];
    return `<article class="clay tint skill-card c-${s.color}"><span class="blob">${icon(s.icon)}</span><h3>${s.fa}</h3><p>${s.tip}</p></article>`;
  }).join('');

  $('#course-cards').innerHTML = course.units.map((u) => {
    const ws = course.words.filter((w) => w.unit_id === u.id).slice(0, 5);
    return `<article class="clay tint course-card c-${u.color}">
      <div class="top"><span class="blob" aria-hidden="true">${u.emoji}</span>
        <div><h3>فصل ${fa(u.order)}: ${esc(u.title_fa)}</h3><span class="en">${esc(u.title_en)}</span></div></div>
      <p>${esc(u.desc_fa)}</p>
      <div class="words" aria-label="چند کلمه از این فصل">${ws.map((w) => `<span><span aria-hidden="true">${w.emoji}</span> <span class="en">${esc(w.en)}</span></span>`).join('')}</div>
      <span class="chip">${fa(u.word_count)} کلمه · ${fa(5)} درس</span>
    </article>`;
  }).join('');

  // نمونه‌ی نمایشی پیشرفت
  const R = 50, C = 2 * Math.PI * R;
  $('#demo-ring').innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563eb"/><stop offset="1" stop-color="#ec4899"/></linearGradient></defs>
    <circle class="track" cx="60" cy="60" r="${R}" style="stroke-width:14"/><circle class="bar" cx="60" cy="60" r="${R}" style="stroke-width:14" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
    <div class="mid"><b>${fa(68)}٪</b><span>کل دوره</span></div>`;
  const demo = [['reading', 82], ['listening', 71], ['writing', 64], ['speaking', 55]];
  $('#demo-bars').innerHTML = demo.map(([k, p]) => {
    const s = YZ.SKILLS[k];
    return `<div class="c-${s.color}"><div style="display:flex;justify-content:space-between;font-weight:800"><span>${icon(s.icon)} ${s.fa}</span><span>${fa(p)}٪</span></div><div class="bar"><i data-w="${p}"></i></div></div>`;
  }).join('');
  const play = () => {
    $('#demo-ring .bar').style.strokeDashoffset = C * (1 - 0.68);
    document.querySelectorAll('#demo-bars i').forEach((i) => (i.style.width = i.dataset.w + '%'));
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { play(); io.disconnect(); } }), { threshold: 0.35 });
    io.observe($('#demo-card'));
  } else play();

  // دیوار تشویق
  const colors = ['pink', 'blue', 'amber', 'mint', 'purple', 'sky'];
  const sample = [
    { name: 'مامان', text: 'پسرم، هر روز یک درس کوچک بخوان. من به تو افتخار می‌کنم!' },
    { name: 'بابا', text: 'هر ستاره‌ای که می‌گیری یعنی یک قدم جلوتر رفته‌ای. آفرین قهرمان!' },
    { name: 'یوزی', text: 'من کنارت هستم. اشتباه کردن یعنی داری یاد می‌گیری.' },
  ];
  const list = notes.length ? notes.slice(0, 6) : sample;
  if (!notes.length) $('#family-sub').textContent = 'این‌ها پیام‌های نمونه هستند. بعد از ورود، در بخش کارنامه پیام خودتان را بنویسید تا اینجا دیده شود.';
  $('#notes').innerHTML = list.map((n, i) => `<figure class="clay tint note-card c-${colors[i % colors.length]}" style="margin:0">
      ${notes.length ? '' : '<span class="chip tag">نمونه</span>'}
      <span class="blob sm">${icon('heart')}</span>
      <blockquote style="margin:0"><p>${esc(n.text)}</p></blockquote>
      <figcaption class="who">${esc(n.name)}</figcaption>
    </figure>`).join('');

  /* ---------- ورود ---------- */
  const dlg = $('#login'), form = $('#login-form'), err = $('#login-error'), btn = $('#login-submit');
  const openLogin = () => {
    if (YZ.auth.session()) return (location.href = 'app.html');
    err.classList.add('hide');
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    $('#u').focus();
  };
  document.querySelectorAll('[data-open-login]').forEach((b) => b.addEventListener('click', openLogin));
  $('#login-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  $('#toggle-pass').addEventListener('click', (e) => {
    const p = $('#p'), show = p.type === 'password';
    p.type = show ? 'text' : 'password';
    e.currentTarget.setAttribute('aria-pressed', String(show));
    e.currentTarget.setAttribute('aria-label', show ? 'پنهان کردن رمز' : 'نمایش رمز');
  });
  const showErr = (m) => { err.innerHTML = icon('x') + '<span>' + esc(m) + '</span>'; err.classList.remove('hide'); };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const u = $('#u').value, p = $('#p').value;
    if (!u.trim() || !p) return showErr('نام کاربری و رمز عبور را بنویس.');
    btn.disabled = true;
    btn.textContent = 'در حال بررسی…';
    let r;
    try { r = await YZ.auth.login(u, p); } catch (x) { r = { ok: false, error: 'unsupported' }; }
    if (r.ok) return (location.href = 'app.html');
    btn.disabled = false;
    btn.textContent = 'ورود';
    if (r.error === 'locked') showErr('چند بار اشتباه شد. ' + fa(r.wait) + ' ثانیه صبر کن و دوباره امتحان کن.');
    else if (r.error === 'unsupported') showErr('این مرورگر برای ورود امن پشتیبانی نمی‌شود. سایت را با نشانی https باز کنید.');
    else showErr('نام کاربری یا رمز عبور درست نیست. حروف باید انگلیسی و کوچک باشند.');
    $('#p').select();
  });
  if (location.hash === '#login') openLogin();
})();
