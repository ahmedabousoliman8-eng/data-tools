// From a face to a decision. Pure code: numbers in, events out, so it can be tested without a camera.
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; }, at = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0; };
/** One deliberate move (eyes shut, brows up, mouth open, smile). Ordinary blinks are short and are ignored; a very long one means rest. */
export class Move {
    constructor({ level = .5, min = 380, rest = 2600 } = {}) { Object.assign(this, { level, min, rest }); this.since = 0; this.sent = false; this.v = 0; }
    /** rest: values while doing nothing. meant: values while the person does the move on purpose. */
    static learn(quiet, meant, blinks = []) { const base = at(quiet, .9), top = at(meant, .85), room = top - base; return { ok: room > .15, level: base + room * .5, room, min: Math.round(Math.min(900, Math.max(360, (blinks.length ? at(blinks, .9) : 200) * 1.7))) }; }
    /** 'select' when the move ends, 'rest' while it lasts very long, null else. lost face = v null: nothing may be chosen by leaving the picture. */
    feed(t, v) { if (v == null) { this.since = 0; this.sent = false; return null; } const on = v > (this.since ? this.level * .8 : this.level); this.v = v; if (on) { if (!this.since) { this.since = t; this.sent = false; } if (!this.sent && t - this.since > this.rest) { this.sent = true; return 'rest'; } return null; } if (!this.since) return null; const d = t - this.since; this.since = 0; if (this.sent) return null; this.last = d; return d >= this.min ? 'select' : null; }
    progress(t) { return this.since ? Math.min(1, (t - this.since) / this.min) : 0; }
}
/** Speed of the light that walks over the choices: follows how fast the person reacts, and slows down after a mistake. */
export class Pace {
    constructor(ms = 1500) { this.ms = ms; } hit(reaction) { const want = Math.min(4000, Math.max(650, reaction * 1.7 + 250)); this.ms = Math.round(this.ms * .8 + want * .2); } miss() { this.ms = Math.min(4500, Math.round(this.ms * 1.18)); }
}
/** Rows first, then the choices of the row, when there are many. */
export function scanOrder(n, cols) { if (n <= 6) return { rows: null, items: [...Array(n).keys()] }; const rows = []; for (let i = 0; i < n; i += cols) rows.push([...Array(Math.min(cols, n - i)).keys()].map((k) => i + k)); return { rows, items: null }; }

