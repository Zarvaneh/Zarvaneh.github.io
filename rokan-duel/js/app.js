import { CAMERA, DUEL, EXERCISES, POSE } from './config.js';
import { DuelValidator, REJECT, formatScore } from './validator.js';
import { ExerciseEngine, PoseRuntime } from './pose.js';
import { SimulatedOpponent } from './opponent.js';
import { SyntheticAthlete } from './simulator.js';
import { cueError, go, repClick, tick, unlockAudio, vibrate } from './audio.js';

const TEXT = Object.freeze({
  start: 'شروع',
  stop: 'توقف',
  again: 'دوباره',
  winner: 'برنده',
  tie: 'تساوی',
  perfect: 'عالی',
  deeper: 'پایین‌تر',
  fuller: 'کامل‌تر',
  back: 'کمر صاف',
  flat: 'افقی شو',
  deny: 'اجازه دوربین',
  nodevice: 'دوربین در دسترس نیست',
  modelFail: 'مدل در دسترس نیست',
  http: 'HTTP',
});

const CUE = Object.freeze({
  good: { text: TEXT.perfect, kind: 'good' },
  down: { text: TEXT.deeper, kind: 'hint' },
  complete: { text: TEXT.fuller, kind: 'hint' },
  back: { text: TEXT.back, kind: 'bad' },
  flat: { text: TEXT.flat, kind: 'hint' },
});

const MARKER_COLORS = Object.freeze({
  ink: '#EDEBE4',
  emerald: '#19C971',
  crimson: '#E1322B',
});

const el = (id) => document.getElementById(id);
const els = {
  app: el('app'),
  cam: el('cam'),
  markers: el('markers'),
  frame: el('frame'),
  gauge: el('gauge'),
  cue: el('cue'),
  cueText: el('cueText'),
  status: el('status'),
  statusText: el('statusText'),
  countNo: el('countNo'),
  scoreYou: el('scoreYou'),
  scoreOpp: el('scoreOpp'),
  clock: el('clock'),
  clockNo: el('clockNo'),
  pip: el('pip'),
  tugYou: el('tugYou'),
  tugOpp: el('tugOpp'),
  tugSplit: el('tugSplit'),
  modeBtns: Array.from(document.querySelectorAll('.mode')),
  primary: el('primary'),
  primaryLabel: el('primaryLabel'),
  simToggle: el('simToggle'),
  drawer: el('drawer'),
  drawerClose: el('drawerClose'),
  paceBtns: Array.from(document.querySelectorAll('.pace-btn')),
  fault: el('fault'),
  result: el('result'),
  resultTag: el('resultTag'),
  resYou: el('resYou'),
  resOpp: el('resOpp'),
  resYouForm: el('resYouForm'),
  resOppForm: el('resOppForm'),
  resYouSide: el('resYouSide'),
  resOppSide: el('resOppSide'),
};

const state = {
  phase: 'idle',
  mode: 'pushup',
  duration: DUEL.defaultDuration,
  sim: false,
  cam: 'idle',
  model: 'idle',
  runtime: null,
  engine: new ExerciseEngine('pushup'),
  athlete: new SyntheticAthlete('pushup'),
  validator: null,
  opponent: null,
  result: null,
  startedAt: 0,
  endsPerf: 0,
  countdownEndsPerf: 0,
  countdownShown: null,
  lastDetectPerf: 0,
  lastSimFramePerf: 0,
  playerSeq: 0,
  pendingCue: null,
  report: null,
  calStartPerf: null,
  calLastReadyPerf: null,
  calProgress: 0,
  orientBadSince: null,
  portrait: false,
  rotateBlocked: false,
  wakeLock: null,
  stream: null,
  simPaceIndex: DUEL.sim.defaultPaceIndex,
  faults: false,
  dpr: 1,
  alert: false,
  beatTimer: null,
  bumpTimer: null,
};

/* ---------- UI state renderers ---------- */

