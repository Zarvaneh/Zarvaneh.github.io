/* ============================================================
   Mercedes-AMG GT 63 — Photoreal Studio Showroom
   Multi-angle studio photography, drag-scrub 360°, doors,
   cabin POV, engine bay, interactive hotspots, 5-chapter tour.
   Fully offline.
   ============================================================ */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const faDigits = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

  /* ───────────────────────── data ───────────────────────── */

  const VIEW_IMG = {
    front: 'car-front.jpg',
    side: 'car-side.jpg',
    rear: 'car-rear.jpg',
    doors: 'car-doors-open.jpg',
    cabin: 'car-cabin.jpg',
    engine: 'car-engine.jpg'
  };

  const PAINTS = [
    { id: 'obsidian', name: 'ابسیدین', full: 'مشکی ابسیدین', img: 'car-front.jpg',
      dot: 'radial-gradient(circle at 35% 30%, #6c7078, #15171c 55%, #050608)' },
    { id: 'emerald', name: 'زمرد', full: 'سبز زمرد متالیک', img: 'car-emerald.jpg',
      dot: 'radial-gradient(circle at 35% 30%, #3fa983, #0d3b2c 55%, #04150f)' },
    { id: 'rubellite', name: 'روبلیت', full: 'قرمز روبلیت متالیک', img: 'car-rubellite.jpg',
      dot: 'radial-gradient(circle at 35% 30%, #d0556b, #6d1126 55%, #25040c)' }
  ];

  const AMBIENTS = [
    { id: 'ice', name: 'آبی یخی', css: '#6fd3ff', soft: 'rgba(111,211,255,.24)', dot: '#4cc9ff' },
    { id: 'amg', name: 'قرمز AMG', css: '#ff4058', soft: 'rgba(255,64,88,.24)', dot: '#ff3346' },
    { id: 'gold', name: 'طلایی سلطنتی', css: '#ffc46b', soft: 'rgba(255,196,107,.24)', dot: '#ffc46b' },
    { id: 'emerald', name: 'زمردی', css: '#2be3a4', soft: 'rgba(43,227,164,.24)', dot: '#2be3a4' }
  ];

  const HOTSPOTS = {
    front: [
      { id: 'lights', x: 43, y: 55, title: 'چراغ‌های Digital Light',
        desc: 'هر چراغ از ۸۴ دیود LED بهره می‌برد و پرتو نور را در پیچ‌ها با مسیر جاده هم‌سو می‌کند؛ چراغ‌های اصلی با برد بالا تا ۶۵۰ متر را روشن می‌کنند.' },
      { id: 'grille', x: 26.5, y: 58, title: 'جلوپنجرهٔ پانامریکانا',
        desc: 'تیغه‌های عمودی کرومی با فاصلهٔ باز، امضای بصری AMG است؛ ستارهٔ سه‌پر مرسدس در قلب آن جلوه‌گری می‌کند.' },
      { id: 'wheel', x: 55.5, y: 66, title: 'رینگ‌های ۲۱ اینچ AMG',
        desc: 'رینگ‌های سبک چندپره AMG با دیسک‌های ترمز سوراخ‌دار و کالیپرهای پرفورمنس؛ لاستیک‌های پرفورمنس چسبندگی را در هر شرایطی حفظ می‌کنند.' }
    ],
    doors: [
      { enter: true, x: 67.5, y: 52, label: 'ورود به کابین' },
      { id: 'frameless', x: 29, y: 40.5, title: 'درب‌های فریم‌لس',
        desc: 'درب‌های بدون قاب با مکانیزم نرم؛ با باز شدن، کابین ۴ نفره و صندلی‌های چرم ناپا با دوخت لوزی‌شکل نمایان می‌شود.' }
    ],
    cabin: [
      { id: 'mbux', x: 58.5, y: 38.5, title: 'نمایشگر دوقلوی MBUX',
        desc: 'یک پنل شیشه‌ای سرتاسری با نمایشگر دیجیتال ۱۲.۳ اینچی پشت فرمان و نمایشگر مرکزی ۱۲.۳ اینچی لمسی با دستیار صوتی «Hey Mercedes».' },
      { id: 'wheel', x: 42, y: 54, title: 'فرمان AMG Performance',
        desc: 'فرمان D‑cut با روکش ناپای مشکی، پدال‌های تعویض دندهٔ آلومینیومی و دکمه‌های AMG برای انتخاب سریع حالت رانندگی.' },
      { id: 'vents', x: 62, y: 52, title: 'دریچه‌های توربینی',
        desc: 'چهار دریچهٔ گرد با الهام از موتور توربینی جت؛ تنظیم جریان هوا حس لمس دقیقی دارد.' },
      { id: 'ambient', x: 85, y: 52, title: 'نورپردازی محیطی ۶۴ رنگ',
        desc: '۶۴ رنگ نور غیرمستقیم در خطوط داشبورد و درب‌ها؛ رنگ را از فصل شخصی‌سازی عوض کنید و حال‌وهوای کابین را تغییر دهید.' }
    ],
    engine: [
      { id: 'plaque', x: 48.5, y: 44, title: 'پلاک امضای AMG',
        desc: 'پلاک آلومینیومی دست‌ساز با نام تکنسین سازندهٔ موتور؛ نشان افتخار «One Man, One Engine».' },
      { id: 'biturbo', x: 52.5, y: 58, title: 'V8 Biturbo ۴٫۰ لیتری',
        desc: 'دو توربوشارژر در قاب V موتور، ۵۸۵ اسب بخار قدرت و ۸۰۰ نیوتن‌متر گشتاور؛ شتاب ۰ تا ۱۰۰ در ۳٫۲ ثانیه.' },
      { id: 'carbon', x: 37.5, y: 50, title: 'پوشش فیبر کربن',
        desc: 'کاور موتور از فیبر کربن سبک با خطوط قرمز AMG؛ هم زیبا و هم عایق حرارت و صدا.' }
    ]
  };

  const CHAPTERS = [
    {
      key: 'design', pill: 'طراحی', num: '۰۱', title: 'طراحی بیرونی و آیرودینامیک',
      text: 'خطوط کشیده و موقر بدنه با سقف سریع‌به‌عقب، قدرت خفتهٔ یک کوپهٔ اصیل را روایت می‌کند. جلوپنجرهٔ پانامریکانا با ستارهٔ سه‌پر مرسدس، چراغ‌های دیجیتال‌لایت و تراش‌های هوشمند بدنه، این خودرو را از هر زاویه بی‌نظیر می‌سازند. برای دیدن نمای جانبی و عقب، انگشت را روی خودرو بکشید.',
      chips: ['ضریب درگ ۰٫۲۹', 'عرض ۱٫۹۵ متر', 'رینگ ۲۱ اینچ AMG']
    },
    {
      key: 'doors', pill: 'درب‌ها و کابین', num: '۰۲', title: 'درب‌های فریم‌لس و ورود به کابین',
      text: 'با یک لمس، درب‌های فریم‌لس کوپه به‌آرامی باز می‌شوند و کابین چرم ناپا با دوخت لوزی‌شکل را آشکار می‌کنند. همین حالا <b>وارد کابین</b> شوید و از نزدیک جزئیات را ببینید.',
      chips: ['درب بدون قاب', 'چرم ناپا', '۴ سرنشین'], extra: 'doors'
    },
    {
      key: 'cockpit', pill: 'کاکپیت', num: '۰۳', title: 'کاکپیت دیجیتال و سیستم MBUX',
      text: 'نمایشگرهای دوقلوی MBUX زیر یک شیشهٔ سرتاسری، دریچه‌های توربینی و نورپردازی محیطی ۶۴ رنگی، فضایی آینده‌نگرانه و کاملاً شخصی‌شده ساخته‌اند. برای نگاه به اطراف کابین انگشت را بکشید و روی نقاط نورانی بزنید.',
      chips: ['۲ نمایشگر ۱۲٫۳ اینچی', 'نمایشگر HUD', '۶۴ رنگ محیطی']
    },
    {
      key: 'power', pill: 'پیشرانه', num: '۰۴', title: 'پیشرانه ۴٫۰ لیتری V8 توئین‌توربو',
      text: 'قلب تپندهٔ این کوپه، موتور ۴٫۰ لیتری V8 با دو توربوشارژر است؛ ۵۸۵ اسب بخار قدرت و ۸۰۰ نیوتن‌متر گشتاور که شتاب صفر تا صد را به تنها ۳٫۲ ثانیه می‌رساند. روی نقاط نورانی روی موتور بزنید تا جزئیات را از نزدیک ببینید.',
      chips: ['V8 Biturbo', '۸ سیلندر', 'گیربکس ۹G‑TRONIC'], extra: 'power'
    },
    {
      key: 'config', pill: 'شخصی‌سازی', num: '۰۵', title: 'شخصی‌سازی و ثبت درخواست',
      text: 'رنگ بدنه و نور محیطی دلخواه را انتخاب کنید؛ سپس درخواست تست درایو یا مشاورهٔ خرید را برای دستیار‌تان بفرستید.',
      chips: [], extra: 'config'
    }
  ];

  const PAN_CFG = {
    cabin: { scale: 1.32, factor: 0.62, range: 0.92 },
    doors: { scale: 1.08, factor: 0.35, range: 0.55 },
    engine: { scale: 1.12, factor: 0.42, range: 0.55 }
  };

  const HINTS = {
    exterior: 'برای گردش دور خودرو، انگشت را بکشید',
    doors: 'روی گزینهٔ نورانی «ورود به کابین» بزنید',
    cabin: 'برای نگاه به اطراف کابین، انگشت را بکشید',
    engine: 'روی نقاط نورانی موتور بزنید'
  };

  /* ───────────────────────── state ───────────────────────── */

  const S = {
    started: false,
    chapter: 0,
    mode: 'exterior',
    angle: 0,
    paint: 0,
    ambient: 0,
    spin: false,
    spinDir: 1,
    spinLast: 0,
    pan: { x: 0, y: 0 },
    panScale: 1,
    prevMode: 'exterior',
    activeHot: null,
    collapsed: false
  };

  /* ───────────────────────── elements ───────────────────────── */

  const body = document.body;
  const stage = $('#stage');
  const viewer = $('#viewer');
  const frame = $('#frame');
  const ambientBg = $('#ambientBg');
  const flashEl = $('#flash');
  const wash = $('#ambientWash');
  const callout = $('#callout');
  const hint = $('#hint');
  const angleHud = $('#angleHud');
  const angleFill = $('#angleFill');
  const angleBtns = $$('.angle-labels button');
  const loader = $('#loader');
  const lbarFill = $('#lbarFill');
  const lstatus = $('#lstatus');

  const layers = {
    front: $('#layer-front'),
    side: $('#layer-side'),
    rear: $('#layer-rear'),
    doors: $('#layer-doors'),
    cabin: $('#layer-cabin'),
    engine: $('#layer-engine')
  };
  const hot = {};
  $$('.hotspots').forEach((el) => { hot[el.dataset.view] = el; });

  const counter = $('#chapterCounter');
  const pills = $('#pills');
  const panel = $('#panel');
  const chNum = $('#chNum');
  const chTitle = $('#chTitle');
  const chText = $('#chText');
  const chChips = $('#chChips');
  const extraDoors = $('#extraDoors');
  const extraPower = $('#extraPower');
  const extraConfig = $('#extraConfig');
  const btnPrev = $('#btnPrev');
  const btnNext = $('#btnNext');
  const btnCollapse = $('#btnCollapse');
  const paintRow = $('#paintRow');
  const ambRow = $('#ambRow');
  const paintName = $('#paintName');
  const ambName = $('#ambName');
  const summary = $('#summaryNote');

  const btnDoors = $('#btnDoors');
  const btnCabin = $('#btnCabin');
  const btnEngine = $('#btnEngine');
  const btnSpin = $('#btnSpin');

  let currentBg = '';
  let hintTimer = null;
  let angleAnim = null;
  let drag = null;
  let startAngle = 0;
  let startPanX = 0;
  let startPanY = 0;
  let suppressClickUntil = 0;

  /* ───────────────────────── helpers ───────────────────────── */

  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  function setHotActive(view, on) {
    if (hot[view]) hot[view].classList.toggle('inactive', !on);
  }

  function setLayer(name, op) {
    layers[name].style.opacity = op.toFixed(3);
  }

  function extOps(t) {
    const blend = (a) => clamp((a - 0.3) / 0.4, 0, 1);
    if (t <= 1) {
      const k = blend(t);
      return [1 - k, k, 0];
    }
    const k = blend(t - 1);
    return [0, 1 - k, k];
  }

  function applyViewerTransform(animate) {
    viewer.style.transition = animate ? 'transform .6s cubic-bezier(.2,.7,.2,1)' : 'none';
    viewer.style.transform = 'translate3d(' + S.pan.x.toFixed(2) + 'px,' + S.pan.y.toFixed(2) + 'px,0) scale(' + S.panScale + ')';
  }

  function flash() {
    flashEl.classList.remove('go');
    void flashEl.offsetWidth;
    flashEl.classList.add('go');
  }

  function dive(dir) {
    stage.classList.remove('zooming');
    frame.dataset.dir = dir;
    void frame.offsetWidth;
    stage.classList.add('zooming');
    flash();
    setTimeout(() => stage.classList.remove('zooming'), 760);
  }

  function setAmbientBg(key) {
    const img = key === 'front' ? PAINTS[S.paint].img : VIEW_IMG[key];
    if (!img || currentBg === img) return;
    currentBg = img;
    ambientBg.style.backgroundImage = "url('" + img + "')";
  }

  function nearestExteriorKey(t) {
    const n = Math.round(t);
    return n <= 0 ? 'front' : n === 1 ? 'side' : 'rear';
  }

  /* ───────────────────────── hotspots ───────────────────────── */

  function buildHotspots() {
    Object.keys(HOTSPOTS).forEach((view) => {
      const wrap = hot[view];
      if (!wrap) return;
      wrap.innerHTML = '';
      wrap.classList.add('inactive');
      HOTSPOTS[view].forEach((h, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'hot' + (h.enter ? ' enter-hot' : '') + (!h.enter && h.x > 72 ? ' tag-left' : '') + (!h.enter && h.x < 22 ? ' tag-right' : '');
        b.style.left = h.x + '%';
        b.style.top = h.y + '%';
        b.dataset.view = view;
        b.dataset.idx = String(idx);
        if (h.enter) {
          b.setAttribute('aria-label', h.label);
          b.innerHTML = '<span class="enter-label"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/></svg>' + h.label + '</span>';
        } else {
          b.setAttribute('aria-label', h.title);
          b.innerHTML = '<i class="core"></i><span class="hot-tag">' + h.title + '</span>';
        }
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (h.enter) { enterCabin(); return; }
          openCallout(h, b);
        });
        wrap.appendChild(b);
      });
    });
  }

  function closeCallout() {
    callout.classList.remove('on');
    if (S.activeHot) S.activeHot.classList.remove('active');
    S.activeHot = null;
  }

  function openCallout(h, btn) {
    if (S.activeHot === btn) { closeCallout(); return; }
    closeCallout();
    S.activeHot = btn;
    btn.classList.add('active');

    callout.innerHTML =
      '<div class="co-head"><div><span class="co-kind">جزئیات مرسدس‑AMG</span><h4>' + h.title + '</h4></div>' +
      '<button class="co-close" type="button" aria-label="بستن">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button></div><p>' + h.desc + '</p>';
    callout.classList.add('on');
    const closeBtn = callout.querySelector('.co-close');
    if (closeBtn) closeBtn.addEventListener('click', (ev) => { ev.stopPropagation(); closeCallout(); });

    requestAnimationFrame(() => {
      const sr = stage.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      const cw = callout.offsetWidth;
      const chh = callout.offsetHeight;
      const bx = br.left + br.width / 2 - sr.left;
      const by = br.top + br.height / 2 - sr.top;
      let cx = clamp(bx - cw / 2, 10, Math.max(10, sr.width - cw - 10));
      let cy;
      if (by - chh - 26 > 6) cy = by - chh - 28;
      else cy = by + 30;
      cy = clamp(cy, 8, Math.max(8, sr.height - chh - 8));
      callout.style.left = cx.toFixed(1) + 'px';
      callout.style.top = cy.toFixed(1) + 'px';
    });
  }

  /* ───────────────────────── exterior scrub ───────────────────────── */

  function applyExterior(t) {
    const o = extOps(t);
    setLayer('front', o[0]);
    setLayer('side', o[1]);
    setLayer('rear', o[2]);
    hot.front.style.opacity = o[0].toFixed(3);
    setHotActive('front', o[0] > 0.35);

    angleFill.style.width = (t / 2 * 100).toFixed(2) + '%';
    const near = clamp(Math.round(t), 0, 2);
    angleBtns.forEach((b, i) => b.classList.toggle('on', i === near));

    if (S.mode === 'exterior') setAmbientBg(nearestExteriorKey(t));
  }

  function cancelAngleAnim() {
    if (angleAnim) { cancelAnimationFrame(angleAnim); angleAnim = null; }
  }

  function animateAngle(to, dur, ease) {
    cancelAngleAnim();
    dur = dur || 620;
    ease = ease || easeInOut;
    const from = S.angle;
    if (Math.abs(to - from) < 0.002) {
      S.angle = to;
      applyExterior(to);
      frame.classList.remove('scrubbing');
      return Promise.resolve();
    }
    frame.classList.add('scrubbing');
    const t0 = performance.now();
    return new Promise((resolve) => {
      function step(now) {
        const k = clamp((now - t0) / dur, 0, 1);
        S.angle = lerp(from, to, ease(k));
        applyExterior(S.angle);
        if (k < 1) {
          angleAnim = requestAnimationFrame(step);
        } else {
          angleAnim = null;
          S.angle = to;
          applyExterior(to);
          frame.classList.remove('scrubbing');
          resolve();
        }
      }
      angleAnim = requestAnimationFrame(step);
    });
  }

  function snapAngle() {
    const target = clamp(Math.round(S.angle), 0, 2);
    animateAngle(target, 420, easeOut).then(() => {
      frame.classList.remove('scrubbing');
    });
  }

  function releaseExterior() {
    let v = clamp(drag ? drag.vel : 0, -0.14, 0.14);
    if (Math.abs(v) < 0.006) { snapAngle(); return; }
    let last = performance.now();
    cancelAngleAnim();
    frame.classList.add('scrubbing');
    function step(now) {
      const dt = Math.min(50, now - last);
      last = now;
      const k = dt / 16.67;
      S.angle = clamp(S.angle + v * k, 0, 2);
      v *= Math.pow(0.935, k);
      applyExterior(S.angle);
      if (Math.abs(v) > 0.004 && S.angle > 0.001 && S.angle < 1.999) {
        angleAnim = requestAnimationFrame(step);
      } else {
        angleAnim = null;
        snapAngle();
      }
    }
    angleAnim = requestAnimationFrame(step);
  }

  /* ───────────────────────── auto turntable ───────────────────────── */

  function stopSpin() {
    if (!S.spin) return;
    S.spin = false;
    cancelAngleAnim();
    frame.classList.remove('scrubbing');
    updateActionButtons();
  }

  function spinStep(now) {
    if (!S.spin) { frame.classList.remove('scrubbing'); return; }
    const dt = Math.min(50, now - S.spinLast);
    S.spinLast = now;
    S.angle += S.spinDir * 0.42 * (dt / 1000);
    if (S.angle >= 2) { S.angle = 2; S.spinDir = -1; }
    if (S.angle <= 0) { S.angle = 0; S.spinDir = 1; }
    applyExterior(S.angle);
    angleAnim = requestAnimationFrame(spinStep);
  }

  function toggleSpin() {
    if (S.spin) { stopSpin(); return; }
    if (S.mode !== 'exterior') setMode('exterior');
    closeCallout();
    S.spin = true;
    S.spinDir = S.angle >= 1.98 ? -1 : 1;
    S.spinLast = performance.now();
    frame.classList.add('scrubbing');
    updateActionButtons();
    angleAnim = requestAnimationFrame(spinStep);
  }

  /* ───────────────────────── modes ───────────────────────── */

  function applyModeVisual(mode) {
    if (mode === 'exterior') {
      setLayer('doors', 0); setLayer('cabin', 0); setLayer('engine', 0);
      hot.doors.style.opacity = 0; hot.cabin.style.opacity = 0; hot.engine.style.opacity = 0;
      setHotActive('doors', false); setHotActive('cabin', false); setHotActive('engine', false);
      applyExterior(S.angle);
    } else {
      ['front', 'side', 'rear'].forEach((v) => { setLayer(v, 0); });
      hot.front.style.opacity = 0;
      setHotActive('front', false);
      ['doors', 'cabin', 'engine'].forEach((v) => {
        setLayer(v, v === mode ? 1 : 0);
        hot[v].style.opacity = v === mode ? 1 : 0;
        setHotActive(v, v === mode);
      });
      const cfg = PAN_CFG[mode];
      S.panScale = cfg ? cfg.scale : 1;
      angleHud.classList.remove('show');
      wash.classList.toggle('on', mode === 'cabin');
      setAmbientBg(mode);
    }
  }

  function setMode(mode, opts) {
    opts = opts || {};
    if (S.mode === mode) return;
    const prev = S.mode;
    S.mode = mode;
    cancelAngleAnim();
    frame.classList.remove('scrubbing');
    if (S.spin) { S.spin = false; }
    closeCallout();
    S.pan.x = 0; S.pan.y = 0;

    if (mode === 'exterior') {
      S.panScale = 1;
      frame.classList.remove('scrubbing');
      applyViewerTransform(true);
      applyModeVisual('exterior');
      angleHud.classList.add('show');
      wash.classList.remove('on');
      if (opts.zoom !== false) dive('out');
    } else {
      const cfg = PAN_CFG[mode];
      S.panScale = cfg ? cfg.scale : 1;
      applyViewerTransform(true);
      applyModeVisual(mode);
      if (opts.zoom !== false) dive(prev === 'exterior' ? 'in' : 'out');
    }

    updateActionButtons();
    updateHint();
  }

  function enterCabin() {
    if (S.mode === 'cabin') return;
    S.prevMode = S.mode;
    setMode('cabin');
    if (S.chapter !== 2) {
      S.chapter = 2;
      S.collapsed = false;
      panel.classList.remove('collapsed');
      renderChapter();
    }
  }

  function exitCabin() {
    if (S.mode !== 'cabin') return;
    setMode(S.prevMode === 'doors' ? 'doors' : 'exterior');
  }

  /* ───────────────────────── pointer interaction ───────────────────────── */

  function onDown(e) {
    if (!S.started) return;
    const t = e.target;
    if (t.closest('#callout, #angleHud, a, .co-close')) return;
    if (t.closest('button') && !t.closest('.hot')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!t.closest('.hot')) closeCallout();
    stage.classList.add('grabbing');
    hint.classList.add('hide');

    drag = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastT: performance.now(),
      vel: 0,
      moved: false
    };

    if (S.mode === 'exterior') {
      stopSpin();
      cancelAngleAnim();
      startAngle = S.angle;
      frame.classList.add('scrubbing');
    } else if (PAN_CFG[S.mode]) {
      startPanX = S.pan.x;
      startPanY = S.pan.y;
      applyViewerTransform(false);
    }
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) > 6) { drag.moved = true; closeCallout(); }
    if (S.mode === 'exterior') {
      const w = stage.clientWidth || 360;
      const t = clamp(startAngle - dx / (w * 0.82), 0, 2);
      const now = performance.now();
      const dt = Math.max(1, now - drag.lastT);
      const stepX = e.clientX - drag.lastX;
      const inst = -(stepX / dt) * 16.67 / (w * 0.82);
      drag.vel = drag.vel * 0.62 + inst * 0.38;
      drag.lastX = e.clientX;
      drag.lastT = now;
      S.angle = t;
      applyExterior(t);
    } else {
      const cfg = PAN_CFG[S.mode];
      if (!cfg) return;
      const fw = frame.clientWidth || 360;
      const fh = fw * 9 / 16;
      const maxX = Math.max(0, (S.panScale - 1) / 2 * fw * cfg.range);
      const maxY = Math.max(0, (S.panScale - 1) / 2 * fh * cfg.range);
      S.pan.x = clamp(startPanX + dx * cfg.factor, -maxX, maxX);
      S.pan.y = clamp(startPanY + dy * cfg.factor, -maxY, maxY);
      applyViewerTransform(false);
    }
  }

  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const wasMode = S.mode;
    const d = drag;
    drag = null;
    if (d.moved) suppressClickUntil = performance.now() + 150;
    stage.classList.remove('grabbing');

    if (wasMode === 'exterior') {
      releaseExterior();
    } else {
      // gentle inertia for pan views
      const cfg = PAN_CFG[wasMode];
      if (!cfg) return;
      const now = performance.now();
      const dt = Math.max(1, now - d.lastT);
      const vx = (e.clientX - d.lastX) / dt * 16.67 * cfg.factor;
      const vy = (e.clientY - d.lastY) / dt * 16.67 * cfg.factor;
      if (Math.abs(vx) < 0.2 && Math.abs(vy) < 0.2) return;
      const fw = frame.clientWidth || 360;
      const fh = fw * 9 / 16;
      const maxX = Math.max(0, (S.panScale - 1) / 2 * fw * cfg.range);
      const maxY = Math.max(0, (S.panScale - 1) / 2 * fh * cfg.range);
      let vX = vx, vY = vy;
      let last = performance.now();
      cancelAngleAnim();
      applyViewerTransform(false);
      function step(n) {
        const k = Math.min(50, n - last) / 16.67;
        last = n;
        S.pan.x = clamp(S.pan.x + vX * k, -maxX, maxX);
        S.pan.y = clamp(S.pan.y + vY * k, -maxY, maxY);
        vX *= Math.pow(0.92, k);
        vY *= Math.pow(0.92, k);
        applyViewerTransform(false);
        if (Math.abs(vX) > 0.05 || Math.abs(vY) > 0.05) angleAnim = requestAnimationFrame(step);
        else angleAnim = null;
      }
      angleAnim = requestAnimationFrame(step);
    }
  }

  /* ───────────────────────── UI sync ───────────────────────── */

  function updateActionButtons() {
    const doorsOn = S.mode === 'doors';
    btnDoors.classList.toggle('on', doorsOn);
    btnDoors.setAttribute('aria-pressed', String(doorsOn));
    btnDoors.querySelector('span').textContent = doorsOn ? 'بستن درب‌ها' : 'باز کردن درب‌ها';

    const cabinOn = S.mode === 'cabin';
    btnCabin.classList.toggle('on', cabinOn);
    btnCabin.setAttribute('aria-pressed', String(cabinOn));
    btnCabin.querySelector('span').textContent = cabinOn ? 'خروج از کابین' : 'ورود به کابین';

    const engOn = S.mode === 'engine';
    btnEngine.classList.toggle('on', engOn);
    btnEngine.setAttribute('aria-pressed', String(engOn));
    btnEngine.querySelector('span').textContent = engOn ? 'بستن کاپوت' : 'نمای پیشرانه';

    btnSpin.classList.toggle('on', S.spin);
    btnSpin.setAttribute('aria-pressed', String(S.spin));
    btnSpin.querySelector('span').textContent = S.spin ? 'توقف گردش' : 'گردش ۳۶۰°';
  }

  function updateHint() {
    hint.textContent = HINTS[S.mode] || '';
    hint.classList.remove('hide');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint.classList.add('hide'), 8000);
  }

  function updateCounter() {
    counter.textContent = faDigits(String(S.chapter + 1).padStart(2, '0')) + ' / ' + faDigits('05');
  }

  function renderChapter() {
    const c = CHAPTERS[S.chapter];
    chNum.textContent = c.num;
    chTitle.textContent = c.title;
    chText.innerHTML = c.text;
    chChips.innerHTML = c.chips.map((s) => '<span>' + s + '</span>').join('');
    extraDoors.hidden = c.extra !== 'doors';
    extraPower.hidden = c.extra !== 'power';
    extraConfig.hidden = c.extra !== 'config';

    btnPrev.disabled = S.chapter === 0;
    btnNext.hidden = S.chapter === CHAPTERS.length - 1;

    $$('#pills .chip').forEach((b, i) => b.classList.toggle('on', i === S.chapter));
    panel.scrollTop = 0;
    updateCounter();
  }

  function buildChapterPills() {
    pills.innerHTML = '';
    CHAPTERS.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.chapter = String(i);
      b.innerHTML = '<i>' + c.num + '</i><span>' + c.pill + '</span>';
      b.addEventListener('click', () => goChapter(i));
      pills.appendChild(b);
    });
  }

  function goChapter(i) {
    i = clamp(i, 0, CHAPTERS.length - 1);
    S.chapter = i;
    S.collapsed = false;
    panel.classList.remove('collapsed');
    closeCallout();
    renderChapter();

    if (i === 0 || i === 4) {
      if (S.spin) stopSpin();
      if (S.mode !== 'exterior') setMode('exterior');
      animateAngle(0, 650, easeInOut);
    } else if (i === 1) {
      setMode('doors');
    } else if (i === 2) {
      setMode('cabin');
    } else if (i === 3) {
      setMode('engine');
    }
  }

  /* ───────────────────────── personalization ───────────────────────── */

  function buildSwatches() {
    paintRow.innerHTML = '';
    PAINTS.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.dataset.id = p.id;
      b.setAttribute('aria-label', p.full);
      b.innerHTML = '<span class="dot" style="background:' + p.dot + '"></span><span>' + p.name + '</span>';
      b.addEventListener('click', () => applyPaint(i, true));
      paintRow.appendChild(b);
    });
    ambRow.innerHTML = '';
    AMBIENTS.forEach((a, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.dataset.id = a.id;
      b.setAttribute('aria-label', a.name);
      b.innerHTML = '<span class="dot" style="background:' + a.dot + '"></span><span>' + a.name + '</span>';
      b.addEventListener('click', () => applyAmbient(i, true));
      ambRow.appendChild(b);
    });
  }

  function updateSummary() {
    const p = PAINTS[S.paint];
    const a = AMBIENTS[S.ambient];
    summary.innerHTML = 'رنگ: <b>' + p.full + '</b> • نور محیطی: <b>' + a.name + '</b> • با ثبت درخواست همراه پیام شما ذخیره می‌شود.';
  }

  function applyPaint(i, save) {
    S.paint = clamp(i, 0, PAINTS.length - 1);
    const p = PAINTS[S.paint];
    layers.front.src = p.img;
    paintName.textContent = p.full;
    $$('#paintRow .swatch').forEach((b, idx) => {
      const on = idx === S.paint;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (S.mode === 'exterior') {
      if (Math.round(S.angle) === 0) { currentBg = ''; setAmbientBg('front'); }
    }
    updateSummary();
    if (save) {
      store('showroom.paint', p.id);
      flash();
    }
  }

  function applyAmbient(i, save) {
    S.ambient = clamp(i, 0, AMBIENTS.length - 1);
    const a = AMBIENTS[S.ambient];
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--accent', a.css);
    rootStyle.setProperty('--accent-soft', a.soft);
    ambName.textContent = a.name;
    $$('#ambRow .swatch').forEach((b, idx) => {
      const on = idx === S.ambient;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    updateSummary();
    if (save) {
      store('showroom.ambient', a.id);
      flash();
    }
  }

  function initFromStorage() {
    const pid = read('showroom.paint');
    const aid = read('showroom.ambient');
    const pi = PAINTS.findIndex((p) => p.id === pid);
    const ai = AMBIENTS.findIndex((a) => a.id === aid);
    if (pi >= 0) S.paint = pi;
    if (ai >= 0) S.ambient = ai;
  }

  /* ───────────────────────── loader ───────────────────────── */

  function setProgress(p, label) {
    if (lbarFill) lbarFill.style.width = Math.round(clamp(p, 0, 1) * 100) + '%';
    if (label && lstatus) lstatus.textContent = label;
  }

  let loaderDone = false;
  function finishLoader() {
    if (loaderDone) return;
    loaderDone = true;
    S.started = true;
    body.classList.add('ready', 'intro');
    loader.classList.add('hide');
    updateHint();
    setTimeout(() => { loader.style.display = 'none'; }, 900);
    setTimeout(() => { body.classList.remove('intro'); }, 1250);
  }

  function preloadAll() {
    const files = Array.from(new Set(Object.values(VIEW_IMG).concat(PAINTS.map((p) => p.img))));
    let loaded = 0;
    const t0 = performance.now();
    const tick = () => {
      loaded++;
      setProgress(loaded / files.length);
    };
    const jobs = files.map((src) => new Promise((resolve) => {
      const im = new Image();
      im.onload = () => { tick(); resolve(); };
      im.onerror = () => { tick(); resolve(); };
      im.src = src;
    }));
    Promise.all(jobs).then(() => {
      setProgress(1, 'خوش آمدید');
      const wait = Math.max(0, 850 - (performance.now() - t0));
      setTimeout(finishLoader, wait);
    });
    setTimeout(finishLoader, 4200);
  }

  /* ───────────────────────── init ───────────────────────── */

  function init() {
    buildHotspots();
    buildSwatches();
    buildChapterPills();
    initFromStorage();
    applyPaint(S.paint, false);
    applyAmbient(S.ambient, false);

    S.mode = 'exterior';
    S.angle = 0;
    S.panScale = 1;
    applyModeVisual('exterior');
    angleHud.classList.add('show');
    applyViewerTransform(false);
    renderChapter();
    updateActionButtons();

    stage.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    document.addEventListener('click', (e) => {
      if (performance.now() < suppressClickUntil) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, true);

    angleBtns.forEach((b, i) => {
      b.addEventListener('click', () => {
        if (S.spin) stopSpin();
        if (S.mode !== 'exterior') setMode('exterior');
        closeCallout();
        animateAngle(i, 680, easeInOut);
      });
    });

    btnDoors.addEventListener('click', () => {
      closeCallout();
      if (S.mode === 'doors') {
        setMode('exterior');
        if (S.chapter === 1) goChapter(0);
      } else {
        goChapter(1);
      }
    });
    btnCabin.addEventListener('click', () => {
      closeCallout();
      if (S.mode === 'cabin') {
        exitCabin();
        if (S.chapter === 2) goChapter(1);
      } else {
        goChapter(2);
      }
    });
    btnEngine.addEventListener('click', () => {
      closeCallout();
      if (S.mode === 'engine') {
        setMode('exterior');
        if (S.chapter === 3) goChapter(0);
      } else {
        goChapter(3);
      }
    });
    btnSpin.addEventListener('click', toggleSpin);

    const btnEnterCabin2 = $('#btnEnterCabin2');
    if (btnEnterCabin2) btnEnterCabin2.addEventListener('click', () => { closeCallout(); enterCabin(); });

    btnPrev.addEventListener('click', () => goChapter(S.chapter - 1));
    btnNext.addEventListener('click', () => goChapter(S.chapter + 1));
    btnCollapse.addEventListener('click', () => {
      S.collapsed = !S.collapsed;
      panel.classList.toggle('collapsed', S.collapsed);
    });

    document.addEventListener('keydown', (e) => {
      if (!S.started) return;
      if (e.key === 'Escape') closeCallout();
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (S.mode === 'exterior' && !S.spin) {
          const dir = e.key === 'ArrowLeft' ? 1 : -1;
          animateAngle(clamp(Math.round(S.angle) + dir, 0, 2), 500, easeInOut);
        }
      }
    });

    window.addEventListener('resize', () => {
      if (S.mode !== 'exterior') {
        const cfg = PAN_CFG[S.mode];
        if (cfg) {
          const fw = frame.clientWidth || 360;
          const fh = fw * 9 / 16;
          const maxX = Math.max(0, (S.panScale - 1) / 2 * fw * cfg.range);
          const maxY = Math.max(0, (S.panScale - 1) / 2 * fh * cfg.range);
          S.pan.x = clamp(S.pan.x, -maxX, maxX);
          S.pan.y = clamp(S.pan.y, -maxY, maxY);
          applyViewerTransform(false);
        }
      }
    });

    preloadAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
