'use strict';

/* روکان — دموی داخلی
   شمارش روی خود گوشی انجام میشه.
   هر تکرار یه رویداد میسازه و میره تو صف اعتبارسنجی.
   امتیاز فقط از رویداد تاییدشده حساب میشه، نه از عدد خام دوربین.
   تو نسخه واقعی همین رویدادها میرن سرور و سرور تایید یا رد میکنه؛
   اینجا حریف شبیه‌سازی‌شده و اعتبارسنج محلی جاش رو گرفتن. */

const $ = (id) => document.getElementById(id);
/* اعداد امتیاز و ساعت لاتینن؛ فونت نمایشی رقم فارسی نداره و عدد ورزشی هم همین‌طوری خواناتره */
const fa = (n) => String(n);
const faClock = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

const MODES = {
  pushup: { label: 'شنا', down: 85, up: 155, minRepMs: 650, formMin: 155, formMax: 195, unit: 'تکرار' },
  squat: { label: 'اسکوات', down: 95, up: 160, minRepMs: 800, unit: 'تکرار' },
  plank: { label: 'پلانک', formMin: 160, formMax: 195, graceMs: 800, pauseEndMs: 3000, unit: 'ثانیه' },
};

const state = {
  mode: 'pushup',
  duration: 60,
  running: false,
  testMode: false,
  camOn: false,
  phase: 'up',          // up | down
  downAt: 0,
  lastRepAt: 0,
  plankSince: 0,
  plankBanked: 0,
  plankInvalidSince: 0,
  plankValidMs: 0,
  plankEmittedSec: 0,
  smooth: {},
  pendingPhase: null,
  pendingFrames: 0,
  endsAt: 0,
  rivalTimer: null,
  tickTimer: null,
};

/* ---------- لایه اعتبارسنجی رویداد ----------
   قرارداد رویداد (همین شکل میره سرور):
   { seq, player, mode, tClient, depth, form, durationMs }
   سرور: ترتیب و تکراری نبودن seq، فاصله زمانی منطقی بین تکرارها،
   عمق کافی و فرم قابل قبول رو چک میکنه و امتیاز رو خودش حساب میکنه. */
const validator = {
  seq: { me: 0, rival: 0 },
  lastAt: { me: 0, rival: 0 },
  accepted: { me: [], rival: [] },
  rejected: { me: 0, rival: 0 },
  reset() {
    this.seq = { me: 0, rival: 0 };
    this.lastAt = { me: 0, rival: 0 };
    this.accepted = { me: [], rival: [] };
    this.rejected = { me: 0, rival: 0 };
  },
  submit(ev) {
    const gap = ev.tClient - this.lastAt[ev.player];
    const ok =
      ev.seq === this.seq[ev.player] + 1 &&
      gap >= (MODES[state.mode].minRepMs || 650) &&
      ev.depth >= 0.75 &&            // دامنه حرکت کامل نشده
      ev.form >= 0.6;               // فرم بدن به هم ریخته
    if (ok) {
      this.seq[ev.player] = ev.seq;
      this.lastAt[ev.player] = ev.tClient;
      this.accepted[ev.player].push(ev);
    } else {
      this.rejected[ev.player] += 1;
      this.seq[ev.player] = ev.seq; // seq جلو میره تا رویداد بعدی گیر نکنه
    }
    return ok;
  },
  score(player) {
    return this.accepted[player].length;
  },
};

function emitRep(player, depth, form, durationMs) {
  const ev = {
    seq: validator.seq[player] + 1,
    player,
    mode: state.mode,
    tClient: Date.now(),
    depth: Math.round(depth * 100) / 100,
    form: Math.round(form * 100) / 100,
    durationMs,
  };
  const ok = validator.submit(ev);
  renderScores();
  return ok;
}

/* ---------- هندسه بدن ---------- */
function angle(a, b, c) {
  const ab = Math.atan2(a.y - b.y, a.x - b.x);
  const cb = Math.atan2(c.y - b.y, c.x - b.x);
  let deg = Math.abs((ab - cb) * 180 / Math.PI);
  if (deg > 180) deg = 360 - deg;
  return deg;
}
const vis = (p) => p && (p.visibility === undefined || p.visibility > 0.6);