function setAlert(on) {
  if (state.alert === on) return;
  state.alert = on;
  els.app.classList.toggle('is-alert', on);
}

function renderPhase() {
  els.app.dataset.state = state.phase;
  els.primaryLabel.textContent =
    state.phase === 'idle' ? TEXT.start : state.phase === 'ended' ? TEXT.again : TEXT.stop;
  if (state.phase === 'idle') renderClock();
  else if (state.phase === 'countdown') els.clockNo.textContent = String(state.duration);
  else if (state.phase === 'ended') els.clockNo.textContent = '0';
  updateOrientation();
}

function renderClock() {
  els.clockNo.textContent = String(state.duration);
  els.clock.dataset.dur = String(state.duration);
}

function renderMode() {
  els.app.dataset.mode = state.mode;
  for (const btn of els.modeBtns) {
    btn.classList.toggle('is-active', btn.dataset.mode === state.mode);
  }
}

function renderSim() {
  els.app.dataset.sim = state.sim ? 'on' : 'off';
  els.simToggle.classList.toggle('is-on', state.sim);
  els.simToggle.setAttribute('aria-pressed', state.sim ? 'true' : 'false');
  els.drawer.hidden = !state.sim;
  for (const btn of els.paceBtns) {
    btn.classList.toggle('is-active', Number(btn.dataset.pace) === state.simPaceIndex);
  }
  els.fault.classList.toggle('is-on', state.faults);
  els.fault.setAttribute('aria-pressed', state.faults ? 'true' : 'false');
}

function renderScoreboard() {
  const v = state.validator;
  let you = 0;
  let opp = 0;
  if (v) {
    you = v.getScore('player').value;
    opp = v.getScore('opponent').value;
  }
  els.scoreYou.textContent = formatScore(state.mode, you);
  els.scoreOpp.textContent = formatScore(state.mode, opp);
  els.pip.classList.toggle('is-live', !!v);
  const total = you + opp;
  if (total > 0) {
    const share = you / total;
    els.tugYou.style.width = `${(share * 100).toFixed(2)}%`;
    els.tugOpp.style.width = `${((1 - share) * 100).toFixed(2)}%`;
    els.tugSplit.style.left = `${(share * 100).toFixed(2)}%`;
    els.tugSplit.classList.add('is-live');
  } else {
    els.tugYou.style.width = '0%';
    els.tugOpp.style.width = '0%';
    els.tugSplit.style.left = '50%';
    els.tugSplit.classList.remove('is-live');
  }
}

function renderResult(result) {
  if (!result) return;
  const you = result.scores.player;
  const opp = result.scores.opponent;
  const winner = result.winner;
  els.result.dataset.winner = winner;
  els.resultTag.textContent = winner === 'tie' ? TEXT.tie : TEXT.winner;
  els.resYou.textContent = formatScore(state.mode, you.value);
  els.resOpp.textContent = formatScore(state.mode, opp.value);
  els.resYouForm.textContent = `${Math.round(you.form * 100)}%`;
  els.resOppForm.textContent = `${Math.round(opp.form * 100)}%`;
  els.resYouSide.classList.toggle('is-win', winner === 'player');
  els.resYouSide.classList.toggle('is-lose', winner === 'opponent');
  els.resOppSide.classList.toggle('is-win', winner === 'opponent');
  els.resOppSide.classList.toggle('is-lose', winner === 'player');
}

function updateStatusChip() {
  let kind = '';
  let text = '';
  if (state.sim) {
    kind = '';
  } else if (!window.isSecureContext) {
    kind = 'http';
    text = TEXT.http;
  } else if (state.cam === 'denied') {
    kind = 'cam';
    text = TEXT.deny;
  } else if (state.cam === 'nodevice' || state.cam === 'error') {
    kind = 'cam';
    text = TEXT.nodevice;
  } else if (state.model === 'failed') {
    kind = 'model';
    text = TEXT.modelFail;
  }
  if (!kind) {
    els.status.hidden = true;
    els.status.dataset.kind = '';
    return;
  }
  els.status.hidden = false;
  els.status.dataset.kind = kind;
  els.statusText.textContent = text;
}

