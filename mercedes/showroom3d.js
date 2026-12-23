/* ============================================================
   Mercedes-Benz 3D Showroom — WebGL mode (Three.js r159, local)
   4 real .glb Mercedes-Benz models · paint customizer · doors ·
   cockpit view · 5-chapter guided tour · studio lighting.
   Classic script (no modules / no CDN) → works from any static host.
   ============================================================ */
(function () {
  'use strict';

  var html = document.documentElement;
  if (!html.classList.contains('mode3d')) return;

  /* ───────────────────────── helpers ───────────────────────── */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeInOut(t) { return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2; }
  function faDigits(s) { return String(s).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }); }
  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function hexToRgba(hex, a) {
    var n = parseInt(hex.replace('#', ''), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* ───────────────────── device tier (mobile-first performance) ───────────────────── */
  var isMobile = false;
  try { isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900; }
  catch (e) { isMobile = window.innerWidth <= 900; }

  var QUALITY = {
    mobile: isMobile,
    dprCap: isMobile ? 1.5 : 2,
    antialias: !isMobile || (window.devicePixelRatio || 1) < 1.5,
    /* desktop (dirty) or mobile (lazy): full planar mirror. Lazy = rendered only on settle. */
    reflection: isMobile ? 'lazy' : 'dirty',
    rtScale: isMobile ? 0.42 : 0.55,
    rtMax: isMobile ? 320 : 768,
    rtHalfFloat: !isMobile,
    shadowSize: isMobile ? 1024 : 1536,
    shadowType: isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap,
    aniso: isMobile ? 2 : 8
  };
  var degraded = false;      // adaptive guard: weak GPU detected → lazy reflection + 1× DPR

  /* ───────────────────────── data ───────────────────────── */

  /* Default paint = Polar White (reads like the clean light studio look);
     every paint uses the same physical clearcoat but its own metal/rough balance. */
  var PAINTS = [
    { id: 'polar', name: 'پولار', full: 'سفید پولار', hex: '#d2d2ce', metal: 0.34, rough: 0.26, clear: 1, clearR: 0.035, env: 1.4,
      dot: 'radial-gradient(circle at 35% 30%, #ffffff, #e9e8e2 48%, #a7a6a0 100%)' },
    { id: 'obsidian', name: 'ابسیدین', full: 'مشکی ابسیدین', hex: '#0d0f12', metal: 0.80, rough: 0.20, clear: 1, clearR: 0.038, env: 1.4,
      dot: 'radial-gradient(circle at 35% 30%, #6c7078, #15171c 55%, #050608)' },
    { id: 'selenite', name: 'سلنیت', full: 'خاکستری سلنیت', hex: '#71767e', metal: 0.86, rough: 0.22, clear: 1, clearR: 0.04, env: 1.32,
      dot: 'radial-gradient(circle at 35% 30%, #cfd3d9, #7a8089 55%, #3a3f47)' },
    { id: 'rubellite', name: 'روبلیت', full: 'قرمز روبلیت', hex: '#8a1224', metal: 0.72, rough: 0.22, clear: 1, clearR: 0.04, env: 1.3,
      dot: 'radial-gradient(circle at 35% 30%, #e0687c, #8e1529 55%, #3a0711)' },
    { id: 'emerald', name: 'زمرد', full: 'سبز زمرد', hex: '#0d4a36', metal: 0.70, rough: 0.24, clear: 1, clearR: 0.042, env: 1.3,
      dot: 'radial-gradient(circle at 35% 30%, #3fa983, #104d39 55%, #04150f)' }
  ];

  var AMBIENTS = [
    { id: 'ice', name: 'آبی یخی', css: '#6fd3ff', rgb: 0x6fd3ff, dot: '#66cdff' },
    { id: 'amg', name: 'قرمز AMG', css: '#ff5a6e', rgb: 0xff5a6e, dot: '#ff4a5e' },
    { id: 'gold', name: 'طلایی گرم', css: '#ffc878', rgb: 0xffc878, dot: '#ffc878' },
    { id: 'emerald', name: 'زمردی', css: '#3fe0ad', rgb: 0x3fe0ad, dot: '#3fe0ad' }
  ];

  /* Camera presets — az from +Z toward +X (front = +Z), el elevation.
     Framing is solved by projecting the car's bounding box into the free
     region of the viewport (left of the card on desktop, above it on mobile). */
  var PRESETS = {
    hero:   { az: 32,  el: 6,  fillX: 0.93, fillY: 0.83 },
    side:   { az: 90,  el: 6,  fillX: 0.96, fillY: 0.83 },
    rear:   { az: 150, el: 9,  fillX: 0.93, fillY: 0.83 },
    front:  { az: 22,  el: 5,  fillX: 0.88, fillY: 0.86, region: 'front' },
    doors:  { az: 56,  el: 7,  fillX: 0.93, fillY: 0.83 },
    config: { az: 30,  el: 9,  fillX: 0.93, fillY: 0.83 }
  };

  var BASE_FOV = 36;
  /* portrait screens get a wider lens so the car sits comfortably inside the gallery frame */
  function baseFov() {
    var w = stage ? stage.clientWidth : 360, h = stage ? stage.clientHeight : 480;
    var a = w / Math.max(1, h);
    if (a < 0.8) return 56;
    if (a < 1.05) return 44;
    return BASE_FOV;
  }

  var MODELS = [
    {
      id: 'sl63', file: 'models/sl63.glb', name: 'Mercedes-AMG SL 63',
      short: 'SL 63', tag: 'رودستر V8', fa: 'مرسدس‑AMG SL 63',
      sub: 'رودستر ۴٫۰ لیتری V8 بیتوربو • ۲۰۲۲',
      year: '۲۰۲۲', engine: '۴٫۰ لیتری V8 بیتوربو',
      paint: /Selenite Grey/i,
      glass: [
        { re: /_Windows$/i, props: { transparent: true, opacity: 0.26, color: 0x0c1218, roughness: 0.05, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.8, depthWrite: false } },
        { re: /(fara_pered|fara_zad)/i, props: { transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.45, envMapIntensity: 1.8 } }
      ],
      lights: {
        front: [/_DRLs(_2)?$/i, /fara_pered/i],
        rear: [/vehiclelights128/i, /shader_rear/i, /shader_brake/i, /fara_zad/i],
        turn: [/shader_turn/i],
        lamps: [[0.63, 0.69, 2.02], [-0.63, 0.69, 2.02]]
      },
      hasDoors: false,
      doorsNote: 'درب‌های این مدل در فایل GLB یکپارچه‌اند؛ برای تجربهٔ داخل کابین روی «ورود به کابین» بزنید.',
      cockpit: { pos: [0.39, 0.93, -0.22], target: [0.10, 0.80, 1.30], fov: 62 },
      specs: { engine: '۴٫۰ لیتری V8 بیتوربو', hp: '۵۸۵', nm: '۸۰۰', acc: '۳٫۶', vmax: '۳۱۵' },
      c: {
        design: {
          title: 'طراحی رودستر خالص AMG',
          text: 'مرسدس‑AMG SL 63 با دماغهٔ کشیده، جلوپنجرهٔ پانامریکانا و ستارهٔ سه‌پر در قلب آن، وفادار به نیای افسانه‌ای ۱۹۵۴ است. سقف پارچه‌ای جمع‌شونده، بدنی پهن و رینگ‌های ۲۱ اینچی AMG آن را به رودستری اصیل و مدرن تبدیل می‌کند. <b>مدل را بچرخانید</b> و زیر و بم آن را از هر زاویه ببینید.',
          chips: ['سقف پارچه‌ای', 'ضریب درگ ۰٫۳۲', 'رینگ ۲۱ اینچ AMG']
        },
        doors: {
          title: 'درب‌های بلند و کابین ۲+۲',
          text: 'درب‌های بلند SL برای نشستن راحت طراحی شده‌اند؛ با باز شدن آن‌ها، کابین دو نفرهٔ جلو و صندلی‌های عقب جمع‌وجور با چرم ناپا و دوخت لوزی نمایان می‌شود. در فایل این مدل درب‌ها یکپارچه‌اند؛ برای تجربهٔ فضای داخلی وارد کابین شوید.',
          chips: ['درب بلند', 'چرم ناپا', 'آرایش ۲+۲']
        },
        cockpit: {
          title: 'کاکپیت دیجیتال MBUX و صندلی‌های AMG',
          text: 'نشستن پشت فرمان SL مثل سوار شدن به یک کابین اختصاصی است: نمایشگر پشت فرمان، نمایشگر مرکزی مایل به راننده، دریچه‌های توربینی و صندلی‌های پرفورمنس AMG. <b>با کشیدن انگشت یا ماوس</b> نگاه‌تان را در کابین بچرخانید.',
          chips: ['MBUX دوقلو', 'فرمان AMG', 'نور محیطی ۶۴ رنگ']
        },
        power: {
          title: 'پیشرانه ۴٫۰ لیتری V8 بیتوربو',
          text: 'زیر کاپوت کشیدهٔ SL 63 موتور ۴٫۰ لیتری V8 با دو توربوشارژر قرار دارد؛ ۵۸۵ اسب بخار و ۸۰۰ نیوتن‌متر که از طریق گیربکس ۹G‑TRONIC به هر چهار چرخ می‌رسد. شتاب صفر تا صد ۳٫۶ ثانیه و حداکثر سرعت ۳۱۵ کیلومتر بر ساعت.',
          chips: ['V8 Biturbo', '۹G‑TRONIC', '4MATIC+']
        },
        config: 'رنگ بدنه، نور محیطی و چراغ‌ها را همین حالا روی مدل سه‌بعدی عوض کنید؛ سپس درخواست تست درایو یا مشاورهٔ خرید را برای دستیارتان بفرستید.'
      }
    },
    {
      id: 'g63', file: 'models/g63.glb', name: 'Mercedes-AMG G 63',
      short: 'G 63', tag: 'شاسی‌بلند', fa: 'مرسدس‑AMG G 63',
      sub: 'شاسی‌بلند افسانه‌ای • ۲۰۲۵',
      year: '۲۰۲۵', engine: '۴٫۰ لیتری V8 بیتوربو هیبرید',
      paint: /MMAT_CarPaint_010/i,
      glass: [
        { re: /MMAT_Glass1/i, props: { envMapIntensity: 1.45, roughness: 0.06, metalness: 0.12, opacity: 0.36, transmission: 0, transparent: true } }
      ],
      lights: {
        front: [/SM_FrontKit.*Lights/i],
        rear: [/SM_RearKit.*Lights/i, /SM_Interior.*Lights/i],
        turn: [],
        lamps: [[0.63, 0.95, 2.1], [-0.63, 0.95, 2.1]]
      },
      hasDoors: true,
      doors: { leftRe: /ANC_Door_L_/i, rightRe: /ANC_Door_R_/i, hingeLeftRe: /ANC_Door_L_02_/i, hingeRightRe: /ANC_Door_R_03_/i, maxAngle: 1.02 },
      doorsNote: 'درب‌های جلو با لولای نمایان باز می‌شوند؛ با دکمهٔ «باز کردن درب‌ها» می‌توانید باز و بسته شدن واقعی آن‌ها را ببینید.',
      cockpit: { pos: [0.40, 1.43, -0.02], target: [0.08, 1.12, 2.20], fov: 62 },
      specs: { engine: '۴٫۰ لیتری V8 بیتوربو هیبرید', hp: '۵۸۵', nm: '۸۵۰', acc: '۴٫۴', vmax: '۲۲۰' },
      c: {
        design: {
          title: 'طراحی آیکونیک G‑Class',
          text: 'خطوط جعبه‌ای، درها با لولا نمایان، چرخ زاپاس‌بند عقب و ستارهٔ سه‌پر بزرگ در جلوپنجره؛ G 63 پس از چهار دهه هنوز همان ظاهر بی‌بدیل را دارد. <b>مدل را بچرخانید</b> تا زاویهٔ جلو و عقب آن را ببینید.',
          chips: ['طراحی جعبه‌ای', 'رینگ ۲۲ اینچ', 'AMG Night Package']
        },
        doors: {
          title: 'درب‌های لولایی و کابین بلند',
          text: 'درب‌های جلو با لولای نمایان به بیرون باز می‌شوند. دکمهٔ <b>«باز کردن درب‌ها»</b> را بزنید تا انیمیشن باز شدن واقعی درب‌ها را ببینید، سپس وارد کابین شوید.',
          chips: ['درب‌های جداگانه', 'صندلی‌های Nappa', 'سه قفل دیفرانسیل']
        },
        cockpit: {
          title: 'کابین فرماندهی G‑Class',
          text: 'نشستن در G 63 یعنی دید بلند و مسلط به جاده: داشبورد عمودی، نمایشگرهای MBUX، دریچه‌های توربینی و فرمان AMG با چرم ناپا. <b>با کشیدن انگشت یا ماوس</b> به اطراف نگاه کنید.',
          chips: ['MBUX نسل جدید', 'فرمان AMG', 'دید فرماندهی']
        },
        power: {
          title: 'پیشرانه ۴٫۰ V8 بیتوربو با هیبرید ملایم',
          text: 'موتور ۴٫۰ لیتری V8 بیتوربو با پشتیبانی ۴۸ ولتی، ۵۸۵ اسب بخار و ۸۵۰ نیوتن‌متر گشتاور تولید می‌کند. شتاب صفر تا صد ۴٫۴ ثانیه و حداکثر سرعت ۲۲۰ کیلومتر بر ساعت (محدود شده).',
          chips: ['V8 Biturbo', '۹G‑TRONIC', '4MATIC']
        },
        config: 'رنگ بدنه، نور محیطی و چراغ‌ها را همین حالا روی مدل سه‌بعدی عوض کنید؛ سپس درخواست تست درایو یا مشاورهٔ خرید را برای دستیارتان بفرستید.'
      }
    },
    {
      id: 'c63', file: 'models/c63.glb', name: 'Mercedes-AMG C 63 S Coupe',
      short: 'C 63 S', tag: 'کوپه', fa: 'مرسدس‑AMG C 63 S کوپه',
      sub: 'کوپهٔ پرفورمنس ۴٫۰ V8 • نسل W205',
      year: '۲۰۲۰', engine: '۴٫۰ لیتری V8 بیتوربو',
      paint: /^Paint1Mtl$/i,
      glass: [
        { re: /glass/i, props: { envMapIntensity: 1.6 } }
      ],
      lights: {
        auto: /vehiclelights/i,
        front: [], rear: [], turn: [],
        lamps: [[0.66, 0.68, 2.1], [-0.66, 0.68, 2.1]]
      },
      hasDoors: false,
      doorsNote: 'درب‌های این مدل در فایل GLB یکپارچه‌اند؛ برای تجربهٔ داخل کابین روی «ورود به کابین» بزنید.',
      cockpit: { pos: [0.36, 0.95, -0.08], target: [0.18, 0.86, 1.35], fov: 62 },
      specs: { engine: '۴٫۰ لیتری V8 بیتوربو', hp: '۵۱۰', nm: '۷۰۰', acc: '۴٫۰', vmax: '۲۹۰' },
      c: {
        design: {
          title: 'کوپهٔ پرفورمنس نسل W205',
          text: 'خط سقف شیب‌دار، گلگیرهای پهن و جلوپنجرهٔ پانامریکانا با تیغه‌های عمودی، C 63 S کوپه را از یک کوپهٔ معمولی متمایز می‌کند. <b>مدل را بچرخانید</b> و تناسب کوپه را از هر زاویه ببینید.',
          chips: ['کوپه ۲ در', 'رینگ ۲۰ اینچ', 'سقف کربنی']
        },
        doors: {
          title: 'درب‌های کوپه و کابین ۴ نفره',
          text: 'درب‌های بلند کوپه و شیشه‌های بدون قاب، دسترسی به کابین ۴ نفره را ممکن می‌کنند. در این فایل مدل، درب‌ها یکپارچه‌اند؛ برای دیدن داخل کابین وارد کابین شوید.',
          chips: ['کوپه', 'چرم ناپا', '۴ سرنشین']
        },
        cockpit: {
          title: 'کابین اسپرت AMG',
          text: 'صندلی‌های پرفورمنس AMG با چرم و آلکانتارا، نمایشگر پشت فرمان، دریچه‌های توربینی و پدال‌های تعویض دندهٔ آلومینیومی. <b>با کشیدن انگشت یا ماوس</b> به اطراف نگاه کنید.',
          chips: ['پرفورمنس سیت', 'MBUX', 'آلکانتارا']
        },
        power: {
          title: 'پیشرانه ۴٫۰ V8 بیتوربو',
          text: 'C 63 S کوپه با موتور ۴٫۰ لیتری V8 بیتوربو ۵۱۰ اسب بخار و ۷۰۰ نیوتن‌متر قدرت تولید می‌کند؛ شتاب صفر تا صد ۴٫۰ ثانیه و حداکثر سرعت ۲۹۰ کیلومتر بر ساعت.',
          chips: ['V8 Biturbo', 'MCT 7 سرعته', 'دیفرانسیل قفل‌شو']
        },
        config: 'رنگ بدنه، نور محیطی و چراغ‌ها را همین حالا روی مدل سه‌بعدی عوض کنید؛ سپس درخواست تست درایو یا مشاورهٔ خرید را برای دستیارتان بفرستید.'
      }
    },
    {
      id: 's680', file: 'models/s680.glb', name: 'Mercedes-Maybach S 680',
      short: 'S 680', tag: 'مایباخ', fa: 'مرسدس‑مایباخ S 680',
      sub: 'سدان لوکس ۶٫۰ V12 • ۲۰۲۱',
      year: '۲۰۲۱', engine: '۶٫۰ لیتری V12 بیتوربو',
      paint: /^body$/i,
      glass: [
        { re: /glass/i, props: { envMapIntensity: 1.7 } }
      ],
      lights: {
        front: [/^lights$/i],
        rear: [/r_lights/i, /^d_red$/i, /r_glass/i, /red_bump/i],
        turn: [],
        lamps: [[0.58, 0.66, 2.15], [-0.58, 0.66, 2.15]]
      },
      hasDoors: false,
      doorsNote: 'درب‌های این مدل در فایل GLB یکپارچه‌اند؛ برای تجربهٔ داخل کابین روی «ورود به کابین» بزنید.',
      cockpit: { pos: [0.38, 1.04, 0.02], target: [0.14, 0.94, 1.65], fov: 62 },
      specs: { engine: '۶٫۰ لیتری V12 بیتوربو', hp: '۶۱۲', nm: '۹۰۰', acc: '۴٫۵', vmax: '۲۵۰' },
      c: {
        design: {
          title: 'شکوه مایباخ',
          text: 'جلوپنجرهٔ کرومی با تیغه‌های عمودی مایباخ، ستارهٔ ایستاده روی کاپوت، خطوط کشیده و رنگ دوتیکه، S 680 مایباخ را به پرچمدار لوکس مرسدس تبدیل می‌کند. <b>مدل را بچرخانید</b> و وقار آن را ببینید.',
          chips: ['جلوپنجرهٔ مایباخ', 'رینگ مونوبلاک ۲۰ اینچ', 'فاصلهٔ محوری بلند']
        },
        doors: {
          title: 'سواری در صندلی‌های عقب',
          text: 'درب‌های بزرگ و چهارگانهٔ S 680 با استقبال باز می‌شوند؛ کابین دو رنگ با چرم ناپا و پنل‌های چوبی، صندلی‌های عقب را به یک سوئیت خصوصی تبدیل می‌کند. در این فایل مدل درب‌ها یکپارچه‌اند؛ با «ورود به کابین» از نزدیک ببینید.',
          chips: ['درب بزرگ', 'کابین دو رنگ', 'محور بلند']
        },
        cockpit: {
          title: 'کابین پرچمدار',
          text: 'پشت فرمان، نمایشگرهای بزرگ OLED، دریچه‌های توربینی و نور محیطی ۶۴ رنگی قرار دارد. <b>با کشیدن انگشت یا ماوس</b> به داشبورد و اطراف نگاه کنید.',
          chips: ['MBUX نسل جدید', 'HUD', 'نورپردازی فعال']
        },
        power: {
          title: 'پیشرانه ۶٫۰ لیتری V12 بیتوربو',
          text: 'قلب S 680 موتور ۶٫۰ لیتری V12 بیتوربو با ۶۱۲ اسب بخار و ۹۰۰ نیوتن‌متر است؛ شتاب صفر تا صد ۴٫۵ ثانیه و حداکثر سرعت ۲۵۰ کیلومتر بر ساعت (محدود شده).',
          chips: ['V12 Biturbo', '۹G‑TRONIC', '4MATIC']
        },
        config: 'رنگ بدنه، نور محیطی و چراغ‌ها را همین حالا روی مدل سه‌بعدی عوض کنید؛ سپس درخواست تست درایو یا مشاورهٔ خرید را برای دستیارتان بفرستید.'
      }
    }
  ];

  var CHAPTER_META = [
    { pill: 'طراحی', num: '۰۱', view: 'hero' },
    { pill: 'درب‌ها و کابین', num: '۰۲', view: 'doors', extra: 'doors' },
    { pill: 'کابین', num: '۰۳', view: 'cockpit' },
    { pill: 'پیشرانه', num: '۰۴', view: 'front', extra: 'power' },
    { pill: 'شخصی‌سازی', num: '۰۵', view: 'config', extra: 'config' }
  ];

  function buildChapters(model) {
    return CHAPTER_META.map(function (meta, i) {
      var body;
      if (i === 0) body = model.c.design;
      else if (i === 1) body = model.c.doors;
      else if (i === 2) body = model.c.cockpit;
      else if (i === 3) body = model.c.power;
      else body = { title: 'شخصی‌سازی و ثبت درخواست', text: model.c.config, chips: [] };
      return { pill: meta.pill, num: meta.num, view: meta.view, extra: meta.extra || null, title: body.title, text: body.text, chips: body.chips || [] };
    });
  }

  function findBy(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return i;
    return -1;
  }

  /* ───────────────────────── state ───────────────────────── */

  var state = {
    modelId: 'sl63',
    chapter: 0,
    paint: 0,
    ambient: 0,
    lightsOn: false,
    spin: false,
    inCockpit: false,
    preset: 'hero',
    started: false,
    loading: false,
    tourOpen: false,
    specsOpen: false,
    paused: false
  };

  var current = null;          // active model runtime
  var tween = null;            // camera tween
  var cockpit = { yaw: 0, pitch: 0, drag: null };
  var loadTokens = 0;
  var hintTimer = null;
  var toastTimer = null;
  var clockLast = performance.now();

  /* ───────────────────────── DOM ───────────────────────── */

  var body = document.body;
  var app3d = $('#app3d');
  var stage = $('#stage3d');
  var canvas = $('#gl');
  var modelRail = $('#modelRail');
  var topbar = $('#topbar3d');
  var loadingEl = $('#loading3d');
  var loadingText = $('#loadingText3d');
  var loadingPct = $('#loadingPct3d');
  var viewBar = $('#viewBar3d');
  var hintEl = $('#hint3d');
  var toastEl = $('#toast3d');
  var exitCockpitBtn = $('#exitCockpit3d');
  var dock = $('#dock3d');
  var pills3d = $('#pills3d');
  var tour3d = $('#tour3d');
  var chNum3d = $('#chNum3d');
  var chTitle3d = $('#chTitle3d');
  var chText3d = $('#chText3d');
  var chChips3d = $('#chChips3d');
  var extraDoors3d = $('#extraDoors3d');
  var doorsNote3d = $('#doorsNote3d');
  var btnPrev3d = $('#btnPrev3d');
  var btnNext3d = $('#btnNext3d');
  var btnCollapse3d = $('#btnCollapse3d');
  var btnSpecs3d = $('#btnSpecs3d');
  var paintRow3d = $('#paintRow3d');
  var paintName3d = $('#paintName3d');
  var modelName3d = $('#modelName3d');
  var modelTag3d = $('#modelTag3d');
  var btnDoors3d = $('#btnDoors3d');
  var btnCabin3d = $('#btnCabin3d');
  var btnLights3d = $('#btnLights3d');
  var btnTheme3d = $('#btnTheme3d');
  var themeDot3d = $('#themeDot3d');
  var btnSpinBar3d = $('#btnSpinBar3d');

  function setBtnLabel(btn, full, short) {
    if (!btn) return;
    var f = btn.querySelector('.l-full'), s = btn.querySelector('.l-short');
    if (f) f.textContent = full;
    if (s) s.textContent = short;
  }

  /* ───────────────────────── three.js globals ───────────────────────── */

  var renderer, scene, camera, controls, pmrem, envTexture;
  var carRoot;                 // normalized car container (origin at turntable centre, y=0.008)
  var studio = {};             // studio meshes & lights
  var headSpots = [];
  var themeSpots = [];
  var themeStrips = [];
  var glowTexture = null;
  var shadowTexture = null;
  var floorReflect = null;     // planar mirror floor (virtual camera + render target)
  var domeMat = null;          // seamless studio backdrop shader
  var softboxMat = null;       // skylight diffuser (follows the ambient theme)
  var floorPool = null;
  var floorRing = null;

  /* Obsidian marble museum gallery shell (all sizes in metres, car at origin, front = +Z).
     Room is deliberately asymmetric: the marble monolith sits on the back wall behind the
     hero car (which is seen from the +X/+Z corner), flanked by concrete columns and returns. */
  var ROOM = {
    xMin: -12.8, xMax: 13.2, zBack: -9.2, zFront: 12.6,
    ceil: 3.3, cofferTop: 4.35,
    coffer: { x0: -7.4, x1: 2.6, z0: -7.8, z1: 3.2 },
    marble: { x0: -9.2, x1: -0.4, y1: 2.98, front: -8.62 },
    wainH: 2.12
  };
  var galMats = null;          // gallery materials
  var coveStripMat = null;     // warm LED cove strip (theme tinted)
  var coveWashMat = null;      // additive cove wall-wash gradient (theme tinted)

  /* ───────────────────────── textures ───────────────────────── */

  function makeGlowTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.22, 'rgba(255,246,225,0.75)');
    gr.addColorStop(0.55, 'rgba(255,236,196,0.18)');
    gr.addColorStop(1, 'rgba(255,230,180,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  function makeShadowTexture() {
    var c = document.createElement('canvas'); c.width = 256; c.height = 256;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, 'rgba(0,0,0,0.88)');
    gr.addColorStop(0.2, 'rgba(0,0,0,0.76)');
    gr.addColorStop(0.4, 'rgba(0,0,0,0.56)');
    gr.addColorStop(0.58, 'rgba(0,0,0,0.34)');
    gr.addColorStop(0.76, 'rgba(0,0,0,0.14)');
    gr.addColorStop(0.9, 'rgba(0,0,0,0.04)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  /* Epoxy / polished-concrete mottling map: soft clouds + a breath of grain.
     Linear data (not colour); sampled at two scales inside the floor shader. */
  function makeFloorTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 512;
    var g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512);
    for (var i = 0; i < 90; i++) {
      var x = Math.random() * 512, y = Math.random() * 512, r = 50 + Math.random() * 150;
      var v = Math.random() < 0.5 ? 255 : 0;
      var a = 0.05 + Math.random() * 0.07;
      for (var ox = -512; ox <= 512; ox += 512) {
        for (var oy = -512; oy <= 512; oy += 512) {
          var gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
          gr.addColorStop(0, 'rgba(' + v + ',' + v + ',' + v + ',' + a + ')');
          gr.addColorStop(1, 'rgba(' + v + ',' + v + ',' + v + ',0)');
          g.fillStyle = gr; g.beginPath(); g.arc(x + ox, y + oy, r, 0, 6.2832); g.fill();
        }
      }
    }
    var img = g.getImageData(0, 0, 512, 512), d = img.data;
    for (var p = 0; p < d.length; p += 4) {
      var n = (Math.random() - 0.5) * 14;
      var q = clamp(d[p] + n, 0, 255);
      d[p] = q; d[p + 1] = q; d[p + 2] = q; d[p + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  }

  /* ───────────────────── custom PMREM studio env (fallback) ───────────────────── */

  function makeEnvPanel(sc, w, h, color, intensity, pos, rot) {
    var mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
    mat.color.setRGB(color[0] * intensity, color[1] * intensity, color[2] * intensity);
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    sc.add(m);
    return m;
  }

  /* Automotive photography rig: long overhead softbox strips (along the car's
     Z axis) + cool side strips + tall end panels + pin lights for chrome sparkle.
     Used only if assets/env.hdr cannot be read (keeps the showroom fully offline-safe). */
  function buildEnvScene() {
    var s = new THREE.Scene();
    s.background = new THREE.Color(0x04060a);

    var room = new THREE.Mesh(new THREE.BoxGeometry(46, 26, 46),
      new THREE.MeshBasicMaterial({ color: 0x06090d, side: THREE.BackSide, toneMapped: false }));
    room.position.y = 9; s.add(room);
    makeEnvPanel(s, 40, 40, [0.025, 0.03, 0.04], 1.0, [0, 0.01, 0], [-Math.PI / 2, 0, 0]);

    var WARM = [1, 0.965, 0.90];
    var COOL = [0.86, 0.92, 1.0];

    makeEnvPanel(s, 1.5, 18, WARM, 9.5, [-1.85, 11.5, 0], [Math.PI / 2, 0, 0]);
    makeEnvPanel(s, 1.5, 18, WARM, 9.5, [1.85, 11.5, 0], [Math.PI / 2, 0, 0]);
    makeEnvPanel(s, 5.5, 15, WARM, 0.55, [0, 12.0, 0], [Math.PI / 2, 0, 0]);
    makeEnvPanel(s, 6.5, 0.9, WARM, 4.2, [0, 11.5, 8.0], [Math.PI / 2, 0, 0]);
    makeEnvPanel(s, 6.5, 0.9, WARM, 3.4, [0, 11.5, -8.0], [Math.PI / 2, 0, 0]);

    [-1, 1].forEach(function (sx) {
      makeEnvPanel(s, 16, 1.1, COOL, 4.6, [sx * 9.5, 4.7, 0], [0, -sx * Math.PI / 2, 0]);
      makeEnvPanel(s, 16, 0.7, WARM, 2.4, [sx * 9.5, 1.5, 0], [0, -sx * Math.PI / 2, 0]);
      makeEnvPanel(s, 1.3, 5.5, COOL, 3.2, [sx * 7.4, 4.2, sx * 7.4], [0, -sx * Math.PI / 4, 0]);
    });
    makeEnvPanel(s, 9, 3.6, COOL, 1.25, [0, 4.2, 12.5], [0, Math.PI, 0]);
    makeEnvPanel(s, 9, 3.6, WARM, 0.95, [0, 4.2, -12.5], [0, 0, 0]);

    [[-5, 11.0, -5], [5, 11.0, 5], [-5, 11.0, 5], [5, 11.0, -5]].forEach(function (p) {
      makeEnvPanel(s, 0.55, 0.55, [1, 1, 1], 28, p, [Math.PI / 2, 0, 0]);
    });
    return s;
  }

  /* ───────────────────── real CC0 HDRI environment ───────────────────── */

  /* Grade the studio HDRI toward a moody dark showroom: pull the room down to a
     low warm-neutral exposure while lamps / softboxes keep their HDR punch
     (soft shoulder), slightly desaturated. Result: crisp photoreal reflections
     on paint, glass, chrome and headlights without a bright white box. */
  var HDRI_GRADE = { gain: 0.34, ceil: 26.0, sat: 0.70, warm: [1.0, 0.955, 0.89] };

  function gradeHDRI(tex, opts) {
    opts = opts || HDRI_GRADE;
    var d = tex.data;
    if (!d) return;
    var isHalf = (tex.type === THREE.HalfFloatType);
    var fromHalf = THREE.DataUtils.fromHalfFloat, toHalf = THREE.DataUtils.toHalfFloat;
    var gain = opts.gain, ceil = opts.ceil, sat = opts.sat;
    var wr = opts.warm[0], wg = opts.warm[1], wb = opts.warm[2];
    for (var i = 0; i < d.length; i += 4) {
      var r, g, b;
      if (isHalf) { r = fromHalf(d[i]); g = fromHalf(d[i + 1]); b = fromHalf(d[i + 2]); }
      else { r = d[i]; g = d[i + 1]; b = d[i + 2]; }
      var L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = L + (r - L) * sat; g = L + (g - L) * sat; b = L + (b - L) * sat;
      r = (r * gain) / (1 + (r * gain) / ceil) * wr;
      g = (g * gain) / (1 + (g * gain) / ceil) * wg;
      b = (b * gain) / (1 + (b * gain) / ceil) * wb;
      if (isHalf) {
        d[i] = toHalf(r); d[i + 1] = toHalf(g); d[i + 2] = toHalf(b); d[i + 3] = toHalf(1);
      } else {
        d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 1;
      }
    }
    tex.needsUpdate = true;
  }

  function loadHDRIEnv() {
    if (!THREE.RGBELoader) return;
    try {
      var loader = new THREE.RGBELoader();
      loader.setDataType(THREE.HalfFloatType);
      loader.load('assets/env.hdr', function (tex) {
        try {
          gradeHDRI(tex);
          tex.mapping = THREE.EquirectangularReflectionMapping;
          tex.needsUpdate = true;
          var pm = pmrem.fromEquirectangular(tex);
          envTexture = pm.texture;
          scene.environment = envTexture;
          studio.envSource = 'hdri';
          try { tex.dispose(); } catch (e) {}
          if (current) applyPaintOnMaterials();
          invalidate();
        } catch (e) {
          console.warn('[showroom3d] HDRI env failed — procedural studio kept', e);
        }
      }, undefined, function (err) {
        console.warn('[showroom3d] HDRI unavailable — procedural studio env kept', err);
      });
    } catch (e) {
      console.warn('[showroom3d] HDRI env skipped', e);
    }
  }

  /* ───────────────────── seamless dark studio backdrop ───────────────────── */

  function buildBackdrop(mottleTex) {
    domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        tMottle: { value: mottleTex || null },
        uHorizon: { value: new THREE.Color('#14120f') },
        uZenith: { value: new THREE.Color('#080706') },
        uGround: { value: new THREE.Color('#080707') },
        uGlow: { value: new THREE.Color(0x000000) },
        uPool: { value: new THREE.Color(0x000000) },
        uPoolDir: { value: new THREE.Vector2(-0.53, -0.85) }
      },
      vertexShader: [
        'varying vec3 vDir;',
        'void main() {',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vDir = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D tMottle;',
        'uniform vec3 uHorizon;',
        'uniform vec3 uZenith;',
        'uniform vec3 uGround;',
        'uniform vec3 uGlow;',
        'uniform vec3 uPool;',
        'uniform vec2 uPoolDir;',
        'varying vec3 vDir;',
        'void main() {',
        '  vec3 d = normalize(vDir);',
        '  float h = d.y;',
        '  vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.62, max(h, 0.0)), 0.85));',
        '  if (h < 0.0) col = mix(uHorizon, uGround, smoothstep(0.0, 0.30, -h));',
        '  // whisper of large-scale concrete mottling so the backdrop is never a flat gradient',
        '  vec2 duv = vec2(atan(d.z, d.x) / 6.2831853 * 6.0, h * 2.2);',
        '  float mn = texture2D(tMottle, duv).r - 0.5;',
        '  float mn2 = texture2D(tMottle, duv * 2.7 + 0.19).r - 0.5;',
        '  float poleFade = 1.0 - smoothstep(0.82, 0.98, abs(h));',
        '  col *= 1.0 + (mn * 0.16 + mn2 * 0.07) * poleFade;',
        '  float band = exp(-pow(max(h, 0.0) / 0.115, 1.7));',
        '  col += uGlow * band;',
        '  vec2 az = normalize(d.xz + vec2(1e-5));',
        '  float pool = pow(max(dot(az, normalize(uPoolDir)), 0.0), 2.4);',
        '  pool *= smoothstep(-0.02, 0.14, h) * (1.0 - smoothstep(0.22, 0.68, h));',
        '  col += uPool * pool;',
        '  gl_FragColor = vec4(col, 1.0);',
        '  #include <tonemapping_fragment>',
        '  #include <colorspace_fragment>',
        '}'
      ].join('\n')
    });
    var dome = new THREE.Mesh(new THREE.SphereGeometry(78, 32, 16), domeMat);
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    dome.matrixAutoUpdate = false;
    dome.updateMatrix();
    scene.add(dome);
    studio.dome = dome;
  }

  /* ───────────────────── planar-reflection epoxy floor ───────────────────── */

  function buildReflectionFloor(floorTex) {
    var isWebGL2 = !!(renderer.capabilities && renderer.capabilities.isWebGL2);
    var rtType = (isWebGL2 && QUALITY.rtHalfFloat) ? THREE.HalfFloatType : THREE.UnsignedByteType;
    var rt = new THREE.WebGLRenderTarget(768, 480, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: rtType,
      depthBuffer: true,
      stencilBuffer: false
    });
    /* two-pass Gaussian blur (H then V) over the mirrored frame — gives a
       smooth satin-epoxy reflection without discrete tap ghosting */
    var rtBlurA = new THREE.WebGLRenderTarget(768, 480, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: rtType,
      depthBuffer: false, stencilBuffer: false
    });
    var rtBlurB = new THREE.WebGLRenderTarget(768, 480, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: rtType,
      depthBuffer: false, stencilBuffer: false
    });
    var blurScene = new THREE.Scene();
    var blurCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var blurMat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, fog: false,
      uniforms: { tSrc: { value: null }, uStep: { value: new THREE.Vector2() } },
      vertexShader: [
        'varying vec2 vUv;',
        'void main() {',
        '  vUv = uv;',
        '  gl_Position = vec4(position.xy, 0.0, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D tSrc;',
        'uniform vec2 uStep;',
        'varying vec2 vUv;',
        'void main() {',
        '  vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270270;',
        '  c += (texture2D(tSrc, vUv + uStep * 1.3846153846).rgb + texture2D(tSrc, vUv - uStep * 1.3846153846).rgb) * 0.3162162162;',
        '  c += (texture2D(tSrc, vUv + uStep * 3.2307692308).rgb + texture2D(tSrc, vUv - uStep * 3.2307692308).rgb) * 0.0702702703;',
        '  gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);',
        '}'
      ].join('\n')
    });
    var blurQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMat);
    blurQuad.frustumCulled = false;
    blurScene.add(blurQuad);

    var virtualCamera = new THREE.PerspectiveCamera();
    var textureMatrix = new THREE.Matrix4();
    var reflectorPlane = new THREE.Plane();
    var normal = new THREE.Vector3();
    var reflectorWorldPosition = new THREE.Vector3();
    var cameraWorldPosition = new THREE.Vector3();
    var rotationMatrix = new THREE.Matrix4();
    var lookAtPosition = new THREE.Vector3(0, 0, -1);
    var clipPlane = new THREE.Vector4();
    var view = new THREE.Vector3();
    var target = new THREE.Vector3();
    var q = new THREE.Vector4();
    var clipBias = 0.0035;

    var uniforms = {
      tDiffuse: { value: rtBlurB.texture },
      tMottle: { value: floorTex },
      textureMatrix: { value: textureMatrix },
      uBase: { value: new THREE.Color('#0c0c0d') },
      uFar: { value: new THREE.Color('#0b0b0b') },
      uTint: { value: new THREE.Color('#ece3d4') },
      uReflect: { value: 0.58 },
      uAspect: { value: 1.6 },
      uFadeStart: { value: 15.0 },
      uFadeEnd: { value: 36.0 }
    };

    var mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      vertexShader: [
        'uniform mat4 textureMatrix;',
        'varying vec4 vProj;',
        'varying vec3 vWorld;',
        'varying vec2 vPlane;',
        'void main() {',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorld = wp.xyz;',
        '  vPlane = position.xy;',
        '  vProj = textureMatrix * vec4(position, 1.0);',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D tDiffuse;',
        'uniform sampler2D tMottle;',
        'uniform vec3 uBase;',
        'uniform vec3 uFar;',
        'uniform vec3 uTint;',
        'uniform float uReflect;',
        'uniform float uAspect;',
        'uniform float uFadeStart;',
        'uniform float uFadeEnd;',
        'varying vec4 vProj;',
        'varying vec3 vWorld;',
        'varying vec2 vPlane;',
        'void main() {',
        '  vec2 uv = vProj.xy / max(vProj.w, 1e-4);',
        '  vec3 refl = texture2D(tDiffuse, uv).rgb;',
        '  vec2 muv = vPlane * 0.052;',
        '  float m1 = texture2D(tMottle, muv).r;',
        '  float m2 = texture2D(tMottle, muv * 3.1 + 0.37).r;',
        '  float mott = (m1 - 0.5) * 0.9 + (m2 - 0.5) * 0.45;',
        '  vec3 base = uBase * (1.0 + mott * 0.55);',
        '  vec3 V = normalize(cameraPosition - vWorld);',
        '  float cosT = clamp(V.y, 0.0, 1.0);',
        '  float fres = 0.12 + 0.88 * pow(1.0 - cosT, 2.2);',
        '  float k = clamp(uReflect * fres, 0.0, 1.0);',
        '  vec3 col = base * (1.0 - 0.42 * k) + refl * uTint * k;',
        '  float r = length(vPlane);',
        '  float fade = smoothstep(uFadeStart, uFadeEnd, r);',
        '  col = mix(col, uFar, fade);',
        '  gl_FragColor = vec4(col, 1.0);',
        '  #include <tonemapping_fragment>',
        '  #include <colorspace_fragment>',
        '}'
      ].join('\n')
    });

    var mesh = new THREE.Mesh(new THREE.CircleGeometry(46, 128), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0;
    mesh.renderOrder = -4;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    scene.add(mesh);
    studio.floorMesh = mesh;

    /* mirror strength control: full when settled, faded while the camera is moving */
    var baseReflect = 0.58;
    var strength = 1, strengthTarget = 1;

    function setStrength(k, instant) {
      strengthTarget = k;
      if (instant) { strength = k; uniforms.uReflect.value = baseReflect * k; }
    }
    function stepStrength(dt) {
      if (Math.abs(strength - strengthTarget) > 0.002) {
        strength += (strengthTarget - strength) * Math.min(1, (dt || 0.016) * 9);
        uniforms.uReflect.value = baseReflect * strength;
      }
    }

    function resize() {
      var cw = renderer.domElement.width || 1280;
      var ch = renderer.domElement.height || 800;
      var rw = clamp(Math.round(cw * QUALITY.rtScale), 192, QUALITY.rtMax);
      var rh = Math.max(128, Math.round(rw * ch / Math.max(1, cw)));
      if (rh > QUALITY.rtMax) { rh = QUALITY.rtMax; rw = Math.max(160, Math.round(rh * cw / Math.max(1, ch))); }
      if (rt.width !== rw || rt.height !== rh) {
        rt.setSize(rw, rh);
        rtBlurA.setSize(rw, rh);
        rtBlurB.setSize(rw, rh);
      }
      uniforms.uAspect.value = rw / Math.max(1, rh);
    }

    function update(r, scn, cam) {
      mesh.visible = false;
      reflectorWorldPosition.setFromMatrixPosition(mesh.matrixWorld);
      cameraWorldPosition.setFromMatrixPosition(cam.matrixWorld);
      rotationMatrix.extractRotation(mesh.matrixWorld);
      normal.set(0, 0, 1).applyMatrix4(rotationMatrix);
      view.subVectors(reflectorWorldPosition, cameraWorldPosition);
      if (view.dot(normal) > 0) { mesh.visible = true; return; }
      view.reflect(normal).negate();
      view.add(reflectorWorldPosition);
      rotationMatrix.extractRotation(cam.matrixWorld);
      lookAtPosition.set(0, 0, -1).applyMatrix4(rotationMatrix).add(cameraWorldPosition);
      target.subVectors(reflectorWorldPosition, lookAtPosition).reflect(normal).negate().add(reflectorWorldPosition);
      virtualCamera.position.copy(view);
      virtualCamera.up.set(0, 1, 0).applyMatrix4(rotationMatrix).reflect(normal);
      virtualCamera.lookAt(target);
      virtualCamera.near = cam.near;
      virtualCamera.far = cam.far;
      virtualCamera.updateMatrixWorld();
      virtualCamera.projectionMatrix.copy(cam.projectionMatrix);

      textureMatrix.set(0.5, 0.0, 0.0, 0.5, 0.0, 0.5, 0.0, 0.5, 0.0, 0.0, 0.5, 0.5, 0.0, 0.0, 0.0, 1.0);
      textureMatrix.multiply(virtualCamera.projectionMatrix);
      textureMatrix.multiply(virtualCamera.matrixWorldInverse);
      textureMatrix.multiply(mesh.matrixWorld);

      reflectorPlane.setFromNormalAndCoplanarPoint(normal, reflectorWorldPosition);
      reflectorPlane.applyMatrix4(virtualCamera.matrixWorldInverse);
      clipPlane.set(reflectorPlane.normal.x, reflectorPlane.normal.y, reflectorPlane.normal.z, reflectorPlane.constant);
      var pm = virtualCamera.projectionMatrix;
      q.x = (Math.sign(clipPlane.x) + pm.elements[8]) / pm.elements[0];
      q.y = (Math.sign(clipPlane.y) + pm.elements[9]) / pm.elements[5];
      q.z = -1.0;
      q.w = (1.0 + pm.elements[10]) / pm.elements[14];
      clipPlane.multiplyScalar(2.0 / clipPlane.dot(q));
      pm.elements[2] = clipPlane.x;
      pm.elements[6] = clipPlane.y;
      pm.elements[10] = clipPlane.z + 1.0 - clipBias;
      pm.elements[14] = clipPlane.w;

      var prevTarget = r.getRenderTarget();
      var prevXr = r.xr.enabled;
      var prevShadow = r.shadowMap.autoUpdate;
      r.xr.enabled = false;
      r.shadowMap.autoUpdate = false;
      r.setRenderTarget(rt);
      try { r.state.buffers.depth.setMask(true); } catch (e) {}
      r.clear();
      r.render(scn, virtualCamera);

      /* soften the mirrored image: horizontal pass, then a slightly longer vertical pass */
      blurMat.uniforms.tSrc.value = rt.texture;
      blurMat.uniforms.uStep.value.set(2.2 / rt.width, 0);
      r.setRenderTarget(rtBlurA);
      r.render(blurScene, blurCam);
      blurMat.uniforms.tSrc.value = rtBlurA.texture;
      blurMat.uniforms.uStep.value.set(0, 3.0 / rt.height);
      r.setRenderTarget(rtBlurB);
      r.render(blurScene, blurCam);

      r.xr.enabled = prevXr;
      r.shadowMap.autoUpdate = prevShadow;
      r.setRenderTarget(prevTarget);
      mesh.visible = true;
    }

    floorReflect = { mesh: mesh, material: mat, uniforms: uniforms, rt: rt, resize: resize, update: update, setStrength: setStrength, stepStrength: stepStrength, isPlanar: true };
    resize();
  }

  /* ───────────────────────── studio scene ───────────────────────── */

  function buildStudio() {
    glowTexture = makeGlowTexture();
    shadowTexture = makeShadowTexture();

    pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    /* instant procedural studio env first; upgraded to the real CC0 HDRI as soon as it loads */
    envTexture = pmrem.fromScene(buildEnvScene(), 0.035).texture;
    scene.environment = envTexture;
    studio.envSource = 'procedural';
    loadHDRIEnv();

    carRoot = new THREE.Group();
    carRoot.position.y = 0.008;
    scene.add(carRoot);

    var mottleTex = makeFloorTexture();
    buildBackdrop(mottleTex);
    buildReflectionFloor(mottleTex);

    /* —— architectural gallery shell: obsidian marble monolith, concrete walls,
          recessed skylight coffer, cove wash + warm museum lighting —— */
    softboxMat = new THREE.MeshBasicMaterial({ color: 0xfff0dc, toneMapped: true, side: THREE.DoubleSide, fog: false });
    buildGallery();

    /* —— multi-layer contact shadow: wide penumbra + tight core under the chassis —— */
    var shadowMatWide = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, opacity: 0.56, depthWrite: false, fog: false });
    var shadowWide = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 8.8), shadowMatWide);
    shadowWide.rotation.x = -Math.PI / 2; shadowWide.position.y = 0.011; shadowWide.renderOrder = 1;
    shadowWide.matrixAutoUpdate = false; shadowWide.updateMatrix(); scene.add(shadowWide);
    var shadowMatTight = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, opacity: 0.86, depthWrite: false, fog: false });
    var shadowTight = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 5.7), shadowMatTight);
    shadowTight.rotation.x = -Math.PI / 2; shadowTight.position.y = 0.013; shadowTight.renderOrder = 2;
    shadowTight.matrixAutoUpdate = false; shadowTight.updateMatrix(); scene.add(shadowTight);

    /* —— lights: warm museum skylight key + hemisphere bounce + warm wall rim —— */
    var hemi = new THREE.HemisphereLight(0xd9d0c4, 0x9c8870, 0.60);
    scene.add(hemi);

    var key = new THREE.DirectionalLight(0xfff1e0, 1.42);
    key.position.set(2.9, 8.6, 3.9);
    key.castShadow = true;
    key.shadow.mapSize.set(QUALITY.shadowSize, QUALITY.shadowSize);
    key.shadow.camera.left = -4.4; key.shadow.camera.right = 4.4;
    key.shadow.camera.top = 4.4; key.shadow.camera.bottom = -4.4;
    key.shadow.camera.near = 1; key.shadow.camera.far = 30;
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 4;
    scene.add(key);

    var rim = new THREE.DirectionalLight(0xffe8cb, 0.52);
    rim.position.set(-2.4, 3.15, -7.6);
    scene.add(rim);

    /* warm bounce from the glowing skylight + one wide grazing wash across the marble */
    var skyBounce = new THREE.PointLight(0xffe8cc, 4.6, 16, 2);
    skyBounce.position.set(-2.6, 2.75, -2.4);
    scene.add(skyBounce);
    var marbleWash = new THREE.SpotLight(0xffd9a6, 9, 12, 1.02, 0.92, 1.5);
    marbleWash.position.set(-4.5, 3.15, -6.3);
    marbleWash.target.position.set(-4.7, 0.9, -8.62);
    scene.add(marbleWash); scene.add(marbleWash.target);

    /* headlight beams (attached to carRoot, re-positioned per model) */
    for (var i = 0; i < 2; i++) {
      var hs = new THREE.SpotLight(0xfff1d6, 0, 20, 0.42, 0.7, 1.5);
      hs.target.position.set(0, 0.05, 9);
      /* mobile: keep the headlight spots out of the shader entirely while they are off */
      hs.visible = !isMobile;
      carRoot.add(hs); carRoot.add(hs.target);
      headSpots.push(hs);
    }

    applyStudioTheme();
  }

  /* ───────────────────── obsidian marble museum gallery ───────────────────── */

  function makeWashTexture() {
    var c = document.createElement('canvas'); c.width = 8; c.height = 256;
    var g = c.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0.0, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.12, 'rgba(255,255,255,0.70)');
    gr.addColorStop(0.36, 'rgba(255,255,255,0.32)');
    gr.addColorStop(0.68, 'rgba(255,255,255,0.09)');
    gr.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 8, 256);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
  }

  /* plane with metric UVs (1 UV unit = s metres) so one tiling texture keeps its scale on every wall */
  function uvQuad(w, h, s, ox, oy) {
    var geo = new THREE.PlaneGeometry(w, h);
    var uv = geo.attributes.uv;
    for (var i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * w / s + (ox || 0), uv.getY(i) * h / s + (oy || 0));
    }
    uv.needsUpdate = true;
    return geo;
  }
  /* per-face metric UVs for boxes (three BoxGeometry: 6 faces x 4 verts) */
  function uvBox(geo, w, h, d, s, ox, oy) {
    var uv = geo.attributes.uv;
    var dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (var f = 0; f < 6; f++) {
      for (var k = 0; k < 4; k++) {
        var i = f * 4 + k;
        uv.setXY(i, uv.getX(i) * dims[f][0] / s + (ox || 0), uv.getY(i) * dims[f][1] / s + (oy || 0));
      }
    }
    uv.needsUpdate = true;
    return geo;
  }

  function loadGalleryTextures() {
    if (!THREE.TextureLoader) return;
    var loader = new THREE.TextureLoader();
    var aniso = QUALITY.aniso;
    try { aniso = Math.min(aniso, renderer.capabilities.getMaxAnisotropy()); } catch (e) {}
    loader.load('assets/marble-wall.jpg', function (tex) {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.MirroredRepeatWrapping;   // book-matched feature wall
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2.0, 1.12);
      tex.offset.set(0, 0.015);
      tex.anisotropy = aniso;
      if (!galMats) return;
      galMats.marble.map = tex;
      galMats.marble.bumpMap = tex;
      galMats.marble.bumpScale = 0.018;
      galMats.marble.color.setHex(0xffffff);
      galMats.marble.needsUpdate = true;
      studio.marbleSource = 'texture';
      invalidate();
    }, undefined, function () { studio.marbleSource = 'flat'; invalidate(); });
    loader.load('assets/concrete-wall.jpg', function (tex) {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = aniso;
      if (!galMats) return;
      galMats.concrete.map = tex; galMats.concrete.needsUpdate = true;
      galMats.concreteLight.map = tex; galMats.concreteLight.needsUpdate = true;
      galMats.panel.map = tex; galMats.panel.needsUpdate = true;
      studio.concreteSource = 'texture';
      invalidate();
    }, undefined, function () { studio.concreteSource = 'flat'; invalidate(); });
  }

  function buildGallery() {
    var g = new THREE.Group(); g.name = 'obsidianGallery'; scene.add(g);
    studio.gallery = g;

    var UV = 4.4;
    /* materials (textures are attached asynchronously by loadGalleryTextures) */
    var concrete = new THREE.MeshStandardMaterial({ color: 0xbeb7ab, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.3 });
    var concreteLight = new THREE.MeshStandardMaterial({ color: 0xd2cdc3, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.24 });
    var panel = new THREE.MeshStandardMaterial({ color: 0x625d57, roughness: 0.52, metalness: 0.30, envMapIntensity: 0.45 });
    var bronze = new THREE.MeshStandardMaterial({ color: 0x171512, roughness: 0.42, metalness: 0.55, envMapIntensity: 0.55 });
    /* mobile: sleek MeshStandardMaterial (no clearcoat fragment cost) — near-identical obsidian look */
    var marble = isMobile
      ? new THREE.MeshStandardMaterial({ color: 0x1d1d1c, roughness: 0.24, metalness: 0.10, envMapIntensity: 0.35 })
      : new THREE.MeshPhysicalMaterial({
          color: 0x1d1d1c, roughness: 0.26, metalness: 0.0,
          clearcoat: 0.60, clearcoatRoughness: 0.20, reflectivity: 0.55,
          envMapIntensity: 0.22, specularIntensity: 1.0
        });
    galMats = { concrete: concrete, concreteLight: concreteLight, panel: panel, bronze: bronze, marble: marble };

    coveStripMat = new THREE.MeshBasicMaterial({ color: 0xffe6c4, toneMapped: true, side: THREE.DoubleSide, fog: false });
    coveStripMat.color.setRGB(1.18, 0.96, 0.72);
    coveWashMat = new THREE.MeshBasicMaterial({
      map: makeWashTexture(), color: new THREE.Color().setRGB(0.13, 0.092, 0.050),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      toneMapped: false, fog: false, side: THREE.DoubleSide
    });

    var C = ROOM.ceil, CT = ROOM.cofferTop, CO = ROOM.coffer, MB = ROOM.marble;
    var xMin = ROOM.xMin, xMax = ROOM.xMax, zB = ROOM.zBack, zF = ROOM.zFront;

    function mesh(geo, mat) { return new THREE.Mesh(geo, mat); }

    /* —— wall assembly helpers (wall group local +Z points into the room) —— */
    function addWall(gx, gz, rotY, a, b, ox, oy) {
      var grp = new THREE.Group();
      grp.position.set(gx, 0, gz); grp.rotation.y = rotY;
      var len = b - a, mid = (a + b) / 2;
      var wm = mesh(uvQuad(len, C, UV, ox || 0, oy || 0), concrete);
      wm.position.set(mid, C / 2, 0); wm.receiveShadow = true;
      grp.add(wm);
      grp.userData = { a: a, b: b };
      g.add(grp);
      return grp;
    }
    function addPanels(grp, a, b, seed) {
      var len = b - a;
      var n = Math.max(1, Math.round(len / 2.75));
      var gap = 0.035;
      var pw = (len - gap * (n - 1)) / n;
      for (var i = 0; i < n; i++) {
        var pm = mesh(uvBox(new THREE.BoxGeometry(pw, ROOM.wainH, 0.05), pw, ROOM.wainH, 0.05, 2.6, seed + i * 0.37, 0.13), panel);
        pm.position.set(a + pw / 2 + i * (pw + gap), ROOM.wainH / 2, 0.027);
        grp.add(pm);
      }
    }
    function addPilaster(grp, lx, w, d, ox) {
      var pm = mesh(uvBox(new THREE.BoxGeometry(w, C, d), w, C, d, UV, ox || 0.2, 0.4), concrete);
      pm.position.set(lx, C / 2, d / 2);
      pm.receiveShadow = true;
      grp.add(pm);
      return pm;
    }
    function addCove(grp, a, b, yTop, h) {
      var len = b - a, mid = (a + b) / 2;
      var strip = mesh(new THREE.PlaneGeometry(len, 0.075), coveStripMat);
      strip.position.set(mid, yTop - 0.062, 0.05);
      grp.add(strip);
      var wash = mesh(new THREE.PlaneGeometry(len, h), coveWashMat);
      wash.position.set(mid, yTop - 0.03 - h / 2, 0.034);
      grp.add(wash);
    }

    /* —— LEFT wall (x = xMin, faces +X; local +X = world -Z) —— */
    var wallL = addWall(xMin, 0, Math.PI / 2, -zF, -zB, 0.11, 0.23);
    addPanels(wallL, -zF + 0.12, -zB - 0.12, 0.0);
    addCove(wallL, -zF + 0.05, -zB - 0.05, C, 1.3);
    [-7.6, -3.9, -0.2, 3.5, 7.2, 10.9].forEach(function (wz, i) { addPilaster(wallL, -wz, 0.78, 0.5, i * 0.61); });

    /* —— RIGHT wall (x = xMax, faces -X; local +X = world +Z) —— */
    var wallR = addWall(xMax, 0, -Math.PI / 2, zB, zF, 0.37, 0.51);
    addPanels(wallR, zB + 0.12, zF - 0.12, 0.4);
    addCove(wallR, zB + 0.05, zF - 0.05, C, 1.3);
    [-7.6, -3.9, -0.2, 3.5, 7.2, 10.9].forEach(function (wz, i) { addPilaster(wallR, wz, 0.78, 0.5, 0.5 + i * 0.61); });

    /* —— FRONT wall (z = zFront, faces -Z; local +X = world -X) —— */
    var wallF = addWall(0, zF, Math.PI, -xMax, -xMin, 0.71, 0.83);
    addPanels(wallF, -xMax + 0.12, -xMin - 0.12, 0.8);
    addCove(wallF, -xMax + 0.05, -xMin - 0.05, C, 1.3);
    [-10.2, -5.1, 0, 5.1, 10.2].forEach(function (wx, i) { addPilaster(wallF, -wx, 0.78, 0.5, 0.3 + i * 0.61); });
    /* monumental bronze-framed entry portal on the front wall */
    (function () {
      var pw = 4.6, ph = 2.78, pz = 0.03;
      var frame = mesh(uvBox(new THREE.BoxGeometry(pw + 0.3, ph + 0.15, 0.14), pw, ph, 0.14, 3, 0, 0), bronze);
      frame.position.set(0, (ph + 0.15) / 2, pz + 0.07); wallF.add(frame);
      var glass = mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ color: 0x1a1713, roughness: 0.18, metalness: 0.65, envMapIntensity: 0.9 }));
      glass.position.set(0, ph / 2, pz + 0.145); wallF.add(glass);
      var slitMat = new THREE.MeshBasicMaterial({ color: 0xffd9a8, toneMapped: true, fog: false });
      slitMat.color.setRGB(1.25, 1.0, 0.72);
      [-1, 1].forEach(function (sx) {
        var slit = mesh(new THREE.PlaneGeometry(0.045, ph - 0.3), slitMat);
        slit.position.set(sx * 0.22, ph / 2, pz + 0.155); wallF.add(slit);
      });
    })();

    /* —— BACK wall (z = zBack, faces +Z) —— */
    var wallB = addWall(0, zB, 0, xMin, xMax, 0.0, 0.0);
    /* concrete flanks + dark wainscot + cove, left and right of the feature monolith */
    addPanels(wallB, xMin + 0.1, MB.x0 - 1.35, 1.2);
    addPanels(wallB, MB.x1 + 1.25, xMax - 0.1, 1.6);
    addCove(wallB, xMin + 0.05, MB.x0 - 1.3, C, 1.3);
    addCove(wallB, MB.x1 + 1.2, xMax - 0.05, C, 1.3);

    /* square concrete columns flanking the marble monolith */
    [[-9.95, 0.3], [0.28, 0.9]].forEach(function (cdef) {
      var cm = mesh(uvBox(new THREE.BoxGeometry(0.95, C, 1.05), 0.95, C, 1.05, UV, cdef[1], 0.25), concrete);
      cm.position.set(cdef[0], C / 2, zB + 0.525);
      cm.receiveShadow = true;
      g.add(cm);
    });

    /* —— NERO MARQUINA MARBLE MONOLITH (the star feature) —— */
    var mw = MB.x1 - MB.x0, mcx = (MB.x0 + MB.x1) / 2;
    var monolith = mesh(new THREE.BoxGeometry(mw, MB.y1, 0.28), marble);
    monolith.position.set(mcx, MB.y1 / 2, MB.front - 0.14);
    monolith.receiveShadow = true;
    g.add(monolith);
    /* dark bronze header band capping the monolith up to the ceiling */
    var header = mesh(new THREE.BoxGeometry(mw + 0.5, C - MB.y1 + 0.01, 0.44), bronze);
    header.position.set(mcx, (C + MB.y1) / 2, MB.front - 0.44 / 2 + 0.08);
    g.add(header);
    /* warm LED line tucked under the header + wash grazing the top of the marble */
    var mStrip = mesh(new THREE.PlaneGeometry(mw - 0.1, 0.045), coveStripMat);
    mStrip.position.set(mcx, MB.y1 - 0.045, MB.front + 0.052);
    g.add(mStrip);
    var mWash = mesh(new THREE.PlaneGeometry(mw, 0.85), coveWashMat);
    mWash.position.set(mcx, MB.y1 - 0.02 - 0.425, MB.front + 0.02);
    g.add(mWash);

    /* —— CEILING with recessed skylight coffer —— */
    function ceilSlab(x0, x1, z0, z1) {
      var w = x1 - x0, d = z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      var sm = mesh(uvQuad(w, d, UV, mx / UV, mz / UV), concreteLight);
      sm.rotation.x = Math.PI / 2;
      sm.position.set(mx, C, mz);
      g.add(sm);
    }
    ceilSlab(xMin, CO.x0, zB, zF);
    ceilSlab(CO.x1, xMax, zB, zF);
    ceilSlab(CO.x0, CO.x1, zB, CO.z0);
    ceilSlab(CO.x0, CO.x1, CO.z1, zF);

    /* coffer interior: concrete sides + top, glowing skylight diffuser, bronze mullions */
    var cw = CO.x1 - CO.x0, cd = CO.z1 - CO.z0, cmx = (CO.x0 + CO.x1) / 2, cmz = (CO.z0 + CO.z1) / 2;
    var ch = CT - C;
    function cofferWall(w, x, z, rotY) {
      var m = mesh(uvQuad(w, ch, UV, 0.5, 0.2), concreteLight);
      m.position.set(x, C + ch / 2, z);
      m.rotation.y = rotY;
      g.add(m);
    }
    cofferWall(cw, cmx, CO.z0, 0);
    cofferWall(cw, cmx, CO.z1, Math.PI);
    cofferWall(cd, CO.x0, cmz, Math.PI / 2);
    cofferWall(cd, CO.x1, cmz, -Math.PI / 2);
    var cTop = mesh(uvQuad(cw, cd, UV, 1.1, 0.3), concreteLight);
    cTop.rotation.x = Math.PI / 2;
    cTop.position.set(cmx, CT + 0.01, cmz);
    g.add(cTop);
    var inset = 0.34;
    var diffuser = mesh(new THREE.PlaneGeometry(cw - inset * 2, cd - inset * 2), softboxMat);
    diffuser.rotation.x = Math.PI / 2;
    diffuser.position.set(cmx, CT - 0.03, cmz);
    g.add(diffuser);
    /* bronze skylight glazing bars */
    for (var bi = 1; bi <= 2; bi++) {
      var bx = CO.x0 + cw * bi / 3;
      var barZ = mesh(new THREE.BoxGeometry(0.07, 0.1, cd - inset * 2), bronze);
      barZ.position.set(bx, CT - 0.1, cmz); g.add(barZ);
      var bz = CO.z0 + cd * bi / 3;
      var barX = mesh(new THREE.BoxGeometry(cw - inset * 2, 0.1, 0.07), bronze);
      barX.position.set(cmx, CT - 0.1, bz); g.add(barX);
    }
    /* crisp dark shadow-gap trim around the coffer opening */
    (function () {
      var t = 0.09, y = C - 0.028;
      var tA = mesh(new THREE.BoxGeometry(cw + t * 2, 0.055, t), bronze); tA.position.set(cmx, y, CO.z0 - t / 2); g.add(tA);
      var tB = mesh(new THREE.BoxGeometry(cw + t * 2, 0.055, t), bronze); tB.position.set(cmx, y, CO.z1 + t / 2); g.add(tB);
      var tC = mesh(new THREE.BoxGeometry(t, 0.055, cd), bronze); tC.position.set(CO.x0 - t / 2, y, cmz); g.add(tC);
      var tD = mesh(new THREE.BoxGeometry(t, 0.055, cd), bronze); tD.position.set(CO.x1 + t / 2, y, cmz); g.add(tD);
    })();

    /* —— ceiling perimeter cove wash on the coffer reveal (soft warm halo) —— */
    (function () {
      var h = 0.9;
      var wN = mesh(new THREE.PlaneGeometry(cw - 0.1, h), coveWashMat);
      wN.position.set(cmx, C + h / 2 + 0.02, CO.z0 + 0.02); g.add(wN);
      var wS = mesh(new THREE.PlaneGeometry(cw - 0.1, h), coveWashMat);
      wS.position.set(cmx, C + h / 2 + 0.02, CO.z1 - 0.02); wS.rotation.y = Math.PI; g.add(wS);
      var wW = mesh(new THREE.PlaneGeometry(cd - 0.1, h), coveWashMat);
      wW.position.set(CO.x0 + 0.02, C + h / 2 + 0.02, cmz); wW.rotation.y = Math.PI / 2; g.add(wW);
      var wE = mesh(new THREE.PlaneGeometry(cd - 0.1, h), coveWashMat);
      wE.position.set(CO.x1 - 0.02, C + h / 2 + 0.02, cmz); wE.rotation.y = -Math.PI / 2; g.add(wE);
    })();

    /* every gallery mesh is static: bake its local matrix and stop per-frame matrix churn */
    g.traverse(function (o) { o.updateMatrix(); o.matrixAutoUpdate = false; });
    g.updateMatrixWorld(true);

    loadGalleryTextures();
  }

  /* Theme accent on the gallery: cove LED strips + wall-wash take a gentle tint,
     the skylight stays warm-white. Default (index 0) stays faithfully warm. */
  function applyStudioTheme() {
    var a = AMBIENTS[state.ambient] || AMBIENTS[0];
    var acc = new THREE.Color(a.rgb);
    var kTint = state.ambient === 0 ? 0.10 : 0.46;
    var glow = new THREE.Color().setRGB(1.0, 0.80, 0.58).lerp(acc, 0.26).multiplyScalar(0.022);
    var pool = new THREE.Color().setRGB(1.0, 0.80, 0.58).lerp(acc, 0.22).multiplyScalar(0.014);
    if (domeMat) {
      domeMat.uniforms.uGlow.value.copy(glow);
      domeMat.uniforms.uPool.value.copy(pool);
      if (floorReflect) {
        var far = new THREE.Color('#0b0b0b').add(glow);
        floorReflect.uniforms.uFar.value.copy(far);
      }
    }
    if (softboxMat) {
      softboxMat.color.copy(new THREE.Color(0xfff0dc).lerp(acc, 0.055));
    }
    if (coveStripMat) {
      coveStripMat.color.copy(new THREE.Color().setRGB(1.18, 0.96, 0.72)
        .lerp(new THREE.Color().setRGB(acc.r * 1.7, acc.g * 1.7, acc.b * 1.7), kTint));
    }
    if (coveWashMat) {
      coveWashMat.color.copy(new THREE.Color().setRGB(0.13, 0.092, 0.050)
        .lerp(new THREE.Color().setRGB(acc.r * 0.22, acc.g * 0.22, acc.b * 0.22), kTint));
    }
    invalidate();
  }

  function initRenderer() {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: QUALITY.antialias,
      alpha: true,
      stencil: false,
      powerPreference: 'high-performance'
    });
    if (!renderer || !renderer.getContext()) throw new Error('WebGL context unavailable');
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = QUALITY.shadowType;
    /* static shadow map: re-rendered only when the model, doors or lights change */
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    applyDPR();

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x100e0c, 0.016);

    camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.05, 140);
    camera.position.set(3.6, 2.0, 5.8);
    var _baseUpdateProj = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;
    camera.updateProjectionMatrix = function () {
      _baseUpdateProj.call(this);
      var e = this.projectionMatrix.elements;
      if (frameOffset.x !== 0) e[8] = -frameOffset.x;
      if (frameOffset.y !== 0) e[9] = -frameOffset.y;
    };

    controls = new THREE.OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.078;
    controls.enablePan = false;
    controls.minDistance = 2.2;
    controls.maxDistance = 12.0;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.035;
    controls.rotateSpeed = 0.82;
    controls.zoomSpeed = 0.86;
    controls.autoRotateSpeed = 1.25;
    controls.target.set(0, 0.6, 0);

    // any user touch / drag / wheel immediately stops an active camera flight
    controls.addEventListener('start', function () {
      cancelTween();
      if (state.spin) setSpin(false);
      state.preset = null;
      updateViewBar();
      hideHintSoon();
    });
    // every orbit/dolly change wakes the render-on-demand loop
    controls.addEventListener('change', wake);
    canvas.addEventListener('wheel', function () { cancelTween(); wake(); }, { capture: true, passive: true });

    canvas.addEventListener('webglcontextlost', function (ev) {
      ev.preventDefault();
      showToast('ارتباط با کارت گرافیک قطع شد؛ در حال بازسازی نمای سه‌بعدی…');
    });
    canvas.addEventListener('webglcontextrestored', function () {
      /* the PMREM environment lives in a render target and is lost with the
         context — rebuild it so reflections and IBL come back fully */
      try {
        if (studio.envSource === 'hdri') { loadHDRIEnv(); }
        else if (pmrem) { envTexture = pmrem.fromScene(buildEnvScene(), 0.035).texture; scene.environment = envTexture; }
      } catch (e) {}
      /* re-upload gallery textures + re-bake the static shadow map + re-render the mirror */
      try {
        if (galMats) {
          ['marble', 'concrete', 'concreteLight', 'panel'].forEach(function (k) {
            var m = galMats[k]; if (!m) return;
            if (m.map) m.map.needsUpdate = true;
            if (m.bumpMap) m.bumpMap.needsUpdate = true;
            m.needsUpdate = true;
          });
        }
      } catch (e) {}
      if (renderer) renderer.shadowMap.needsUpdate = true;
      if (current) { applyLights(); applyPaintOnMaterials(); }
      invalidate();
    });

    resizeRenderer();
  }

  /* ───────────────────────── sizing & camera fit ───────────────────────── */

  function applyDPR() {
    if (!renderer) return;
    var cap = degraded ? Math.min(1, QUALITY.dprCap) : QUALITY.dprCap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  var isWideMq = window.matchMedia('(min-width:900px),(orientation:landscape) and (min-width:700px)');
  function isWide() { return isWideMq.matches; }

  var frameOffset = { x: 0, y: 0 };   // projection-centre shift in NDC (cx, cy)

  /* Free (unobstructed) region of the stage in CSS px → NDC bounds + the pixel
     view-offset that slides the projection centre into that region. */
  function computeFrame() {
    var w = stage.clientWidth || 360, h = stage.clientHeight || 480;
    var wide = isWide();
    var sr = stage.getBoundingClientRect();
    var pad = wide ? 18 : 10;
    var left = pad, right = w - pad, top = pad, bottom = h - pad;
    if (topbar) {
      var tr = topbar.getBoundingClientRect();
      if (tr.height) top = Math.max(top, tr.bottom - sr.top + (wide ? 4 : 8));
    }
    var dr = dock.getBoundingClientRect();
    if (wide) {
      if (dr.width) right = Math.min(right, dr.left - sr.left - 22);
      if (viewBar && viewBar.offsetParent !== null) {
        var vb = viewBar.getBoundingClientRect();
        if (vb.height) bottom = Math.min(bottom, vb.top - sr.top - 10);
      } else {
        bottom = h - 26;
      }
    } else {
      if (dr.height) bottom = Math.min(bottom, dr.top - sr.top - 4);
    }
    if (right - left < w * 0.32) right = w - pad;
    if (bottom - top < h * 0.22) bottom = h - pad;
    var cx = ((left + right) / w) - 1;
    var cy = 1 - ((top + bottom) / h);
    var halfW = (right - left) / w;
    var halfH = (bottom - top) / h;
    return { w: w, h: h, cx: cx, cy: cy, halfW: halfW, halfH: halfH };
  }

  /* Off-axis lens shift: moves the projection centre to the free region's centre
     (cx, cy in NDC) without changing the FOV, so the car sits left-of-centre on
     desktop / above the card on mobile while OrbitControls still orbits its centre. */
  function applyViewOffset() {
    if (camera) camera.updateProjectionMatrix();
  }

  function resizeRenderer() {
    var w = stage.clientWidth || 360;
    var h = stage.clientHeight || 480;
    renderer.setSize(w, h, false);
    if (floorReflect) floorReflect.resize();
    if (camera) camera.aspect = w / Math.max(1, h);
    var fr = computeFrame();
    frameOffset.x = fr.cx; frameOffset.y = fr.cy;
    applyViewOffset();
    invalidate();
  }

  var _fitF = new THREE.Vector3(), _fitR = new THREE.Vector3(), _fitU = new THREE.Vector3(), _fitUp = new THREE.Vector3(0, 1, 0);

  /* Solve camera position + look target for a preset so the car (or its front region)
     fits the free region of the stage on any aspect ratio. The camera always orbits
     the car's true centre; the lateral/vertical offset is done with setViewOffset. */
  function fitPreset(name) {
    var p = PRESETS[name] || PRESETS.hero;
    var box = (current && current.worldBox) ? current.worldBox : new THREE.Box3(new THREE.Vector3(-1, 0, -2.44), new THREE.Vector3(1, 1.5, 2.44));
    var min = box.min.clone(), max = box.max.clone();
    if (p.region === 'front') {
      min.z = max.z - (max.z - min.z) * 0.5;
      max.y = min.y + (max.y - min.y) * 0.8;
    } else if (p.region === 'rear') {
      max.z = min.z + (max.z - min.z) * 0.5;
    }
    var w = stage.clientWidth || 360, h = stage.clientHeight || 480;
    var aspect = w / Math.max(1, h);
    var vHalf = (baseFov() * Math.PI / 180) / 2;
    var fr = computeFrame();
    var tanV = Math.tan(vHalf), tanH = tanV * aspect;
    var fx = p.fillX || 0.93;
    if (!isWide()) fx = Math.min(0.985, fx + 0.05);
    var marginX = clamp(fr.halfW * fx, 0.12, 0.985);
    var marginY = clamp(fr.halfH * (p.fillY || 0.84), 0.10, 0.985);
    var az = p.az * Math.PI / 180, el = p.el * Math.PI / 180;
    var dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    var T = new THREE.Vector3((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
    var corners = [];
    [min.x, max.x].forEach(function (x) {
      [min.y, max.y].forEach(function (y) {
        [min.z, max.z].forEach(function (z) { corners.push(new THREE.Vector3(x, y, z)); });
      });
    });
    var r = Math.max(max.z - min.z, max.x - min.x, 2) * 1.4;
    var P = T.clone().addScaledVector(dir, r);
    for (var it = 0; it < 6; it++) {
      P.copy(T).addScaledVector(dir, r);
      _fitF.copy(dir).multiplyScalar(-1);
      _fitR.crossVectors(_fitF, _fitUp).normalize();
      _fitU.crossVectors(_fitR, _fitF).normalize();
      var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      for (var i = 0; i < corners.length; i++) {
        var c = corners[i];
        var vx = c.x - P.x, vy = c.y - P.y, vz = c.z - P.z;
        var depth = vx * _fitF.x + vy * _fitF.y + vz * _fitF.z;
        if (depth < 0.05) depth = 0.05;
        var nx = (vx * _fitR.x + vy * _fitR.y + vz * _fitR.z) / depth / tanH;
        var ny = (vx * _fitU.x + vy * _fitU.y + vz * _fitU.z) / depth / tanV;
        if (nx < minX) minX = nx; if (nx > maxX) maxX = nx;
        if (ny < minY) minY = ny; if (ny > maxY) maxY = ny;
      }
      var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
      T.addScaledVector(_fitR, cx * tanH * r);
      T.addScaledVector(_fitU, cy * tanV * r);
      var need = Math.max((maxX - minX) / (2 * marginX), (maxY - minY) / (2 * marginY));
      if (need > 0.01) r *= need;
    }
    P.copy(T).addScaledVector(dir, r);
    return { pos: P.clone(), target: T.clone() };
  }

  function applyPreset(name, opts) {
    opts = opts || {};
    var p = PRESETS[name] ? name : 'hero';
    var fit = fitPreset(p);
    var target = fit.target, pos = fit.pos;
    state.preset = p;
    lastFrameKey = frameKey();
    updateViewBar();
    if (opts.instant) {
      cancelTween();
      camera.position.copy(pos);
      controls.target.copy(target);
      camera.fov = baseFov();
      applyViewOffset();
      camera.lookAt(target);
      controls.enabled = true;
      controls.update();
    } else {
      controls.enabled = true;
      flyTo(pos, target, baseFov(), opts.dur || 1050, opts.onDone || null, opts.arc || 0);
    }
    invalidate({ reflect: false });
  }

  function flyTo(pos, target, fov, dur, onDone, arcUp) {
    cancelTween();
    tween = {
      p0: camera.position.clone(), t0: controls.target.clone(), f0: camera.fov,
      p1: pos.clone(), t1: target.clone(), f1: fov,
      start: performance.now(), dur: dur || 900, onDone: onDone || null, arc: arcUp || 0
    };
    wake();
  }

  function cancelTween() { tween = null; }

  /* Jump an in-flight transition to its destination (used when the user grabs
     the camera mid-flight inside the cabin, so the camera never fights them). */
  function finishTween() {
    if (!tween) return;
    var tw = tween; tween = null;
    camera.position.copy(tw.p1);
    controls.target.copy(tw.t1);
    camera.fov = tw.f1;
    camera.updateProjectionMatrix();
    camera.lookAt(tw.t1);
    if (tw.onDone) tw.onDone();
    if (!state.inCockpit) { controls.enabled = true; controls.update(); }
    wake();
  }

  /* ───────────────────────── cockpit look ───────────────────────── */

  function applyCockpitLook() {
    if (!current) return;
    var c = current.config.cockpit;
    var pos = new THREE.Vector3(c.pos[0], c.pos[1], c.pos[2]);
    var base = new THREE.Vector3(c.target[0], c.target[1], c.target[2]).sub(pos);
    var sph = new THREE.Spherical().setFromVector3(base);
    sph.theta += cockpit.yaw;
    sph.phi = clamp(sph.phi - cockpit.pitch, 0.55, 2.3);
    var dir = new THREE.Vector3().setFromSpherical(sph);
    camera.position.copy(pos);
    camera.lookAt(pos.clone().add(dir));
    controls.target.copy(pos.clone().add(dir));
    invalidate({ reflect: false });
  }

  function enterCockpit(instant) {
    if (!current || state.inCockpit) return;
    state.inCockpit = true;
    setSpin(false);
    controls.enabled = false;
    stage.classList.add('cockpit');
    cockpit.yaw = 0; cockpit.pitch = 0;
    var c = current.config.cockpit;
    var pos = new THREE.Vector3(c.pos[0], c.pos[1], c.pos[2]);
    var tgt = new THREE.Vector3(c.target[0], c.target[1], c.target[2]);
    if (instant) {
      cancelTween();
      camera.position.copy(pos); controls.target.copy(tgt); camera.fov = c.fov;
      camera.updateProjectionMatrix();
      applyCockpitLook();
    } else {
      flyTo(pos, tgt, c.fov, 1500, function () { controls.target.copy(tgt); applyCockpitLook(); });
    }
    updateActionButtons();
    updateViewBar();
    updateHint();
    invalidate({ reflect: false });
  }

  function exitCockpit(instant, thenPreset) {
    if (!state.inCockpit) {
      if (thenPreset) applyPreset(thenPreset, { instant: instant });
      return;
    }
    state.inCockpit = false;
    stage.classList.remove('cockpit');
    var name = thenPreset || state.preset || 'hero';
    if (!PRESETS[name]) name = 'hero';
    var fit = fitPreset(name);
    var target = fit.target, pos = fit.pos;
    state.preset = name;
    updateViewBar();
    if (instant) {
      cancelTween();
      camera.position.copy(pos); controls.target.copy(target);
      camera.fov = baseFov(); applyViewOffset(); camera.lookAt(target);
      controls.enabled = true; controls.update();
    } else {
      controls.enabled = true;
      flyTo(pos, target, baseFov(), 1250, null, 0.28);
    }
    updateActionButtons();
    updateHint();
    invalidate({ reflect: false });
  }

  /* ───────────────────────── model loading ───────────────────────── */

  function makeLoader() {
    var loader = new THREE.GLTFLoader();
    loader.setMeshoptDecoder(THREE.MeshoptDecoder);
    try {
      var draco = new THREE.DRACOLoader();
      draco.setDecoderPath('vendor/draco/');
      loader.setDRACOLoader(draco);
    } catch (e) { /* Draco is optional; no bundled model requires it */ }
    return loader;
  }

  var gltfLoader = null;

  function loadModel(id) {
    var idx = findBy(MODELS, id);
    if (idx < 0) idx = 0;
    var cfg = MODELS[idx];
    var token = ++loadTokens;
    state.loading = true;
    showLoading(state.started ? 'بارگذاری ' + cfg.fa : 'بارگذاری مدل سه‌بعدی', 0);

    return new Promise(function (resolve, reject) {
      if (!gltfLoader) gltfLoader = makeLoader();
      gltfLoader.load(cfg.file, function (gltf) {
        resolve(gltf);
      }, function (ev) {
        if (token !== loadTokens) return;
        var p = ev && ev.total ? ev.loaded / ev.total : 0.4;
        showLoading('بارگذاری ' + cfg.fa, p);
      }, function (err) {
        reject(err || new Error('load failed ' + cfg.file));
      });
    }).then(function (gltf) {
      if (token !== loadTokens) return null;
      var rt = setupModel(cfg, gltf.scene);
      hideLoading();
      state.loading = false;
      return rt;
    });
  }

  function disposeCurrent() {
    if (!current) return;
    // remove + dispose everything we added to carRoot except the shared headlight spots
    carRoot.children.slice().forEach(function (ch) {
      if (headSpots.indexOf(ch) < 0 && ch !== headSpots[0].target && ch !== headSpots[1].target) carRoot.remove(ch);
    });
    var rt = current;
    var sharedTex = [glowTexture, shadowTexture];
    function disposeMaterial(m) {
      if (!m) return;
      ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'specularMap'].forEach(function (k) {
        var t = m[k];
        if (t && sharedTex.indexOf(t) < 0) { try { t.dispose(); } catch (e) {} }
      });
      try { m.dispose(); } catch (e) {}
    }
    // wrapper subtree (all meshes/materials belonging to model data)
    if (rt.wrapper) {
      rt.wrapper.traverse(function (o) {
        if (o.isMesh) {
          if (o.geometry) { try { o.geometry.dispose(); } catch (e) {} }
          var mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach(disposeMaterial);
        }
      });
      if (rt.wrapper.parent) rt.wrapper.parent.remove(rt.wrapper);
    }
    // door pivots (mesh data already disposed through wrapper traversal? doors were re-parented out of wrapper)
    if (rt.doors) {
      [rt.doors.left, rt.doors.right].forEach(function (piv) {
        if (!piv) return;
        piv.traverse(function (o) {
          if (o.isMesh) {
            if (o.geometry) { try { o.geometry.dispose(); } catch (e) {} }
            var mats = Array.isArray(o.material) ? o.material : [o.material];
            mats.forEach(disposeMaterial);
          }
        });
        if (piv.parent) piv.parent.remove(piv);
      });
    }
    (rt.glows || []).forEach(function (s) { try { s.material.dispose(); } catch (e) {} });
    (rt.lightMats || []).forEach(function (lm) { disposeMaterial(lm.mat); });
    (rt.paintMats || []).forEach(function (m) { disposeMaterial(m); });
    current = null;
  }

  function collectMaterials(root) {
    var set = [];
    root.traverse(function (o) {
      if (!o.isMesh) return;
      var mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(function (m) { if (m && set.indexOf(m) < 0) set.push(m); });
    });
    return set;
  }

  function setupModel(cfg, sceneRoot) {
    disposeCurrent();

    sceneRoot.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(sceneRoot);
    var size = box.getSize(new THREE.Vector3());
    var center = box.getCenter(new THREE.Vector3());
    var len = Math.max(size.x, size.z) || 1;
    var scale = 4.88 / len;

    var wrapper = new THREE.Group();
    sceneRoot.position.set(-center.x, -box.min.y, -center.z);
    wrapper.scale.setScalar(scale);
    wrapper.add(sceneRoot);
    carRoot.add(wrapper);
    carRoot.updateMatrixWorld(true);

    // gather meshes & world (normalized) centers
    var meshes = [];
    sceneRoot.traverse(function (o) {
      if (!o.isMesh) return;
      var m = Array.isArray(o.material) ? o.material[0] : o.material;
      var isGlass = m && (m.transparent || /glass|windows/i.test(m.name || ''));
      o.castShadow = !isGlass;
      o.receiveShadow = !isGlass;
      if (o.isSkinnedMesh) o.frustumCulled = false;
      var b = new THREE.Box3().setFromObject(o);
      var c = b.getCenter(new THREE.Vector3());
      meshes.push({ mesh: o, mat: m, center: c, box: b });
    });

    /* —— materials: env intensity, glass tweaks， paint upgrade —— */
    var mats = collectMaterials(sceneRoot);
    mats.forEach(function (m) {
      if (m.envMapIntensity !== undefined) m.envMapIntensity = (m.metalness !== undefined && m.metalness > 0.72) ? 1.28 : 1.0;
    });

    (cfg.glass || []).forEach(function (rule) {
      mats.forEach(function (m) {
        if (!m || !rule.re.test(m.name || '')) return;
        var props = rule.props;
        if (props.opacity !== undefined) { m.transparent = true; m.opacity = props.opacity; }
        if (props.color !== undefined) m.color.set(props.color);
        if (props.roughness !== undefined) m.roughness = props.roughness;
        if (props.metalness !== undefined) m.metalness = props.metalness;
        if (props.clearcoat !== undefined && 'clearcoat' in m) m.clearcoat = props.clearcoat;
        if (props.clearcoatRoughness !== undefined && 'clearcoatRoughness' in m) m.clearcoatRoughness = props.clearcoatRoughness;
        if (props.envMapIntensity !== undefined) m.envMapIntensity = props.envMapIntensity;
        if (props.depthWrite !== undefined) m.depthWrite = props.depthWrite;
        if (props.transmission !== undefined && 'transmission' in m) { m.transmission = props.transmission; m.thickness = 0; }
        m.needsUpdate = true;
      });
    });

    // paint upgrade to physical clearcoat
    var paintMats = [];
    var paintCache = {};
    meshes.forEach(function (rec) {
      var m = rec.mat;
      if (!m || !cfg.paint.test(m.name || '')) return;
      if (!paintCache[m.uuid]) {
        var pm = new THREE.MeshPhysicalMaterial({
          name: (m.name || 'paint') + ' (clearcoat)',
          color: new THREE.Color(0xffffff),
          metalness: 0.8, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04,
          envMapIntensity: 1.22, reflectivity: 0.9,
          map: m.map || null,
          normalMap: m.normalMap || null,
          normalScale: m.normalScale ? m.normalScale.clone() : new THREE.Vector2(1, 1),
          aoMap: m.aoMap || null,
          emissive: new THREE.Color(0x000000),
          side: m.side,
          transparent: false
        });
        paintCache[m.uuid] = pm;
        paintMats.push(pm);
      }
      rec.mesh.material = paintCache[m.uuid];
    });

    /* —— lights: find front / rear / turn meshes and clone their materials —— */
    var lightMats = [];
    var frontColor = new THREE.Color(0xfff2dc);
    var rearColor = new THREE.Color(0xff1f1f);
    var turnColor = new THREE.Color(0xff8a1f);
    var lightsCfg = cfg.lights || {};
    var firstOthers = [];

    function cloneLightMat(rec, group) {
      var base = rec.mat;
      if (!base) return;
      var mat = base.clone();
      if (group === 'front') { mat.emissive.copy(frontColor); }
      else if (group === 'rear') { mat.emissive.copy(rearColor); }
      else { mat.emissive.copy(turnColor); }
      mat.emissiveIntensity = 0;
      mat.toneMapped = true;
      rec.mesh.material = mat;
      lightMats.push({ mat: mat, group: group });
      firstOthers.push(mat);
    }

    meshes.forEach(function (rec) {
      var nm = rec.mesh.name || '';
      var mn = (rec.mat && rec.mat.name) || '';
      var group = null;
      if (lightsCfg.auto) {
        if (!lightsCfg.auto.test(mn) && !lightsCfg.auto.test(nm)) return;
        if (rec.center.z > 1.1) group = 'front';
        else if (rec.center.z < -1.1) group = 'rear';
        else group = 'turn';
      } else {
        if ((lightsCfg.front || []).some(function (re) { return re.test(mn) || re.test(nm); })) group = 'front';
        else if ((lightsCfg.rear || []).some(function (re) { return re.test(mn) || re.test(nm); })) group = 'rear';
        else if ((lightsCfg.turn || []).some(function (re) { return re.test(mn) || re.test(nm); })) group = 'turn';
      }
      if (group) cloneLightMat(rec, group);
    });

    /* —— glow sprites at headlamp positions + spotlight placement —— */
    var glows = [];
    var lamps = lightsCfg.lamps || [];
    lamps.forEach(function (p, i) {
      var sm = new THREE.SpriteMaterial({ map: glowTexture, color: 0xfff4e0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      var sp = new THREE.Sprite(sm);
      sp.position.set(p[0], p[1], p[2]);
      sp.scale.set(0.95, 0.95, 1);
      carRoot.add(sp);
      glows.push(sp);
      if (headSpots[i]) {
        headSpots[i].position.set(p[0], p[1] + 0.02, p[2] + 0.06);
        headSpots[i].target.position.set(p[0] * 1.7, 0.04, p[2] + 7.5);
        headSpots[i].intensity = 0;
      }
    });

    /* —— doors (G63) —— */
    var doorState = null;
    if (cfg.hasDoors && cfg.doors) {
      var groupL = [], groupR = [];
      var hingeRefL = null, hingeRefR = null;
      meshes.forEach(function (rec) {
        var nm = rec.mesh.name || '';
        if (cfg.doors.leftRe.test(nm)) { groupL.push(rec.mesh); if (cfg.doors.hingeLeftRe.test(nm)) hingeRefL = rec.mesh; }
        else if (cfg.doors.rightRe.test(nm)) { groupR.push(rec.mesh); if (cfg.doors.hingeRightRe.test(nm)) hingeRefR = rec.mesh; }
      });
      if (groupL.length) {
        var bL = hingeRefL ? new THREE.Box3().setFromObject(hingeRefL) : new THREE.Box3().setFromObject(groupL[0]);
        groupL.forEach(function (m) { if (!hingeRefL) bL.union(new THREE.Box3().setFromObject(m)); });
        var pivL = new THREE.Group();
        pivL.position.set((bL.min.x + bL.max.x) / 2, 0.85, bL.max.z - 0.015);
        carRoot.add(pivL); carRoot.updateMatrixWorld(true);
        groupL.forEach(function (m) { pivL.attach(m); });

        var bR = hingeRefR ? new THREE.Box3().setFromObject(hingeRefR) : new THREE.Box3().setFromObject(groupR[0]);
        if (groupR.length && !hingeRefR) groupR.forEach(function (m) { bR.union(new THREE.Box3().setFromObject(m)); });
        var pivR = new THREE.Group();
        pivR.position.set((bR.min.x + bR.max.x) / 2, 0.85, bR.max.z - 0.015);
        carRoot.add(pivR); carRoot.updateMatrixWorld(true);
        groupR.forEach(function (m) { pivR.attach(m); });

        doorState = { left: pivL, right: pivR, open: 0, target: 0, maxAngle: cfg.doors.maxAngle || 1.0, countL: groupL.length, countR: groupR.length };
      }
    }

    var rt = {
      config: cfg,
      wrapper: wrapper,
      root: sceneRoot,
      paintMats: paintMats,
      lightMats: lightMats,
      glows: glows,
      doors: doorState,
      chapters: buildChapters(cfg),
      worldBox: new THREE.Box3().setFromObject(wrapper),
      bounds: { size: size.clone(), scale: scale }
    };
    current = rt;

    // apply current global choices
    applyPaintOnMaterials();
    applyLights();
    if (doorState) { doorState.open = 0; doorState.target = 0; doorState.left.rotation.y = 0; doorState.right.rotation.y = 0; }

    // make sure matrices updated after door re-parenting, then freeze the static car body
    carRoot.updateMatrixWorld(true);
    wrapper.traverse(function (o) { o.updateMatrix(); o.matrixAutoUpdate = false; });
    wrapper.updateMatrixWorld(true);

    // a new model means a new shadow map + a fresh floor reflection
    renderer.shadowMap.needsUpdate = true;
    invalidate();
    return rt;
  }

  /* ───────────────────────── paint / lights / theme ───────────────────────── */

  function applyPaintOnMaterials() {
    if (!current) return;
    var p = PAINTS[state.paint];
    var col = new THREE.Color(p.hex);
    current.paintMats.forEach(function (m) {
      m.color.copy(col);
      m.metalness = p.metal;
      m.roughness = p.rough;
      m.clearcoat = p.clear;
      m.clearcoatRoughness = p.clearR || 0.04;
      m.envMapIntensity = (p.env || 1.25) * (state.lightsOn ? 1.05 : 1.0);
      m.needsUpdate = true;
    });
    invalidate();
  }

  function applyLights() {
    if (current) {
      current.lightMats.forEach(function (lm) {
        lm.mat.emissiveIntensity = state.lightsOn ? (lm.group === 'front' ? 2.4 : lm.group === 'rear' ? 1.4 : 1.1) : 0;
      });
      current.glows.forEach(function (g) { g.material.opacity = state.lightsOn ? 0.9 : 0; });
    }
    headSpots.forEach(function (s) {
      s.intensity = state.lightsOn ? 55 : 0;
      if (isMobile) s.visible = !!state.lightsOn;   // keep the shader light-count low while headlights are off
    });
    if (renderer) renderer.shadowMap.needsUpdate = true;
    invalidate();
    updateActionButtons();
  }

  function setLights(on) {
    state.lightsOn = !!on;
    store('showroom3d.lights', state.lightsOn ? '1' : '0');
    applyLights();
    applyPaintOnMaterials();
    flashHint(state.lightsOn ? 'چراغ‌های جلو روشن شد' : 'چراغ‌ها خاموش شد');
  }

  function setTheme(i) {
    var a = AMBIENTS[clamp(i, 0, AMBIENTS.length - 1)];
    html.style.setProperty('--accent', a.css);
    html.style.setProperty('--accent-soft', hexToRgba(a.css, 0.24));
    themeSpots.forEach(function (sp) { sp.color.setHex(a.rgb); });
    var stripK = state.ambient === 0 ? 0.10 : 0.42;
    themeStrips.forEach(function (st) { if (st.material) st.material.color.setHex(0xffe9cd).lerp(new THREE.Color(a.rgb), stripK); });
    if (floorPool) floorPool.material.color.setHex(a.rgb);
    if (floorRing) floorRing.material.color.setHex(a.rgb);
    if (typeof applyStudioTheme === 'function') applyStudioTheme();
    if (themeDot3d) themeDot3d.style.background = a.dot;
    if (btnTheme3d) btnTheme3d.setAttribute('aria-label', 'تم نور: ' + a.name);
  }

  function applyAmbient(i, save) {
    state.ambient = ((i % AMBIENTS.length) + AMBIENTS.length) % AMBIENTS.length;
    setTheme(state.ambient);
    if (save) { store('showroom3d.ambient', AMBIENTS[state.ambient].id); flashHint('تم نور: ' + AMBIENTS[state.ambient].name); }
  }

  function applyPaint(i, save) {
    state.paint = clamp(i, 0, PAINTS.length - 1);
    applyPaintOnMaterials();
    var p = PAINTS[state.paint];
    if (paintName3d) paintName3d.textContent = p.full;
    $$('#paintRow3d .swatch').forEach(function (b, idx) {
      var on = idx === state.paint;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (save) { store('showroom3d.paint2', p.id); flashHint('رنگ بدنه: ' + p.full); }
  }

  /* ───────────────────────── doors ───────────────────────── */

  function setDoorsOpen(on) {
    if (!current || !current.doors) return false;
    current.doors.target = on ? 1 : 0;
    updateActionButtons();
    invalidate();
    return true;
  }

  function toggleDoors() {
    if (!current) return;
    if (!current.doors) {
      showToast(current.config.doorsNote);
      return;
    }
    var willOpen = current.doors.target < 0.5;
    setDoorsOpen(willOpen);
    if (willOpen && state.inCockpit) exitCockpit(false, 'doors');
  }

  /* ───────────────────────── spin / auto-rotate ───────────────────────── */

  function setSpin(on) {
    state.spin = !!on && !state.inCockpit;
    controls.autoRotate = state.spin;
    updateActionButtons();
    if (state.spin) { state.preset = null; updateViewBar(); wake(); }
  }
  function toggleSpin() {
    if (state.inCockpit) { exitCockpit(false, 'hero'); }
    setSpin(!state.spin);
    flashHint(state.spin ? 'گردش خودکار ۳۶۰° روشن شد' : 'گردش خودکار متوقف شد');
  }

  /* ───────────────────────── hint / toast / loading ───────────────────────── */

  function orbitHint() {
    return isWide() ? 'برای گردش بکشید • برای زوم اسکرول کنید' : 'برای گردش، بکشید • برای زوم، دو انگشت';
  }
  function updateHint() {
    if (!hintEl) return;
    hintEl.textContent = state.inCockpit ? 'برای نگاه به اطراف کابین، بکشید' : orbitHint();
    hintEl.classList.remove('hide');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { hintEl.classList.add('hide'); }, 7000);
  }
  function hideHintSoon() {
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { hintEl.classList.add('hide'); }, 2200);
  }
  function flashHint(msg) {
    if (!hintEl || !msg) return;
    hintEl.textContent = msg;
    hintEl.classList.remove('hide');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { hintEl.classList.add('hide'); hintEl.textContent = state.inCockpit ? 'برای نگاه به اطراف کابین، بکشید' : orbitHint(); }, 2400);
  }
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 3200);
  }
  function showLoading(text, p) {
    if (!loadingEl) return;
    loadingText.textContent = text;
    var pct = clamp(p || 0, 0, 1);
    loadingPct.textContent = pct > 0 ? faDigits(Math.round(pct * 100)) + '٪' : '…';
    loadingEl.classList.add('show');
  }
  function hideLoading() { if (loadingEl) loadingEl.classList.remove('show'); }

  /* ───────────────────────── UI: model rail, swatches, chapters ───────────────────────── */

  function buildModelRail() {
    modelRail.innerHTML = '';
    MODELS.forEach(function (m) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'model-chip';
      b.dataset.id = m.id;
      b.setAttribute('aria-label', m.fa + ' — ' + m.sub);
      b.innerHTML = '<b>' + m.short + '</b>';
      b.addEventListener('click', function () { selectModel(m.id); });
      modelRail.appendChild(b);
    });
    syncModelRail();
  }
  function syncModelRail() {
    $$('#modelRail .model-chip').forEach(function (b) {
      var on = b.dataset.id === state.modelId;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      if (on && modelRail.scrollWidth > modelRail.clientWidth + 4) {
        try { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
      }
    });
  }

  function buildSwatches() {
    paintRow3d.innerHTML = '';
    PAINTS.forEach(function (p, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch'; b.dataset.id = p.id;
      b.setAttribute('aria-label', p.full); b.title = p.full;
      b.innerHTML = '<span class="dot" style="background:' + p.dot + '"></span>';
      b.addEventListener('click', function () { applyPaint(i, true); });
      paintRow3d.appendChild(b);
    });
  }

  function renderModelCard() {
    if (!current) return;
    var m = current.config;
    if (modelName3d) modelName3d.textContent = m.fa;
    if (modelTag3d) modelTag3d.textContent = m.tag + ' • ' + m.year;
    var s = m.specs;
    var map = { spEngine3d: s.engine, spHp3d: s.hp, spNm3d: s.nm, spAcc3d: s.acc, spVmax3d: s.vmax };
    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.textContent = map[id];
    });
  }

  function buildPills() {
    if (!current) return;
    pills3d.innerHTML = '';
    current.chapters.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.dataset.chapter = String(i);
      b.innerHTML = '<i>' + c.num + '</i><span>' + c.pill + '</span>';
      b.addEventListener('click', function () { goChapter(i); });
      pills3d.appendChild(b);
    });
  }

  function renderChapter() {
    if (!current) return;
    var c = current.chapters[state.chapter];
    var m = current.config;
    chNum3d.textContent = c.num;
    chTitle3d.textContent = c.title;
    chText3d.innerHTML = c.text;
    chChips3d.innerHTML = c.chips.map(function (s) { return '<span>' + s + '</span>'; }).join('');
    extraDoors3d.hidden = c.extra !== 'doors';
    doorsNote3d.textContent = m.doorsNote;
    btnPrev3d.disabled = state.chapter === 0;
    btnNext3d.hidden = state.chapter === current.chapters.length - 1;
    $$('#pills3d .chip').forEach(function (b, i) { b.classList.toggle('on', i === state.chapter); });
    if (pills3d.scrollWidth > pills3d.clientWidth + 4) {
      var onChip = pills3d.querySelector('.chip.on');
      if (onChip) { try { onChip.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} }
    }
  }

  function updateViewBar() {
    $$('#viewBar3d button').forEach(function (b) {
      if (b.dataset.preset === 'cockpit') b.classList.toggle('on', !!state.inCockpit);
      else b.classList.toggle('on', !state.inCockpit && b.dataset.preset === state.preset);
    });
  }

  function updateActionButtons() {
    var hasDoors = !!(current && current.doors);
    var doorsOn = hasDoors && current.doors.target > 0.5;
    if (btnDoors3d) {
      btnDoors3d.classList.toggle('on', doorsOn);
      btnDoors3d.classList.toggle('inactive', !hasDoors);
      btnDoors3d.setAttribute('aria-pressed', String(doorsOn));
      btnDoors3d.setAttribute('aria-disabled', String(!hasDoors));
      setBtnLabel(btnDoors3d, doorsOn ? 'بستن درب‌ها' : 'باز کردن درب‌ها', doorsOn ? 'بستن' : 'درب‌ها');
      btnDoors3d.title = hasDoors ? (doorsOn ? 'بستن درب‌ها' : 'باز کردن درب‌ها') : (current ? current.config.doorsNote : 'باز کردن درب‌ها');
    }
    var cabinOn = state.inCockpit;
    if (btnCabin3d) {
      btnCabin3d.classList.toggle('on', cabinOn);
      btnCabin3d.setAttribute('aria-pressed', String(cabinOn));
      setBtnLabel(btnCabin3d, cabinOn ? 'خروج از کابین' : 'ورود به کابین', cabinOn ? 'خروج' : 'کابین');
      btnCabin3d.title = cabinOn ? 'خروج از کابین' : 'ورود به کابین';
    }
    if (btnLights3d) {
      btnLights3d.classList.toggle('on', state.lightsOn);
      btnLights3d.setAttribute('aria-pressed', String(state.lightsOn));
      setBtnLabel(btnLights3d, 'چراغ‌ها', 'چراغ');
      btnLights3d.title = state.lightsOn ? 'خاموش کردن چراغ‌ها' : 'روشن کردن چراغ‌ها';
    }
    if (btnSpinBar3d) {
      btnSpinBar3d.classList.toggle('on', state.spin);
      btnSpinBar3d.setAttribute('aria-pressed', String(state.spin));
      var sp = btnSpinBar3d.querySelector('span');
      if (sp) sp.textContent = state.spin ? 'توقف' : '۳۶۰°';
    }
  }

  /* ───────────────────────── tour / chapter flow ───────────────────────── */

  function setTourOpen(open) {
    state.tourOpen = !!open;
    if (tour3d) tour3d.hidden = !state.tourOpen;
    if (btnCollapse3d) btnCollapse3d.setAttribute('aria-expanded', String(state.tourOpen));
    if (state.tourOpen && dock && tour3d) setTimeout(function () { var top = Math.max(0, tour3d.offsetTop - 10); try { dock.scrollTo({ top: top, behavior: 'smooth' }); } catch (e) { dock.scrollTop = top; } }, 90);
    setTimeout(refitAfterLayout, 60);
  }

  function applyChapterView(opts) {
    opts = opts || {};
    if (!current) return;
    var c = current.chapters[state.chapter];
    if (c.view === 'cockpit') {
      if (!state.inCockpit) enterCockpit(!!opts.instant);
      return;
    }
    if (state.inCockpit) exitCockpit(!!opts.instant, c.view);
    else applyPreset(c.view, { instant: !!opts.instant, dur: 1100 });

    if (current.doors) {
      var shouldOpen = state.chapter === 1;
      if (opts.instant && !opts.autoDoors) shouldOpen = false;
      setDoorsOpen(shouldOpen);
    }
  }

  function goChapter(i, opts) {
    if (!current) return;
    i = clamp(i, 0, current.chapters.length - 1);
    state.chapter = i;
    if (!state.tourOpen) setTourOpen(true);
    renderChapter();
    if (state.spin) setSpin(false);
    applyChapterView(opts);
    updateActionButtons();
  }

  /* cinematic sweep into the hero 3/4 view after switching model */
  function sweepToHero() {
    var fit = fitPreset('hero');
    var tgt = fit.target, endPos = fit.pos;
    var base = endPos.clone().sub(tgt);
    var sph = new THREE.Spherical().setFromVector3(base);
    sph.theta -= 17 * Math.PI / 180;
    sph.radius *= 1.08;
    camera.position.setFromSpherical(sph).add(tgt);
    controls.target.copy(tgt);
    camera.fov = baseFov();
    applyViewOffset();
    camera.lookAt(tgt);
    controls.enabled = true;
    state.preset = 'hero';
    updateViewBar();
    flyTo(endPos, tgt, baseFov(), 1300, null, 0.1);
  }

  function selectModel(id) {
    if (state.loading) return;
    if (id === state.modelId && current) return;
    var idx = findBy(MODELS, id);
    if (idx < 0) return;
    state.modelId = MODELS[idx].id;
    store('showroom3d.model', state.modelId);
    syncModelRail();
    var wasCockpit = state.inCockpit;
    if (state.inCockpit) { state.inCockpit = false; stage.classList.remove('cockpit'); controls.enabled = true; }
    if (state.spin) setSpin(false);
    loadModel(state.modelId).then(function (rt) {
      if (!rt) return;
      state.chapter = 0;
      buildPills();
      renderModelCard();
      renderChapter();
      updateActionButtons();
      if (!state.started) { applyPreset('hero', { instant: true }); finishIntro(); }
      else if (wasCockpit) { applyPreset('hero', { instant: true }); flashHint(rt.config.fa + ' بارگذاری شد'); }
      else { sweepToHero(); flashHint(rt.config.fa + ' بارگذاری شد'); }
    }).catch(function (err) {
      state.loading = false;
      hideLoading();
      console.warn('[showroom3d] model load failed', err);
      showToast('بارگذاری مدل ناموفق بود؛ دوباره تلاش کنید.');
      if (!current) window.__fallbackTo2D && window.__fallbackTo2D('model-load-failed');
    });
  }

  /* ───────────────────────── cockpit drag-look ───────────────────────── */

  function cockpitPointerDown(ev) {
    if (state.inCockpit && tween) finishTween();
    if (!state.inCockpit) return;
    cockpit.drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, yaw: cockpit.yaw, pitch: cockpit.pitch, t: performance.now() };
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
    stage.classList.add('grabbing');
    hideHintSoon();
  }
  function cockpitPointerMove(ev) {
    if (!state.inCockpit || !cockpit.drag || ev.pointerId !== cockpit.drag.id) return;
    var dx = ev.clientX - cockpit.drag.x;
    var dy = ev.clientY - cockpit.drag.y;
    var k = 0.0042 * (BASE_FOV / (current ? current.config.cockpit.fov : 60)) * 1.35;
    // dragging right should look right (turn head): yaw decreases in spherical theta terms
    cockpit.yaw = clamp(cockpit.drag.yaw - dx * k, -1.35, 1.35);
    cockpit.pitch = clamp(cockpit.drag.pitch - dy * k * 0.8, -0.42, 0.34);
    applyCockpitLook();
  }
  function cockpitPointerUp(ev) {
    if (cockpit.drag && ev.pointerId === cockpit.drag.id) {
      cockpit.drag = null;
      stage.classList.remove('grabbing');
    }
  }

  /* ───────────────────────── events ───────────────────────── */

  function bindEvents() {
    viewBar.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-preset]');
      if (!b) return;
      var p = b.dataset.preset;
      if (state.spin) setSpin(false);
      if (p === 'cockpit') {
        if (state.inCockpit) exitCockpit(false, state.preset || 'hero');
        else enterCockpit(false);
        return;
      }
      state.preset = p;
      if (state.inCockpit) exitCockpit(false, p);
      else applyPreset(p, { dur: 1000 });
    });

    exitCockpitBtn.addEventListener('click', function () { exitCockpit(false, state.preset || 'hero'); });
    btnCabin3d.addEventListener('click', function () {
      if (state.inCockpit) { exitCockpit(false, state.preset || 'hero'); }
      else {
        enterCockpit(false);
        if (state.tourOpen) { state.chapter = 2; renderChapter(); updateActionButtons(); }
      }
    });
    btnDoors3d.addEventListener('click', toggleDoors);
    btnLights3d.addEventListener('click', function () { setLights(!state.lightsOn); });
    btnTheme3d.addEventListener('click', function () { applyAmbient(state.ambient + 1, true); });
    if (btnSpinBar3d) btnSpinBar3d.addEventListener('click', toggleSpin);
    btnPrev3d.addEventListener('click', function () { goChapter(state.chapter - 1); });
    btnNext3d.addEventListener('click', function () { goChapter(state.chapter + 1); });
    btnCollapse3d.addEventListener('click', function () { setTourOpen(!state.tourOpen); });
    if (btnSpecs3d) btnSpecs3d.addEventListener('click', function () {
      state.specsOpen = !state.specsOpen;
      dock.classList.toggle('specs-open', state.specsOpen);
      btnSpecs3d.setAttribute('aria-expanded', String(state.specsOpen));
      setTimeout(refitAfterLayout, 60);
    });

    canvas.addEventListener('pointerdown', cockpitPointerDown);
    canvas.addEventListener('pointermove', cockpitPointerMove);
    canvas.addEventListener('pointerup', cockpitPointerUp);
    canvas.addEventListener('pointercancel', cockpitPointerUp);
    canvas.addEventListener('dblclick', function () {
      if (state.inCockpit) return;
      applyPreset(state.preset || 'hero', { dur: 800 });
    });

    document.addEventListener('keydown', function (e) {
      if (!state.started) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        if (state.inCockpit) return;
        var order = ['hero', 'side', 'rear', 'front'];
        var cur = order.indexOf(state.preset || 'hero');
        if (cur < 0) cur = 0;
        var dir = e.key === 'ArrowRight' ? 1 : -1;
        var next = order[(cur + dir + order.length) % order.length];
        if (state.spin) setSpin(false);
        state.preset = next;
        applyPreset(next, { dur: 850 });
      } else if (e.key === 'Escape' && state.inCockpit) {
        exitCockpit(false, state.preset || 'hero');
      } else if (e.key === ' ' && e.target === canvas) {
        e.preventDefault(); toggleSpin();
      }
    });

    // stage & dock resize (tour open, rotation, window resize) → re-frame the car
    var ro = new ResizeObserver(function () { refitAfterLayout(); });
    ro.observe(stage);
    ro.observe(dock);
    if (isWideMq.addEventListener) isWideMq.addEventListener('change', function () { setTimeout(refitAfterLayout, 80); });
    else if (isWideMq.addListener) isWideMq.addListener(function () { setTimeout(refitAfterLayout, 80); });
    window.addEventListener('orientationchange', function () { setTimeout(refitAfterLayout, 250); });
  }

  var refitTimer = null, lastFrameKey = '';
  function frameKey() {
    var fr = computeFrame();
    return [fr.w, fr.h, fr.cx.toFixed(3), fr.cy.toFixed(3), fr.halfW.toFixed(3), fr.halfH.toFixed(3)].join('|');
  }
  function refitAfterLayout() {
    clearTimeout(refitTimer);
    refitTimer = setTimeout(function () {
      resizeRenderer();
      if (!current) return;
      if (state.inCockpit) { if (!tween) applyCockpitLook(); return; }
      if (tween) return;
      var key = frameKey();
      if (key !== lastFrameKey) {
        lastFrameKey = key;
        if (state.preset) applyPreset(state.preset, { instant: true });
      }
    }, 90);
  }

  /* ───────────────────────── intro / loader ───────────────────────── */

  var loaderDone = false;
  function setIntroProgress(p, label) {
    var bar = $('#lbarFill3d'), st = $('#lstatus3d');
    if (bar) bar.style.width = Math.round(clamp(p, 0, 1) * 100) + '%';
    if (label && st) st.textContent = label;
  }
  function finishIntro() {
    if (loaderDone) return;
    loaderDone = true;
    state.started = true;
    var l = $('#loader3d');
    if (l) {
      l.classList.add('hide');
      l.style.pointerEvents = 'none';
      l.style.visibility = 'hidden';
      setTimeout(function () { l.classList.add('gone'); l.style.display = 'none'; }, 360);
    }
    body.classList.add('ready');
    updateHint();
  }

  /* keep the orbit camera inside the enclosed gallery: adapt the polar limit so it
     never rises through the ceiling, and clamp its position off the walls. */
  function keepCameraInGallery() {
    if (!controls || !controls.target) return;
    var dist = camera.position.distanceTo(controls.target);
    var maxY = ROOM.ceil - 0.42;
    var cosMin = clamp((maxY - controls.target.y) / Math.max(dist, 0.01), 0.10, 1.0);
    controls.minPolarAngle = Math.max(0.42, Math.acos(cosMin));
    var p = camera.position;
    p.x = clamp(p.x, ROOM.xMin + 0.75, ROOM.xMax - 0.75);
    p.z = clamp(p.z, ROOM.zBack + 0.75, ROOM.zFront - 0.70);
    if (p.y < 0.22) p.y = 0.22;
    if (p.y > maxY) p.y = maxY;
  }

  /* ───────────────────────── main loop (render-on-demand) ───────────────────────── */

  var rafId = 0, inTick = false, needRender = true, reflectDirty = true;
  var lastCamSig = '', lastCamAt = 0, settleTimer = null, drawnFrames = 0;
  var perf = { acc: 0, n: 0, prev: 0 };

  function camSig() {
    if (!camera) return '';
    var e = camera.matrixWorld.elements;
    return e[0].toFixed(4) + ',' + e[1].toFixed(4) + ',' + e[2].toFixed(4) + ',' +
      e[4].toFixed(4) + ',' + e[5].toFixed(4) + ',' + e[6].toFixed(4) + ',' +
      e[12].toFixed(4) + ',' + e[13].toFixed(4) + ',' + e[14].toFixed(4) + ',' + camera.fov.toFixed(3);
  }

  /* wake the loop: runs only while something is moving/changing, then sleeps (0 rAF, 0 GPU, 0 battery) */
  function wake() {
    needRender = true;
    if (!rafId && !inTick && renderer && camera) {
      clockLast = performance.now();
      perf.prev = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  function invalidate(opts) {
    needRender = true;
    if (!opts || opts.reflect !== false) reflectDirty = true;
    wake();
  }

  /* adaptive quality guard: if sustained interaction drops below ~22 FPS, switch the
     planar mirror to lazy mode (refreshed only on settle), shrink its RT and lower DPR
     so weak laptops/phones stay fluid. */
  function degradeQuality() {
    if (degraded) return;
    degraded = true;
    QUALITY.reflection = 'lazy';
    QUALITY.dprCap = Math.min(QUALITY.dprCap, 1);
    QUALITY.rtScale = Math.min(QUALITY.rtScale, 0.30);
    QUALITY.rtMax = Math.min(QUALITY.rtMax, 384);
    applyDPR();
    resizeRenderer();
    invalidate();
    try { console.info('[showroom3d] adaptive quality: lazy reflection + 1× DPR'); } catch (e) {}
  }

  function monitorPerf(now) {
    if (degraded || drawnFrames < 24) { perf.prev = now; return; }
    if (perf.prev) {
      var dt = now - perf.prev;
      if (dt > 4 && dt < 250) { perf.acc += dt; perf.n++; }
    }
    perf.prev = now;
    if (perf.n >= 36) {
      var avg = perf.acc / perf.n;
      perf.acc = 0; perf.n = 0;
      if (avg > 45) degradeQuality();
    }
  }

  function drawFrame(now, moving, dt) {
    camera.updateMatrixWorld();
    var sig = camSig();
    var camMoved = sig !== lastCamSig;
    if (camMoved) { lastCamSig = sig; lastCamAt = now; }

    if (floorReflect) {
      floorReflect.stepStrength(dt || 0.016);
      if (QUALITY.reflection === 'dirty') {
        /* desktop: crisp mirror re-rendered only when the camera or scene changed */
        if (camMoved || reflectDirty) {
          floorReflect.update(renderer, scene, camera);
          reflectDirty = false;
        }
        floorReflect.setStrength(1, true);
      } else {
        /* mobile / adaptive (lazy): never pay for the mirror pass mid-drag or mid-tween.
           Gloss fades down while moving, then one low-res refresh lands when the camera settles. */
        if (!moving && (now - lastCamAt) > 70 && reflectDirty) {
          floorReflect.update(renderer, scene, camera);
          reflectDirty = false;
        }
        if (!moving && !reflectDirty) floorReflect.setStrength(1, true);
        else floorReflect.setStrength(degraded ? 0.5 : 0.34, false);
      }
    }

    renderer.render(scene, camera);
    drawnFrames++;
    needRender = false;
  }

  function tick() {
    rafId = 0;
    inTick = true;
    var now = performance.now();
    var rawDt = Math.min(0.3, (now - clockLast) / 1000);
    clockLast = now;

    var moving = false;
    if (tween) {
      var k = clamp((now - tween.start) / tween.dur, 0, 1);
      var e = easeInOut(k);
      camera.position.lerpVectors(tween.p0, tween.p1, e);
      if (tween.arc) camera.position.y += Math.sin(Math.PI * e) * tween.arc;
      controls.target.lerpVectors(tween.t0, tween.t1, e);
      camera.fov = lerp(tween.f0, tween.f1, e);
      camera.updateProjectionMatrix();
      camera.lookAt(controls.target);
      if (k >= 1) finishTween();
      else moving = true;
    } else if (!state.inCockpit && controls.enabled) {
      keepCameraInGallery();
      if (controls.update()) moving = true;
    }

    // doors animation (wall-clock based so it lasts ~1.2s even at low frame rates)
    if (current && current.doors) {
      var d = current.doors;
      if (Math.abs(d.target - d.open) > 0.0005) {
        moving = true;
        d.open += (d.target - d.open) * Math.min(1, rawDt * 3.4);
        if (Math.abs(d.target - d.open) < 0.004) d.open = d.target;
        var ang = d.open * d.maxAngle;
        d.left.rotation.y = -ang;
        d.right.rotation.y = ang;
        renderer.shadowMap.needsUpdate = true;   // moving door → refresh the shadow map this frame
      }
    }

    if (moving) needRender = true;

    if (current && !state.paused && needRender) {
      monitorPerf(now);
      drawFrame(now, moving, rawDt);
    } else {
      perf.prev = 0;
    }

    inTick = false;
    if ((moving || (needRender && current && !state.paused)) && !rafId) rafId = requestAnimationFrame(tick);
    else if (!moving && current && QUALITY.reflection === 'lazy' && reflectDirty && !settleTimer) {
      // camera settled: one last wake-up refreshes the low-res mirror and stops again
      settleTimer = setTimeout(function () { settleTimer = null; wake(); }, 120);
    }
  }

  /* ───────────────────────── init ───────────────────────── */

  function init() {
    initRenderer();
    buildStudio();

    // restore preferences (paint2 key: v2 defaults to Polar White)
    var pid = read('showroom3d.paint2'), aid = read('showroom3d.ambient'), mid = read('showroom3d.model'), lit = read('showroom3d.lights');
    var pi = -1, ai = -1, mi = -1;
    PAINTS.forEach(function (p, i) { if (p.id === pid) pi = i; });
    AMBIENTS.forEach(function (a, i) { if (a.id === aid) ai = i; });
    MODELS.forEach(function (m, i) { if (m.id === mid) mi = i; });
    state.paint = pi >= 0 ? pi : 0;
    if (ai >= 0) state.ambient = ai;
    if (mi >= 0) state.modelId = MODELS[mi].id;
    state.lightsOn = lit === '1';

    buildModelRail();
    buildSwatches();
    applyPaint(state.paint, false);
    applyAmbient(state.ambient, false);
    bindEvents();

    // initial camera (hero) before model is ready
    var fit0 = fitPreset('hero');
    camera.position.copy(fit0.pos);
    controls.target.copy(fit0.target);
    camera.lookAt(fit0.target);
    controls.update();
    lastFrameKey = frameKey();
    updateViewBar();
    updateActionButtons();
    updateHint();

    // load first model with intro progress
    setIntroProgress(0.08, 'آماده‌سازی استودیوی سه‌بعدی…');
    var cfg = MODELS[findBy(MODELS, state.modelId)];
    if (!gltfLoader) gltfLoader = makeLoader();
    gltfLoader.load(cfg.file, function (gltf) {
      state.loading = true;
      showLoading('بارگذاری ' + cfg.fa, 0);
      var rt = setupModel(cfg, gltf.scene);
      state.loading = false;
      hideLoading();
      buildPills();
      renderModelCard();
      state.chapter = 0;
      renderChapter();
      applyChapterView({ instant: true });
      updateActionButtons();
      setIntroProgress(1, 'خوش آمدید');
      setTimeout(finishIntro, 260);
      wake();
    }, function (ev) {
      var p = ev && ev.total ? ev.loaded / ev.total : 0.4;
      setIntroProgress(0.1 + p * 0.85, 'بارگذاری ' + cfg.fa + ' — ' + faDigits(Math.round(p * 100)) + '٪');
    }, function (err) {
      console.warn('[showroom3d] initial model failed', err);
      var st = $('#lstatus3d'); if (st) st.textContent = 'بارگذاری مدل ممکن نشد…';
      window.__fallbackTo2D && window.__fallbackTo2D('model-load-failed');
    });
  }

  /* debug / test hooks */
  window.__showroom3d = {
    state: state,
    get current() { return current; },
    get camera() { return camera; },
    get controls() { return controls; },
    get renderer() { return renderer; },
    get scene() { return scene; },
    get tween() { return tween; },
    get envSource() { return studio.envSource; },
    get floorReflect() { return floorReflect; },
    get gallery() { return studio.gallery; },
    get room() { return ROOM; },
    get textures() { return { marble: studio.marbleSource, concrete: studio.concreteSource }; },
    get isMobile() { return isMobile; },
    get quality() { return QUALITY; },
    get degraded() { return degraded; },
    get drawnFrames() { return drawnFrames; },
    get needRender() { return needRender; },
    get rafPending() { return !!rafId; },
    degradeQuality: degradeQuality,
    invalidate: invalidate,
    wake: wake,
    selectModel: selectModel,
    goChapter: goChapter,
    applyPreset: applyPreset,
    enterCockpit: enterCockpit,
    exitCockpit: exitCockpit,
    applyPaint: applyPaint,
    applyAmbient: applyAmbient,
    setLights: function (on) { setLights(on); },
    toggleDoors: toggleDoors,
    setSpin: setSpin,
    setDoorsOpen: setDoorsOpen,
    setTourOpen: setTourOpen,
    renderModelCard: renderModelCard,
    pauseRender: function () { state.paused = true; },
    resumeRender: function () { state.paused = false; wake(); },
    /* test hook: exactly one frame of the active-interaction path (drag / tween) */
    drawActive: function () { if (current) drawFrame(performance.now(), true, 0.016); },
    renderOnce: function () {
      if (!current) return;
      camera.updateMatrixWorld();
      lastCamSig = camSig(); lastCamAt = performance.now();
      if (floorReflect) {
        floorReflect.update(renderer, scene, camera);
        floorReflect.setStrength(1, true);
        reflectDirty = false;
      }
      renderer.render(scene, camera);
      drawnFrames++;
      needRender = false;
    }
  };

  try {
    init();
  } catch (err) {
    console.error('[showroom3d] init failed', err);
    if (window.__fallbackTo2D) window.__fallbackTo2D('webgl-init-failed');
  }
})();
