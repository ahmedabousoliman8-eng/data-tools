// Reads one camera picture on the device. Nothing is sent anywhere.
import { pick, isPin, parseNumber } from './amount.js';
import { openPhoto, readAny } from '../sallehha/photo.js'; import { layerOf } from '../sallehha/ocr.js'; import { rowsOf, readBill, sentences } from './bill.js';
const here = (p) => new URL(p, import.meta.url).href, MODEL = { en: 'eng', digits: 'eng', ar: 'ara', ka: 'kat+eng' }, workers = {};
/** One reader for each language of paper; the card machine uses the English one. */
export function ready(lang = 'en') {
    workers[lang] ??= (async () => { const T = await import('../sallehha/lib/tess/tesseract.esm.min.js'), make = T.createWorker ?? T.default.createWorker; return make(MODEL[lang], 1, { workerPath: here('../sallehha/lib/tess/worker.min.js'), corePath: here('../sallehha/lib/tess'), langPath: here('./model'), gzip: false, workerBlobURL: true /* so that its files are kept for use without the internet */ }); })(); workers[lang].catch(() => { delete workers[lang]; }); return workers[lang];
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const cut = (src, x, y, w, h, k = 1) => { const c = canvas(w * k, h * k), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return c; };
function gray(c) { const { width: w, height: h } = c, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, o = new Uint8ClampedArray(w * h); for (let i = 0; i < o.length; i++) o[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; return { w, h, d: o }; }
function put(g) { const c = canvas(g.w, g.h), x = c.getContext('2d'), im = x.createImageData(g.w, g.h); for (let i = 0; i < g.d.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = g.d[i]; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); return c; }
/** Evens out light and glare: every point is measured against the light around it. */
export function even(g, r) {
    const { w, h, d } = g, W = w + 1, S = new Float64Array(W * (h + 1)), Q = new Float64Array(W * (h + 1)); for (let y = 0; y < h; y++) { let a = 0, b = 0; for (let x = 0; x < w; x++) { const v = d[y * w + x]; a += v; b += v * v; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + a; Q[(y + 1) * W + x + 1] = Q[y * W + x + 1] + b; } }
    const o = new Uint8ClampedArray(w * h); for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1); for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), n = (y1 - y0) * (x1 - x0), t = (M) => M[y1 * W + x1] - M[y0 * W + x1] - M[y1 * W + x0] + M[y0 * W + x0], m = t(S) / n, s = Math.sqrt(Math.max(0, t(Q) / n - m * m)); o[y * w + x] = 128 + (d[y * w + x] - m) / Math.max(26, s) * 62 /* the grain of the picture must not become writing */; } } return { w, h, d: o };
}
export function grayOf(src, w) { const W = src.videoWidth ?? src.width, H = src.videoHeight ?? src.height; return gray(cut(src, 0, 0, W, H, w / W)); }
const turn = (g) => ({ ...g, d: g.d.map((v) => 255 - v) });
/** How sharp and how bright the picture is. */
export function state(g) { let e = 0, s = 0, n = 0; for (let y = 2; y < g.h - 2; y += 2) for (let x = 2; x < g.w - 2; x += 2) { const i = y * g.w + x, l = 4 * g.d[i] - g.d[i - 1] - g.d[i + 1] - g.d[i - g.w] - g.d[i + g.w]; e += l * l; s += g.d[i]; n++; } return { sharp: Math.sqrt(e / n), light: s / n }; }
async function words(c, mode) { const w = await ready(); await w.setParameters({ classify_enable_learning: '0', tessedit_pageseg_mode: mode, user_defined_dpi: '150' }); const { data } = await w.recognize(c, {}, { blocks: true }); const lines = []; for (const b of data.blocks ?? []) for (const p of b.paragraphs ?? []) for (const l of p.lines ?? []) { const ws = (l.words ?? []).filter((x) => x.text?.trim()).map((x) => ({ t: x.text.trim(), conf: x.confidence, ...x.bbox })); if (ws.length) lines.push({ words: ws, y: Math.min(...ws.map((x) => x.y0)), x: ws[0].x0 }); }
    return join(lines); }