function updateOrientation() {
  const portrait = window.innerHeight > window.innerWidth;
  state.portrait = portrait;
  const needsLandscape = state.mode === 'pushup' || state.mode === 'plank';
  state.rotateBlocked =
    portrait && !state.sim && needsLandscape && state.phase === 'idle';
  els.app.dataset.orient = portrait ? 'portrait' : 'landscape';
  els.app.dataset.rotate = state.rotateBlocked ? 'on' : 'off';
  resizeCanvas();
}

function bumpScore() {
  els.scoreYou.classList.remove('is-bump');
  void els.scoreYou.offsetWidth;
  els.scoreYou.classList.add('is-bump');
  if (state.bumpTimer) clearTimeout(state.bumpTimer);
  state.bumpTimer = setTimeout(() => els.scoreYou.classList.remove('is-bump'), 220);
}

function beatPip() {
  els.pip.classList.remove('is-beat');
  void els.pip.offsetWidth;
  els.pip.classList.add('is-beat');
  if (state.beatTimer) clearTimeout(state.beatTimer);
  state.beatTimer = setTimeout(() => els.pip.classList.remove('is-beat'), 440);
}

function resetCalibration() {
  state.calStartPerf = null;
  state.calLastReadyPerf = null;
  state.calProgress = 0;
  state.orientBadSince = null;
}

/* ---------- camera & model ---------- */

async function startCamera() {
  if (!window.isSecureContext) {
    setCam('http');
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setCam('nodevice');
    return;
  }
  if (state.cam === 'live' || state.cam === 'requesting') return;
  setCam('requesting');
  try {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: CAMERA.facingMode,
          width: { ideal: CAMERA.width },
          height: { ideal: CAMERA.height },
          frameRate: { ideal: CAMERA.frameRate },
        },
      });
    } catch (err) {
      if (err && (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError')) {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: CAMERA.facingMode },
        });
      } else {
        throw err;
      }
    }
    state.stream = stream;
    els.cam.srcObject = stream;
    try {
      await els.cam.play();
    } catch (err) {
      /* autoplay is only a hint; the stream still drives detection */
    }
    setCam('live');
  } catch (err) {
    const name = err && err.name;
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
      setCam('denied');
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      setCam('nodevice');
    } else {
      setCam('error');
    }
  }
}

function setCam(next) {
  state.cam = next;
  els.app.dataset.cam = next;
  updateStatusChip();
}

function ensureRuntime() {
  if (!state.runtime) return;
  if (state.runtime.status === 'loading' || state.runtime.status === 'ready') return;
  state.runtime.load();
}

function retryAll() {
  if (state.cam !== 'live') startCamera();
  if (state.model === 'failed') ensureRuntime();
}

/* ---------- duel flow ---------- */

function setMode(mode) {
  if (!EXERCISES[mode] || mode === state.mode) return;
  if (state.phase === 'duel' || state.phase === 'countdown') return;
  if (state.phase === 'ended') resetToIdle();
  state.mode = mode;
  state.engine.setMode(mode);
  state.athlete.setMode(mode);
  state.report = null;
  state.validator = null;
  state.result = null;
  resetCalibration();
  renderMode();
  renderScoreboard();
  renderPhase();
  clearMarkers();
  tick();
}

function toggleDuration() {
  if (state.phase !== 'idle') return;
  const idx = DUEL.durations.indexOf(state.duration);
  state.duration = DUEL.durations[(idx + 1) % DUEL.durations.length];
  renderClock();
  tick();
  vibrate(10);
}

