// Synthetic athlete for camera-free testing. Produces the same landmark
// frame shape MediaPipe returns, so the simulator exercises the real pose
// math, state machine and validator instead of bypassing them.

import { SIDE_INDEX } from './pose.js';

const FILL = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }));

function buildFrame(t, points) {
  const landmarks = FILL.map((p) => ({ ...p }));
  const world = FILL.map((p) => ({ ...p }));
  for (const side of ['L', 'R']) {
    const idx = SIDE_INDEX[side];
    for (const joint of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) {
      const p = points[joint];
      if (!p) continue;
      const i = idx[joint];
      landmarks[i] = { x: p.x, y: p.y, z: (p.z || 0) * 0.25, visibility: 1 };
      world[i] = { x: p.x, y: p.y, z: p.z || 0, visibility: 1 };
    }
  }
  return { t, landmarks, world };
}

function lerp(a, b, u) {
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: (a.z || 0) + ((b.z || 0) - (a.z || 0)) * u };
}

const PUSHUP = {
  wrist: { x: 0.84, y: 0.705, z: 0 },
  ankle: { x: 0.12, y: 0.71, z: 0 },
  upperArm: 0.145,
  foreArm: 0.145,
  upAngle: 165,
  downAngle: 78,
};

const SQUAT = {
  ankle: { x: 0.5, y: 0.79, z: 0 },
  top: {
    knee: { x: 0.5, y: 0.55, z: 0 },
    hip: { x: 0.5, y: 0.312, z: 0 },
    shoulder: { x: 0.5, y: -0.048, z: 0 },
  },
  bottom: {
    knee: { x: 0.5, y: 0.5645, z: -0.0821 },
    hip: { x: 0.5, y: 0.4825, z: 0.1436 },
    shoulder: { x: 0.5, y: 0.1525, z: 0.2636 },
  },
};

const PLANK = {
  shoulder: { x: 0.9, y: 0.42, z: 0 },
  elbow: { x: 0.9, y: 0.56, z: 0 },
  wrist: { x: 0.9, y: 0.7, z: 0 },
  hip: { x: 0.45, y: 0.44, z: 0 },
  knee: { x: 0.22, y: 0.47, z: 0 },
  ankle: { x: 0.02, y: 0.48, z: 0 },
};

function pushupPoints(u, amplitude) {
  const theta = ((PUSHUP.upAngle - (PUSHUP.upAngle - PUSHUP.downAngle) * amplitude * u) * Math.PI) / 180;
  const a = PUSHUP.upperArm;
  const b = PUSHUP.foreArm;
  const d = Math.sqrt(Math.max(0.0001, a * a + b * b - 2 * a * b * Math.cos(theta)));
  const W = PUSHUP.wrist;
  const S = { x: W.x, y: W.y - d, z: 0 };
  const along = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a * a - along * along));
  const E = { x: S.x - h, y: S.y + along, z: 0 };
  const A = PUSHUP.ankle;
  const hip = lerp(A, S, 0.5);
  const knee = lerp(A, S, 0.25);
  return { shoulder: S, elbow: E, wrist: W, hip, knee, ankle: A };
}

function squatPoints(u) {
  return {
    shoulder: lerp(SQUAT.top.shoulder, SQUAT.bottom.shoulder, u),
    hip: lerp(SQUAT.top.hip, SQUAT.bottom.hip, u),
    knee: lerp(SQUAT.top.knee, SQUAT.bottom.knee, u),
    ankle: SQUAT.ankle,
  };
}

function plankPoints(sag) {
  const s = sag ? 0.17 : 0;
  return {
    shoulder: PLANK.shoulder,
    elbow: PLANK.elbow,
    wrist: PLANK.wrist,
    hip: { x: PLANK.hip.x, y: PLANK.hip.y + s, z: 0 },
    knee: { x: PLANK.knee.x, y: PLANK.knee.y + s * 0.5, z: 0 },
    ankle: PLANK.ankle,
  };
}

export class SyntheticAthlete {
  constructor(mode = 'pushup') {
    this.mode = mode;
    this.clock = 0;
    this._prevT = null;
    this._wasRunning = false;
  }

  setMode(mode) {
    this.mode = mode;
    this.reset();
  }

  reset() {
    this.clock = 0;
    this._wasRunning = false;
  }

  frame(t, options = {}) {
    const running = !!options.running;
    const paceMs = options.paceMs || 1900;
    const faultsEvery = options.faultActive ? options.faultsEvery || 4 : 0;

    if (running && !this._wasRunning) this.clock = 0;
    if (!running) this.clock = 0;
    let dt = 0;
    if (this._prevT != null) dt = Math.min(100, Math.max(0, t - this._prevT));
    this._prevT = t;
    if (running) this.clock += dt;
    this._wasRunning = running;

    if (this.mode === 'pushup') {
      let u = 0;
      if (running) {
        const repIndex = Math.floor(this.clock / paceMs);
        const local = this.clock - repIndex * paceMs;
        let windowMs = paceMs;
        let amplitude = 1;
        if (faultsEvery && (repIndex + 1) % faultsEvery === 0) {
          if (repIndex % 2 === 0) windowMs = paceMs * 0.32;
          else amplitude = 0.62;
        }
        const x = Math.min(1, local / windowMs);
        u = x < 1 ? (1 - Math.cos(2 * Math.PI * x)) / 2 : 0;
        return buildFrame(t, pushupPoints(u, amplitude));
      }
      return buildFrame(t, pushupPoints(0, 1));
    }

    if (this.mode === 'squat') {
      if (!running) return buildFrame(t, squatPoints(0));
      const repIndex = Math.floor(this.clock / paceMs);
      const local = this.clock - repIndex * paceMs;
      let windowMs = paceMs;
      let amplitude = 1;
      if (faultsEvery && (repIndex + 1) % faultsEvery === 0) {
        if (repIndex % 2 === 0) windowMs = paceMs * 0.32;
        else amplitude = 0.62;
      }
      const x = Math.min(1, local / windowMs);
      const raw = x < 1 ? (1 - Math.cos(2 * Math.PI * x)) / 2 : 0;
      return buildFrame(t, squatPoints(raw * amplitude));
    }

    // plank
    let sag = false;
    if (running && options.faultActive) {
      const phase = this.clock % 10000;
      sag = phase >= 6000 && phase < 9400;
    }
    return buildFrame(t, plankPoints(sag));
  }
}
