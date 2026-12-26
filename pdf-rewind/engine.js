// PDF Rewind engine: finds the earlier versions that a PDF still carries and compares them.
// Many programs save an edit by adding it to the end of the file ("incremental update"); the bytes before it are the
// earlier version, complete and readable. No network and no DOM here, so the same code runs in tests.

const has = (b, at, s) => { for (let i = 0; i < s.length; i++) if (b[at + i] !== s.charCodeAt(i)) return false; return true; };
const isWs = (c) => c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0;
const isNum = (c) => c >= 48 && c <= 57;
const skipWs = (b, i) => { while (i < b.length && isWs(b[i])) i++; return i; };

/** Byte lengths of every complete version in the file, oldest first. The last one is the file as received. */
export function findVersions(b) {
    let start = 0;
    for (let i = 0; i < Math.min(b.length, 1024); i++) if (has(b, i, '%PDF-')) { start = i; break; }
    const out = [];
    for (let i = start; i < b.length - 9; i++) {
        if (b[i] !== 115 || !has(b, i, 'startxref')) continue;
        let p = skipWs(b, i + 9); let n = 0; let digits = 0;
        while (isNum(b[p])) { n = n * 10 + b[p] - 48; p++; digits++; }
        // 0 marks the first part of a file prepared for fast web view, not a version.
        if (!digits || n === 0) continue;
        p = skipWs(b, p);
        if (!has(b, p, '%%EOF')) continue;
        p += 5; if (b[p] === 13) p++; if (b[p] === 10) p++;
        // The pointer must lead to a real cross-reference inside this version; an attached PDF fails this check.
        const x = skipWs(b, start + n);
        if (x >= i) continue;
        let ok = has(b, x, 'xref');
        if (!ok) { let q = x; while (isNum(b[q])) q++; if (q > x) { q = skipWs(b, q); const g = q; while (isNum(b[q])) q++; ok = q > g && has(b, skipWs(b, q), 'obj'); } }
        if (!ok || out.at(-1)?.xref === n) continue;
        out.push({ end: p, xref: n });
    }
    if (!out.length) return [b.length];
    const ends = out.map((o) => o.end);
    ends[ends.length - 1] = b.length;
    return ends;
}

const RTL = /[\u0590-\u08FF\uFB1D-\uFEFC]/;

/** Text of one page as visual lines: { text, box: [x1, y1, x2, y2] } in PDF units. */
export function toLines(items) {
    const parts = items.filter((t) => t.str && t.str.trim()).map((t) => {
        const [a, bb, , , x, y] = t.transform; const h = t.height || Math.hypot(a, bb) || 1;
        return { s: t.str, x, y, w: t.width || 0, h };
    }).sort((p, q) => q.y - p.y || p.x - q.x);
    const rows = [];
    for (const p of parts) {
        const r = rows.find((o) => Math.abs(o.y - p.y) < Math.min(o.h, p.h) * 0.45);
        if (r) { r.parts.push(p); r.h = Math.max(r.h, p.h); } else rows.push({ y: p.y, h: p.h, parts: [p] });
    }
    return rows.map((r) => {
        const rtl = r.parts.filter((p) => RTL.test(p.s)).length * 2 > r.parts.length;
        r.parts.sort((p, q) => (rtl ? q.x - p.x : p.x - q.x));
        let text = '';
        r.parts.forEach((p, i) => {
            const q = r.parts[i - 1];
            if (q) { const gap = rtl ? q.x - (p.x + p.w) : p.x - (q.x + q.w); if (gap > r.h * 0.15 || /\s$/.test(q.s) || /^\s/.test(p.s)) text += ' '; }
            text += p.s;
        });
        // Printed Arabic often comes as shaped letters; NFKC turns them back into normal ones.
        text = text.replace(/\s+/g, ' ').trim(); if (rtl) text = text.normalize('NFKC');
        return { text, box: [Math.min(...r.parts.map((p) => p.x)), r.y - r.h * 0.28, Math.max(...r.parts.map((p) => p.x + p.w)), r.y + r.h] };
    });
}

