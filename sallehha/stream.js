// Page content streams: cuts them into operators without changing a byte, follows the text position, and puts marked content around it.
const WS = new Set([0, 9, 10, 12, 13, 32]), DELIM = new Set([...'()<>[]{}/%'].map((c) => c.charCodeAt(0)));
/** -> [{ op, a: start of its operands, b: end, args: [[start, end]] }]. Throws when the stream cannot be followed. */
export function operators(d) {
    const out = []; let i = 0, args = []; const n = d.length;
    const skipString = () => { let depth = 0; for (; i < n; i++) { const c = d[i]; if (c === 92) i++; else if (c === 40) depth++; else if (c === 41 && !--depth) { i++; return; } } throw Error('string'); };
    const skipDict = () => { let depth = 0; while (i < n) { const c = d[i]; if (c === 40) { skipString(); continue; } if (c === 60 && d[i + 1] === 60) { depth++; i += 2; continue; } if (c === 62 && d[i + 1] === 62) { i += 2; if (!--depth) return; continue; } if (c === 60) { while (i < n && d[i] !== 62) i++; } i++; } throw Error('dict'); };
    while (i < n) {
        const c = d[i]; if (WS.has(c)) { i++; continue; } if (c === 37) { while (i < n && d[i] !== 10 && d[i] !== 13) i++; continue; }
        const s = i;
        if (c === 40) { skipString(); args.push([s, i]); continue; } if (c === 60 && d[i + 1] === 60) { skipDict(); args.push([s, i]); continue; }
        if (c === 60) { while (i < n && d[i] !== 62) i++; i++; args.push([s, i]); continue; }
        if (c === 91) { let depth = 0; while (i < n) { const k = d[i]; if (k === 40) { skipString(); continue; } if (k === 60 && d[i + 1] === 60) { skipDict(); continue; } if (k === 91) depth++; if (k === 93 && !--depth) { i++; break; } i++; } args.push([s, i]); continue; }
        if (c === 47) { i++; while (i < n && !WS.has(d[i]) && !DELIM.has(d[i])) i++; args.push([s, i]); continue; } if (c === 41 || c === 62 || c === 93 || c === 123 || c === 125) { i++; continue; }
        while (i < n && !WS.has(d[i]) && !DELIM.has(d[i])) i++; const w = txt(d, s, i);
        if (/^[+-]?[\d.][\d.eE+-]*$|^[+-]$/.test(w) || /^(true|false|null)$/.test(w)) { args.push([s, i]); continue; }
        if (w === 'BI') { // inline picture: its data can hold anything, so look for a clean end
            let j = i; while (j < n && !(d[j] === 73 && d[j + 1] === 68 && WS.has(d[j - 1]) && WS.has(d[j + 2]))) j++; j += 3; for (; j < n; j++) if (d[j] === 69 && d[j + 1] === 73 && WS.has(d[j - 1]) && (j + 2 >= n || WS.has(d[j + 2])) && !d.subarray(j + 2, Math.min(n, j + 12)).some((x) => x > 127)) break; if (j >= n) throw Error('inline picture'); i = j + 2; out.push({ op: 'BI', a: args[0]?.[0] ?? s, b: i, args: [] }); args = []; continue;
        }
        out.push({ op: w, a: args[0]?.[0] ?? s, b: i, args }); args = [];
    }
    return out;
}
export const txt = (d, a, b) => { let s = ''; for (let i = a; i < b; i++) s += String.fromCharCode(d[i]); return s; };
const mul = (m, k) => [m[0] * k[0] + m[1] * k[2], m[0] * k[1] + m[1] * k[3], m[2] * k[0] + m[3] * k[2], m[2] * k[1] + m[3] * k[3], m[4] * k[0] + m[5] * k[2] + k[4], m[4] * k[1] + m[5] * k[3] + k[5]];
/** Number of character codes in the operands of Tj or TJ. wide: two bytes a character. */
function codes(d, [a, b], wide) { let n = 0; for (let i = a; i < b; i++) { if (d[i] === 40) { let depth = 1; for (i++; i < b && depth; i++) { if (d[i] === 92) { i++; while (i + 1 < b && d[i] >= 48 && d[i] < 56 && d[i + 1] >= 48 && d[i + 1] < 56) i++; n++; } else if (d[i] === 40) { depth++; n++; } else if (d[i] === 41) { if (--depth) n++; } else n++; } i--; } else if (d[i] === 60) { let h = 0; for (i++; i < b && d[i] !== 62; i++) if (!WS.has(d[i])) h++; n += h / 2; } } return wide ? n / 2 : n; }
/** Where the unit square of a picture lands: pictures can be turned or upside down. */
const around = ([a, b, c, d, e, f]) => { const x = [e, e + a, e + c, e + a + c], y = [f, f + b, f + d, f + b + d]; return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
const PATH = new Set(['m', 'l', 'c', 'v', 'y', 're', 'h']), PAINT = new Set(['S', 's', 'f', 'F', 'f*', 'B', 'B*', 'b', 'b*']);

/** Pieces of a page in the order of the stream: { kind: text | picture | form | drawing, first, last, x, y, size, chars }. kindOf(name) says what an XObject is; isWide(name) whether a font uses two bytes. */
export function pieces(d, ops, { kindOf, isWide, isBold = () => false }) {
    const out = [], st = [], marks = []; let ctm = [1, 0, 0, 1, 0, 0], tm = ctm, lm = ctm, lead = 0, fs = 1, font = '', render = 0, from = -1; const strip = new Set(); let hiddenDepth = 0;
    const N = (o) => o.args.map(([a, b]) => Number(txt(d, a, b))); const move = (x, y) => { lm = mul([1, 0, 0, 1, x, y], lm); tm = lm; };
    ops.forEach((o, i) => {
        const w = o.op;
        if (w === 'q') st.push([ctm, fs, font, lead, render]); else if (w === 'Q') { if (st.length) [ctm, fs, font, lead, render] = st.pop(); } else if (w === 'cm') { const v = N(o); if (v.length === 6) ctm = mul(v, ctm); }
        else if (w === 'BT') { tm = lm = [1, 0, 0, 1, 0, 0]; } else if (w === 'Tf') { font = txt(d, ...o.args[0]).slice(1); fs = N(o)[1]; } else if (w === 'TL') lead = N(o)[0]; else if (w === 'Tr') render = N(o)[0]; else if (w === 'Td') move(...N(o)); else if (w === 'TD') { const v = N(o); lead = -v[1]; move(...v); } else if (w === 'Tm') { lm = tm = N(o); } else if (w === 'T*') move(0, -lead);
        else if (w === 'Tj' || w === 'TJ' || w === "'" || w === '"') { if (w === "'" || w === '"') move(0, -lead); const m = mul(tm, ctm); const chars = o.args.length ? codes(d, o.args.at(-1), isWide(font)) : 0; out.push({ kind: hiddenDepth ? 'artifact' : 'text', first: i, last: i, x: m[4], y: m[5], size: Math.abs(fs) * (Math.hypot(m[2], m[3]) || 1), chars, render, bold: isBold(font) }); }
        else if (PATH.has(w)) { if (from < 0) from = i; } else if (PAINT.has(w)) { out.push({ kind: hiddenDepth ? 'artifact' : 'drawing', first: from < 0 ? i : from, last: i }); from = -1; } else if (w === 'n') from = -1; else if (w === 'sh') out.push({ kind: hiddenDepth ? 'artifact' : 'drawing', first: i, last: i });
        else if (w === 'Do') { const k = kindOf(txt(d, ...o.args[0]).slice(1)); out.push({ kind: hiddenDepth ? 'artifact' : k, first: i, last: i, x: ctm[4], y: ctm[5], w: Math.hypot(ctm[0], ctm[1]), h: Math.hypot(ctm[2], ctm[3]), box: around(ctm) }); } else if (w === 'BI') out.push({ kind: hiddenDepth ? 'artifact' : 'picture', first: i, last: i, x: ctm[4], y: ctm[5], w: Math.hypot(ctm[0], ctm[1]), h: Math.hypot(ctm[2], ctm[3]), box: around(ctm) });
        else if (w === 'BMC' || w === 'BDC') { const tag = txt(d, ...o.args[0]), props = o.args[1] ? txt(d, ...o.args[1]) : ''; const art = tag === '/Artifact', keep = tag === '/OC' || art || (/ActualText/.test(props) && !/MCID/.test(props)); if (!keep) strip.add(i); marks.push({ keep, art }); if (art) hiddenDepth++; }
        else if (w === 'EMC') { const m = marks.pop(); if (!m || !m.keep) strip.add(i); if (m?.art) hiddenDepth--; } else if (w === 'MP' || w === 'DP') strip.add(i);
    });
    if (marks.length || hiddenDepth) throw Error('marks do not close'); return { list: out, strip };
}

/** The same bytes with marks around the pieces and the old marks taken out. mark(piece) -> text that opens it, or ''. */
export function rewrite(d, ops, list, strip, mark) {
    const open = new Map(), close = new Set(); for (const p of list) { const m = mark(p); if (m) { open.set(p.first, m); close.add(p.last); } }
    const parts = [], enc = (s) => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; }; let at = 0;
    ops.forEach((o, i) => { if (strip.has(i)) { parts.push(d.subarray(at, o.a), enc(' ')); at = o.b; return; } if (open.has(i)) { parts.push(d.subarray(at, o.a), enc(`${open.get(i)}\n`)); at = o.a; } if (close.has(i)) { parts.push(d.subarray(at, o.b), enc('\nEMC\n')); at = o.b; } });
    parts.push(d.subarray(at)); const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let k = 0; for (const p of parts) { all.set(p, k); k += p.length; } return all;
}
