import { SCORE_POLICY } from './validator.js';

export const VISION_VERSION = '1.5.0';

// Ordered loading candidates. Local files ship with the app, so a fully
// offline copy works first; CDN entries are fallbacks when files are removed.
export const LOAD = Object.freeze({
  libraryCandidates: Object.freeze([
    Object.freeze({
      id: 'local',
      moduleUrl: './vendor/mediapipe/vision_bundle.mjs',
      wasmBase: './vendor/mediapipe/wasm',
    }),
    Object.freeze({
      id: 'jsdelivr',
      moduleUrl: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VERSION}/vision_bundle.mjs`,
      wasmBase: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VERSION}/wasm`,
    }),
    Object.freeze({
      id: 'unpkg',
      moduleUrl: `https://unpkg.com/@mediapipe/tasks-vision@${VISION_VERSION}/vision_bundle.mjs`,
      wasmBase: `https://unpkg.com/@mediapipe/tasks-vision@${VISION_VERSION}/wasm`,
    }),
  ]),
  modelCandidates: Object.freeze([
    './models/pose_landmarker_lite.task',
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
  ]),
  attemptTimeoutMs: 9000,
  modelTimeoutMs: 15000,
});

export const CAMERA = Object.freeze({
  width: 640,
  height: 480,
  frameRate: 30,
  facingMode: 'user',
  minDetectIntervalMs: 1000 / 26,
});

export const POSE = Object.freeze({
  visibilityMeanMin: 0.5,
  visibilityJointMin: 0.4,
  lowVisibilityFrames: 5,
  emaAlpha: 0.35,
  debounceFrames: 3,
  bboxJumpRatio: 0.25,
  staticResetMs: 2400,
  motionEps: 0.0006,
  defaultAspect: 4 / 3,
});

export const EXERCISES = Object.freeze({
  pushup: Object.freeze({
    label: 'شنا',
    orientation: 'landscape',
    keyJoints: Object.freeze(['shoulder', 'elbow', 'wrist', 'hip']),
    markerJoints: Object.freeze(['shoulder', 'elbow', 'wrist']),
    angles: Object.freeze({ up: 155, down: 85, departureBand: 10 }),
    alignment: Object.freeze({ min: 155, max: 195 }),
    horizontalMaxDeg: 55,
    partialBand: 22,
    maxRepMs: 20000,
    minDurationMs: SCORE_POLICY.pushup.minDurationMs,
  }),
  squat: Object.freeze({
    label: 'اسکوات',
    orientation: 'any',
    keyJoints: Object.freeze(['shoulder', 'hip', 'knee', 'ankle']),
    markerJoints: Object.freeze(['hip', 'knee', 'ankle']),
    angles: Object.freeze({ up: 150, down: 102, hipUp: 140, departureBand: 10 }),
    hipRatioMin: -0.50,
    hipRatioRef: -0.95,
    torsoLeanMaxDeg: 68,
    partialBand: 22,
    maxRepMs: 20000,
    minDurationMs: SCORE_POLICY.squat.minDurationMs,
  }),
  plank: Object.freeze({
    label: 'پلانک',
    orientation: 'landscape',
    keyJoints: Object.freeze(['shoulder', 'hip', 'knee', 'ankle']),
    markerJoints: Object.freeze(['shoulder', 'hip', 'ankle']),
    alignment: Object.freeze({ min: 160, max: 195 }),
    kneeMin: 152,
    horizontalMaxDeg: 45,
    graceMs: 800,
    lockMs: 3000,
    chunkMs: 500,
    minChunkMs: 200,
    maxChunkMs: SCORE_POLICY.plank.maxDurationMs,
    depth: 1,
  }),
});

export const DUEL = Object.freeze({
  durations: Object.freeze([30, 60]),
  defaultDuration: 30,
  countdownMs: 3000,
  calibrateHoldMs: 2000,
  calibrateLossGraceMs: 180,
  clockSkewMs: 1500,
  opponent: Object.freeze({
    minIntervalMs: 1400,
    maxIntervalMs: 2100,
    fatigueLastMs: 20000,
    fatigueFactor: 1.28,
    plankChunkMs: 500,
    plankBreakIndex: 9,
    plankBreakMs: 1300,
  }),
  sim: Object.freeze({
    paces: Object.freeze([2400, 1900, 1500]),
    defaultPaceIndex: 1,
    faultsEvery: 4,
  }),
});