function startCountdown() {
  if (state.phase !== 'idle') return;
  state.phase = 'countdown';
  state.countdownEndsPerf = performance.now() + DUEL.countdownMs;
  state.countdownShown = null;
  state.pendingCue = null;
  state.engine.setRunning(false);
  resetCalibration();
  renderPhase();
  updateCountdown(performance.now());
  if (state.countdownShown == null) {
    state.countdownShown = 3;
    els.countNo.textContent = '3';
    tick();
    vibrate(12);
  }
}

function cancelCountdown() {
  if (state.phase !== 'countdown') return;
  state.phase = 'idle';
  state.countdownShown = null;
  resetCalibration();
  renderPhase();
}

function updateCountdown(now) {
  const remaining = state.countdownEndsPerf - now;
  if (remaining <= 0) {
    beginDuel(now);
    return;
  }
  const sec = Math.ceil(remaining / 1000);
  if (state.countdownShown !== sec) {
    state.countdownShown = sec;
    els.countNo.textContent = String(sec);
    els.countNo.classList.remove('is-pop');
    void els.countNo.offsetWidth;
    els.countNo.classList.add('is-pop');
    tick();
    vibrate(12);
  }
}

function beginDuel(nowPerf) {
  state.phase = 'duel';
  const startedAt = Date.now();
  state.startedAt = startedAt;
  state.endsPerf = nowPerf + state.duration * 1000;
  state.validator = new DuelValidator({
    mode: state.mode,
    durationMs: state.duration * 1000,
    startedAt,
    clockSkewMs: DUEL.clockSkewMs,
  });
  state.playerSeq = 0;
  state.pendingCue = null;
  state.opponent = new SimulatedOpponent({
    mode: state.mode,
    validator: state.validator,
    startedAt,
    durationMs: state.duration * 1000,
    onEvent: onOpponentEvent,
  });
  state.opponent.start();
  state.engine.setRunning(true, nowPerf);
  state.athlete.reset();
  renderPhase();
  renderScoreboard();
  go();
  vibrate(40);
  requestWakeLock();
}

function finishDuel() {
  if (state.phase !== 'duel') return;
  if (state.mode === 'plank') {
    const residual = state.engine.flush();
    if (residual) submitPlayerEvent(residual);
  }
  state.engine.setRunning(false, performance.now());
  if (state.opponent) state.opponent.stop();
  const result = state.validator.result();
  state.result = result;
  state.phase = 'ended';
  state.pendingCue = null;
  releaseWakeLock();
  renderPhase();
  renderResult(result);
  renderScoreboard();
  setAlert(false);
  vibrate(30);
}

function resetToIdle() {
  state.phase = 'idle';
  state.validator = null;
  state.opponent = null;
  state.result = null;
  state.playerSeq = 0;
  state.pendingCue = null;
  state.report = null;
  state.alert = false;
  els.app.classList.remove('is-alert');
  state.engine.setMode(state.mode);
  state.athlete.reset();
  resetCalibration();
  els.result.dataset.winner = 'none';
  renderPhase();
  renderScoreboard();
  clearMarkers();
  els.gauge.dataset.state = 'off';
  els.cue.dataset.kind = 'none';
  els.cueText.textContent = '';
}

function onPrimary() {
  unlockAudio();
  if (state.phase === 'idle') {
    if (state.rotateBlocked) return;
    if (state.sim) {
      startCountdown();
      return;
    }
    if (state.cam !== 'live' || state.model !== 'ready') {
      retryAll();
      return;
    }
    startCountdown();
  } else if (state.phase === 'countdown') {
    cancelCountdown();
  } else if (state.phase === 'duel') {
    finishDuel();
  } else if (state.phase === 'ended') {
    resetToIdle();
  }
}

async function requestWakeLock() {
  try {
    if (navigator.wakeLock && document.visibilityState === 'visible') {
      state.wakeLock = await navigator.wakeLock.request('screen');
    }
  } catch (err) {
    state.wakeLock = null;
  }
}

function releaseWakeLock() {
  try {
    if (state.wakeLock) state.wakeLock.release();
  } catch (err) {
    /* ignore */
  }
  state.wakeLock = null;
}