/* لندمارک‌ها: 11/12 شانه، 13/14 آرنج، 15/16 مچ، 23/24 لگن، 25/26 زانو، 27/28 مچ پا */
function readBody(lm) {
  const side = (s, e, w, h, k, a) =>
    vis(lm[s]) && vis(lm[e]) && vis(lm[w]) && vis(lm[h]) && vis(lm[k]) && vis(lm[a])
      ? { s: lm[s], e: lm[e], w: lm[w], h: lm[h], k: lm[k], a: lm[a] }
      : null;
  const left = side(11, 13, 15, 23, 25, 27);
  const right = side(12, 14, 16, 24, 26, 28);
  const b = left || right;
  if (!b) return null;
  const raw = {
    elbow: angle(b.s, b.e, b.w),
    knee: angle(b.h, b.k, b.a),
    bodyLine: angle(b.s, b.h, b.a),
  };
  for (const k of Object.keys(raw)) {
    state.smooth[k] = state.smooth[k] === undefined ? raw[k] : state.smooth[k] + 0.35 * (raw[k] - state.smooth[k]);
  }
  return { ...state.smooth, hipY: b.h.y, shoulderY: b.s.y, joints: b };
}

/* ---------- شمارش ---------- */
let flagTimer = null;
function flag(text) {
  const el = $('flag');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(flagTimer);
  flagTimer = setTimeout(() => { el.hidden = true; }, 1400);
}

function setDepth(ratio) {
  $('depthFill').style.width = Math.max(0, Math.min(1, ratio)) * 100 + '%';
}

function onPose(lm) {
  drawSkeleton(lm);
  if (!state.running) return;
  const body = readBody(lm);
  if (!body) {
    flag('بدنت کامل تو کادر نیست');
    setDepth(0);
    if (state.mode === 'plank') bankPlank();
    return;
  }
  const form = state.mode === 'pushup'
    ? (body.bodyLine >= MODES.pushup.formMin && body.bodyLine <= MODES.pushup.formMax ? 1 : 0.4)
    : Math.max(0, Math.min(1, (body.bodyLine - 120) / 55));

  if (state.mode === 'plank') {
    const cfg = MODES.plank;
    const holding = body.bodyLine >= cfg.formMin && body.bodyLine <= cfg.formMax;
    setDepth(holding ? 1 : form);
    const now = Date.now();
    if (holding) {
      if (state.plankInvalidSince && now - state.plankInvalidSince > cfg.pauseEndMs) {
        state.plankValidMs = 0; state.plankEmittedSec = 0;
      }
      state.plankInvalidSince = 0;
      if (!state.plankSince) state.plankSince = now;
      $('myState').textContent = 'نگه دار…';
    } else if (state.plankSince) {
      if (!state.plankInvalidSince) {
        state.plankInvalidSince = now;
        state.plankValidMs += now - state.plankSince;
        state.plankSince = 0;
        emitPlankSeconds();
      }
      const invalidFor = now - state.plankInvalidSince;
      if (invalidFor <= cfg.graceMs) {
        $('myState').textContent = 'نگه دار…';
      } else if (invalidFor <= cfg.pauseEndMs) {
        $('myState').textContent = 'مکث';
        flag('فرم رو درست کن');
      } else {
        $('myState').textContent = 'تموم شد';
        flag('کمرت افتاده');
        state.plankValidMs = 0; state.plankEmittedSec = 0; state.plankInvalidSince = 0;
      }
    } else {
      $('myState').textContent = 'فرم رو درست کن';
    }
    return;
  }

  const joint = state.mode === 'pushup' ? body.elbow : body.knee;
  const cfg = MODES[state.mode];
  const depth = Math.max(0, Math.min(1, (cfg.up - joint) / (cfg.up - cfg.down)));
  setDepth(depth);

  const wantPhase = state.phase === 'up' && joint <= cfg.down ? 'down'
    : state.phase === 'down' && joint >= cfg.up ? 'up' : null;
  if (wantPhase) {
    if (state.pendingPhase === wantPhase) state.pendingFrames += 1;
    else { state.pendingPhase = wantPhase; state.pendingFrames = 1; }
    if (state.pendingFrames < 3) return;
    state.pendingPhase = null; state.pendingFrames = 0;
  } else { state.pendingPhase = null; state.pendingFrames = 0; }

  if (state.phase === 'up' && joint <= cfg.down) {
    state.phase = 'down';
    state.downAt = Date.now();
    state.downDepth = depth;
    state.downForm = form;
    $('myState').textContent = 'پایین';
  } else if (state.phase === 'down' && joint >= cfg.up) {
    state.phase = 'up';
    const durationMs = Date.now() - state.downAt;
    const ok = emitRep('me', Math.max(depth, state.downDepth || 0), Math.min(form, state.downForm ?? form), durationMs);
    $('myState').textContent = ok ? 'ثبت شد ✓' : 'قبول نشد';
    if (!ok) flag(durationMs < cfg.minRepMs ? 'خیلی سریع بود' : 'دامنه کامل نبود');
  }
}