/** Longest common subsequence as pairs of indexes. */
function common(a, b, same = (x, y) => x === y) {
    let s = 0; while (s < a.length && s < b.length && same(a[s], b[s])) s++;
    let e = 0; while (e < a.length - s && e < b.length - s && same(a[a.length - 1 - e], b[b.length - 1 - e])) e++;
    const n = a.length - s - e; const m = b.length - s - e; const pairs = [];
    for (let i = 0; i < s; i++) pairs.push([i, i]);
    if (n && m && n * m <= 9_000_000) {
        const w = m + 1; const t = new Uint16Array((n + 1) * w);
        for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = same(a[s + i], b[s + j]) ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
        for (let i = 0, j = 0; i < n && j < m;) { if (same(a[s + i], b[s + j])) { pairs.push([s + i, s + j]); i++; j++; } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++; else j++; }
    }
    for (let i = e; i > 0; i--) pairs.push([a.length - i, b.length - i]);
    return pairs;
}
const words = (s) => s.match(/\s+|[^\s]+/g) || [];

/** Word marks for a pair of lines: [{ s, changed }] for each side. */
export function markWords(before, now) {
    const a = words(before); const b = words(now); const pairs = common(a, b);
    const ka = new Set(pairs.map((p) => p[0])); const kb = new Set(pairs.map((p) => p[1]));
    const run = (list, keep) => { const out = []; list.forEach((s, i) => { const changed = !keep.has(i); if (out.at(-1)?.changed === changed) out.at(-1).s += s; else out.push({ s, changed }); }); return out; };
    return [run(a, ka), run(b, kb)];
}
function alike(x, y) {
    const a = words(x).filter((s) => s.trim()); const b = words(y).filter((s) => s.trim());
    return (2 * common(a, b).length) / (a.length + b.length || 1);
}

/** Changed lines between two pages. */
export function compareLines(before, now) {
    const pairs = common(before.map((l) => l.text), now.map((l) => l.text));
    const ka = new Set(pairs.map((p) => p[0])); const kb = new Set(pairs.map((p) => p[1]));
    let gone = before.filter((_, i) => !ka.has(i)); let came = now.filter((_, i) => !kb.has(i));
    // The same line in another place was moved, not changed.
    gone = gone.filter((g) => { const i = came.findIndex((c) => c.text === g.text); if (i < 0) return true; came.splice(i, 1); return false; });
    const out = [];
    for (const g of gone) {
        let best = -1; let top = 0;
        came.forEach((c, i) => { const near = Math.max(0, 1 - Math.abs(c.box[1] - g.box[1]) / 40) * 0.6 + Math.max(0, 1 - Math.abs(c.box[0] - g.box[0]) / 60) * 0.2; const v = alike(g.text, c.text) + near; if (v > top) { top = v; best = i; } });
        if (best >= 0 && top >= 0.55) out.push({ before: g, now: came.splice(best, 1)[0] }); else out.push({ before: g, now: null });
    }
    for (const c of came) out.push({ before: null, now: c });
    return out.sort((p, q) => (q.now || q.before).box[1] - (p.now || p.before).box[1]);
}

/** Pairs the pages of two versions, also when pages were added or removed. */
export function pairPages(before, now) {
    const key = (p) => p.lines.map((l) => l.text).join('\n');
    if (before.length === now.length) return before.map((_, i) => [i, i]);
    const same = common(before.map(key), now.map(key)); const out = []; let i = 0; let j = 0;
    for (const [a, b] of [...same, [before.length, now.length]]) {
        while (i < a || j < b) out.push([i < a ? i++ : null, j < b ? j++ : null]);
        if (a < before.length && b < now.length) { out.push([a, b]); i = a + 1; j = b + 1; }
    }
    return out;
}

const NOTE = { Highlight: 'highlight', Underline: 'underline', StrikeOut: 'strike-through', Text: 'comment', FreeText: 'text box', Ink: 'drawing', Stamp: 'stamp', Square: 'box', Circle: 'circle', Line: 'line', Popup: null, Link: null };
const noteText = (n) => (n.contentsObj?.str || n.contents || (n.textContent || []).join(' ') || '').trim();