/** Sparse reading gives every piece alone; pieces at one height become one line again. */
function join(list) { const out = []; for (const l of list.flatMap((q) => q.words).sort((a, b) => a.y0 - b.y0)) { const m = (l.y0 + l.y1) / 2, h = l.y1 - l.y0, t = out.find((o) => o.some((w) => { const wh = w.y1 - w.y0; return m > w.y0 && m < w.y1 && Math.min(h, wh) > Math.max(h, wh) * .45; })); if (t) t.push(l); else out.push([l]); } return out.map((ws) => { ws.sort((a, b) => a.x0 - b.x0); return { words: ws, text: ws.map((w) => w.t).join(' ') }; }); }

/** The edge of the screen beside a number: a long straight line, far taller than the number, with an empty place of half a digit before it. A covered digit or a finger does not look like that. dir: -1 left, 1 right. */
function rim(g, box, dir) {
    const h = box.y1 - box.y0, from = dir < 0 ? box.x0 : box.x1, px = (x, y) => g.d[y * g.w + x], near = Math.round(from + dir * h * .14), free = Math.round(from + dir * h * .5), end = Math.round(from + dir * h * .85); if (Math.min(near, end) < 0 || Math.max(near, end) >= g.w) return false;
    const base = []; for (let y = Math.round(box.y0); y < box.y1; y++) base.push(px(near, y)); base.sort((a, b) => a - b); const paper = base[base.length >> 1]; let inkLo = 255, inkHi = 0; for (let y = Math.round(box.y0); y < box.y1; y++) for (let x = Math.round(box.x0); x < box.x1; x++) { const v = px(x, y); inkLo = Math.min(inkLo, v); inkHi = Math.max(inkHi, v); } const step = (inkHi - inkLo) * .12, at = [];
    for (let y = Math.max(0, Math.round(box.y0 - h)); y < Math.min(g.h, box.y1 + h); y += 2) { let x = near; const inside = y >= box.y0 && y < box.y1; while (x !== end + dir && Math.abs(px(x, y) - paper) <= step) x += dir; if (inside && (x - free) * dir < 0) return false; if (x === end + dir) { if (inside) at.push(null); continue; } let stay = 0, n = 0; for (let q = x + dir * 2; (end - q) * dir >= 0; q += dir) { n++; if (Math.abs(px(q, y) - paper) > step) stay++; } if (inside && n > 2 && stay < n * .9) return false; /* a thin stroke, like a 1 */ at.push([x, y]); }
    const p = at.filter(Boolean); if (p.length < h * .9) return false; const mx = p.reduce((a, q) => a + q[0], 0) / p.length, my = p.reduce((a, q) => a + q[1], 0) / p.length; let sxy = 0, syy = 0; for (const [x, y] of p) { sxy += (x - mx) * (y - my); syy += (y - my) ** 2; } const lean = syy ? sxy / syy : 0; if (Math.abs(lean) > .3) return false; return p.filter(([x, y]) => Math.abs(x - mx - lean * (y - my)) <= Math.max(2, h * .05)).length > p.length * .85;
}
/** Something written or a white glare touching the number, that was not read: a digit may be missing. */
function hidden(g, box, known) {
    const h = box.y1 - box.y0, at = (x0, x1) => { let s = 0, q = 0, n = 0, lo = 255, hi = 0; for (let y = Math.max(0, Math.round(box.y0)); y < Math.min(g.h, box.y1); y++) for (let x = Math.max(0, Math.round(x0)); x < Math.min(g.w, x1); x++) { const v = g.d[y * g.w + x]; s += v; q += v * v; n++; lo = Math.min(lo, v); hi = Math.max(hi, v); } return n ? { m: s / n, sd: Math.sqrt(Math.max(0, q / n - (s / n) ** 2)), lo, hi } : null; };
    const me = at(box.x0, box.x1); if (!me) return true; const contrast = me.hi - me.lo; for (const [a, b, dir] of [[box.x0 - h * .85, box.x0 - h * .12, -1], [box.x1 + h * .12, box.x1 + h * .85, 1]]) { if (a < 0 || b > g.w) return true; if (known.some((k) => k.x1 > a && k.x0 < b && k.y1 > box.y0 && k.y0 < box.y1 && !(k.x0 >= box.x0 - 2 && k.x1 <= box.x1 + 2) && !/\d/.test(k.t) && k.conf > 60)) continue; const z = at(a, b); if (z && z.sd > contrast * .2 && !rim(g, box, dir)) return true; } return false;
}
/** A second look at the number alone, larger. True only when the digits come out the same. */
async function again(src, k, c, other) {
    const b = c.box, h = (b.y1 - b.y0) / k, pad = h * .55, side = h * 2.2 /* digits next to the number must come into sight */, x = Math.max(0, b.x0 / k - side), y = Math.max(0, b.y0 / k - pad), w = Math.min(src.width - x, (b.x1 - b.x0) / k + side * 2), hh = Math.min(src.height - y, h + pad * 2), z = Math.min(4, 52 / h); let g = gray(cut(src, x, y, w, hh, z)); if (other) g = even(g, 40); let s = 0; for (const v of g.d) s += v; if (s / g.d.length < 128) g = turn(g);
    const l = await words(put(g), '7'); const text = l.map((q) => q.text).join(' '), want = c.text.replace(/\D/g, ''); const found = text.match(/\d[\d.,'’ ]*\d|\d/g) ?? []; if (found.length !== 1) return false; const t = found[0].trim(), v = parseNumber(t, c.currency); return t.replace(/\D/g, '') === want && (v?.value === c.value || (!c.point && v?.alt === c.value)); }
let round = 0, miss = 0; const LEAN = [0, 0, 9, -9];
/** The same picture, turned by some degrees around its middle. */
function lean(c, deg) { const o = canvas(c.width, c.height), g = o.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#777'; g.fillRect(0, 0, o.width, o.height); g.translate(o.width / 2, o.height / 2); g.rotate(deg * Math.PI / 180); g.drawImage(c, -o.width / 2, -o.height / 2); return o; }
/** One picture -> { read, many, pin, tip }. tip says how to move the phone: near, far, left, right, up, down, still, light, find. */
export async function look(src, opt) { const deg = LEAN[miss % 4], r = await lookAt(deg ? lean(src, deg) : src, opt); if (!r.read?.checked) miss++; return r; }
async function lookAt(src, { width = 1100 } = {}) {
    const k = Math.min(1, width / Math.max(src.width, src.height * .75)), small = cut(src, 0, 0, src.width, src.height, k), g = gray(small), st = state(g), flip = round++ % 2; if (st.light < 22) return { tip: 'light', st };
    const lines = await words(put(flip ? even(g, Math.round(g.w / 22)) : g), '11'); const sure = lines.map((l) => ({ ...l, words: l.words.filter((w) => w.conf > 30) })).filter((l) => l.words.length).map((l) => ({ ...l, text: l.words.map((w) => w.t).join(' ') })); if (sure.length > 28) return { st, tip: 'still', lines: [] }; /* grain taken for writing */ const pin = isPin(sure), p = pick(sure), all = sure.flatMap((l) => l.words).filter((w) => w.conf > 60 && /[\p{L}\d]{2}/u.test(w.t));
    if (p.many) return { many: p.many.map((c) => ({ value: c.value, currency: c.currency })), pin, st, lines: sure }; const c = p.best;
    if (!c) return { pin, st, lines: sure, tip: tipOf(all, g, st) }; const cutOff = hidden(g, c.box, sure.flatMap((l) => l.words)), checked = !cutOff && c.conf >= 60 && !c.spaced && await again(src, k, c, !flip);
    return { read: { value: c.value, alt: c.alt, point: c.point, currency: c.currency, checked }, pin, st, lines: sure, text: c.text, conf: c.conf, cutOff, tip: checked ? null : cutOff ? tipOf(all, g, st, c.box) : c.h < 15 ? 'near' : 'still' };
}
function tipOf(all, g, st, box) {
    const e = g.w * .03; const b = box ?? (all.length ? { x0: Math.min(...all.map((w) => w.x0)), x1: Math.max(...all.map((w) => w.x1)), y0: Math.min(...all.map((w) => w.y0)), y1: Math.max(...all.map((w) => w.y1)) } : null); if (!b) return st.sharp < 5 ? 'still' : 'find';
    const h = b.y1 - b.y0, m = box ? h : e; const l = b.x0 < m, r = b.x1 > g.w - m, u = b.y0 < e, d = b.y1 > g.h - e; if (l && r) return 'far'; if (r) return 'right'; if (l) return 'left'; if (u && !d) return 'up'; if (d && !u) return 'down'; if (box) return 'tilt'; const hs = all.map((w) => w.y1 - w.y0).sort((x, y) => x - y); return hs[hs.length >> 1] < 15 ? 'near' : 'still';
}

const each = (data) => (data.blocks ?? []).flatMap((b) => (b.paragraphs ?? []).flatMap((p) => (p.lines ?? []).flatMap((l) => l.words ?? []))), over = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
/** Letters from the first reader, numbers from the second, matched by their place on the paper. */
function better(first, second, strict) {
    const nums = each(second).filter((w) => w.confidence > 45 && /^[^\p{L}\d]{0,2}\d[\d.,:/-]*[^\p{L}\d]{0,2}$/u.test(w.text.trim())); const mid = (b) => (b.y0 + b.y1) / 2;
    for (const w of each(first)) { const t = w.text.trim(); if (/[٠-٩]/.test(t) || (/\p{L}{3}/u.test(t) && w.confidence > 50)) continue; const a = w.bbox, n = nums.find((q) => over(a.x0, a.x1, q.bbox.x0, q.bbox.x1) > Math.min(a.x1 - a.x0, q.bbox.x1 - q.bbox.x0) * .6 && Math.abs(mid(a) - mid(q.bbox)) < (q.bbox.y1 - q.bbox.y0) * .7); if (!n) continue; if (strict && !(/\d/.test(t) && !/\p{L}/u.test(t)) && (n.text.replace(/\D/g, '').length < 2 || n.confidence < 80)) continue; /* in a letter a small word must not become a number */ if (n.used) { w.text = ''; continue; } n.used = true; w.text = n.text; w.confidence = n.confidence; w.bbox = n.bbox; }
    return first;
}
/** A paper bill: lays the sheet flat, reads it, and makes sense of the rows. */
export async function paper(src, lang) {
    const w = await ready(lang); await w.setParameters({ classify_enable_learning: '0', tessedit_pageseg_mode: '6', preserve_interword_spaces: '0' }); /* the Arabic reader loses points and digits in numbers, the English one does not */ const digits = lang === 'ar' ? await ready('digits') : null; await digits?.setParameters({ classify_enable_learning: '0', tessedit_pageseg_mode: '6' }); const d = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, src.width, src.height); const ph = openPhoto({ data: d.data, width: d.width, height: d.height });
    const read = async (c) => { const run = async (x) => (await x.recognize(c, {}, { blocks: true })).data; if (!digits) return run(w); const [d1, d2] = await Promise.all([run(w), run(digits)]); return better(d1, d2); }, drawn = (p) => put({ w: p.width, h: p.height, d: p.g }), result = (layer) => { const rows = rowsOf(layer); return { rows, bill: readBill(rows), confidence: layer.confidence, words: layer.words }; };
    const layer = await readAny(async (W) => { const c = cut(src, 0, 0, src.width, src.height, W / src.width); return { image: c, width: c.width, height: c.height }; }, ph, async (p) => drawn(p), read); const first = result(layer); if (first.bill.sum === true) return { ...first, sure: true };
    /* The prices do not make the total: look again in other sizes. Without that proof a total counts only when two readings give the same one. */
    const all = [first]; for (const W of [1480, 1100, 1800]) { const p = ph.draw(W, layer.turn ?? 0), one = result(layerOf(await read(drawn(p)), p.width, p.height)); if (one.bill.sum === true) return { ...one, sure: true }; all.push(one); }
    const same = (a) => all.filter((b) => b.bill.total === a.bill.total).length, best = all.filter((a) => a.bill.total !== null).sort((a, b) => same(b) - same(a) || b.bill.items.length - a.bill.items.length)[0] ?? first; return { ...best, sure: best.bill.total !== null && same(best) >= 3 };
}

/** One quick look at an Arabic page, about a second. The words come out rough: enough to know a page of the Quran, not enough to read a letter. */
export async function glance(src, mode = '3') { const w = await ready('ar'), c = cut(src, 0, 0, src.width, src.height, 1800 / src.width); await w.setParameters({ classify_enable_learning: '0', tessedit_pageseg_mode: mode, preserve_interword_spaces: '0' }); return (await w.recognize(c)).data.text; }
/** Any written page: a letter, a message, a notice. Tries the language of the person first, others when that one does not fit. -> { parts, lang, confidence, words, out }. out: some writing touches the edge of the picture. */
export async function letter(src, langs) {
    const d = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, src.width, src.height), ph = openPhoto({ data: d.data, width: d.width, height: d.height }); let best = null;
    /* One quick look tells whether the page is in English: the wrong reader takes long to give up. */
    if (langs[0] !== 'en') try { const q = ph.draw(1240, 0), c = put({ w: q.width, h: q.height, d: q.g }), look1 = async (l) => { const x = await ready(l); await x.setParameters({ classify_enable_learning: '0', tessedit_pageseg_mode: '3' }); return layerOf((await x.recognize(c, {}, { blocks: true })).data, q.width, q.height).confidence; }; const a = await look1(langs[0]); if (a < 75 && await look1('en') > Math.max(75, a + 10)) langs = ['en', ...langs.filter((l) => l !== 'en')]; } catch { /* the full reading decides */ }
    for (const lang of langs) {
        let w, digits; try { w = await ready(lang); digits = lang === 'ar' ? await ready('digits') : null; } catch { continue; /* not here yet and no internet */ } for (const x of [w, digits]) await x?.setParameters({ classify_enable_learning: '0', tessedit_pageseg_mode: '3', preserve_interword_spaces: '0' });
        const run = async (x, c) => (await x.recognize(c, {}, { blocks: true })).data, read = async (c) => { if (!digits) return run(w, c); const [a, b] = await Promise.all([run(w, c), run(digits, c)]); return better(a, b, true); };
        const layer = await readAny(async (W) => { const c = cut(src, 0, 0, src.width, src.height, W / src.width); return { image: c, width: c.width, height: c.height }; }, ph, async (q) => put({ w: q.width, h: q.height, d: q.g }), read); const one = { lang, confidence: layer.confidence, words: layer.words, layer, worth: layer.confidence * Math.min(1, layer.words / 6) }; if (!best || one.worth > best.worth) best = one; if (best.worth >= 72) break;
    }
    if (!best) throw Error('no reader'); const { layer } = best, edge = layer.paras.flatMap((q) => q.lines).filter((l) => !ph.changed && (l.box[0] < layer.width * .008 || l.box[2] > layer.width * .992)).length; return { lang: best.lang, confidence: best.confidence, words: best.words, out: edge >= 2, parts: sentences(layer) };
}
