// Reads the Arabic that is written inside a PDF, letter for letter and with its vowels, instead of guessing it from the picture.
// Gives lines only when every letter of the page is known for sure; otherwise null, and the page is read from its picture.
import { PDFDocument, PDFName, PDFDict, PDFArray, PDFNumber, PDFRawStream, decodePDFRawStream } from '../sallehha/lib/pdf-lib.esm.min.js';
const N = (s) => PDFName.of(s), MARK = /^[\u064b-\u065f\u0670\u06d6-\u06dc\u06df-\u06e8\u06ea-\u06ed]+$/, AR = /[\u0621-\u064a\u0671-\u06d3]/, FLIP = { '(': ')', ')': '(', '[': ']', ']': '[', '«': '»', '»': '«', '{': '}', '}': '{', '<': '>', '>': '<' };
const latin = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const utf16 = (h) => { h = h.replace(/\s/g, ''); let s = ''; for (let i = 0; i + 4 <= h.length; i += 4) s += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return s; };
const bytesOf = (o) => decodePDFRawStream(o).decode();
class Unsure extends Error {}

/** The words of a content stream: numbers, names (/x), operators, strings ({ s }), lists and dictionaries. */
function* tokens(t) {
    let i = 0; const n = t.length, WS = /[\s\0]/, END = /[\s\0()<>[\]{}/%]/;
    const one = () => {
        for (;;) { while (i < n && WS.test(t[i])) i++; if (t[i] !== '%') break; while (i < n && !/[\r\n]/.test(t[i])) i++; } if (i >= n) return undefined; const c = t[i];
        if (c === '(') { let d = 1, s = ''; i++; while (i < n) { let x = t[i++]; if (x === '\\') { x = t[i++]; const o = /^[0-7]{1,3}/.exec(t.slice(i - 1, i + 2)); if (o) { i += o[0].length - 1; s += String.fromCharCode(parseInt(o[0], 8) & 255); } else if (x === '\r') { if (t[i] === '\n') i++; } else if (x !== '\n') s += { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[x] ?? x; continue; } if (x === '(') d++; if (x === ')' && !--d) break; s += x; } return { s }; }
        if (c === '<' && t[i + 1] === '<') { i += 2; const d = {}; for (;;) { const k = one(); if (k === undefined || k === '>>') return { d }; d[k] = one(); } }
        if (c === '>' && t[i + 1] === '>') { i += 2; return '>>'; }
        if (c === '<') { const e = t.indexOf('>', i); let h = t.slice(i + 1, e).replace(/\s/g, ''); i = e + 1; if (h.length % 2) h += '0'; return { s: h.replace(/../g, (x) => String.fromCharCode(parseInt(x, 16))) }; }
        if (c === '[') { i++; const l = []; for (;;) { const x = one(); if (x === undefined || x === ']') return { l }; l.push(x); } }
        if (c === ']' || c === '{' || c === '}' || c === ')') { i++; return c; }
        const a = i++; while (i < n && !END.test(t[i])) i++; const w = t.slice(a, i); return c !== '/' && /^[+-]?[\d.]+$/.test(w) ? Number(w) : w;
    };
    for (;;) { const x = one(); if (x === undefined) return; if (x === 'ID') { const m = /\sEI(?=[\s\0])/g; m.lastIndex = i; const e = m.exec(t); i = e ? m.lastIndex : n; continue; } yield x; }
}
const textOf = (o) => { const s = o?.s; if (s === undefined) return null; if (!s.startsWith('\xfe\xff')) return /^[\x20-\x7e]*$/.test(s) ? s : null; let r = ''; for (let i = 2; i + 1 < s.length; i += 2) r += String.fromCharCode(s.charCodeAt(i) << 8 | s.charCodeAt(i + 1)); return r; };

/** A font -> { size of a code in bytes, wide(code), text(code) }. */
function fontOf(f) {
    const two = f.lookup(N('Subtype')) === N('Type0'), map = new Map(), wide = new Map(); let rest = 0; if (two && f.lookup(N('Encoding')) !== N('Identity-H')) throw new Unsure('encoding'); const own = f.lookup(N('Subtype')) === N('Type3') ? Math.abs(f.lookup(N('FontMatrix'), PDFArray).lookup(0).asNumber()) : .001;
    const u = f.lookup(N('ToUnicode')); if (u instanceof PDFRawStream) { const t = latin(bytesOf(u));
        for (const [, b] of t.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const [, c, v] of b.matchAll(/<([\da-f\s]+)>\s*<([\da-f\s]*)>/gi)) map.set(parseInt(c, 16), utf16(v));
        for (const [, b] of t.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const [, a, z, v, l] of b.matchAll(/<([\da-f]+)>\s*<([\da-f]+)>\s*(?:<([\da-f\s]+)>|\[([^\]]*)\])/gi)) { const p = parseInt(a, 16), q = Math.min(parseInt(z, 16), p + 65535), many = l?.match(/[\da-f]+/gi); for (let c = p; c <= q; c++) { if (many) { if (many[c - p]) map.set(c, utf16(many[c - p])); } else { const s = utf16(v); map.set(c, s.slice(0, -1) + String.fromCharCode(s.charCodeAt(s.length - 1) + c - p)); } } } }
    if (two) { const d = f.lookup(N('DescendantFonts'), PDFArray).lookup(0, PDFDict), w = d.lookup(N('W')); rest = d.lookup(N('DW'))?.asNumber?.() ?? 1000; if (w instanceof PDFArray) for (let i = 0; i < w.size();) { const a = w.lookup(i).asNumber(), x = w.lookup(i + 1); if (x instanceof PDFArray) { for (let k = 0; k < x.size(); k++) wide.set(a + k, x.lookup(k).asNumber()); i += 2; } else { const v = w.lookup(i + 2).asNumber(); for (let c = a; c <= x.asNumber(); c++) wide.set(c, v); i += 3; } } }
    else { const a = f.lookup(N('FirstChar'))?.asNumber?.() ?? 0, w = f.lookup(N('Widths')); if (w instanceof PDFArray) for (let k = 0; k < w.size(); k++) wide.set(a + k, w.lookup(k) instanceof PDFNumber ? w.lookup(k).asNumber() : 0); else rest = 500; }
    return { bytes: two ? 2 : 1, wide: (c) => (wide.get(c) ?? rest) * own, text: (c) => { const s = map.get(c); return s && !/[\0\ufffd\ue000-\uf8ff]/.test(s) ? s : null; } };
}
const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];

