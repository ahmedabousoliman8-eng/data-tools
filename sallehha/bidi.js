// Visual (left-to-right as printed) -> logical reading order, UAX #9 rules.
// Adapted from Waraqa (Apache-2.0, Copyright 2026 iEasyBooks / Waraqa Contributors). Works on index arrays,
// so confidence and position of every character survive the reordering.

const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«', '‹': '›', '›': '‹' };
const OPEN = { '(': ')', '[': ']', '{': '}' };
const CLOSE = new Set([')', ']', '}']);
const mirror = (c) => MIRROR[c] ?? c;
const cache = new Map();

export function bidiClass(c) {
    let k = cache.get(c);
    if (!k) { k = classify(c); cache.set(c, k); }
    return k;
}

function classify(c) {
    const u = c.codePointAt(0);
    if (u >= 0x30 && u <= 0x39) return 'EN';
    if (u >= 0x660 && u <= 0x669) return 'AN';
    if (u === 0x66b || u === 0x66c) return 'AN';
    if (u >= 0x6f0 && u <= 0x6f9) return 'EN';
    if (u === 0x640 || u === 0x61b || u === 0x61f || u === 0x6d4 || (u >= 0xfdf0 && u <= 0xfdfc)) return 'AL';
    if (u === 0x200c || u === 0x200d || u === 0xad) return 'BN';
    if (u === 0x200e) return 'L';
    if (u === 0x200f) return 'R';
    if (/[\p{Mn}\p{Me}]/u.test(c)) return 'NSM';
    if (/\p{L}/u.test(c)) {
        if (/[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}]/u.test(c)) return 'AL';
        if (/\p{Script=Hebrew}/u.test(c)) return 'R';
        return 'L';
    }
    if (c === '+' || c === '-' || u === 0x2212) return 'ES';
    if (',.:/\u00a0\u060c'.includes(c)) return 'CS';
    if (/[\p{Sc}#%°‰٪]/u.test(c)) return 'ET';
    if (/\s/u.test(c)) return 'WS';
    return 'ON';
}

const runs = (n, test) => {
    const out = [];
    let start = -1;
    for (let k = 0; k <= n; k++) {
        if (k < n && test(k)) { if (start < 0) start = k; } else if (start >= 0) { out.push([start, k]); start = -1; }
    }
    return out;
};
const strong = (x) => (x === 'R' || x === 'EN' || x === 'AN' ? 'R' : x === 'L' ? 'L' : null);

export function bidiLevels(chars, base = 1) {
    const n = chars.length;
    const types = chars.map(bidiClass);
    const real = [];
    for (let i = 0; i < n; i++) if (types[i] !== 'BN') real.push(i);
    let t = real.map((i) => types[i]);
    const sos = base % 2 ? 'R' : 'L';
    t.forEach((x, k) => { if (x === 'NSM') t[k] = k ? t[k - 1] : sos; });
    let last = sos;
    t.forEach((x, k) => { if (x === 'R' || x === 'L' || x === 'AL') last = x; else if (x === 'EN' && last === 'AL') t[k] = 'AN'; });
    t = t.map((x) => (x === 'AL' ? 'R' : x));
    for (let k = 1; k < t.length - 1; k++) {
        if (t[k] === 'ES' && t[k - 1] === 'EN' && t[k + 1] === 'EN') t[k] = 'EN';
        else if (t[k] === 'CS' && t[k - 1] === t[k + 1] && (t[k - 1] === 'EN' || t[k - 1] === 'AN')) t[k] = t[k - 1];
    }
    for (const [a, b] of runs(t.length, (k) => t[k] === 'ET')) {
        if ((a > 0 && t[a - 1] === 'EN') || (b < t.length && t[b] === 'EN')) t.fill('EN', a, b);
    }
    t = t.map((x) => (x === 'ES' || x === 'ET' || x === 'CS' ? 'ON' : x));
    last = sos;
    t.forEach((x, k) => { if (x === 'R' || x === 'L') last = x; else if (x === 'EN' && last === 'L') t[k] = 'L'; });

    const stack = [];
    const pairs = [];
    real.forEach((i, k) => {
        if (t[k] !== 'ON') return;
        const ch = chars[i];
        if (OPEN[ch]) stack.push([OPEN[ch], k]);
        else if (CLOSE.has(ch)) {
            for (let d = stack.length - 1; d >= 0; d--) if (stack[d][0] === ch) { pairs.push([stack[d][1], k]); stack.length = d; break; }
        }
    });
    for (const [o, c] of pairs.sort((x, y) => x[0] - y[0])) {
        const inside = new Set();
        for (let k = o + 1; k < c; k++) { const s = strong(t[k]); if (s) inside.add(s); }
        if (!inside.size) continue;
        let dir = sos;
        if (!inside.has(sos)) for (let q = o - 1; q >= 0; q--) { const s = strong(t[q]); if (s) { dir = s; break; } }
        t[o] = dir; t[c] = dir;
    }
    const neutral = new Set(['B', 'S', 'WS', 'ON']);
    const asStrong = (x) => (x === 'EN' || x === 'AN' ? 'R' : x);
    for (const [a, b] of runs(t.length, (k) => neutral.has(t[k]))) {
        const before = a > 0 ? asStrong(t[a - 1]) : sos;
        const after = b < t.length ? asStrong(t[b]) : sos;
        t.fill(before === after ? before : sos, a, b);
    }
    const levels = new Array(n).fill(base);
    real.forEach((i, k) => {
        const x = t[k];
        levels[i] = base % 2 === 0 ? base + (x === 'R' ? 1 : x === 'AN' || x === 'EN' ? 2 : 0) : base + (x === 'L' || x === 'EN' || x === 'AN' ? 1 : 0);
    });
    for (let i = 0; i < n; i++) if (types[i] === 'BN') levels[i] = i ? levels[i - 1] : (levels[1] ?? base);
    for (let i = n - 1; i >= 0 && (types[i] === 'WS' || types[i] === 'BN'); i--) levels[i] = base;
    return levels;
}

export function visualOrder(levels) {
    const order = levels.map((_, i) => i);
    const odd = levels.filter((l) => l % 2);
    if (!odd.length) return order;
    const lo = Math.min(...odd);
    for (let level = Math.max(...levels); level >= lo; level--) {
        for (const [a, b] of runs(order.length, (k) => levels[order[k]] >= level)) {
            const part = order.slice(a, b).reverse();
            for (let k = a; k < b; k++) order[k] = part[k - a];
        }
    }
    return order;
}

/** Logical text -> the left-to-right order it is printed in. */
export function visualLabel(text, base = 1) {
    const chars = [...text];
    const levels = bidiLevels(chars, base);
    return visualOrder(levels).map((i) => (levels[i] % 2 ? mirror(chars[i]) : chars[i])).join('');
}

export function hasRtl(chars) {
    const k = chars.map(bidiClass);
    if (k.some((x) => x === 'R' || x === 'AL')) return true;
    if (k.includes('L')) return false;
    return k.includes('AN') || chars.some((c) => '،؛؟«»'.includes(c));
}

function reverseRuns(vis) {
    const n = vis.length;
    const rev = vis.map((_, k) => ({ i: n - 1 - k, c: mirror(vis[n - 1 - k]) }));
    const levels = bidiLevels(rev.map((x) => x.c), 1);
    const out = [];
    for (let i = 0; i < n;) {
        if (levels[i] % 2 === 0) {
            let j = i;
            while (j < n && levels[j] % 2 === 0) j++;
            for (let k = j - 1; k >= i; k--) out.push({ i: rev[k].i, c: mirror(rev[k].c) });
            i = j;
        } else out.push(rev[i++]);
    }
    return out;
}

function islands(vis, digitsJoin) {
    const kinds = vis.map((c) => {
        const b = bidiClass(c);
        if (b === 'L' || (digitsJoin && (b === 'EN' || b === 'AN'))) return 'ltr';
        if (b === 'R' || b === 'AL') return 'rtl';
        return b === 'EN' || b === 'AN' ? 'digit' : 'neutral';
    });
    const tokens = [];
    for (let i = 0; i < vis.length;) {
        const k = kinds[i];
        if (k === 'ltr' || k === 'digit') {
            let j = i;
            let last = i;
            while (j < vis.length && kinds[j] !== 'rtl' && !((kinds[j] === 'ltr' || kinds[j] === 'digit') && kinds[j] !== k)) { if (kinds[j] === k) last = j; j++; }
            const openCount = () => { let d = 0; for (let q = i; q <= last; q++) d += OPEN[vis[q]] ? 1 : CLOSE.has(vis[q]) ? -1 : 0; return d; };
            while (last + 1 < vis.length && CLOSE.has(vis[last + 1]) && openCount() > 0) last++;
            const tok = [];
            for (let q = i; q <= last; q++) tok.push({ i: q, c: vis[q] });
            tokens.push(tok);
            i = last + 1;
        } else { tokens.push([{ i, c: mirror(vis[i]) }]); i++; }
    }
    return tokens.reverse().flat();
}

/** Visual characters -> [{ i: index in the visual line, c: character }] in logical order. */
export function logicalOrder(visual) {
    const vis = Array.isArray(visual) ? visual : [...visual];
    if (!hasRtl(vis)) return vis.map((c, i) => ({ i, c }));
    const target = vis.join('');
    const cands = [islands(vis, true), reverseRuns(vis), islands(vis, false)];
    for (const base of [1, 0]) for (const c of cands) if (visualLabel(c.map((x) => x.c).join(''), base) === target) return c;
    return cands[0];
}

export const logicalFromVisual = (v) => logicalOrder(v).map((x) => x.c).join('');