/* ---------- events from pose / simulator / opponent ---------- */

function setPendingCue(kind, now) {
  state.pendingCue = { kind, until: now + 780 };
}

function submitPlayerEvent(payload) {
  const validator = state.validator;
  if (!validator) return;
  state.playerSeq += 1;
  const now = Date.now();
  const event = {
    seq: state.playerSeq,
    player: 'player',
    mode: state.mode,
    tClient: now,
    depth: payload.depth,
    form: payload.form,
    durationMs: Math.max(1, Math.round(payload.durationMs)),
  };
  const res = validator.validate(event, now);
  if (res.accepted) {
    if (state.mode !== 'plank') {
      setPendingCue('good', performance.now());
      repClick();
      vibrate(25);
    }
    bumpScore();
    renderScoreboard();
    return;
  }
  if (res.reason === REJECT.FORM) {
    setPendingCue('back', performance.now());
    cueError();
  } else if (res.reason === REJECT.DEPTH) {
    setPendingCue('down', performance.now());
    cueError();
  }
}

function onOpponentEvent(event, result) {
  if (!result || !result.accepted) return;
  renderScoreboard();
  beatPip();
}

function updateCalibration(report, now) {
  if (report.ready && !report.blocked) {
    if (state.calStartPerf == null) state.calStartPerf = now;
    state.calLastReadyPerf = now;
    state.calProgress = Math.min(1, (now - state.calStartPerf) / DUEL.calibrateHoldMs);
    if (state.calProgress >= 1) {
      resetCalibration();
      startCountdown();
    }
    return;
  }
  if (state.calStartPerf == null) return;
  if (state.calLastReadyPerf != null && now - state.calLastReadyPerf <= DUEL.calibrateLossGraceMs) {
    state.calProgress = Math.min(
      1,
      (state.calLastReadyPerf - state.calStartPerf) / DUEL.calibrateHoldMs,
    );
    return;
  }
  resetCalibration();
}

function handleReport(report, now) {
  state.report = report;
  if (state.phase === 'idle' && !state.sim && state.cam === 'live' && state.model === 'ready' && !state.rotateBlocked) {
    updateCalibration(report, now);
  }
  if (state.phase === 'duel') {
    if (report.rep) submitPlayerEvent(report.rep);
    else if (report.chunk) submitPlayerEvent(report.chunk);
  }
}

/* ---------- main loop ---------- */

function processSimFrame(now) {
  if (now - state.lastSimFramePerf < 29) return;
  state.lastSimFramePerf = now;
  const frame = state.athlete.frame(now, {
    running: state.phase === 'duel',
    paceMs: DUEL.sim.paces[state.simPaceIndex],
    faultActive: state.faults,
    faultsEvery: DUEL.sim.faultsEvery,
  });
  handleReport(state.engine.pushFrame(frame), now);
}

function processCameraFrame(now) {
  if (state.cam !== 'live' || state.model !== 'ready') {
    if (!state.sim) state.report = null;
    return;
  }
  if (state.phase === 'ended') return;
  if (state.rotateBlocked) return;
  if (els.cam.readyState < 2 || !els.cam.videoWidth) return;
  const interval = Math.max(CAMERA.minDetectIntervalMs, state.runtime.costMs * 1.15);
  if (now - state.lastDetectPerf < interval) return;
  state.lastDetectPerf = now;
  const det = state.runtime.detect(els.cam, now);
  const aspect =
    els.cam.videoWidth && els.cam.videoHeight
      ? els.cam.videoWidth / els.cam.videoHeight
      : POSE.defaultAspect;
  const frame = det
    ? { t: now, landmarks: det.landmarks, world: det.world, aspect }
    : { t: now, landmarks: null, world: null, aspect };
  handleReport(state.engine.pushFrame(frame), now);
}

