// Web Audio feedback: mechanical tick, countdown beeps and rep click.
// No audio assets; every sound is synthesized and stays very short.

let context = null;

function getContext() {
  if (context) return context;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  try {
    context = new AudioCtor();
  } catch (err) {
    context = null;
  }
  return context;
}

export function unlockAudio() {
  const ctx = getContext();
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function tone({ freq = 880, dur = 0.03, type = 'square', gain = 0.05, delay = 0, to = 0 }) {
  const ctx = getContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.004);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function tick() {
  tone({ freq: 1900, dur: 0.012, type: 'square', gain: 0.03, to: 1200 });
}

export function beep() {
  tone({ freq: 880, dur: 0.07, type: 'square', gain: 0.045 });
}

export function go() {
  tone({ freq: 1320, dur: 0.14, type: 'square', gain: 0.055 });
}

export function repClick() {
  tone({ freq: 1700, dur: 0.014, type: 'square', gain: 0.05, to: 900 });
  tone({ freq: 620, dur: 0.03, type: 'triangle', gain: 0.045, delay: 0.012 });
}

export function cueError() {
  tone({ freq: 220, dur: 0.07, type: 'square', gain: 0.03 });
}

export function vibrate(ms = 25) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (err) {
    /* haptics unavailable */
  }
}
