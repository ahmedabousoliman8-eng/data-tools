// Reads the Arabic that is written inside a PDF, letter for letter and with its vowels, instead of guessing it from the picture.
// Gives lines only when every letter of the page is known for sure; otherwise null, and the page is read from its picture.
import { PDFDocument, PDFName, PDFDict, PDFArray, PDFNumber, PDFRawStream, decodePDFRawStream } from '../sallehha/lib/pdf-lib.esm.min.js';
const N = (s) => PDFName.of(s), MARK = /^[\u064b-\u065f\u0670\u06d6-\u06ed]+$/, AR = /[\u0621-\u064a\u0671-\u06d3]/, FLIP = { '(': ')', ')': '(', '[': ']', ']': '[', '«': '»', '»': '«', '{': '}', '}': '{', '﴾': '﴿', '﴿': '﴾', '<': '>', '>': '<' };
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
    const two = f.lookup(N('Subtype')) === N('Type0'), map = new Map(), wide = new Map(); let rest = 0; if (two && f.lookup(N('Encoding')) !== N('Identity-H')) throw new Unsure('encoding'); if (f.lookup(N('Subtype')) === N('Type3')) throw new Unsure('type3');
    const u = f.lookup(N('ToUnicode')); if (u instanceof PDFRawStream) { const t = latin(bytesOf(u));
        for (const [, b] of t.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const [, c, v] of b.matchAll(/<([\da-f\s]+)>\s*<([\da-f\s]*)>/gi)) map.set(parseInt(c, 16), utf16(v));
        for (const [, b] of t.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const [, a, z, v, l] of b.matchAll(/<([\da-f]+)>\s*<([\da-f]+)>\s*(?:<([\da-f\s]+)>|\[([^\]]*)\])/gi)) { const p = parseInt(a, 16), q = Math.min(parseInt(z, 16), p + 65535), many = l?.match(/[\da-f]+/gi); for (let c = p; c <= q; c++) { if (many) { if (many[c - p]) map.set(c, utf16(many[c - p])); } else { const s = utf16(v); map.set(c, s.slice(0, -1) + String.fromCharCode(s.charCodeAt(s.length - 1) + c - p)); } } } }
    if (two) { const d = f.lookup(N('DescendantFonts'), PDFArray).lookup(0, PDFDict), w = d.lookup(N('W')); rest = d.lookup(N('DW'))?.asNumber?.() ?? 1000; if (w instanceof PDFArray) for (let i = 0; i < w.size();) { const a = w.lookup(i).asNumber(), x = w.lookup(i + 1); if (x instanceof PDFArray) { for (let k = 0; k < x.size(); k++) wide.set(a + k, x.lookup(k).asNumber()); i += 2; } else { const v = w.lookup(i + 2).asNumber(); for (let c = a; c <= x.asNumber(); c++) wide.set(c, v); i += 3; } } }
    else { const a = f.lookup(N('FirstChar'))?.asNumber?.() ?? 0, w = f.lookup(N('Widths')); if (w instanceof PDFArray) for (let k = 0; k < w.size(); k++) wide.set(a + k, w.lookup(k) instanceof PDFNumber ? w.lookup(k).asNumber() : 0); else rest = 500; }
    return { bytes: two ? 2 : 1, wide: (c) => (wide.get(c) ?? rest) / 1000, text: (c) => { const s = map.get(c); return s && !/[\0\ufffd\ue000-\uf8ff]/.test(s) ? s : null; } };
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
    list.forEach((p, i) => { let t = p.t.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u00ad\ufeff]/g, ''); const gap = i ? list[i - 1].x0 - p.x1 : 0, space = gap > size * .16; if (AR.test(t) || MARK.test(t)) flush(); if (space) (ltr.length ? ltr : run).push(' '); if (/[\p{N}a-zA-Z]/u.test(t) && !AR.test(t)) ltr.push(t); else if (ltr.length) ltr.push(t); else run.push(p.exact ? t : FLIP[t] ?? t); }); flush();
    return { t: run.join('').replace(/\s+/g, ' ').replace(/ (?=[،؛؟.:!»)\]])/g, '').trim(), size, y: list[0].y, x0: Math.min(...list.map((p) => p.x0)), x1: Math.max(...list.map((p) => p.x1)) };
}
/** The file -> a reader: page number -> its paragraphs, or null when they are not known for sure. */
export async function openInside(bytes) {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    return (n) => { try {
        const all = pieces(doc.getPage(n - 1)).filter((p) => p.t); if ((all.map((p) => p.t.normalize('NFKC')).join('').match(/[\u0621-\u064a]/g)?.length ?? 0) < 12) return null;
        /* a vowel that stands by itself cannot be given to its letter for sure */
        if (all.some((p) => MARK.test(p.t.trim()))) return null; const rows = []; for (const p of all.sort((a, b) => b.y - a.y)) { const r = rows.find((q) => Math.abs(q.y - p.y) < Math.max(q.size, p.size) * .45); if (r) r.list.push(p); else rows.push({ y: p.y, size: p.size, list: [p] }); }
        /* two columns: the order of the lines is not known */
        for (const r of rows) { const l = r.list.filter((p) => p.t.trim()).sort((a, b) => b.x1 - a.x1); for (let i = 1; i < l.length; i++) if (Math.min(...l.slice(0, i).map((p) => p.x0)) - l[i].x1 > r.size * 2.5) return null; }
        const lines = rows.map((r) => lineOf(r.list)).filter((l) => /[\p{L}\p{N}]/u.test(l.t)), left = Math.min(...lines.map((l) => l.x0)), parts = []; let last = null;
        for (const l of lines) { const goesOn = last && !/[.!?؟:]$/.test(last.t) && Math.abs(last.size - l.size) < 1 && last.x0 - left < l.size * 4 && last.y - l.y < l.size * 2.6; if (goesOn) parts[parts.length - 1] += ` ${l.t}`; else parts.push(l.t); last = l; }
        return parts; } catch (e) { if (!(e instanceof Unsure)) console.warn(e); return null; } };
}
/** Is it written with its vowels? Then they are said as they are. */
export const vowelled = (t) => (t.match(/[\u064b-\u0652]/g)?.length ?? 0) > (t.match(/[\u0621-\u064a]/g)?.length ?? 0) * .4;
