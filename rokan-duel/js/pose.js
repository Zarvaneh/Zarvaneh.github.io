// Pose runtime and movement analysis for ROKAN.
// Angle math, smoothing and the rep/plank state machines are DOM-free so
// they can run in Node tests; PoseRuntime is the browser-only MediaPipe layer.

import { EXERCISES, POSE, LOAD } from './config.js';

export const LM = Object.freeze({
  nose: 0,
  shoulderL: 11,
  shoulderR: 12,
  elbowL: 13,
  elbowR: 14,
  wristL: 15,
  wristR: 16,
  hipL: 23,
  hipR: 24,
  kneeL: 25,
  kneeR: 26,
  ankleL: 27,
  ankleR: 28,
});

export const SIDE_INDEX = Object.freeze({
  L: Object.freeze({
    shoulder: 11,
    elbow: 13,
    wrist: 15,
    hip: 23,
    knee: 25,
    ankle: 27,
  }),
  R: Object.freeze({
    shoulder: 12,
    elbow: 14,
    wrist: 16,
    hip: 24,
    knee: 26,
    ankle: 28,
  }),
});

const CHANNELS = Object.freeze({
  pushup: ['elbow', 'align', 'horiz'],
  squat: ['knee', 'hip', 'lean', 'ratio'],
  plank: ['align', 'knee', 'horiz'],
});

