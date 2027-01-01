// Opponent layer for ROKAN duels.
// The UI and scoring code only see OpponentAdapter: start(), stop() and the
// onEvent callback. Swapping the simulated athlete for a live network peer
// later means replacing this adapter, nothing else.

import { DUEL } from './config.js';

export class OpponentAdapter {
  constructor({ mode, validator, startedAt, durationMs, onEvent = null }) {
    this.mode = mode;
    this.validator = validator;
    this.startedAt = startedAt;
    this.durationMs = durationMs;
    this.onEvent = onEvent;
    this.alive = false;
  }
  start() {}
  stop() {
    this.alive = false;
  }
}

export class SimulatedOpponent extends OpponentAdapter {
  constructor(options) {
    super(options);
    this.config = options.config || DUEL.opponent;
    this.rng = options.rng || Math.random;
    this.seq = 0;
    this.cursorMs = 0;
    this.timer = null;
    this.plankIndex = 0;
  }

  _jitter(min, max) {
    return min + this.rng() * (max - min);
  }

  start() {
    if (this.alive) return;
    this.alive = true;
    this.cursorMs = 0;
    this._scheduleNext();
  }

  stop() {
    this.alive = false;
    if (this.timer != null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  _scheduleNext() {
    if (!this.alive) return;
    const endsAt = this.startedAt + this.durationMs;
    let durationMs;

    if (this.mode === 'plank') {
      const chunk = this.config.plankChunkMs;
      if (this.plankIndex === this.config.plankBreakIndex) {
        this.cursorMs += this.config.plankBreakMs;
      }
      this.plankIndex += 1;
      this.cursorMs += chunk;
      durationMs = chunk;
    } else {
      const cfg = this.config;
      let interval = this._jitter(cfg.minIntervalMs, cfg.maxIntervalMs);
      const remaining = this.durationMs - this.cursorMs;
      if (remaining < cfg.fatigueLastMs) {
        const fatigue = 1 - Math.max(0, remaining) / cfg.fatigueLastMs;
        interval *= 1 + (cfg.fatigueFactor - 1) * fatigue;
      }
      this.cursorMs += interval;
      durationMs = Math.round(interval);
    }

    const target = this.startedAt + this.cursorMs;
    if (target + 40 >= endsAt) {
      this.alive = false;
      return;
    }

    const delay = Math.max(0, target - Date.now());
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.alive) return;
      this._fire(target, durationMs);
      this._scheduleNext();
    }, delay);
  }

  _fire(tClient, durationMs) {
    this.seq += 1;
    const event =
      this.mode === 'plank'
        ? {
            seq: this.seq,
            player: 'opponent',
            mode: this.mode,
            tClient,
            depth: 1,
            form: Number((0.8 + this.rng() * 0.2).toFixed(3)),
            durationMs,
          }
        : {
            seq: this.seq,
            player: 'opponent',
            mode: this.mode,
            tClient,
            depth: Number((0.9 + this.rng() * 0.1).toFixed(3)),
            form: Number((0.72 + this.rng() * 0.28).toFixed(3)),
            durationMs,
          };
    const result = this.validator.validate(event, Date.now());
    if (this.onEvent) this.onEvent(event, result);
  }
}