/** Where the eyes look, learned from dots on the screen: ridge regression on the place of the iris in the eye and on the pose of the head. */
export class Gaze {
    constructor() { this.x = []; this.y = []; }
    static row(f) { const [a, b, c, d, y, p] = f; return [1, a, b, c, d, y, p, a * a, b * b, a * b, c * c, d * d, a * y, b * p]; }
    add(f, sx, sy) { this.x.push(f); this.y.push([sx, sy]); }
    fit(l = 1e-3) { const n = this.x[0].length; this.mean = Array(n).fill(0); this.dev = Array(n).fill(0); for (const f of this.x) f.forEach((v, i) => { this.mean[i] += v / this.x.length; }); for (const f of this.x) f.forEach((v, i) => { this.dev[i] += (v - this.mean[i]) ** 2 / this.x.length; }); this.dev = this.dev.map((v) => Math.sqrt(v) || 1); const R = this.x.map((f) => Gaze.row(this.norm(f))), m = R[0].length; this.w = [0, 1].map((k) => { const A = Array.from({ length: m }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (j < m ? R.reduce((s, r) => s + r[i] * r[j], 0) + (i === j && i ? l * R.length : 0) : R.reduce((s, r, q) => s + r[i] * this.y[q][k], 0)))); for (let i = 0; i < m; i++) { let p = i; for (let r = i + 1; r < m; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; const d = A[i][i] || 1e-9; for (let r = 0; r < m; r++) if (r !== i) { const q = A[r][i] / d; for (let c = i; c <= m; c++) A[r][c] -= q * A[i][c]; } } return A.map((r, i) => r[m] / (r[i] || 1e-9)); }); return this; }
    norm(f) { return f.map((v, i) => Math.max(-3, Math.min(3, (v - this.mean[i]) / this.dev[i]))); }
    see(f) { const r = Gaze.row(this.norm(f)); return this.w.map((w) => Math.max(-.05, Math.min(1.05, w.reduce((s, v, i) => s + v * r[i], 0)))); }
    /** Leave-one-dot-out error, as a share of the screen: tells honestly whether eye pointing works for this face, camera and light. */
    error() { const keys = [...new Set(this.y.map(String))]; const e = keys.map((k) => { const g = new Gaze(); this.x.forEach((f, i) => { if (String(this.y[i]) !== k) g.add(f, ...this.y[i]); }); g.fit(); const idx = this.y.map((y, i) => (String(y) === k ? i : -1)).filter((i) => i >= 0), p = [0, 1].map((a) => med(idx.map((i) => g.see(this.x[i])[a]))); return Math.hypot(p[0] - this.y[idx[0]][0], p[1] - this.y[idx[0]][1]); }); return med(e); }
}
/** Calm pointer: still when the eye rests, quick when it jumps (1 euro filter). */
export class Calm { constructor(slow = .8, beta = 6) { this.slow = slow; this.beta = beta; } step(t, p) { if (!this.p) { this.p = [...p]; this.d = [0, 0]; this.t = t; return p; } const dt = Math.max(.001, (t - this.t) / 1000); this.t = t; const a = (f) => 1 / (1 + 1 / (2 * Math.PI * f * dt)); this.p = this.p.map((q, i) => { const v = (p[i] - q) / dt; this.d[i] += a(1) * (v - this.d[i]); return q + a(this.slow + this.beta * Math.abs(this.d[i])) * (p[i] - q); }); return this.p; } }
/** A choice by looking: the place must be kept for a while; a look aside only pauses it. */
export class Dwell { constructor(ms = 1100) { this.ms = ms; this.id = null; this.sum = 0; } feed(t, id) { const dt = this.t ? Math.min(120, t - this.t) : 0; this.t = t; if (id == null) { this.sum = Math.max(0, this.sum - dt); return null; } if (id !== this.id) { this.away = (this.away ?? 0) + dt; if (this.id == null || this.away > 160 || !this.sum) { this.id = id; this.sum = 0; this.away = 0; } return null; } this.away = 0; this.sum += dt; if (this.sum >= this.ms) { this.sum = -600; return id; } return null; } get part() { return Math.max(0, this.sum / this.ms); } }

/** What the camera model gives -> the few numbers used here. m: 478 points, b: blendshape scores by name, pose: 4x4 matrix. */
export function features(m, b, pose) {
    const c = (i) => m[i], mid = (a) => [a.reduce((s, i) => s + c(i).x, 0) / a.length, a.reduce((s, i) => s + c(i).y, 0) / a.length]; const eye = (iris, l, r, up, dn) => { const I = mid(iris), A = c(l), B = c(r), w = Math.hypot(B.x - A.x, B.y - A.y) || 1e-6, ux = (B.x - A.x) / w, uy = (B.y - A.y) / w, dx = I[0] - A.x, dy = I[1] - A.y; return [(dx * ux + dy * uy) / w, (dy * ux - dx * uy) / w, Math.hypot(c(up).x - c(dn).x, c(up).y - c(dn).y) / w]; };
    const R = eye([468, 469, 470, 471, 472], 33, 133, 159, 145), L = eye([473, 474, 475, 476, 477], 362, 263, 386, 374); const yaw = pose ? Math.atan2(pose[8], pose[10]) : 0, pitch = pose ? Math.asin(Math.max(-1, Math.min(1, -pose[9]))) : 0;
    return { shut: Math.min(b.eyeBlinkLeft ?? 0, b.eyeBlinkRight ?? 0), brow: b.browInnerUp ?? 0, mouth: b.jawOpen ?? 0, smile: ((b.mouthSmileLeft ?? 0) + (b.mouthSmileRight ?? 0)) / 2, look: [(R[0] + L[0]) / 2, (R[1] + L[1]) / 2, (R[2] + L[2]) / 2, ((b.eyeLookDownLeft ?? 0) + (b.eyeLookDownRight ?? 0) - (b.eyeLookUpLeft ?? 0) - (b.eyeLookUpRight ?? 0)) / 2, yaw, pitch], head: [yaw, pitch], open: (R[2] + L[2]) / 2 };
}
