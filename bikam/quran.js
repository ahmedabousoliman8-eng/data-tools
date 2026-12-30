// Knows the Quran. A page of it is never read from the guess of the reader: the verses are found in the kept text, and a real reciter is heard.
// Text: the Uthmani text of the Madinah Mushaf (QUL). Easy meaning: al-Tafsir al-Muyassar (QUL). Recitation: Mahmoud Khalil al-Husary, everyayah.com, one file for a verse.
const here = (p) => new URL(p, import.meta.url).href, BOX = 'recitation-1', FROM = 'https://everyayah.com/data/Husary_64kbps/', G = 5, TAIL = .54;
/** Letters only, without the alif: old and new spelling then agree. */
export const bones = (t) => t.replace(/[\u06dd\u06de\u06e9]/g, '').normalize('NFKC').replace(/[إأآٱاءٰ\u0621]/g, '').replace(/ى|ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه').replace(/[^\u0628-\u064a]|\u0640/g, '');
let book = null; const json = async (p) => { const r = await fetch(here(p)); if (!r.ok) throw Error(p); return r.json(); };
export function open(q) {
    const verses = [], from = []; let all = ''; q.text.forEach((s, i) => s.forEach((t, j) => { verses.push({ s: i + 1, a: j + 1, text: t.replace(/[\u06de\u06e9]/g, '').trim() }); from.push(all.length); all += bones(t); })); from.push(all.length);
    const at = new Map(); for (let i = 0; i + G <= all.length; i++) { const g = all.slice(i, i + G), l = at.get(g); if (l) l.push(i); else at.set(g, [i]); } return { ...q, verses, from, all, at };
}
export const bringQuran = () => (book ??= json('./model/quran.json').then(open).catch((e) => { book = null; throw e; }));
let easy = null; export const meaning = async (v) => { easy ??= json('./model/tafsir.json').catch((e) => { easy = null; throw e; }); return (await easy)[v.s - 1][v.a - 1]; };
const verseAt = (b, p) => { let lo = 0, hi = b.verses.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (b.from[m] <= p) lo = m; else hi = m - 1; } return lo; };
/** How much of a is found in b, in order: 0..1. */
const share = (a, b) => { if (!a) return 0; let row = new Uint16Array(b.length + 1); for (const c of a) { const r = new Uint16Array(b.length + 1); for (let j = 1; j <= b.length; j++) r[j] = c === b[j - 1] ? row[j - 1] + 1 : Math.max(row[j], r[j - 1]); row = r; } return row[b.length] / a.length; };
/** Text as it was read, with its mistakes -> the verses it is made of, or null when it is not a page of the Quran. */
export function find(b, text) {
    const q = bones(text), n = q.length; if (n < 14) return null; const hits = [], votes = new Map(), W = 80;
    for (let i = 0; i + G <= n; i++) { const l = b.at.get(q.slice(i, i + G)); if (!l || l.length > 400) continue; for (const p of l) { const d = Math.floor((p - i) / W); hits.push([i, p]); votes.set(d, (votes.get(d) ?? 0) + 1 / l.length); } } if (!hits.length) return null;
    /* the place where most of the text falls: letters go missing, so the distance may grow along the page */
    const near = Math.max(2, Math.ceil(n * .3 / W)); let best = 0, d0 = 0; for (const d of votes.keys()) { let s = 0; for (let k = -near; k <= near; k++) s += votes.get(d + k) ?? 0; if (s > best) { best = s; d0 = d; } }
    const lo = (d0 - near) * W, hi = (d0 + near + 1) * W, list = hits.filter(([i, p]) => p - i >= lo && p - i < hi).sort((x, y) => x[0] - y[0] || y[1] - x[1]);
    /* the best run that goes forward in both; a jump costs, so that a verse that comes back in the surah is taken from its own place */
    const m = list.length, worth = new Float32Array(m), back = new Int32Array(m).fill(-1); let end = -1, low = 0; for (let k = 0; k < m; k++) { const [i, p] = list[k]; worth[k] = 1; while (i - list[low][0] > 90) low++; for (let j = Math.max(low, k - 160); j < k; j++) { const [x, y] = list[j]; if (x >= i || y >= p) continue; const w = worth[j] + 1 - Math.min(9, Math.abs((p - y) - (i - x)) * .25); if (w > worth[k]) { worth[k] = w; back[k] = j; } } if (end < 0 || worth[k] > worth[end]) end = k; } let run = []; for (let k = end; k >= 0; k = back[k]) run.push(list[k]); run.reverse();
    /* a hit that does not keep step with its neighbours is chance */
    for (let turn = 0; turn < 2; turn++) run = run.filter(([i, p], k) => { const o = run.slice(Math.max(0, k - 6), k + 7).map(([x, y]) => y - x).sort((x, y) => x - y), m = o[o.length >> 1]; return Math.abs(p - i - m) <= 14; }); if (run.length < 4) return null;
    const seen = new Uint8Array(n); for (const [i] of run) seen.fill(1, i, i + G); const [i0, p0] = run[0], [i1, p1] = run.at(-1); let a = verseAt(b, p0), z = verseAt(b, p1 + G - 1); const bone = (k) => b.all.slice(b.from[k], b.from[k + 1]);
    /* verses at the ends that were read badly */
    let left = i0 - (p0 - b.from[a]); while (a > 0) { const t = bone(a - 1); if (left < t.length * .5 || share(t, q.slice(Math.max(0, left - Math.ceil(t.length * 1.25)), left)) < TAIL) break; a--; left -= t.length; } let right = i1 + G + (b.from[z + 1] - p1 - G); while (z < b.verses.length - 1) { const t = bone(z + 1); if (n - right < t.length * .5 || share(t, q.slice(right, right + Math.ceil(t.length * 1.25))) < TAIL) break; z++; right += t.length; }
    const cover = seen.reduce((x, y) => x + y, 0) / n, span = (Math.min(n, Math.max(right, i1 + G)) - Math.max(0, Math.min(left, i0))) / n;
    const size = (b.from[z + 1] - b.from[a]) / n, info = { cover, span, size }; return cover >= .36 && span >= .72 && size > .7 && size < 1.8 && (n >= 40 || cover > .7) ? { verses: b.verses.slice(a, z + 1), ...info } : { verses: null, ...info };
}
const box = () => caches.open(BOX), urlOf = (v) => `${FROM}${String(v.s).padStart(3, '0')}${String(v.a).padStart(3, '0')}.mp3`;
/** The recitation of one verse as sound; a verse heard once is kept and needs no internet again. */
export async function recite(v, ctx) { const u = urlOf(v), c = 'caches' in globalThis ? await box().catch(() => null) : null; let r = await c?.match(u); if (!r) { const f = await fetch(u); if (!f.ok) throw Error(`${f.status}`); const b = await f.arrayBuffer(); await c?.put(u, new Response(b.slice(0))).catch(() => {}); return ctx.decodeAudioData(b); } return ctx.decodeAudioData(await r.arrayBuffer()); }
export const BASMALA = { s: 1, a: 1 };
/** The spelling of the Mushaf -> everyday spelling, with its vowels, for a voice that only knows the everyday one. */
export const plain = (t) => t.normalize('NFC').replace(/[\u0640\u06d6-\u06ed\u0653]/g, '').replace(/ٱ/g, 'ا').replace(/ىٰ/g, 'ى').replace(/وٰ/g, 'ا').replace(/ٰ/g, 'ا').replace(/ءَا/g, 'آ').replace(/آ(?=ء)/g, 'ا').replace(/ِى/g, 'ِي').replace(/\s+/g, ' ').trim();