function emitPlankSeconds() {
  const totalSec = Math.floor(state.plankValidMs / 1000);
  while (state.plankEmittedSec < totalSec) {
    state.plankEmittedSec += 1;
    emitRep('me', 1, 0.9, 1000);
  }
}
function bankPlank() {
  if (state.plankSince) {
    state.plankValidMs += Date.now() - state.plankSince;
    state.plankSince = 0;
  }
  emitPlankSeconds();
}

/* ---------- اسکلت روی تصویر ---------- */
const KEY_JOINTS = {
  pushup: [11, 13, 15],
  squat: [23, 25, 27],
  plank: [11, 23, 27],
};
function drawSkeleton(lm) {
  const cv = $('overlay');
  const stage = cv.parentElement;
  if (cv.width !== stage.clientWidth) { cv.width = stage.clientWidth; cv.height = stage.clientHeight; }
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (!lm) return;
  const pts = KEY_JOINTS[state.mode].filter((i) => vis(lm[i]));
  if (pts.length < 2) return;
  ctx.strokeStyle = '#c8f04b';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach((i, n) => {
    const x = lm[i].x * cv.width, y = lm[i].y * cv.height;
    if (n === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.fillStyle = '#ff4b0a';
  for (const i of pts) {
    ctx.beginPath();
    ctx.arc(lm[i].x * cv.width, lm[i].y * cv.height, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ---------- دوربین و مدل ---------- */
let pose = null;
let stream = null;
let rafId = null;

async function startCamera() {
  if (state.camOn) return true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } },
      audio: false,
    });
  } catch (e) {
    flag('دوربین باز نشد');
    return false;
  }
  const video = $('cam');
  video.srcObject = stream;
  await video.play();
  $('stageEmpty').style.display = 'none';
  state.camOn = true;

  if (typeof Pose !== 'undefined') {
    pose = new Pose({ locateFile: (f) => 'https://cdn.jsdelivr.net/npm/@mediapipe/pose/' + f });
    pose.setOptions({ modelComplexity: 1, smoothLandmarks: true, minDetectionConfidence: 0.55, minTrackingConfidence: 0.55 });
    pose.onResults((res) => onPose(res.poseLandmarks || null));
    const loop = async () => {
      if (!state.camOn) return;
      await pose.send({ image: video });
      rafId = requestAnimationFrame(loop);
    };
    loop();
  } else {
    flag('مدل شمارش لود نشد');
  }
  return true;
}

/* ---------- دوئل ---------- */
function renderScores() {
  $('myScore').textContent = fa(validator.score('me'));
  $('rivalScore').textContent = fa(validator.score('rival'));
}

function rivalStep() {
  if (!state.running) return;
  /* حریف شبیه‌سازی‌شده: رویدادش از همون اعتبارسنج رد میشه */
  emitRep('rival', 0.82 + Math.random() * 0.18, 0.75 + Math.random() * 0.25, 900 + Math.random() * 900);
  $('rivalState').textContent = 'داره میزنه…';
  const pace = state.mode === 'plank' ? 1000 : 1500 + Math.random() * 1600;
  state.rivalTimer = setTimeout(rivalStep, pace);
}

function tick() {
  const left = Math.max(0, Math.ceil((state.endsAt - Date.now()) / 1000));
  $('clock').textContent = faClock(left);
  $('clock').classList.toggle('low', left <= 10);
  if (state.mode === 'plank' && state.plankSince) {
    const held = Math.floor((state.plankValidMs + Date.now() - state.plankSince) / 1000);
    $('myScore').textContent = fa(Math.max(validator.score('me'), held));
  }
  if (left <= 0) finish();
}

async function startDuel() {
  if (!state.testMode) {
    const ok = await startCamera();
    if (!ok) return;
  } else {
    $('stageEmpty').style.display = 'none';
  }
  validator.reset();
  state.phase = 'up';
  state.plankSince = 0;
  state.plankInvalidSince = 0;
  state.plankValidMs = 0;
  state.plankEmittedSec = 0;
  state.smooth = {};
  state.pendingPhase = null;
  state.pendingFrames = 0;
  state.running = true;
  state.endsAt = Date.now() + state.duration * 1000;
  renderScores();
  $('myState').textContent = 'بزن!';
  $('rivalState').textContent = 'داره میزنه…';
  $('mainBtn').textContent = 'توقف';
  $('mainBtn').classList.add('stop');
  $('result').hidden = true;
  tick();
  state.tickTimer = setInterval(tick, 250);
  state.rivalTimer = setTimeout(rivalStep, 1200);
}

function stopTimers() {
  clearInterval(state.tickTimer);
  clearTimeout(state.rivalTimer);
}

function finish() {
  if (state.mode === 'plank') bankPlank();
  state.running = false;
  stopTimers();
  renderScores();
  const me = validator.score('me');
  const rival = validator.score('rival');
  $('finalMe').textContent = fa(me);
  $('finalRival').textContent = fa(rival);
  $('resultTitle').textContent = me > rival ? 'بردی 🏆' : me < rival ? 'باختی' : 'مساوی';
  $('resultLabel').textContent = MODES[state.mode].label + ' — ' + fa(state.duration) + ' ثانیه';
  $('result').hidden = false;
  $('mainBtn').textContent = 'شروع دوئل';
  $('mainBtn').classList.remove('stop');
  $('myState').textContent = 'تموم شد';
  $('rivalState').textContent = 'تموم شد';
}

function abort() {
  state.running = false;
  stopTimers();
  $('mainBtn').textContent = 'شروع دوئل';
  $('mainBtn').classList.remove('stop');
  $('clock').textContent = faClock(state.duration);
  $('myState').textContent = 'آماده';
  $('rivalState').textContent = 'در انتظار';
}

/* ---------- کنترل‌ها ---------- */
$('mainBtn').addEventListener('click', () => {
  if (state.running) abort();
  else startDuel();
});
$('againBtn').addEventListener('click', () => { $('result').hidden = true; startDuel(); });

$('modes').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn || state.running) return;
  state.mode = btn.dataset.mode;
  document.querySelectorAll('#modes button').forEach((b) => b.classList.toggle('on', b === btn));
  $('hint').textContent = state.mode === 'plank'
    ? 'روی ساعد بمون، بدنت یه خط صاف باشه.'
    : 'گوشی رو روبه‌روت بذار، از بغل دیده شو.';
});

$('durations').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn || state.running) return;
  state.duration = Number(btn.dataset.sec);
  document.querySelectorAll('#durations button').forEach((b) => b.classList.toggle('on', b === btn));
  $('clock').textContent = faClock(state.duration);
});

/* تست بدون دوربین: هر کلیک روی صحنه یا دکمه تست، یه تکرار شبیه‌سازی میکنه
   تا منطق شمارش و اعتبارسنجی بدون بدن واقعی هم قابل بررسی باشه */
$('testBtn').addEventListener('click', () => {
  state.testMode = !state.testMode;
  $('testBtn').textContent = state.testMode ? 'حالت تست روشنه — برای تکرار، روی صحنه بزن' : 'تست بدون دوربین';
  if (state.testMode) $('stageEmpty').style.display = 'none';
});
document.querySelector('.stage').addEventListener('click', () => {
  if (!state.testMode || !state.running) return;
  const ok = emitRep('me', 0.9, 0.9, 1000);
  $('myState').textContent = ok ? 'ثبت شد ✓' : 'قبول نشد';
  if (!ok) flag('خیلی سریع بود');
  setDepth(1);
  setTimeout(() => setDepth(0), 220);
});

$('clock').textContent = faClock(state.duration);
renderScores();
