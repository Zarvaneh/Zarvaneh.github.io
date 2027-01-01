// Authoritative event validation and scoring for ROKAN duels.
// Pure ES module: runs unchanged in the browser and in Node.

export const MODES = Object.freeze(['pushup', 'squat', 'plank']);

export const SCORE_POLICY = Object.freeze({
  pushup: Object.freeze({
    unit: 'rep',
    minDurationMs: 600,
    maxDurationMs: 20000,
    minDepth: 0.85,
    minForm: 0.65,
  }),
  squat: Object.freeze({
    unit: 'rep',
    minDurationMs: 750,
    maxDurationMs: 20000,
    minDepth: 0.85,
    minForm: 0.6,
  }),
  plank: Object.freeze({
    unit: 'ms',
    minDurationMs: 200,
    maxDurationMs: 1500,
    minDepth: 0.6,
    minForm: 0,
  }),
});

export const REJECT = Object.freeze({
  SHAPE: 'shape',
  PLAYER: 'player',
  MODE: 'mode',
  SEQ: 'seq',
  TIMING: 'timing',
  DURATION: 'duration',
  DEPTH: 'depth',
  FORM: 'form',
  WINDOW: 'window',
});

export function formatScore(mode, value) {
  if (mode === 'plank') return (value / 1000).toFixed(1);
  return String(value);
}

export class DuelValidator {
  constructor({
    mode,
    durationMs,
    players = ['player', 'opponent'],
    startedAt = null,
    policy = SCORE_POLICY,
    clockSkewMs = 1500,
  } = {}) {
    if (!MODES.includes(mode)) throw new Error('DuelValidator: unknown mode');
    if (!(durationMs > 0)) throw new Error('DuelValidator: durationMs must be positive');
    if (!Array.isArray(players) || players.length < 2) {
      throw new Error('DuelValidator: two players required');
    }
    this.mode = mode;
    this.durationMs = durationMs;
    this.policy = policy[mode];
    this.players = players.slice(0, 2);
    this.startedAt = Number.isFinite(startedAt) ? startedAt : null;
    this.clockSkewMs = clockSkewMs;
    this.state = new Map();
    for (const id of this.players) {
      this.state.set(id, {
        lastSeq: 0,
        lastT: null,
        acceptedCount: 0,
        value: 0,
        formWeighted: 0,
        weight: 0,
        accepted: [],
      });
    }
  }

  validate(event, nowMs) {
    const reject = (reason) => ({ accepted: false, reason });
    if (!event || typeof event !== 'object') return reject(REJECT.SHAPE);

    const { seq, player, mode, tClient, depth, form, durationMs } = event;
    const st = this.state.get(player);
    if (!st) return reject(REJECT.PLAYER);
    if (mode !== this.mode) return reject(REJECT.MODE);
    if (!Number.isInteger(seq) || seq < 1) return reject(REJECT.SHAPE);
    if (
      !Number.isFinite(tClient) ||
      !Number.isFinite(depth) ||
      !Number.isFinite(form) ||
      !Number.isFinite(durationMs)
    ) {
      return reject(REJECT.SHAPE);
    }
    if (depth < 0 || depth > 1 || form < 0 || form > 1 || durationMs <= 0) {
      return reject(REJECT.SHAPE);
    }

    // A sequence number is consumed even if the event fails later checks,
    // so a rejected frame cannot be replayed with corrected payload fields.
    if (seq !== st.lastSeq + 1) return reject(REJECT.SEQ);
    st.lastSeq = seq;

    const p = this.policy;
    if (this.startedAt !== null) {
      const start = this.startedAt - this.clockSkewMs;
      const end = this.startedAt + this.durationMs + this.clockSkewMs;
      if (tClient < start || tClient > end) return reject(REJECT.WINDOW);
      if (tClient - durationMs < start) return reject(REJECT.WINDOW);
    }
    if (Number.isFinite(nowMs) && tClient > nowMs + this.clockSkewMs) {
      return reject(REJECT.TIMING);
    }

    if (durationMs < p.minDurationMs || durationMs > p.maxDurationMs) {
      return reject(REJECT.DURATION);
    }
    if (depth < p.minDepth) return reject(REJECT.DEPTH);
    if (form < p.minForm) return reject(REJECT.FORM);

    if (st.lastT !== null) {
      const delta = tClient - st.lastT;
      if (delta <= 0) return reject(REJECT.TIMING);
      if (delta > this.durationMs + this.clockSkewMs) return reject(REJECT.TIMING);
      // A rep cannot complete sooner than the cycle length it reports.
      if (p.unit === 'rep' && delta + 150 < durationMs) return reject(REJECT.TIMING);
    }

    if (p.unit === 'rep') {
      const maxReps = Math.floor(this.durationMs / p.minDurationMs) + 1;
      if (st.acceptedCount + 1 > maxReps) return reject(REJECT.WINDOW);
      st.acceptedCount += 1;
      st.value += 1;
    } else {
      if (st.value + durationMs > this.durationMs + 250) return reject(REJECT.WINDOW);
      st.value += durationMs;
      st.acceptedCount += 1;
    }

    st.formWeighted += form * durationMs;
    st.weight += durationMs;
    st.lastT = tClient;
    st.accepted.push({ seq, tClient, depth, form, durationMs });
    return { accepted: true, reason: null };
  }

  getScore(player) {
    const st = this.state.get(player);
    if (!st) throw new Error('DuelValidator: unknown player');
    const p = this.policy;
    return {
      player,
      value: st.value,
      unit: p.unit,
      reps: p.unit === 'rep' ? st.value : 0,
      validMs: p.unit === 'ms' ? st.value : 0,
      form: st.weight > 0 ? st.formWeighted / st.weight : 0,
      accepted: st.acceptedCount,
    };
  }

  result() {
    const [a, b] = this.players;
    const sa = this.getScore(a);
    const sb = this.getScore(b);
    let winner = 'tie';
    let reason = 'tie';
    if (sa.value > sb.value) {
      winner = a;
      reason = 'score';
    } else if (sb.value > sa.value) {
      winner = b;
      reason = 'score';
    } else if (Math.abs(sa.form - sb.form) > 1e-9) {
      winner = sa.form > sb.form ? a : b;
      reason = 'form';
    }
    return { winner, reason, scores: { [a]: sa, [b]: sb } };
  }
}
