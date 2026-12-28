// The thinking part, without page code: turns a PDF into something a hand can walk through, shortens it, and understands taps.
import { tidy, plain } from '../eidak/core.js'; import { encode, letter, brailleDigit, NUMBER } from './codes.js';

/** Lines -> sentences, headings apart. */
export function sentences(pages) {
    const out = [], sizes = new Map(); for (const p of pages) for (const l of p.lines) { const k = Math.round(l.h * 2) / 2; sizes.set(k, (sizes.get(k) ?? 0) + l.text.length); } const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;
    for (const { page, lines } of pages) { let buf = []; const flush = () => { if (!buf.length) return; const t = tidy(buf.map((l) => l.text).join(' ')); buf = []; for (const s of t.split(/(?<=[.؛;!؟?。।])(?<![._…]{2})(?<!(?:^|\s)\d{1,2}\.)\s+(?=\D)/u)) if (/[\p{L}\p{N}]/u.test(s)) out.push({ page, text: s, head: false }); };
        lines.forEach((l, i) => { const q = lines[i - 1], words = l.text.split(' ').length, big = l.head ?? (l.h > body * 1.12 && words <= 14), short = !big && words <= 5 && !/[.:،,؛;_…]\s*$/.test(l.text) && (!q || q.y - l.y > Math.max(q.h, l.h) * 1.9) && /\p{L}{2}/u.test(l.text) && lines[i + 1] && l.y - lines[i + 1].y < l.h * 3.2 && lines[i + 1].text.length > l.text.length * 1.3; if (big || short) { flush(); const last = out.at(-1); if (big && last?.head && last.big && q && q.y - l.y < l.h * 1.7) last.text += ` ${l.text}`; else out.push({ page, text: l.text, head: true, big }); return; } if (q && (q.y - l.y > Math.max(q.h, l.h) * 2.1 || /[:؟?]\s*$/.test(q.text))) flush(); buf.push(l); }); flush(); }
    return out;
}
/** The file as a small tree: what to beware of, amounts, dates, questions, then the text by headings. names: words of the page in its language. */
export function outline(info, names) {
    const sec = [], add = (title, kind, units) => { if (units.length) sec.push({ title, kind, units }); }; const F = info.review.found, uniq = (a) => a.filter((x, i) => a.findIndex((y) => y.text === x.text) === i);
    add(names.danger, 'danger', uniq(F.filter((f) => f.danger))); add(names.money, 'money', uniq(F.filter((f) => f.kinds.includes('money')))); add(names.date, 'date', uniq(F.filter((f) => f.kinds.includes('date')))); add(names.fields, 'fields', info.questions.map((q) => ({ text: q.known ? q.short : `${names.field} ${q.n}`, page: q.page, q })));
    let cur = null; for (const s of sentences(info.pages)) { if (s.head || !cur) { cur = { title: s.head ? s.text : info.title || names.text, kind: 'text', page: s.page, units: [] }; sec.push(cur); if (s.head) continue; } cur.units.push(s); } return sec;
}
/** Frequent long words get a two-letter sign, taught the first time they come: "contract = ct". Saves tapping time in long files. */
export class Squeeze {
    constructor(texts, on = true) { this.map = new Map(); this.told = new Set(); this.on = on; const n = new Map(), words = new Set(); for (const t of texts) for (const w of plain(t).match(/[\p{L}\p{M}]+/gu) ?? []) { words.add(w); n.set(w, (n.get(w) ?? 0) + 1); } const used = new Set(); for (const [w, k] of [...n].filter(([w, k]) => [...w].length >= 5 && k >= 3).sort((a, b) => b[1] * b[0].length - a[1] * a[0].length).slice(0, 40)) { const c = [...w]; for (let i = 1; i < c.length; i++) { const s = c[0] + c[i]; if (!used.has(s) && !words.has(s)) { used.add(s); this.map.set(w, s); break; } } } }
    apply(text) { if (!this.on) return text; return tidy(text).split(' ').map((t) => { const m = /^([^\p{L}]*)([\p{L}\p{M}]+)(.*)$/u.exec(plain(t)); const s = m && this.map.get(m[2]); if (!s) return t; if (!this.told.has(s)) { this.told.add(s); return `${m[1]}${m[2]} = ${s}${m[3]}`; } return m[1] + s + m[3]; }).join(' '); }
    /** For the person's own taps: a sign counts as its word. */
    open(word) { for (const [w, s] of this.map) if (s === plain(word)) return w; return word; }
}
const KINDS = [['money', /^(فلوس|مبلغ|كام|بكام|سعر|تمن|money|price|amount|how much|cost|ფული|თანხა|ფასი)$/], ['date', /^(ميعاد|تاريخ|امتي|متي|date|when|dates|თარიღი|როდის)$/], ['danger', /^(خطر|تحذير|شرط|غرامه|danger|warning|risk|penalty|საფრთხე|ჯარიმა)$/], ['fields', /^(خانات|املا|املاء|استماره|fill|form|fields|ველები|შევსება)$/]];
/** Walks the tree. Everything it returns is { text, end } for the hand; end = nothing further that way. */
export class Walk {
    constructor(sections) { this.s = sections; this.i = 0; this.j = -1; }
    get section() { return this.s[this.i]; } get unit() { return this.j < 0 ? null : this.section.units[this.j]; }
    here() { return this.unit?.text ?? this.section.title; }
    next() { if (this.j < 0) { if (this.i >= this.s.length - 1) return { end: true }; this.i++; } else if (this.j < this.section.units.length - 1) this.j++; else { if (this.i >= this.s.length - 1) return { end: true }; this.i++; this.j = -1; } return { text: this.here(), head: this.j < 0 }; }
    back() { if (this.j > 0) this.j--; else if (this.j === 0) this.j = -1; else { if (!this.i) return { end: true }; this.i--; } return { text: this.here(), head: this.j < 0 }; }
    into() { if (this.j >= 0 || !this.section.units.length) return { end: true }; this.j = 0; return { text: this.here() }; }
    out() { if (this.j < 0) { if (!this.i) return { end: true }; this.i = 0; } this.j = -1; return { text: this.here(), head: true }; }
    /** A word tapped by the person: first the four big questions, then the next place where the word stands. */
    find(word) { const w = plain(word); if (!w) return { end: true }; const k = KINDS.find((x) => x[1].test(w)); if (k) { const i = this.s.findIndex((x) => x.kind === k[0]); if (i >= 0) { this.i = i; this.j = -1; return { text: this.here(), head: true }; } }
        const all = this.s.flatMap((s, i) => [...(s.kind === 'text' ? [[i, -1, s.title]] : []), ...s.units.map((u, j) => [i, j, u.text])]).filter(([i]) => this.s[i].kind === 'text'); const at = all.findIndex(([i, j]) => i > this.i || i === this.i && j > this.j); const ring = at < 0 ? all : [...all.slice(at), ...all.slice(0, at)]; const hits = all.filter((x) => plain(x[2]).includes(w)).length, h = ring.find((x) => plain(x[2]).includes(w)); if (!h) return { none: true }; [this.i, this.j] = h; return { text: this.here(), hits }; }
    percent() { const all = this.s.reduce((a, s) => a + 1 + s.units.length, 0), done = this.s.slice(0, this.i).reduce((a, s) => a + 1 + s.units.length, 0) + this.j + 2; return Math.round((100 * done) / all); }
}
/** Taps -> letters. The border between short and long follows the hand of the person. The lengths are kept, so a word that was begun before the rhythm was known is understood again. */
export class Tapper {
    constructor({ lang = 'en', code = 'morse', unit = 120, past = [] } = {}) { this.lang = lang; this.code = code; this.dot = unit; this.dash = unit * 3; this.past = [...past]; this.clear(); }
    clear() { this.raw = []; this.now = []; this.num = false; }
    get border() { return Math.sqrt(this.dot * this.dash); } get letterPause() { return Math.max(450, this.dash * 1.6); } get wordPause() { return Math.max(1300, this.dash * 4.5); }
    signOf(a) { return a.map((x) => (typeof x === 'string' ? x : x >= this.border ? '-' : '.')).join(''); } get sign() { return this.signOf(this.now); }
    get text() { return this.raw.map((x) => (typeof x === 'string' ? x : letter(this.signOf(x), this.lang, this.code) ?? '')).join(''); } set text(t) { this.raw = [...t]; this.now = []; }
    press(ms) { this.past = [...this.past, ms].slice(-14); const s = [...this.past].sort((a, b) => a - b); let cut = -1, step = 1.55; for (let k = 1; k < s.length; k++) if (s[k] / s[k - 1] > step) { step = s[k] / s[k - 1]; cut = k; } if (cut > 0 && s.length >= 4) { const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length; this.dot = Math.max(30, mean(s.slice(0, cut))); this.dash = Math.min(1500, mean(s.slice(cut))); } this.now.push(ms); return ms >= this.border ? '-' : '.'; }
    /** For buttons and blinks, where short and long are two different things. */
    mark(x) { this.now.push(x); }
    /** Fingers held together on the six fields, for people who write braille. */
    chord(d) { const k = [...d].sort().join(''); if (k === NUMBER) { this.num = true; return '#'; } const n = this.num && brailleDigit(k); if (!n) this.num = false; const c = n || letter(k, this.lang, this.code); if (c) this.raw.push(c); return c ?? '?'; }
    end() { if (!this.now.length) return null; const k = this.now; this.now = []; const c = letter(this.signOf(k), this.lang, this.code); if (c || this.past.length < 8) this.raw.push(k); return c ?? '?'; }
    space() { this.num = false; const t = this.text; if (t && !t.endsWith(' ')) this.raw.push(' '); }
    erase() { if (this.now.length) this.now = []; else this.raw.pop(); return this.text; }
}
/** The likely end of a word, from the words of the file and what was typed before. */
export function guess(text, words) { const m = /(\S{2,})$/.exec(text); if (!m) return null; const s = plain(m[1]); let best = null; for (const [w, n] of words) { const p = plain(w); if (p.startsWith(s) && p.length > s.length + 1 && (!best || n > best[1])) best = [w, n]; } return best && text.slice(0, -m[1].length) + best[0]; }
export function vocabulary(texts) { const n = new Map(); for (const t of texts) for (const w of tidy(t).match(/[\p{L}\p{M}]{4,}/gu) ?? []) n.set(w.toLowerCase(), (n.get(w.toLowerCase()) ?? 0) + 1); return n; }
/** Learning: new letters come when the known ones sit; the weak ones come more often. */
export class Coach {
    constructor(list, saved = {}) { this.list = list; this.got = saved; this.open = Math.max(2, saved._open ?? 2); }
    score(c) { return this.got[c] ?? .5; } get active() { return this.list.slice(0, this.open); }
    pick(rnd = Math.random) { const a = this.active.filter((x) => x.c !== this.last || this.open < 2), w = a.map((x) => 1.15 - this.score(x.c)); let r = rnd() * w.reduce((p, q) => p + q, 0); for (let i = 0; i < a.length; i++) { r -= w[i]; if (r <= 0) { this.last = a[i].c; return a[i]; } } this.last = a.at(-1).c; return a.at(-1); }
    answer(c, ok) { this.got[c] = this.score(c) * .7 + (ok ? .3 : 0); if (this.active.every((x) => this.score(x.c) >= .8) && this.open < this.list.length) { this.open++; this.got._open = this.open; return this.list[this.open - 1]; } return null; }
}
export { encode };