/** New, removed and changed form values, comments and signatures. */
export function compareNotes(before, now) {
    const out = []; const old = new Map(before.map((n) => [n.id, n]));
    const value = (n) => { const v = Array.isArray(n.fieldValue) ? n.fieldValue.join(', ') : n.fieldValue; return v === null || v === undefined || v === 'Off' ? '' : String(v); };
    for (const n of now) {
        const o = old.get(n.id); old.delete(n.id);
        if (n.subtype === 'Widget') {
            if (n.fieldType === 'Sig') { if (!o || (!o.hasAppearance && n.hasAppearance)) out.push({ kind: 'signature', label: 'Signature field added or filled', rect: n.rect }); continue; }
            const a = o ? value(o) : ''; const b = value(n);
            if (a !== b) out.push({ kind: 'field', label: `Form field${n.fieldName ? ` "${n.fieldName}"` : ''}`, before: a, now: b, rect: n.rect });
            continue;
        }
        if (NOTE[n.subtype] === null) continue;
        const name = NOTE[n.subtype] || 'mark';
        if (!o) out.push({ kind: 'note', label: `Added ${name}`, before: '', now: noteText(n), rect: n.rect, box: n.subtype === 'FreeText' });
        else if (noteText(o) !== noteText(n)) out.push({ kind: 'note', label: `Changed ${name}`, before: noteText(o), now: noteText(n), rect: n.rect });
    }
    for (const o of old.values()) if (o.subtype !== 'Widget' && NOTE[o.subtype] !== null) out.push({ kind: 'note', label: `Removed ${NOTE[o.subtype] || 'mark'}`, before: noteText(o), now: '', rect: o.rect });
    return out;
}

/** "D:20261212093000+02'00'" -> "2026-12-12 09:30" (as written in the file) */
export function pdfDate(s) {
    const m = /^(?:D:)?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?/.exec(s || '');
    return m ? `${m[1]}-${m[2] || '01'}-${m[3] || '01'}${m[4] ? ` ${m[4]}:${m[5] || '00'}` : ''}` : '';
}

/** Opens one version and reads what is needed to compare it. */
export async function readVersion(pdfjs, bytes, end, options = {}, maxPages = 300) {
    const task = pdfjs.getDocument({ data: bytes.slice(0, end), isEvalSupported: false, verbosity: 0, stopAtErrors: false, ...options });
    const doc = await task.promise;
    const info = (await doc.getMetadata().catch(() => null))?.info || {};
    const pages = [];
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
        const page = await doc.getPage(n);
        const [text, notes] = await Promise.all([page.getTextContent(), page.getAnnotations().catch(() => [])]);
        pages.push({ lines: toLines(text.items), notes });
    }
    return { doc, close: () => task.destroy(), end, pages, numPages: doc.numPages, info: { title: info.Title || '', author: info.Author || '', creator: info.Creator || '', producer: info.Producer || '', created: pdfDate(info.CreationDate), modified: pdfDate(info.ModDate) } };
}

const overlaps = (a, b) => a && b && Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > Math.min(a[3] - a[1], b[3] - b[1]) * 0.4;
const union = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

/** All differences from one version to a later one. */
export function compareVersions(a, b) {
    const out = [];
    for (const [i, j] of pairPages(a.pages, b.pages)) {
        if (i === null) { out.push({ kind: 'page', label: 'Page added', pageNow: j, before: '', now: b.pages[j].lines.slice(0, 3).map((l) => l.text).join(' / ') }); continue; }
        if (j === null) { out.push({ kind: 'page', label: 'Page removed', pageBefore: i, before: a.pages[i].lines.slice(0, 3).map((l) => l.text).join(' / '), now: '' }); continue; }
        const notes = compareNotes(a.pages[i].notes, b.pages[j].notes); const from = out.length;
        for (const c of compareLines(a.pages[i].lines, b.pages[j].lines)) out.push({ kind: 'text', label: c.before && c.now ? 'Text changed' : c.now ? 'Text added' : 'Text removed', pageBefore: i, pageNow: j, before: c.before?.text || '', now: c.now?.text || '', rectBefore: c.before?.box, rectNow: c.now?.box });
        // Editors often erase the old words and lay a text box over the gap: show that as one change.
        for (const n of [...notes]) {
            if (!n.box || !n.now) continue;
            const hit = out.slice(from).find((c) => c.kind === 'text' && c.before && c.now.length < c.before.length && overlaps(c.rectBefore, n.rect));
            if (!hit) continue;
            hit.now = `${hit.now} ${n.now}`.trim(); hit.label = 'Text replaced'; hit.rectNow = hit.rectNow ? union(hit.rectNow, n.rect) : n.rect;
            notes.splice(notes.indexOf(n), 1);
        }
        for (const { box, ...c } of notes) out.push({ ...c, pageBefore: i, pageNow: j, rectNow: c.rect, rect: undefined });
    }
    return out;
}