function loop(now) {
  requestAnimationFrame(loop);
  if (state.phase === 'countdown') updateCountdown(now);
  if (state.phase === 'duel') {
    const remaining = Math.max(0, state.endsPerf - now);
    const sec = String(Math.ceil(remaining / 1000));
    if (els.clockNo.textContent !== sec) els.clockNo.textContent = sec;
    if (remaining <= 0) {
      finishDuel();
    }
  }
  const simFrames =
    state.sim && (state.phase === 'idle' || state.phase === 'countdown' || state.phase === 'duel');
  if (simFrames) processSimFrame(now);
  else processCameraFrame(now);
  paintOverlay(now);
}

/* ---------- overlay paint ---------- */

function resizeCanvas() {
  const canvas = els.markers;
  const w = canvas.clientWidth || els.app.clientWidth || 1;
  const h = canvas.clientHeight || els.app.clientHeight || 1;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  state.dpr = dpr;
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
}

function clearMarkers() {
  const canvas = els.markers;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function drawMarkers(report) {
  const canvas = els.markers;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!report || !report.visible || !report.markers || report.markers.length === 0) return;

  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  if (!cw || !ch) return;

  let vw = 640;
  let vh = 480;
  if (!state.sim && els.cam.videoWidth && els.cam.videoHeight) {
    vw = els.cam.videoWidth;
    vh = els.cam.videoHeight;
  }
  const scale = Math.max(cw / vw, ch / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const ox = (cw - dw) / 2;
  const oy = (ch - dh) / 2;

  let color = MARKER_COLORS.ink;
  if (state.phase === 'duel' && report.paused) color = MARKER_COLORS.crimson;
  else if (state.phase === 'duel' && report.visible && !report.formOk) color = MARKER_COLORS.crimson;
  else if (report.gaugeValid) color = MARKER_COLORS.emerald;

  ctx.scale(state.dpr, state.dpr);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  for (const m of report.markers) {
    const x = ox + (1 - m.x) * dw;
    const y = oy + m.y * dh;
    if (x < -20 || x > cw + 20 || y < -20 || y > ch + 20) continue;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 12, y);
    ctx.lineTo(x - 9.5, y);
    ctx.moveTo(x + 9.5, y);
    ctx.lineTo(x + 12, y);
    ctx.moveTo(x, y - 12);
    ctx.lineTo(x, y - 9.5);
    ctx.moveTo(x, y + 9.5);
    ctx.lineTo(x, y + 12);
    ctx.stroke();
  }
}

function paintOverlay(now) {
  const report = state.report;
  const showSource = state.sim || state.cam === 'live';

  // depth gauge
  let fill = 0;
  let gstate = 'off';
  if (showSource && !state.rotateBlocked && state.phase !== 'ended') {
    if (report) {
      fill = report.gauge || 0;
      if (state.phase === 'duel') {
        if (state.mode === 'plank' && (report.paused || report.locked)) gstate = 'warn';
        else if (state.mode !== 'plank' && report.visible && !report.formOk) gstate = 'warn';
        else gstate = report.gaugeValid ? 'valid' : 'active';
      } else {
        gstate = report.gaugeValid ? 'valid' : 'idle';
      }
    } else {
      gstate = 'idle';
    }
  }
  els.gauge.style.setProperty('--fill', Math.max(0, Math.min(1, fill)).toFixed(3));
  els.gauge.dataset.state = gstate;

  // framing brackets + calibration bar
  els.frame.style.setProperty('--cal', state.calProgress.toFixed(3));
  const ready = !!(report && report.ready && (state.phase === 'idle' || state.phase === 'countdown'));
  els.frame.classList.toggle('is-ready', ready);

  // markers
  const drawable =
    showSource && !state.rotateBlocked && state.phase !== 'ended' && report && report.visible;
  if (drawable) drawMarkers(report);
  else clearMarkers();

  // form cue
  let cue = null;
  if (state.phase === 'duel') {
    if (state.pendingCue && now < state.pendingCue.until) {
      cue = CUE[state.pendingCue.kind];
    } else if (report && report.cue && now < report.cue.until) {
      cue = CUE[report.cue.code];
    }
  } else if (
    state.phase === 'idle' &&
    !state.rotateBlocked &&
    showSource &&
    report &&
    report.visible &&
    !report.orientationOk &&
    (state.mode === 'pushup' || state.mode === 'plank')
  ) {
    if (state.orientBadSince == null) state.orientBadSince = now;
    if (now - state.orientBadSince > 800) cue = CUE.flat;
  } else {
    state.orientBadSince = null;
  }
  if (state.phase !== 'idle') state.orientBadSince = null;
  if (cue) {
    if (els.cue.dataset.kind !== cue.kind) els.cue.dataset.kind = cue.kind;
    if (els.cueText.textContent !== cue.text) els.cueText.textContent = cue.text;
  } else if (els.cue.dataset.kind !== 'none') {
    els.cue.dataset.kind = 'none';
    els.cueText.textContent = '';
  }

  // red frame alert
  let alert = false;
  if (state.phase === 'duel' && report) {
    if (report.blocked) alert = true;
    if (state.mode === 'plank' && (report.paused || report.locked)) alert = true;
  }
  setAlert(alert);
}