/** Every piece of text on the page with its place: { t, x0, x1, y, size, exact }. */
function pieces(page) {
    const res = page.node.Resources(), fonts = new Map(), out = [], c = page.node.Contents(), streams = c instanceof PDFArray ? c.asArray().map((r) => page.doc.context.lookup(r)) : [c], src = streams.map((s) => latin(s instanceof PDFRawStream ? bytesOf(s) : s.getUnencodedContents())).join('\n');
    const font = (k) => { if (!fonts.has(k)) fonts.set(k, fontOf(res.lookup(N('Font'), PDFDict).lookup(N(k.slice(1)), PDFDict))); return fonts.get(k); };
    let g = { m: [1, 0, 0, 1, 0, 0], f: null, size: 1, cs: 0, ws: 0, lead: 0, h: 1, rise: 0, mode: 0 }, tm = g.m, lm = g.m, args = []; const kept = [], spans = [];
    const put = (t, x0, x1, y, size) => { const s = spans.find((z) => z.t !== null); if (!s) { if (t === null) throw new Unsure('letter'); out.push({ t, x0, x1, y, size, exact: false }); return; } if (!s.p) { s.p = { t: s.t, x0, x1, y, size, exact: true, w: -1 }; out.push(s.p); } if (x1 - x0 > s.p.w) Object.assign(s.p, { x0, x1, y, size, w: x1 - x0 }); };
    const showText = (s) => { if (!g.f) throw new Unsure('font'); for (let i = 0; i + g.f.bytes <= s.length; i += g.f.bytes) { const k = g.f.bytes === 2 ? s.charCodeAt(i) << 8 | s.charCodeAt(i + 1) : s.charCodeAt(i), w = g.f.wide(k) * g.size * g.h, a = mul(tm, g.m); if (Math.abs(a[1]) > Math.abs(a[0]) * .02) throw new Unsure('slope'); if (g.mode === 3) throw new Unsure('hidden'); const x = a[4], z = x + w * a[0]; put(g.f.text(k), Math.min(x, z), Math.max(x, z), a[5], Math.abs(g.size * a[3])); tm = mul([1, 0, 0, 1, w + (g.cs + (g.f.bytes === 1 && k === 32 ? g.ws : 0)) * g.h, 0], tm); } };
    const move = (x, y) => { lm = tm = mul([1, 0, 0, 1, x, y], lm); };
    for (const x of tokens(src)) {
        if (typeof x !== 'string' || x[0] === '/') { args.push(x); continue; } const a = args; args = [];
        switch (x) {
            case 'q': kept.push({ ...g }); break; case 'Q': g = kept.pop() ?? g; break; case 'cm': g.m = mul(a, g.m); break; case 'BT': tm = lm = [1, 0, 0, 1, 0, 0]; break;
            case 'Tf': g.f = font(a[0]); g.size = a[1]; break; case 'Tc': g.cs = a[0]; break; case 'Tw': g.ws = a[0]; break; case 'TL': g.lead = a[0]; break; case 'Tz': g.h = a[0] / 100; break; case 'Ts': g.rise = a[0]; break; case 'Tr': g.mode = a[0]; break;
            case 'Td': move(a[0], a[1]); break; case 'TD': g.lead = -a[1]; move(a[0], a[1]); break; case 'Tm': lm = tm = a; break; case 'T*': move(0, -g.lead); break;
            case 'Tj': showText(a[0].s); break; case "'": move(0, -g.lead); showText(a[0].s); break; case '"': [g.ws, g.cs] = a; move(0, -g.lead); showText(a[2].s); break;
            case 'TJ': for (const z of a[0].l) { if (typeof z === 'number') tm = mul([1, 0, 0, 1, -z / 1000 * g.size * g.h, 0], tm); else showText(z.s); } break;
            case 'BMC': spans.push({ t: null }); break; case 'BDC': spans.push({ t: textOf(a[1]?.d?.['/ActualText']) }); break; case 'EMC': spans.pop(); break;
            case 'Do': { const o = res.lookup(N('XObject'), PDFDict).lookup(N(a[0].slice(1))); if (o?.dict?.lookup(N('Subtype')) !== N('Image')) throw new Unsure('form'); break; }
        }
    }
    return out;
}
/** Pieces of one line, right to left -> the line as it is written. Numbers and foreign words keep their own direction. */
function lineOf(list) {
    list.sort((a, b) => b.x0 + b.x1 - a.x0 - a.x1); const size = Math.max(...list.map((p) => p.size)), run = []; let ltr = []; const flush = () => { let tail = []; while (ltr.length && !/[\p{L}\p{N}%]/u.test(ltr.at(-1))) tail.unshift(ltr.pop()); run.push(...ltr.reverse(), ...tail); ltr = []; };
    list.forEach((p, i) => { let t = p.t.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u00ad\ufeff]/g, ''); const gap = i ? list[i - 1].x0 - p.x1 : 0, space = gap > size * .16; if (AR.test(t) || MARK.test(t) || (/^[–—]$/.test(t.trim()) && /\p{N}/u.test(ltr.at(-1) ?? ''))) flush(); /* a range, 1–12, goes right to left */ if (space) (ltr.length ? ltr : run).push(' '); if (/[\p{N}a-zA-Z]/u.test(t) && !AR.test(t)) ltr.push(t); else if (ltr.length) ltr.push(t); else run.push(p.exact ? t : FLIP[t] ?? t); }); flush();
    return { t: run.join('').replace(/\s+/g, ' ').replace(/ (?=[،؛؟.:!»)\]])/g, '').trim(), size, y: list[0].y, x0: Math.min(...list.map((p) => p.x0)), x1: Math.max(...list.map((p) => p.x1)) };
}
const words = (t) => t.split(' ').filter((w) => /\p{L}/u.test(w)).length;
/** The letter a verse rhymes with. */
const rhymeOf = (t) => { const b = t.replace(/[^\u0621-\u064a]/g, ''), c = b.replace(/(?:وا|[اويىه])$/, ''); return c.at(-1) ?? ''; };
const rhymed = (list, least = 3) => { if (list.length < least) return false; const n = new Map(); for (const t of list) n.set(rhymeOf(t), (n.get(rhymeOf(t)) ?? 0) + 1); return Math.max(...n.values()) >= Math.max(2, list.length * .7); };
/** Two halves of a verse. The number of the verse is shown, but not said. */
const verse = (a, b, whole) => ({ verse: [a, b], toString: () => whole });
/** Lines -> paragraphs and verses. Two columns of prose: the order is not known, so nothing is given. */
function compose(lines) {
    const parts = []; let last = null; const prose = (l, left) => { const goesOn = last && !/[.!?؟:]$/.test(last.t) && Math.abs(last.size - l.size) < 1 && last.x0 - left < l.size * 4 && last.y - l.y < l.size * 2.6; if (goesOn) parts[parts.length - 1] += ` ${l.t}`; else parts.push(l.t); last = l; };
    const left = Math.min(...lines.filter((l) => !l.cells).map((l) => l.x0));
    for (let i = 0; i < lines.length;) {
        const star = (l) => !l.cells && /^(.*\p{L}\S*)\s*(?:\*{1,}|…+|\.{3,}|={2,}|[*٭۞](?:\s*[*٭۞])*)\s*(\S*\p{L}.*)$/u.exec(l.t);
        if (lines[i].cells) {
            let k = i; while (k < lines.length && lines[k].cells) k++; const block = lines.slice(i, k), bare = block.map((l) => l.cells.filter((c, n) => !(n === 0 && /^[\p{N}#.)(\-–]+$/u.test(c)))), pairs = bare.filter((c) => c.length === 2 && c.every((x) => words(x) <= 9)), half = (x) => words(x) > 1 && !/[\p{N}—–]/u.test(x), body = pairs.filter((c) => c.every(half));
            const poem = body.length > block.length * .7 && rhymed(body.map((c) => c[1]), 2), airy = block.every((l, n) => !n || block[n - 1].y - l.y > l.size * 1.9);
            if (!poem && !airy) return null; block.forEach((l, n) => { const c = bare[n]; if (poem && c.length === 2 && c.every(half)) parts.push(verse(c[0], c[1], l.t)); else if (poem && /^(?:ال)?صدر (?:ال)?عجز$/.test(c.join(' '))) parts.push({ verse: null, toString: () => l.t }); else parts.push(l.cells.join('، ')); }); last = null; i = k; continue;
        }
        if (star(lines[i])) { const [, a, b] = star(lines[i]); parts.push(verse(a, b, lines[i].t)); last = null; i++; continue; }
        /* the second half under the first */
        let k = i; while (k < lines.length && !lines[k].cells && !star(lines[k]) && words(lines[k].t) > 1 && words(lines[k].t) <= 8 && Math.abs(lines[k].size - lines[i].size) < 1 && !/[.:]$/.test(lines[k].t)) k++; const n = (k - i) & ~1, ends = lines.slice(i, i + n).filter((_, j) => j % 2).map((l) => l.t);
        if (n >= 4 && rhymed(ends, 2) && ends.every((e) => rhymeOf(e) === rhymeOf(ends[0]))) { for (let j = i; j < i + n; j += 2) parts.push(verse(lines[j].t, lines[j + 1].t, `${lines[j].t} ${lines[j + 1].t}`)); last = null; i += n; continue; }
        prose(lines[i], left); i++;
    }
    return parts;
}
/** The file -> a reader: page number -> its paragraphs, or null when they are not known for sure. */
export async function openInside(bytes) {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    return (n) => { try {
        const all = pieces(doc.getPage(n - 1)).filter((p) => p.t); if ((all.map((p) => p.t.normalize('NFKC')).join('').match(/[\u0621-\u064a]/g)?.length ?? 0) < 12) return null;
        /* a vowel that stands by itself cannot be given to its letter for sure */
        if (all.some((p) => MARK.test(p.t.trim()))) return null; const rows = []; for (const p of all.sort((a, b) => b.y - a.y)) { const r = rows.find((q) => Math.abs(q.y - p.y) < Math.max(q.size, p.size) * .45); if (r) r.list.push(p); else rows.push({ y: p.y, size: p.size, list: [p] }); }
        /* where columns begin: the same right edge after a gap, line after line */
        const starts = rows.map((r) => { const out = []; let end = null; for (const p of r.list.filter((x) => x.t.trim()).sort((a, b) => b.x1 - a.x1)) { if (end !== null && end - p.x1 > r.size * .9) out.push(p.x1); end = Math.min(end ?? p.x0, p.x0); } return out; }), edge = (x) => starts.filter((l) => l.some((y) => Math.abs(x - y) < 3)).length >= 3;
        const lines = rows.map((r) => { const cells = [[]]; let end = null; for (const p of r.list.filter((x) => x.t.trim()).sort((a, b) => b.x1 - a.x1)) { if (end !== null && (end - p.x1 > r.size * 2.5 || (end - p.x1 > r.size * .9 && edge(p.x1)))) cells.push([]); cells.at(-1).push(p); end = Math.min(end ?? p.x0, p.x0); } if (cells.length < 2) return { ...lineOf(r.list), cells: null }; const c = cells.filter((l) => l.length).map((l) => { const x0 = Math.min(...l.map((p) => p.x0)), x1 = Math.max(...l.map((p) => p.x1)); return lineOf(r.list.filter((p) => p.x0 >= x0 - .1 && p.x1 <= x1 + .1)); }); return { t: c.map((x) => x.t).join(' '), size: r.size, y: r.y, x0: c.at(-1).x0, x1: c[0].x1, cells: c.map((x) => x.t) }; }).filter((l) => /[\p{L}\p{N}]/u.test(l.t));
        return compose(lines); } catch (e) { if (!(e instanceof Unsure)) console.warn(e); return null; } };
}
