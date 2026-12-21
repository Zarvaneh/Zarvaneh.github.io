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
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function faDigits(s) { return String(s).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }); }
  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function hexToRgba(hex, a) {
    var n = parseInt(hex.replace('#', ''), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* ───────────────────────── data ───────────────────────── */

  var PAINTS = [
    { id: 'obsidian', name: 'ابسیدین', full: 'مشکی ابسیدین', hex: '#111317', metal: 0.82, rough: 0.24, clear: 1, clearR: 0.05,
      dot: 'radial-gradient(circle at 35% 30%, #6c7078, #15171c 55%, #050608)' },
    { id: 'selenite', name: 'سلنیت', full: 'خاکستری سلنیت', hex: '#7a8089', metal: 0.88, rough: 0.26, clear: 1, clearR: 0.05,
      dot: 'radial-gradient(circle at 35% 30%, #cfd3d9, #7a8089 55%, #3a3f47)' },
    { id: 'rubellite', name: 'روبلیت', full: 'قرمز روبلیت', hex: '#8e1529', metal: 0.78, rough: 0.25, clear: 1, clearR: 0.05,
      dot: 'radial-gradient(circle at 35% 30%, #e0687c, #8e1529 55%, #3a0711)' },
    { id: 'emerald', name: 'زمرد', full: 'سبز زمرد', hex: '#0f4d39', metal: 0.74, rough: 0.26, clear: 1, clearR: 0.05,
      dot: 'radial-gradient(circle at 35% 30%, #3fa983, #0f4d39 55%, #04150f)' },
    { id: 'polar', name: 'پولار', full: 'سفید پولار', hex: '#e9e9e4', metal: 0.32, rough: 0.3, clear: 1, clearR: 0.06,
      dot: 'radial-gradient(circle at 35% 30%, #ffffff, #e9e9e4 55%, #9a9a95)' }
  ];

  var AMBIENTS = [
    { id: 'ice', name: 'آبی یخی', css: '#6fd3ff', rgb: 0x6fd3ff, dot: '#4cc9ff' },
    { id: 'amg', name: 'قرمز AMG', css: '#ff4058', rgb: 0xff4058, dot: '#ff3346' },
    { id: 'gold', name: 'طلایی سلطنتی', css: '#ffc66e', rgb: 0xffc46b, dot: '#ffc46b' },
    { id: 'emerald', name: 'زمردی', css: '#2be3a4', rgb: 0x2be3a4, dot: '#2be3a4' }
  ];

  /* Camera presets — az from +Z toward +X (front = +Z), el elevation.
     Framing is solved by projecting the car's bounding box: every preset keeps
     the car centred and inside margins on both portrait and desktop stages. */
  var PRESETS = {
    hero:   { az: 32,  el: 11, mx: 0.9,  my: 0.83 },
    side:   { az: 90,  el: 8,  mx: 0.92, my: 0.83 },
    rear:   { az: 150, el: 13, mx: 0.9,  my: 0.83 },
    front:  { az: 24,  el: 7,  mx: 0.95, my: 0.87, region: 'front' },
    doors:  { az: 58,  el: 10, mx: 0.92, my: 0.85 },
    config: { az: 28,  el: 13, mx: 0.9,  my: 0.83 }
  };

  var BASE_FOV = 34;

  var MODELS = [
    {
      id: 'sl63', file: 'models/sl63.glb', name: 'Mercedes-AMG SL 63',
      short: 'SL 63', tag: 'رودستر V8', fa: 'مرسدس‑AMG SL 63',
      sub: 'رودستر ۴٫۰ لیتری V8 بیتوربو • ۲۰۲۲',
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
      specs: { hp: '۵۸۵', nm: '۸۰۰', acc: '۳٫۶', vmax: '۳۱۵' },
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
      specs: { hp: '۵۸۵', nm: '۸۵۰', acc: '۴٫۴', vmax: '۲۲۰' },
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
      specs: { hp: '۵۱۰', nm: '۷۰۰', acc: '۴٫۰', vmax: '۲۹۰' },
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
      specs: { hp: '۶۱۲', nm: '۹۰۰', acc: '۴٫۵', vmax: '۲۵۰' },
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
    collapsed: false,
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
  var stage = $('#stage3d');
  var canvas = $('#gl');
  var modelRail = $('#modelRail');
  var counter3d = $('#chapterCounter3d');
  var loadingEl = $('#loading3d');
  var loadingText = $('#loadingText3d');
  var loadingPct = $('#loadingPct3d');
  var viewBar = $('#viewBar3d');
  var hintEl = $('#hint3d');
  var toastEl = $('#toast3d');
  var exitCockpitBtn = $('#exitCockpit3d');
  var dock = $('#dock3d');
  var pills3d = $('#pills3d');
  var chNum3d = $('#chNum3d');
  var chTitle3d = $('#chTitle3d');
  var chText3d = $('#chText3d');
  var chChips3d = $('#chChips3d');
  var extraDoors3d = $('#extraDoors3d');
  var extraPower3d = $('#extraPower3d');
  var extraConfig3d = $('#extraConfig3d');
  var doorsNote3d = $('#doorsNote3d');
  var btnPrev3d = $('#btnPrev3d');
  var btnNext3d = $('#btnNext3d');
  var btnCollapse3d = $('#btnCollapse3d');
  var paintRow3d = $('#paintRow3d');
  var ambRow3d = $('#ambRow3d');
  var paintName3d = $('#paintName3d');
  var ambName3d = $('#ambName3d');
  var summaryNote3d = $('#summaryNote3d');
  var btnDoors3d = $('#btnDoors3d');
  var btnCabin3d = $('#btnCabin3d');
  var btnLights3d = $('#btnLights3d');
  var btnSpin3d = $('#btnSpin3d');
  var btnSpinBar3d = $('#btnSpinBar3d');
  var btnEnterCabin3d = $('#btnEnterCabin3d');

  /* ───────────────────────── three.js globals ───────────────────────── */

  var renderer, scene, camera, controls, pmrem, envTexture;
  var carRoot;                 // normalized car container (origin at turntable centre, y=0.005)
  var studio = {};             // studio meshes & lights
  var headSpots = [];
  var themeSpots = [];
  var glowTexture = null;
  var shadowTexture = null;
  var ringAccent = null;
  var floorPool = null;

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
    gr.addColorStop(0, 'rgba(0,0,0,0.82)');
    gr.addColorStop(0.45, 'rgba(0,0,0,0.55)');
    gr.addColorStop(0.78, 'rgba(0,0,0,0.16)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.save(); g.translate(128, 128); g.scale(1, 1); g.translate(-128, -128);
    g.fillRect(0, 0, 256, 256); g.restore();
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  function makeFloorFadeTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(128, 128, 20, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.8, 'rgba(255,255,255,0.3)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    var t = new THREE.CanvasTexture(c); return t;
  }

  /* ───────────────────────── studio scene ───────────────────────── */

  function buildStudio() {
    glowTexture = makeGlowTexture();
    shadowTexture = makeShadowTexture();

    pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    envTexture = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;

    carRoot = new THREE.Group();
    carRoot.position.y = 0.006;
    scene.add(carRoot);

    /* —— floor —— */
    var floorFade = makeFloorFadeTexture();
    var floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e14, roughness: 0.32, metalness: 0.58, envMapIntensity: 0.5,
      transparent: true, alphaMap: floorFade, depthWrite: true
    });
    var floor = new THREE.Mesh(new THREE.CircleGeometry(19, 72), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.075;
    floor.receiveShadow = true;
    scene.add(floor);

    /* —— turntable platform —— */
    var platformMat = new THREE.MeshStandardMaterial({ color: 0x0a0c11, roughness: 0.26, metalness: 0.78, envMapIntensity: 0.85 });
    var platform = new THREE.Mesh(new THREE.CylinderGeometry(3.16, 3.16, 0.072, 96), platformMat);
    platform.position.y = -0.036;
    platform.receiveShadow = true;
    scene.add(platform);

    /* —— golden turntable ring + glow —— */
    var ringMat = new THREE.MeshStandardMaterial({ color: 0xd9b46a, metalness: 1, roughness: 0.24, emissive: 0x7a5a22, emissiveIntensity: 0.85, envMapIntensity: 1.6 });
    var ring = new THREE.Mesh(new THREE.TorusGeometry(3.19, 0.022, 14, 160), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; scene.add(ring);

    var ringGlow = new THREE.Mesh(new THREE.TorusGeometry(3.19, 0.085, 8, 128),
      new THREE.MeshBasicMaterial({ color: 0xf2d28a, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false }));
    ringGlow.rotation.x = -Math.PI / 2; ringGlow.position.y = 0.011; scene.add(ringGlow);
    studio.ringGlow = ringGlow;

    /* thin accent ring (follows ambient theme) */
    ringAccent = new THREE.Mesh(new THREE.TorusGeometry(2.68, 0.0075, 8, 140),
      new THREE.MeshBasicMaterial({ color: 0x6fd3ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    ringAccent.rotation.x = -Math.PI / 2; ringAccent.position.y = 0.012; scene.add(ringAccent);

    /* faint outer studio rings */
    [4.4, 5.8].forEach(function (r) {
      var rr = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.012, 128),
        new THREE.MeshBasicMaterial({ color: 0x9fb4d6, transparent: true, opacity: 0.07, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      rr.rotation.x = -Math.PI / 2; rr.position.y = -0.07; scene.add(rr);
    });

    /* —— soft contact shadow + light pool under the car —— */
    var shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 6.4),
      new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, opacity: 0.82, depthWrite: false }));
    shadowPlane.rotation.x = -Math.PI / 2; shadowPlane.position.y = 0.004; scene.add(shadowPlane);

    floorPool = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 9.5),
      new THREE.MeshBasicMaterial({ map: glowTexture, color: 0x8fc4ff, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false }));
    floorPool.rotation.x = -Math.PI / 2; floorPool.position.y = 0.003; scene.add(floorPool);

    /* —— lights —— */
    var hemi = new THREE.HemisphereLight(0xbcd4ff, 0x0a0c10, 0.42);
    scene.add(hemi);

    var key = new THREE.DirectionalLight(0xfff4e6, 2.3);
    key.position.set(4.6, 7.8, 5.4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -4.6; key.shadow.camera.right = 4.6;
    key.shadow.camera.top = 4.6; key.shadow.camera.bottom = -4.6;
    key.shadow.camera.near = 1; key.shadow.camera.far = 26;
    key.shadow.bias = -0.0005; key.shadow.normalBias = 0.025; key.shadow.radius = 4;
    scene.add(key);

    var fill = new THREE.DirectionalLight(0x9fc4ff, 0.65);
    fill.position.set(-6.5, 4.2, 3.2);
    scene.add(fill);

    var rim = new THREE.DirectionalLight(0xffffff, 1.25);
    rim.position.set(-2.5, 5.2, -7.5);
    scene.add(rim);

    /* themed spot accents (colour changes with ambient theme) */
    [[4.6, 5.6, -3.4], [-4.6, 5.6, -3.4]].forEach(function (p) {
      var sp = new THREE.SpotLight(0x6fd3ff, 110, 22, 0.55, 0.85, 1.6);
      sp.position.set(p[0], p[1], p[2]);
      sp.target.position.set(0, 0.7, 0);
      scene.add(sp); scene.add(sp.target);
      themeSpots.push(sp);
    });

    /* headlight beams (attached to carRoot, re-positioned per model) */
    for (var i = 0; i < 2; i++) {
      var hs = new THREE.SpotLight(0xfff1d6, 0, 20, 0.4, 0.62, 1.5);
      hs.target.position.set(0, 0.05, 9);
      carRoot.add(hs); carRoot.add(hs.target);
      headSpots.push(hs);
    }
  }

  function initRenderer() {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    if (!renderer || !renderer.getContext()) throw new Error('WebGL context unavailable');
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05070b, 0.022);

    camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.05, 120);
    camera.position.set(3.6, 2.0, 5.8);

    controls = new THREE.OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.078;
    controls.enablePan = false;
    controls.minDistance = 2.2;
    controls.maxDistance = 22;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2 - 0.035;
    controls.rotateSpeed = 0.82;
    controls.zoomSpeed = 0.86;
    controls.autoRotateSpeed = 1.45;
    controls.target.set(0, 0.6, 0);

    controls.addEventListener('start', function () {
      if (state.spin) setSpin(false);
      state.preset = null;
      updateViewBar();
      hideHintSoon();
    });

    canvas.addEventListener('webglcontextlost', function (ev) {
      ev.preventDefault();
      showToast('ارتباط با کارت گرافیک قطع شد؛ در حال بازسازی نمای سه‌بعدی…');
    });
    canvas.addEventListener('webglcontextrestored', function () {
      if (current) { applyLights(); applyPaintOnMaterials(); }
    });

    resizeRenderer();
  }

  /* ───────────────────────── sizing & camera fit ───────────────────────── */

  function resizeRenderer() {
    var w = stage.clientWidth || 360;
    var h = stage.clientHeight || 480;
    renderer.setSize(w, h, false);
    if (camera) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
  }

  var _fitF = new THREE.Vector3(), _fitR = new THREE.Vector3(), _fitU = new THREE.Vector3(), _fitUp = new THREE.Vector3(0, 1, 0);

  /* Solve camera position + look target for a preset so the car (or its front region)
     is centred and fully inside the stage on any aspect ratio. */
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
    var vHalf = (BASE_FOV * Math.PI / 180) / 2;
    var tanV = Math.tan(vHalf), tanH = tanV * aspect;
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
    var marginX = p.mx || 0.9, marginY = p.my || 0.86;
    var P = T.clone().addScaledVector(dir, r);
    for (var it = 0; it < 5; it++) {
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
    updateViewBar();
    if (opts.instant) {
      cancelTween();
      camera.position.copy(pos);
      controls.target.copy(target);
      camera.fov = BASE_FOV;
      camera.updateProjectionMatrix();
      camera.lookAt(target);
      controls.enabled = true;
      controls.update();
    } else {
      flyTo(pos, target, BASE_FOV, opts.dur || 950);
    }
  }

  function flyTo(pos, target, fov, dur, onDone, arcUp) {
    cancelTween();
    tween = {
      p0: camera.position.clone(), t0: controls.target.clone(), f0: camera.fov,
      p1: pos.clone(), t1: target.clone(), f1: fov,
      start: performance.now(), dur: dur || 900, onDone: onDone || null, arc: arcUp || 0
    };
    controls.enabled = false;
  }

  function cancelTween() { tween = null; }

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
  }

  function enterCockpit(instant) {
    if (!current || state.inCockpit) return;
    state.inCockpit = true;
    setSpin(false);
    cancelTween();
    controls.enabled = false;
    stage.classList.add('cockpit');
    cockpit.yaw = 0; cockpit.pitch = 0;
    var c = current.config.cockpit;
    var pos = new THREE.Vector3(c.pos[0], c.pos[1], c.pos[2]);
    var tgt = new THREE.Vector3(c.target[0], c.target[1], c.target[2]);
    if (instant) {
      camera.position.copy(pos); camera.fov = c.fov; camera.updateProjectionMatrix(); applyCockpitLook();
    } else {
      camera.fov = c.fov;
      flyTo(pos, tgt, c.fov, 1350, function () { applyCockpitLook(); });
    }
    updateActionButtons();
    updateHint();
  }

  function exitCockpit(instant, thenPreset) {
    if (!state.inCockpit) {
      if (thenPreset) applyPreset(thenPreset, { instant: instant });
      return;
    }
    state.inCockpit = false;
    stage.classList.remove('cockpit');
    var name = thenPreset || state.preset || 'hero';
    var fit = fitPreset(name);
    var target = fit.target, pos = fit.pos;
    state.preset = name;
    updateViewBar();
    if (instant) {
      cancelTween();
      camera.position.copy(pos); controls.target.copy(target);
      camera.fov = BASE_FOV; camera.updateProjectionMatrix(); camera.lookAt(target);
      controls.enabled = true; controls.update();
    } else {
      flyTo(pos, target, BASE_FOV, 1150, null, 0.35);
    }
    updateActionButtons();
    updateHint();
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
    mats.forEach(function (m) { if (m.envMapIntensity !== undefined) m.envMapIntensity = 1.0; });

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
          metalness: 0.8, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.05,
          envMapIntensity: 1.12,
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

    // make sure matrices updated after door re-parenting
    carRoot.updateMatrixWorld(true);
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
      m.clearcoatRoughness = p.clearR || 0.05;
      m.envMapIntensity = state.lightsOn ? 1.2 : 1.08;
    });
  }

  function applyLights() {
    if (current) {
      current.lightMats.forEach(function (lm) {
        lm.mat.emissiveIntensity = state.lightsOn ? (lm.group === 'front' ? 2.3 : lm.group === 'rear' ? 1.35 : 1.1) : 0;
      });
      current.glows.forEach(function (g) { g.material.opacity = state.lightsOn ? 0.9 : 0; });
    }
    headSpots.forEach(function (s) { s.intensity = state.lightsOn ? 60 : 0; });
    updateActionButtons();
  }

  function setLights(on) {
    state.lightsOn = !!on;
    store('showroom3d.lights', state.lightsOn ? '1' : '0');
    applyLights();
    flashHint(state.lightsOn ? 'چراغ‌های جلو روشن شد' : 'چراغ‌ها خاموش شد');
  }

  function setTheme(i) {
    var a = AMBIENTS[clamp(i, 0, AMBIENTS.length - 1)];
    html.style.setProperty('--accent', a.css);
    html.style.setProperty('--accent-soft', hexToRgba(a.css, 0.24));
    themeSpots.forEach(function (sp) { sp.color.setHex(a.rgb); });
    if (ringAccent) ringAccent.material.color.setHex(a.rgb);
    if (floorPool) floorPool.material.color.setHex(a.rgb);
    if (ambName3d) ambName3d.textContent = a.name;
    $$('#ambRow3d .swatch').forEach(function (b, idx) {
      var on = idx === state.ambient;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function applyAmbient(i, save) {
    state.ambient = clamp(i, 0, AMBIENTS.length - 1);
    setTheme(state.ambient);
    updateSummary();
    if (save) { store('showroom3d.ambient', AMBIENTS[state.ambient].id); flashHint('نور محیطی: ' + AMBIENTS[state.ambient].name); }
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
    updateSummary();
    if (save) { store('showroom3d.paint', p.id); flashHint('رنگ بدنه: ' + p.full); }
  }

  function updateSummary() {
    if (!summaryNote3d || !current) return;
    var p = PAINTS[state.paint], a = AMBIENTS[state.ambient];
    summaryNote3d.innerHTML = 'مدل: <b>' + current.config.fa + '</b> • رنگ: <b>' + p.full + '</b> • نور محیطی: <b>' + a.name + '</b> • چراغ‌ها: <b>' + (state.lightsOn ? 'روشن' : 'خاموش') + '</b>';
  }

  /* ───────────────────────── doors ───────────────────────── */

  function setDoorsOpen(on) {
    if (!current || !current.doors) return false;
    current.doors.target = on ? 1 : 0;
    updateActionButtons();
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
    if (state.spin) { state.preset = null; updateViewBar(); }
  }
  function toggleSpin() {
    if (state.inCockpit) { exitCockpit(false, 'hero'); }
    setSpin(!state.spin);
    flashHint(state.spin ? 'گردش خودکار ۳۶۰° روشن شد' : 'گردش خودکار متوقف شد');
  }

  /* ───────────────────────── hint / toast / loading ───────────────────────── */

  var HINTS = {
    orbit: 'برای گردش، بکشید • برای زوم، دو انگشت یا اسکرول',
    cockpit: 'برای نگاه به اطراف کابین، بکشید'
  };
  function updateHint() {
    if (!hintEl) return;
    hintEl.textContent = state.inCockpit ? HINTS.cockpit : HINTS.orbit;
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
    hintTimer = setTimeout(function () { hintEl.classList.add('hide'); hintEl.textContent = state.inCockpit ? HINTS.cockpit : HINTS.orbit; }, 2400);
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
      b.innerHTML = '<b>' + m.short + '</b><small>' + m.tag + '</small>';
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
      b.setAttribute('aria-label', p.full);
      b.innerHTML = '<span class="dot" style="background:' + p.dot + '"></span><span>' + p.name + '</span>';
      b.addEventListener('click', function () { applyPaint(i, true); });
      paintRow3d.appendChild(b);
    });
    ambRow3d.innerHTML = '';
    AMBIENTS.forEach(function (a, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch'; b.dataset.id = a.id;
      b.setAttribute('aria-label', a.name);
      b.innerHTML = '<span class="dot" style="background:' + a.dot + '"></span><span>' + a.name + '</span>';
      b.addEventListener('click', function () { applyAmbient(i, true); });
      ambRow3d.appendChild(b);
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
    extraPower3d.hidden = c.extra !== 'power';
    extraConfig3d.hidden = c.extra !== 'config';
    doorsNote3d.textContent = m.doorsNote;
    $('#stHp3d').textContent = m.specs.hp;
    $('#stNm3d').textContent = m.specs.nm;
    $('#stAcc3d').textContent = m.specs.acc;
    $('#stVmax3d').textContent = m.specs.vmax;
    btnPrev3d.disabled = state.chapter === 0;
    btnNext3d.hidden = state.chapter === current.chapters.length - 1;
    $$('#pills3d .chip').forEach(function (b, i) { b.classList.toggle('on', i === state.chapter); });
    if (pills3d.scrollWidth > pills3d.clientWidth + 4) {
      var onChip = pills3d.querySelector('.chip.on');
      if (onChip) { try { onChip.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} }
    }
    counter3d.textContent = faDigits(('0' + (state.chapter + 1)).slice(-2)) + ' / ' + faDigits('05');
    dock.scrollTop = 0;
    updateSummary();
  }

  function updateViewBar() {
    $$('#viewBar3d button').forEach(function (b) {
      b.classList.toggle('on', !state.inCockpit && b.dataset.preset === state.preset);
    });
  }

  function updateActionButtons() {
    var hasDoors = !!(current && current.doors);
    var doorsOn = hasDoors && current.doors.target > 0.5;
    btnDoors3d.classList.toggle('on', doorsOn);
    btnDoors3d.setAttribute('aria-pressed', String(doorsOn));
    btnDoors3d.setAttribute('aria-disabled', String(!hasDoors));
    btnDoors3d.querySelector('span').textContent = doorsOn ? 'بستن درب‌ها' : 'باز کردن درب‌ها';

    var cabinOn = state.inCockpit;
    btnCabin3d.classList.toggle('on', cabinOn);
    btnCabin3d.setAttribute('aria-pressed', String(cabinOn));
    btnCabin3d.querySelector('span').textContent = cabinOn ? 'خروج از کابین' : 'ورود به کابین';

    btnLights3d.classList.toggle('on', state.lightsOn);
    btnLights3d.setAttribute('aria-pressed', String(state.lightsOn));
    btnLights3d.querySelector('span').textContent = state.lightsOn ? 'خاموش کردن چراغ‌ها' : 'روشن کردن چراغ‌ها';

    btnSpin3d.classList.toggle('on', state.spin);
    btnSpin3d.setAttribute('aria-pressed', String(state.spin));
    btnSpin3d.querySelector('span').textContent = state.spin ? 'توقف گردش' : 'گردش ۳۶۰°';
    if (btnSpinBar3d) {
      btnSpinBar3d.classList.toggle('on', state.spin);
      btnSpinBar3d.setAttribute('aria-pressed', String(state.spin));
      btnSpinBar3d.querySelector('span').textContent = state.spin ? 'توقف گردش' : 'گردش ۳۶۰°';
    }
  }

  /* ───────────────────────── chapter flow ───────────────────────── */

  function applyChapterView(opts) {
    opts = opts || {};
    if (!current) return;
    var c = current.chapters[state.chapter];
    if (c.view === 'cockpit') {
      if (state.inCockpit) { /* already inside */ }
      else enterCockpit(!!opts.instant);
      return;
    }
    if (state.inCockpit) exitCockpit(!!opts.instant, c.view);
    else applyPreset(c.view, { instant: !!opts.instant, dur: 950 });

    if (current.doors) {
      var shouldOpen = state.chapter === 1;
      if (opts.instant && !opts.autoDoors) shouldOpen = false;
      setDoorsOpen(shouldOpen);
      if (shouldOpen && !opts.instant) {
        setTimeout(function () { if (current && current.doors && state.chapter === 1) setDoorsOpen(true); updateActionButtons(); }, 700);
      }
    }
  }

  function goChapter(i, opts) {
    if (!current) return;
    i = clamp(i, 0, current.chapters.length - 1);
    state.chapter = i;
    state.collapsed = false;
    dock.classList.remove('collapsed');
    renderChapter();
    if (state.spin) setSpin(false);
    applyChapterView(opts);
    updateActionButtons();
  }

  function selectModel(id) {
    if (state.loading) return;
    if (id === state.modelId && current) return;
    var idx = findBy(MODELS, id);
    if (idx < 0) return;
    state.modelId = MODELS[idx].id;
    store('showroom3d.model', state.modelId);
    syncModelRail();
    if (state.inCockpit) { state.inCockpit = false; stage.classList.remove('cockpit'); controls.enabled = true; }
    if (state.spin) setSpin(false);
    var keepChapter = state.chapter;
    loadModel(state.modelId).then(function (rt) {
      if (!rt) return;
      state.chapter = keepChapter;
      buildPills();
      renderChapter();
      applyChapterView({ instant: true });
      updateActionButtons();
      if (!state.started) finishIntro();
      else flashHint(MODELS[idx].fa + ' بارگذاری شد');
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
      if (state.spin) setSpin(false);
      state.preset = b.dataset.preset;
      if (state.inCockpit) exitCockpit(false, b.dataset.preset);
      else applyPreset(b.dataset.preset, { dur: 850 });
    });

    exitCockpitBtn.addEventListener('click', function () { exitCockpit(false, state.preset || 'hero'); });
    btnCabin3d.addEventListener('click', function () {
      if (state.inCockpit) { exitCockpit(false, state.preset || 'hero'); if (state.chapter === 2) goChapter(1); }
      else goChapter(2);
    });
    btnEnterCabin3d.addEventListener('click', function () { goChapter(2); });
    btnDoors3d.addEventListener('click', toggleDoors);
    btnLights3d.addEventListener('click', function () { setLights(!state.lightsOn); updateSummary(); });
    btnSpin3d.addEventListener('click', toggleSpin);
    if (btnSpinBar3d) btnSpinBar3d.addEventListener('click', toggleSpin);
    btnPrev3d.addEventListener('click', function () { goChapter(state.chapter - 1); });
    btnNext3d.addEventListener('click', function () { goChapter(state.chapter + 1); });
    btnCollapse3d.addEventListener('click', function () {
      state.collapsed = !state.collapsed;
      dock.classList.toggle('collapsed', state.collapsed);
      setTimeout(refitAfterLayout, 60);
    });

    canvas.addEventListener('pointerdown', cockpitPointerDown);
    canvas.addEventListener('pointermove', cockpitPointerMove);
    canvas.addEventListener('pointerup', cockpitPointerUp);
    canvas.addEventListener('pointercancel', cockpitPointerUp);
    canvas.addEventListener('dblclick', function () {
      if (state.inCockpit) return;
      applyPreset(state.preset || 'hero', { dur: 700 });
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
        applyPreset(next, { dur: 750 });
      } else if (e.key === 'Escape' && state.inCockpit) {
        exitCockpit(false, state.preset || 'hero');
      } else if (e.key === ' ' && e.target === canvas) {
        e.preventDefault(); toggleSpin();
      }
    });

    // stage resize (dock collapse, rotation, window resize)
    var ro = new ResizeObserver(function () { refitAfterLayout(); });
    ro.observe(stage);
    window.addEventListener('orientationchange', function () { setTimeout(refitAfterLayout, 250); });
  }

  var refitTimer = null;
  function refitAfterLayout() {
    clearTimeout(refitTimer);
    refitTimer = setTimeout(function () {
      var prevW = canvas.width, prevH = canvas.height;
      resizeRenderer();
      if (!current) return;
      if (state.inCockpit) { applyCockpitLook(); return; }
      if (tween) return;
      if (state.preset) {
        if (canvas.dataset.w !== String(stage.clientWidth) || canvas.dataset.h !== String(stage.clientHeight)) {
          canvas.dataset.w = String(stage.clientWidth);
          canvas.dataset.h = String(stage.clientHeight);
          applyPreset(state.preset, { instant: true });
        }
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
    if (l) l.classList.add('hide');
    body.classList.add('ready');
    if (l) setTimeout(function () { l.style.display = 'none'; }, 800);
    updateHint();
  }

  /* ───────────────────────── main loop ───────────────────────── */

  function tick() {
    requestAnimationFrame(tick);
    var now = performance.now();
    var rawDt = Math.min(0.3, (now - clockLast) / 1000);
    var dt = Math.min(0.05, rawDt);
    clockLast = now;

    if (tween) {
      var k = clamp((now - tween.start) / tween.dur, 0, 1);
      var e = easeInOut(k);
      camera.position.lerpVectors(tween.p0, tween.p1, e);
      if (tween.arc) camera.position.y += Math.sin(Math.PI * e) * tween.arc;
      controls.target.lerpVectors(tween.t0, tween.t1, e);
      camera.fov = lerp(tween.f0, tween.f1, e);
      camera.updateProjectionMatrix();
      camera.lookAt(controls.target);
      if (k >= 1) {
        var cb = tween.onDone;
        tween = null;
        if (!state.inCockpit) { controls.enabled = true; controls.update(); }
        if (cb) cb();
      }
    } else if (!state.inCockpit && controls.enabled) {
      controls.update();
    }

    // doors animation (wall-clock based so it lasts ~1.2s even at low frame rates)
    if (current && current.doors) {
      var d = current.doors;
      if (Math.abs(d.target - d.open) > 0.0005) {
        d.open += (d.target - d.open) * Math.min(1, rawDt * 3.4);
        if (Math.abs(d.target - d.open) < 0.004) d.open = d.target;
        var ang = d.open * d.maxAngle;
        d.left.rotation.y = -ang;
        d.right.rotation.y = ang;
      }
    }

    // subtle breathing of the golden ring glow
    if (studio.ringGlow) studio.ringGlow.material.opacity = 0.12 + 0.03 * Math.sin(now * 0.0012);

    if (current && !state.paused) renderer.render(scene, camera);
  }

  /* ───────────────────────── init ───────────────────────── */

  function init() {
    initRenderer();
    buildStudio();

    // restore preferences
    var pid = read('showroom3d.paint'), aid = read('showroom3d.ambient'), mid = read('showroom3d.model'), lit = read('showroom3d.lights');
    var pi = -1, ai = -1, mi = -1;
    PAINTS.forEach(function (p, i) { if (p.id === pid) pi = i; });
    AMBIENTS.forEach(function (a, i) { if (a.id === aid) ai = i; });
    MODELS.forEach(function (m, i) { if (m.id === mid) mi = i; });
    if (pi >= 0) state.paint = pi;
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
    controls.update();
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
      state.chapter = 0;
      renderChapter();
      applyChapterView({ instant: true });
      updateActionButtons();
      setIntroProgress(1, 'خوش آمدید');
      setTimeout(finishIntro, 380);
      tick();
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
    pauseRender: function () { state.paused = true; },
    resumeRender: function () { state.paused = false; },
    renderOnce: function () { if (current) renderer.render(scene, camera); }
  };

  try {
    init();
  } catch (err) {
    console.error('[showroom3d] init failed', err);
    if (window.__fallbackTo2D) window.__fallbackTo2D('webgl-init-failed');
  }
})();