const SIDE_SWITCH_MARGIN = 0.12;
const PUSHUP_TORSO_HORIZ_MAX_DEG = 45;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function angleAt(a, b, c) {
  if (!a || !b || !c) return null;
  const ax = a.x - b.x;
  const ay = a.y - b.y;
  const az = (a.z || 0) - (b.z || 0);
  const cx = c.x - b.x;
  const cy = c.y - b.y;
  const cz = (c.z || 0) - (b.z || 0);
  const m1 = Math.hypot(ax, ay, az);
  const m2 = Math.hypot(cx, cy, cz);
  if (m1 < 1e-6 || m2 < 1e-6) return null;
  const cos = clamp((ax * cx + ay * cy + az * cz) / (m1 * m2), -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

export function horizontalAngle(a, b) {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  if (dx < 1e-6 && dy < 1e-6) return 90;
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

export function leanFromVertical(a, b) {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  if (dx < 1e-6 && dy < 1e-6) return 0;
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

export class Ema {
  constructor(alpha = 0.35) {
    this.alpha = alpha;
    this.value = null;
  }
  next(v) {
    if (!Number.isFinite(v)) return this.value;
    this.value = this.value == null ? v : this.value + this.alpha * (v - this.value);
    return this.value;
  }
  reset() {
    this.value = null;
  }
}

export class ExerciseEngine {
  constructor(mode = 'pushup', options = {}) {
    this.alpha = options.emaAlpha ?? POSE.emaAlpha;
    this.debounceFrames = options.debounceFrames ?? POSE.debounceFrames;
    this.visMeanMin = options.visibilityMeanMin ?? POSE.visibilityMeanMin;
    this.visJointMin = options.visibilityJointMin ?? POSE.visibilityJointMin;
    this.lowVisLimit = options.lowVisibilityFrames ?? POSE.lowVisibilityFrames;
    this.bboxJumpLimit = options.bboxJumpRatio ?? POSE.bboxJumpRatio;
    this.staticResetMs = options.staticResetMs ?? POSE.staticResetMs;
    this.motionEps = options.motionEps ?? POSE.motionEps;
    this.aspect = options.aspect ?? POSE.defaultAspect;
    this.ema = {};
    this.setMode(mode);
  }

  setMode(mode) {
    this.mode = mode;
    this.cfg = EXERCISES[mode];
    this.ema = {};
    for (const name of CHANNELS[mode]) this.ema[name] = new Ema(this.alpha);
    this.reset();
  }

  reset() {
    this.lowVisFrames = 0;
    this.blocked = false;
    this.prevBbox = null;
    this.prevPts = null;
    this.motionEma = 0;
    this.staticMs = 0;
    this.lastT = null;
    this.side = null;
    this.running = false;
    this.cue = null;
    this.badFormFrames = 0;
    this.phase = 'unknown';
    this.deb = { up: 0, down: 0 };
    this._upRef = 0;
    this._downRef = 0;
    this._clearCycle();
    this._clearPlank();
    for (const e of Object.values(this.ema)) e.reset();
  }

  _clearCycle() {
    this.cycleActive = false;
    this.cycleStartT = 0;
    this.reachedDown = false;
    this.cycleFrames = 0;
    this.cycleGoodFrames = 0;
    this.minAngle = 180;
    this.riseArmed = false;
  }

  _clearPlank() {
    this.plankMs = 0;
    this.plankFormNum = 0;
    this.plankBadSince = null;
    this.plankLocked = false;
    this.plankLastT = null;
  }

  setRunning(running, now = null) {
    if (running === this.running) return;
    this.running = running;
    this._clearCycle();
    this._clearPlank();
    this.cue = null;
    this.badFormFrames = 0;
    this.deb = { up: 0, down: 0 };
    if (running && now != null) this.plankLastT = now;
  }

  flush() {
    const report = { chunk: null };
    if (this.mode === 'plank') this._flushPlank(report);
    this._clearCycle();
    return report.chunk;
  }

  _emitCue(code, ms, t) {
    this.cue = { code, until: t + ms };
  }

  _cueFor(t) {
    return this.cue && t < this.cue.until ? this.cue : null;
  }

  _chooseSide(landmarks) {
    const valid = {};
    for (const s of ['L', 'R']) {
      const idx = SIDE_INDEX[s];
      let sum = 0;
      let min = 1;
      let ok = true;
      for (const j of this.cfg.keyJoints) {
        const lm = landmarks[idx[j]];
        if (!lm || !Number.isFinite(lm.x) || !Number.isFinite(lm.y)) {
          ok = false;
          break;
        }
        const v = Number.isFinite(lm.visibility) ? lm.visibility : 0;
        sum += v;
        if (v < min) min = v;
      }
      if (!ok) continue;
      const mean = sum / this.cfg.keyJoints.length;
      if (mean >= this.visMeanMin && min >= this.visJointMin) {
        valid[s] = mean;
      }
    }
    const sides = ['L', 'R'].filter((s) => valid[s] != null);
    if (sides.length === 0) return null;
    if (this.side && valid[this.side] != null) {
      const other = this.side === 'L' ? 'R' : 'L';
      if (valid[other] == null) return this.side;
      return valid[other] >= valid[this.side] + SIDE_SWITCH_MARGIN ? other : this.side;
    }
    return sides.reduce((best, s) => (valid[s] > valid[best] ? s : best), sides[0]);
  }

  _worldUsable(world) {
    if (!Array.isArray(world) || world.length < 29) return false;
    for (const j of this.cfg.keyJoints) {
      let found = false;
      for (const s of ['L', 'R']) {
        const p = world[SIDE_INDEX[s][j]];
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
          found = true;
          break;
        }
      }
      if (!found) return false;
    }
    return true;
  }

  _noPerson(t, report) {
    this.lowVisFrames += 1;
    const wasBlocked = this.blocked;
    this.blocked = this.lowVisFrames > this.lowVisLimit;
    report.blocked = this.blocked;
    if (this.blocked) {
      if (!wasBlocked) {
        this._clearCycle();
        for (const e of Object.values(this.ema)) e.reset();
        this.prevPts = null;
        this.prevBbox = null;
        this.plankLastT = null;
        if (this.mode === 'plank' && this.plankMs >= this.cfg.minChunkMs) {
          this._flushPlank(report);
        }
      }
      this.staticMs = 0;
      this.motionEma = 0;
    }
    report.paused = this.blocked || this.plankLocked;
    report.locked = this.plankLocked;
    report.cue = this._cueFor(t);
    report.staticMs = this.staticMs;
    return report;
  }

  _flushPlank(report) {
    const c = this.cfg;
    const ms = Math.round(this.plankMs);
    if (ms >= c.minChunkMs) {
      const durationMs = Math.min(c.maxChunkMs, ms);
      report.chunk = {
        durationMs,
        depth: c.depth,
        form: this.plankMs > 0 ? clamp(this.plankFormNum / this.plankMs, 0, 1) : 0,
      };
    }
    this.plankMs = 0;
    this.plankFormNum = 0;
  }

  _stepReps(t, report, angle, condUp, condDown, departureBand, partialBand, formFrameOk) {
    const deb = this.deb;
    deb.up = condUp ? deb.up + 1 : 0;
    deb.down = condDown ? deb.down + 1 : 0;
    const upStable = deb.up >= this.debounceFrames;
    const downStable = deb.down >= this.debounceFrames;

    if (this.cycleActive) {
      this.cycleFrames += 1;
      if (formFrameOk) this.cycleGoodFrames += 1;
      if (angle < this.minAngle) this.minAngle = angle;
    }

    if (this.phase === 'unknown') {
      if (upStable) this.phase = 'up';
      else if (downStable) this.phase = 'down';
      return;
    }

    if (this.phase === 'up') {
      if (!this.cycleActive && angle < this._upRef - departureBand) {
        this.cycleActive = true;
        this.cycleStartT = t;
        this.reachedDown = false;
        this.cycleFrames = 1;
        this.cycleGoodFrames = formFrameOk ? 1 : 0;
        this.minAngle = angle;
        this.riseArmed = false;
      }
      if (downStable) {
        this.phase = 'down';
        deb.up = 0;
        this.riseArmed = false;
        if (this.cycleActive) this.reachedDown = true;
      } else if (this.cycleActive && !this.reachedDown && angle >= this._upRef) {
        this._emitCue('down', 900, t);
        this._clearCycle();
      }
      return;
    }

    // phase === 'down'
    if (this.cycleActive) {
      if (angle > this._downRef + partialBand) this.riseArmed = true;
      else if (this.riseArmed && angle < this._downRef + partialBand * 0.55) {
        this._emitCue('complete', 900, t);
        this.riseArmed = false;
      }
    }
    if (upStable) {
      this.phase = 'up';
      deb.down = 0;
      this.riseArmed = false;
      if (this.cycleActive && this.reachedDown) {
        const durationMs = t - this.cycleStartT;
        if (durationMs > 0 && durationMs <= this.cfg.maxRepMs) {
          report.rep = {
            durationMs,
            depth: clamp((this._upRef - this.minAngle) / (this._upRef - this._downRef), 0, 1),
            form: this.cycleFrames > 0 ? this.cycleGoodFrames / this.cycleFrames : 0,
          };
        }
      }
      this._clearCycle();
    }
  }

  pushFrame(frame) {
    const t = frame.t;
    const dt = this.lastT == null ? 0 : Math.max(0, t - this.lastT);
    this.lastT = t;
    const report = {
      t,
      visible: false,
      blocked: false,
      orientationOk: false,
      ready: false,
      gauge: 0,
      gaugeValid: false,
      formOk: false,
      paused: false,
      locked: false,
      rep: null,
      chunk: null,
      markers: [],
      side: null,
      cue: null,
      staticMs: 0,
    };

    const landmarks = frame.landmarks;
    if (!Array.isArray(landmarks) || landmarks.length < 29) {
      return this._noPerson(t, report);
    }
    const side = this._chooseSide(landmarks);
    if (!side) return this._noPerson(t, report);

    if (this.blocked) {
      this.blocked = false;
      this.plankLastT = null;
    }
    this.lowVisFrames = 0;
    const idx = SIDE_INDEX[side];
    report.visible = true;
    report.side = side;

    if (this.side !== side) {
      const preserveCycle = this.cycleActive;
      this.side = side;
      for (const e of Object.values(this.ema)) e.reset();
      this.prevBbox = null;
      this.prevPts = null;
      if (!preserveCycle) this._clearCycle();
    }

    // Reject sudden framing cuts before they reach the state machines.
    let minX = 1;
    let minY = 1;
    let maxX = 0;
    let maxY = 0;
    for (const j of this.cfg.keyJoints) {
      const p = landmarks[idx[j]];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const bbox = {
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      w: maxX - minX,
      h: maxY - minY,
    };
    let jumped = false;
    if (this.prevBbox) {
      const pb = this.prevBbox;
      const dc = Math.max(Math.abs(bbox.cx - pb.cx), Math.abs(bbox.cy - pb.cy));
      const dw = Math.abs(bbox.w - pb.w) / Math.max(pb.w, 0.06);
      const dh = Math.abs(bbox.h - pb.h) / Math.max(pb.h, 0.06);
      if (dc > this.bboxJumpLimit || dw > this.bboxJumpLimit || dh > this.bboxJumpLimit) {
        jumped = true;
      }
    }
    this.prevBbox = bbox;
    if (jumped) {
      this._clearCycle();
      for (const e of Object.values(this.ema)) e.reset();
      report.jumped = true;
      report.cue = this._cueFor(t);
      report.paused = this.plankLocked;
      report.locked = this.plankLocked;
      return report;
    }

    // Motion energy: hold long enough and any partial rep cycle is discarded.
    let motion = 0;
    if (this.prevPts) {
      for (const j of this.cfg.keyJoints) {
        const p = landmarks[idx[j]];
        motion += Math.abs(p.x - this.prevPts[j].x) + Math.abs(p.y - this.prevPts[j].y);
      }
      motion /= this.cfg.keyJoints.length;
      this.motionEma = this.motionEma * 0.9 + motion * 0.1;
    }
    this.prevPts = {};
    for (const j of this.cfg.keyJoints) {
      const p = landmarks[idx[j]];
      this.prevPts[j] = { x: p.x, y: p.y };
    }
    if (this.motionEma < this.motionEps) this.staticMs += dt;
    else this.staticMs = 0;
    if (this.staticMs >= this.staticResetMs) {
      if (this.cycleActive) this._clearCycle();
      report.frozen = true;
    }
    report.staticMs = this.staticMs;

    report.markers = this.cfg.markerJoints.map((j) => {
      const p = landmarks[idx[j]];
      return { x: p.x, y: p.y };
    });

    const useWorld = this._worldUsable(frame.world);
    const world = useWorld ? frame.world : null;
    const aspect = frame.aspect || this.aspect;
    const pt = (j) => {
      if (world) {
        const w = world[idx[j]];
        return { x: w.x, y: w.y, z: w.z || 0 };
      }
      const n = landmarks[idx[j]];
      return { x: n.x * aspect, y: n.y, z: (n.z || 0) * aspect };
    };

    if (this.mode === 'pushup') {
      const c = this.cfg;
      const S = pt('shoulder');
      const E = pt('elbow');
      const W = pt('wrist');
      const H = pt('hip');
      const ankleLm = landmarks[idx.ankle];
      const ankleVisible =
        !!ankleLm &&
        Number.isFinite(ankleLm.x) &&
        Number.isFinite(ankleLm.y) &&
        (Number.isFinite(ankleLm.visibility) ? ankleLm.visibility : 0) >= this.visJointMin;
      const A = ankleVisible ? pt('ankle') : null;
      const rawElbow = angleAt(S, E, W);
      const rawAlign = ankleVisible ? angleAt(S, H, A) : null;
      if (rawElbow == null || (ankleVisible && rawAlign == null)) return this._incomplete(t, report);
      const elbow = this.ema.elbow.next(rawElbow);
      let align = null;
      let horiz;
      if (ankleVisible) {
        align = this.ema.align.next(rawAlign);
        horiz = this.ema.horiz.next(horizontalAngle(S, A));
      } else {
        this.ema.align.reset();
        horiz = this.ema.horiz.next(horizontalAngle(S, H));
      }

      const orientationOk = ankleVisible
        ? horiz <= c.horizontalMaxDeg
        : horiz <= PUSHUP_TORSO_HORIZ_MAX_DEG;
      const alignOk = ankleVisible
        ? align >= c.alignment.min && align <= c.alignment.max
        : true;
      const formFrameOk = alignOk && orientationOk;
      const condUp = elbow >= c.angles.up;
      const condDown = elbow <= c.angles.down;

      this._upRef = c.angles.up;
      this._downRef = c.angles.down;
      this._stepReps(
        t,
        report,
        elbow,
        condUp,
        condDown,
        c.angles.departureBand,
        c.partialBand,
        formFrameOk,
      );

      report.orientationOk = orientationOk;
      report.formOk = formFrameOk;
      report.gauge = clamp((c.angles.up - elbow) / (c.angles.up - c.angles.down), 0, 1);
      report.gaugeValid = elbow <= c.angles.down;
      report.ready = this.phase === 'up' && condUp && alignOk && orientationOk;
      if (!formFrameOk && (this.cycleActive || this.running)) {
        this.badFormFrames += 1;
        if (this.badFormFrames >= 4) this._emitCue('back', 600, t);
      } else {
        this.badFormFrames = 0;
      }
    } else if (this.mode === 'squat') {
      const c = this.cfg;
      const S = pt('shoulder');
      const H = pt('hip');
      const K = pt('knee');
      const A = pt('ankle');
      const rawKnee = angleAt(H, K, A);
      const rawHip = angleAt(S, H, K);
      if (rawKnee == null || rawHip == null) return this._incomplete(t, report);
      const knee = this.ema.knee.next(rawKnee);
      const hip = this.ema.hip.next(rawHip);
      const lean = this.ema.lean.next(leanFromVertical(S, H));
      const dyK = A.y - K.y;
      const rawRatio = Math.abs(dyK) > 1e-6 ? (H.y - K.y) / dyK : -1;
      const ratio = this.ema.ratio.next(rawRatio);

      const kneeProgress = clamp((c.angles.up - knee) / (c.angles.up - c.angles.down), 0, 1);
      const hipProgress = clamp(
        (ratio - c.hipRatioRef) / (c.hipRatioMin - c.hipRatioRef),
        0,
        1,
      );
      const condUp = knee >= c.angles.up && hip >= c.angles.hipUp;
      const condDown = knee <= c.angles.down && ratio >= c.hipRatioMin;
      const formFrameOk = lean <= c.torsoLeanMaxDeg;

      this._upRef = c.angles.up;
      this._downRef = c.angles.down;
      this._stepReps(
        t,
        report,
        knee,
        condUp,
        condDown,
        c.angles.departureBand,
        c.partialBand,
        formFrameOk,
      );

      report.orientationOk = true;
      report.formOk = formFrameOk;
      report.gauge = Math.min(kneeProgress, hipProgress);
      report.gaugeValid = condDown;
      report.ready = this.phase === 'up' && condUp && formFrameOk;
      if (!formFrameOk && (this.cycleActive || this.running)) {
        this.badFormFrames += 1;
        if (this.badFormFrames >= 4) this._emitCue('back', 600, t);
      } else {
        this.badFormFrames = 0;
      }
    } else {
      // plank
      const c = this.cfg;
      const S = pt('shoulder');
      const H = pt('hip');
      const K = pt('knee');
      const A = pt('ankle');
      const rawAlign = angleAt(S, H, A);
      const rawKnee = angleAt(H, K, A);
      if (rawAlign == null || rawKnee == null) return this._incomplete(t, report);
      const align = this.ema.align.next(rawAlign);
      const knee = this.ema.knee.next(rawKnee);
      const horiz = this.ema.horiz.next(horizontalAngle(S, A));
      const alignOk = align >= c.alignment.min && align <= c.alignment.max;
      const kneeOk = knee >= c.kneeMin;
      const orientationOk = horiz <= c.horizontalMaxDeg;
      const formOk = alignOk && kneeOk && orientationOk;

      report.orientationOk = orientationOk;
      report.formOk = formOk;
      report.ready = formOk;
      report.gaugeValid = formOk;

      if (this.running) {
        const last = this.plankLastT == null ? t : this.plankLastT;
        const step = clamp(t - last, 0, 100);
        this.plankLastT = t;

        if (this.plankLocked) {
          report.locked = true;
          report.paused = true;
          this._emitCue('back', 500, t);
        } else {
          if (formOk) {
            this.plankBadSince = null;
          } else if (this.plankBadSince == null) {
            this.plankBadSince = t;
          }
          const badFor = this.plankBadSince == null ? 0 : t - this.plankBadSince;
          if (!formOk && badFor > c.lockMs) {
            this.plankLocked = true;
            this._flushPlank(report);
            report.locked = true;
            report.paused = true;
            this._emitCue('back', 500, t);
          } else {
            const inGrace = !formOk && badFor <= c.graceMs;
            if (formOk || inGrace) {
              this.plankMs += step;
              if (formOk) this.plankFormNum += step;
              else this._emitCue('back', 600, t);
              if (this.plankMs >= c.chunkMs - 0.5) this._flushPlank(report);
            } else {
              report.paused = true;
              this._emitCue('back', 500, t);
            }
            const badNow = !formOk && this.plankBadSince != null;
            report.paused = report.paused || (badNow && badFor > c.graceMs) || this.plankLocked;
            report.locked = this.plankLocked;
          }
        }
        report.gauge = clamp(this.plankMs / c.chunkMs, 0, 1);
      } else {
        report.gauge = 0;
      }
    }

    report.cue = this._cueFor(t);
    report.staticMs = this.staticMs;
    return report;
  }

  _incomplete(t, report) {
    report.gauge = 0;
    report.cue = this._cueFor(t);
    return report;
  }
}

export class PoseRuntime {
  constructor({ onState = null } = {}) {
    this.onState = onState;
    this.landmarker = null;
    this.status = 'idle';
    this.source = null;
    this.modelUrl = null;
    this.delegate = null;
    this.costMs = 0;
    this.lastTs = 0;
    this.error = null;
    this._loadPromise = null;
  }

  _set(status) {
    this.status = status;
    if (this.onState) this.onState(status, this);
  }

  load() {
    if (this.status === 'ready') return Promise.resolve(true);
    if (this._loadPromise) return this._loadPromise;
    this._set('loading');
    this._loadPromise = this._doLoad()
      .then(() => {
        this._set('ready');
        return true;
      })
      .catch((err) => {
        this.error = err;
        this._set('failed');
        return false;
      })
      .finally(() => {
        this._loadPromise = null;
      });
    return this._loadPromise;
  }

  async _doLoad() {
    const withTimeout = (promise, ms, label) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`${label} timeout`)), ms);
        Promise.resolve(promise).then(
          (value) => {
            clearTimeout(timer);
            resolve(value);
          },
          (err) => {
            clearTimeout(timer);
            reject(err);
          },
        );
      });

    const base = typeof document !== 'undefined' ? document.baseURI : undefined;
    const absolute = (url) => {
      if (/^https?:/i.test(url)) return url;
      return base ? new URL(url, base).href : url;
    };

    let mod = null;
    let fileset = null;
    let lastErr = null;
    for (const cand of LOAD.libraryCandidates) {
      try {
        const libraryUrl = absolute(cand.moduleUrl);
        const m = await withTimeout(import(libraryUrl), LOAD.attemptTimeoutMs, `library:${cand.id}`);
        if (!m || !m.FilesetResolver || !m.PoseLandmarker) throw new Error('library shape');
        const f = await withTimeout(
          m.FilesetResolver.forVisionTasks(absolute(cand.wasmBase)),
          LOAD.attemptTimeoutMs,
          `wasm:${cand.id}`,
        );
        mod = m;
        fileset = f;
        this.source = cand.id;
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!mod) throw lastErr || new Error('library unavailable');

    let landmarker = null;
    let modelUrl = null;
    let delegate = null;
    outer: for (const candidate of LOAD.modelCandidates) {
      const modelPath = absolute(candidate);
      for (const device of ['GPU', 'CPU']) {
        try {
          const created = await withTimeout(
            mod.PoseLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: modelPath, delegate: device },
              runningMode: 'VIDEO',
              numPoses: 1,
              minPoseDetectionConfidence: 0.5,
              minPosePresenceConfidence: 0.5,
              minTrackingConfidence: 0.5,
            }),
            LOAD.modelTimeoutMs,
            `model:${device}`,
          );
          if (created) {
            landmarker = created;
            modelUrl = candidate;
            delegate = device;
            break outer;
          }
        } catch (err) {
          lastErr = err;
          landmarker = null;
        }
      }
    }
    if (!landmarker) throw lastErr || new Error('model unavailable');

    this.landmarker = landmarker;
    this.modelUrl = modelUrl;
    this.delegate = delegate;
  }

  detect(video, nowMs) {
    if (!this.landmarker) return null;
    const ts = Math.max(this.lastTs + 0.01, nowMs);
    this.lastTs = ts;
    let result;
    try {
      result = this.landmarker.detectForVideo(video, ts);
    } catch (err) {
      this.error = err;
      return null;
    }
    const landmarks = result && result.landmarks ? result.landmarks[0] || null : null;
    const world = result && result.worldLandmarks ? result.worldLandmarks[0] || null : null;
    return { landmarks, world };
  }

  close() {
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch (err) {
        /* already closed */
      }
      this.landmarker = null;
    }
    this.status = 'idle';
  }
}