/* ---------- simulator controls ---------- */

function openSim() {
  if (state.phase === 'duel' || state.phase === 'countdown') return;
  if (state.phase === 'ended') resetToIdle();
  state.sim = true;
  state.engine.setMode(state.mode);
  state.athlete.setMode(state.mode);
  state.report = null;
  resetCalibration();
  renderSim();
  updateStatusChip();
  updateOrientation();
  renderScoreboard();
  clearMarkers();
}

function closeSim() {
  state.sim = false;
  state.engine.setMode(state.mode);
  state.athlete.reset();
  state.report = null;
  resetCalibration();
  renderSim();
  updateStatusChip();
  updateOrientation();
  renderScoreboard();
  clearMarkers();
}

function toggleSim() {
  if (state.phase === 'duel' || state.phase === 'countdown') return;
  if (state.sim) closeSim();
  else openSim();
  tick();
}

function onResize() {
  updateOrientation();
  clearMarkers();
}

/* ---------- wiring ---------- */

function bindEvents() {
  for (const btn of els.modeBtns) {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  }
  els.clock.addEventListener('click', toggleDuration);
  els.primary.addEventListener('click', onPrimary);
  els.status.addEventListener('click', () => {
    unlockAudio();
    retryAll();
  });
  els.simToggle.addEventListener('click', () => {
    unlockAudio();
    toggleSim();
  });
  els.drawerClose.addEventListener('click', () => {
    if (state.phase === 'duel' || state.phase === 'countdown') return;
    closeSim();
    tick();
  });
  for (const btn of els.paceBtns) {
    btn.addEventListener('click', () => {
      state.simPaceIndex = Number(btn.dataset.pace);
      renderSim();
      tick();
    });
  }
  els.fault.addEventListener('click', () => {
    state.faults = !state.faults;
    renderSim();
    tick();
  });
  const onResizeEvent = () => onResize();
  window.addEventListener('resize', onResizeEvent);
  window.addEventListener('orientationchange', () => setTimeout(onResizeEvent, 60));
  window.addEventListener(
    'pointerdown',
    () => {
      unlockAudio();
    },
    { passive: true },
  );
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.phase === 'duel' && !state.wakeLock) {
      requestWakeLock();
    }
  });
}

function init() {
  bindEvents();
  state.runtime = new PoseRuntime({
    onState: (status) => {
      state.model = status;
      updateStatusChip();
    },
  });
  renderMode();
  renderClock();
  renderSim();
  renderPhase();
  renderScoreboard();
  updateStatusChip();
  onResize();
  ensureRuntime();
  startCamera();
  requestAnimationFrame(loop);
}

init();
