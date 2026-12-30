// Money on a card machine: finds the amount among the words that were read, and compares it with the amount the person heard.
// The rule of this file: a wrong "it matches" is the worst result, so anything doubtful comes back as "not sure".
// Values are whole thousandths (250.00 -> 250000), so that nothing is lost to rounding.

export const CURRENCY = { EGP: /^(EGP|E£|LE|L\.E\.?|ج\.?م\.?)$/i, GEL: /^(GEL|₾)$/i, USD: /^(USD|US\$|\$)$/i, EUR: /^(EUR|€)$/i, GBP: /^(GBP|£)$/i, SAR: /^(SAR|SR)$/i, AED: /^(AED|DHS?)$/i, KWD: /^(KWD|KD)$/i, BHD: /^(BHD|BD)$/i, OMR: /^OMR$/i, JOD: /^(JOD|JD)$/i, QAR: /^(QAR|QR)$/i, TRY: /^(TRY|TL|₺)$/i, MAD: /^MAD$/i, TND: /^TND$/i, LYD: /^LYD$/i, IQD: /^IQD$/i };
const THREE = new Set(['KWD', 'BHD', 'OMR', 'JOD', 'TND', 'LYD', 'IQD']);
export const currencyOf = (w) => Object.keys(CURRENCY).find((k) => CURRENCY[k].test(w.replace(/[:;,]+$/, ''))) ?? null;

const latin = (s) => s.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/٫/g, '.').replace(/٬/g, ',');
/** One written number -> { value, alt }. alt is a second possible meaning ("2.500" is 2500 or two and a half). null when it is not a clean number. */
export function parseNumber(text, currency) {
    const s = latin(text).trim(); if (!/^\d[\d.,'’ ]*$/.test(s) || /[.,'’ ]$/.test(s)) return null;
    const seps = [...s.matchAll(/[.,'’ ]/g)]; if (!seps.length) return { value: Number(s) * 1000, alt: null, point: false };
    const last = seps.at(-1), tail = s.length - last.index - 1, head = s.slice(0, last.index), groups = (x) => /^\d{1,3}([.,'’ ]\d{3})*$/.test(x) && new Set(x.match(/[.,'’ ]/g)).size <= 1, whole = (x) => Number(x.replace(/\D/g, ''));
    if (tail === 2 && /[.,]/.test(last[0]) && (/^\d+$/.test(head) || (groups(head) && !head.includes(last[0])))) return { value: whole(head) * 1000 + Number(s.slice(-2)) * 10, alt: null, point: true };
    if (tail !== 3) return null;
    const mixed = seps.length > 1 && head.includes(last[0]) === false, asPoint = /[.,]/.test(last[0]) && (/^\d+$/.test(head) || (mixed && groups(head))) ? whole(head) * 1000 + Number(s.slice(-3)) : null, asGroup = groups(s) ? whole(s) * 1000 : null;
    if (asPoint !== null && (THREE.has(currency) || asGroup === null)) return { value: asPoint, alt: null, point: true }; if (asGroup === null) return null;
    return { value: asGroup, alt: asPoint, point: false };
}

// ---------- what the person heard ----------
const W = {
    en: { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: -100, thousand: -1000 },
    ar: { صفر: 0, واحد: 1, واحده: 1, اتنين: 2, اثنين: 2, اثنان: 2, تلاته: 3, ثلاثه: 3, تلات: 3, ثلاث: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5, سته: 6, ست: 6, سبعه: 7, سبع: 7, تمانيه: 8, ثمانيه: 8, تمن: 8, ثمان: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10, حداشر: 11, اتناشر: 12, تلتاشر: 13, اربعتاشر: 14, خمستاشر: 15, ستاشر: 16, سبعتاشر: 17, تمنتاشر: 18, تسعتاشر: 19, عشرين: 20, عشرون: 20, تلاتين: 30, ثلاثين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, تمانين: 80, ثمانين: 80, تسعين: 90, ميه: 100, مايه: 100, ميتين: 200, متين: 200, ميتان: 200, اربعماءه: 400, تلاتميه: 300, ثلاثميه: 300, ثمانميه: 800, ثمانيميه: 800, اربعميه: 400, ميت: 100, مايتين: 200, تلتميه: 300, ثلاثمايه: 300, تلتمايه: 300, ربعميه: 400, اربعمايه: 400, ربعمايه: 400, خمسميه: 500, خمسمايه: 500, ستميه: 600, ستمايه: 600, سبعميه: 700, سبعمايه: 700, تمنميه: 800, ثمانمايه: 800, تمنمايه: 800, تسعميه: 900, تسعمايه: 900, الف: -1000, الاف: -1000, تلاف: -1000, الفين: 2000 },
};
const arabic = (s) => s.replace(/[\u064b-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و');
const KA = { ნულ: 0, ერთ: 1, ორ: 2, სამ: 3, ოთხ: 4, ხუთ: 5, ექვს: 6, შვიდ: 7, რვა: 8, ცხრა: 9, ათ: 10, თერთმეტ: 11, თორმეტ: 12, ცამეტ: 13, თოთხმეტ: 14, თხუთმეტ: 15, თექვსმეტ: 16, ჩვიდმეტ: 17, თვრამეტ: 18, ცხრამეტ: 19 }, KA20 = { ოც: 20, ორმოც: 40, სამოც: 60, ოთხმოც: 80 }, KA100 = { ას: 100, ორას: 200, სამას: 300, ოთხას: 400, ხუთას: 500, ექვსას: 600, შვიდას: 700, რვაას: 800, ცხრაას: 900 };
/** Number words in the order they were said -> a whole number, or null. Each place (thousands, hundreds, tens, ones) may come once: "two fifty" can be 250 or 2.50, so it is not guessed. */
function compose(list, strict) {
    let total = 0, thousand = false, hund = null, ten = null, unit = null, any = false; const rest = () => (hund ?? 0) + (ten ?? 0) + (unit ?? 0), low = () => ten !== null || unit !== null;
    for (const { v, and } of list) {
        if (any && !thousand && hund === null && ten === null && unit === 0) return null; /* nothing follows a zero */
        if (v === -1000) { if (thousand) return null; total = (hund !== null || low() ? rest() : 1) * 1000; thousand = true; hund = ten = unit = null; }
        else if (v === 2000) { if (thousand || hund !== null || low()) return null; total = 2000; thousand = true; }
        else if (v === -100) { if (hund !== null) return null; hund = (low() ? rest() : 1) * 100; ten = unit = null; }
        else if (v === 100 && unit > 2 && ten === null && hund === null && !and) { hund = unit * 100; unit = null; } /* "ست ميه" */
        else if (v >= 100) { if (hund !== null || low()) return null; hund = v; }
        else if (v >= 10) { if (ten !== null || (unit !== null && (strict || !and || v < 20 || !unit))) return null; ten = v; }
        else { if (unit !== null || (ten !== null && (ten < 20 || !v)) || (!v && any)) return null; unit = v; }
        any = true;
    }
    return any ? total + rest() : null;
}
/** Georgian number words: two hundred fifty is said as "two hundred, twice twenty and ten". */
function georgian(s) {
    const list = []; let half = 0; for (const word of s.split(/\s+/)) { if (/^(ლარი|ლარ|და|არის)$/.test(word)) continue; if (/^(ნახევარი|ნახევარ)$/.test(word)) { half = 500; continue; } const w = word.replace(/ი$/, ''); if (w === 'ათას') { list.push({ v: -1000 }); continue; } let v = KA[w] ?? KA100[w] ?? KA20[w]; if (v === undefined) { const m = w.match(/^(ოც|ორმოც|სამოც|ოთხმოც)და(.+)$/); v = m && KA[m[2]] !== undefined ? KA20[m[1]] + KA[m[2]] : undefined; } if (v === undefined) return null; list.push({ v }); }
    let total = 0, thousand = false, hund = null, part = null; for (const { v } of list) { if (v === -1000) { if (thousand) return null; total = (hund !== null || part !== null ? (hund ?? 0) + (part ?? 0) : 1) * 1000; thousand = true; hund = part = null; } else if (v >= 100) { if (hund !== null) return null; if (part !== null) { if (v !== 100 || part < 2 || part > 9) return null; hund = part * 100; part = null; } else hund = v; } else { if (part !== null) return null; part = v; } }
    return list.length ? (total + (hund ?? 0) + (part ?? 0)) * 1000 + half : null;
}
const MAIN = /(?:^|\s)(?:dollars?|pounds?|euros?|lari|bucks?|egp|جنيه|جنيهات|دولار|يورو|لاري|ريال|درهم|ლარი)(?=\s|$)/, SMALL = /\s(?:cents?|pence|tetri|قرش|قروش|سنت|تيتري|თეთრი)$/, POINT = /\s(?:point|dot|فاصله|نقطه|მთელი)\s/;
const SKIPS = /^(and|a|they|said|it|is|its|was|قالوا|قالولي|قالي|قال|المبلغ|مبلغ|حوالي|egp|pounds?|dollars?|bucks?|euros?|lari|جنيه|جنيهات|لاري|ريال|درهم|دولار|يورو|بس|only)$/;
const wordOf = (w) => W.en[w] ?? W.ar[w] ?? (w.startsWith('و') ? W.ar[w.slice(1)] : undefined);
/** "250", "١٢٥٫٥٠", "two hundred and fifty", "ميتين وخمسين جنيه ونص" -> thousandths, or null when it can mean more than one amount. */
export function heard(text) {
    const s = arabic(latin(String(text ?? '')).toLowerCase()).replace(/\s+/g, ' ').trim(); if (!s) return null;
    /* "twelve dollars and fifty cents": the small coins are a part of one, never a whole amount */
    if (SMALL.test(s)) { const body = s.replace(SMALL, ''), m = body.match(MAIN), left = m ? body.slice(0, m.index).trim() : '', right = (m ? body.slice(m.index + m[0].length) : body).trim(), c = heard(right), a = m ? heard(left) : 0; return c === null || a === null || c % 1000 || a % 1000 || (m && c >= 100000) ? null : a + c / 100; }
    const nums = s.match(/\d[\d.,]*/g)?.map((x) => x.replace(/[.,]+$/, '')); if (nums?.length) {
        const m = s.match(/(\d[\d.,]*)\s*(thousand|k|hundred|الف|الاف|تلاف|ميه|مايه)(?=\s|$)(.*)$/); /* "5 thousand" is not 5 */
        if (m) { if (/\d/.test(s.slice(0, m.index))) return null; const n = parseNumber(m[1]) ?? (/^\d+[.,]\d$/.test(m[1]) ? { value: Math.round(Number(m[1].replace(',', '.')) * 1000) } : null), by = /^(hundred|ميه|مايه)$/.test(m[2]) ? 100 : 1000, more = m[3].trim().replace(/^and /, '').replace(/^و(?=\d)/, ''); if (!n || n.alt) return null; if (/^(ونص|ونصف|(a )?half)$/.test(more)) return null; const tail = more && !more.split(' ').every((w) => SKIPS.test(w)) ? heard(more) : 0; return tail === null || tail >= by * 1000 ? null : n.value * by + tail; }
        if (s.split(/[\s-]+/).some((w) => wordOf(w) !== undefined)) return null; /* digits and words together: not guessed */
        if (nums.length > 2) return null; const a = parseNumber(nums[0]) ?? (/^\d+[.,]\d$/.test(nums[0]) ? { value: Math.round(Number(nums[0].replace(',', '.')) * 1000) } : null); if (!a || a.alt) return a?.alt ? a.value : null; if (nums.length === 1) return a.value + (/(ونص|ونصف|and a half)/.test(s) && a.value % 1000 === 0 ? 500 : 0); return /^\d{1,2}$/.test(nums[1]) && a.value % 1000 === 0 && !/^\s*[-/x*]\s*$/.test(s.slice(s.indexOf(nums[0]) + nums[0].length, s.lastIndexOf(nums[1]))) ? a.value + Number(nums[1]) * 10 : null;
    }
    const p = s.match(POINT); if (p) { const a = heard(s.slice(0, p.index)), ws = s.slice(p.index + p[0].length).split(' ').filter((w) => !SKIPS.test(w)), ds = ws.map(wordOf); if (a === null || a % 1000 || !ds.length || ds.length > 2 || ds.some((d) => d === undefined || d < 0)) return null; if (ds.every((d) => d < 10)) return a + (ds.length === 1 ? ds[0] * 100 : ds[0] * 100 + ds[1] * 10); const f = heard(ws.join(' ')); return f === null || f >= 100000 ? null : a + f / 100; }
    if (/[ა-ჰ]/.test(s)) return georgian(s);
    let half = 0; const list = []; for (const w of s.replace(/-/g, ' ').split(/\s+/)) { if (/^(ونص|ونصف|half)$/.test(w)) { half = 500; continue; } if (w === 'وربع') { half = 250; continue; } const v = wordOf(w); if (v === undefined) { if (SKIPS.test(w)) continue; return null; } if (half) return null; list.push({ v, and: W.en[w] === undefined && W.ar[w] === undefined }); }
    if (!list.length) return half || null; const last = list.at(-1).v; if (half && (last < 0 || last >= 100)) return null; /* "الف ونص" is 1500 to some and 1000.50 to others */
    const n = compose(list, /[a-z]/.test(s)); return n === null ? null : n * 1000 + half;
}

// ---------- what the machine shows ----------
const GOOD = /\b(total|amount|amt|sale|purchase|pay|payment|due|charge)\b/i, TOTAL = /\btotal\b/i, SIDE = /\b(sub\s*-?\s*total|tip|gratuity|tax|vat|change|balance|discount|cash\s*back|cashback|service|fee|surcharge|points|limit)\b/i;
const NOISE = /\b(tid|mid|stan|rrn|auth|ref|invoice|inv|batch|trace|terminal|merchant|receipt|card\s*no|table|server|order|ver|version|tel|phone)\b|[*x•]{2,}\s*\d|\d{1,2}[:]\d{2}|\d{1,4}[/-]\d{1,2}[/-]\d{1,4}|%/i;
export const isPin = (lines) => lines.some((l) => /\b(enter|input|key in|your)?\s*pin\b/i.test(l.text) && !/\bno pin\b/i.test(l.text));
/** lines: [{ text, words: [{ t, conf, x0, y0, x1, y1 }] }] -> every amount-like number with its place. */
export function candidates(lines) {
    const out = [];
    lines.forEach((l, li) => { if (NOISE.test(l.text)) return; const ws = l.words;
        for (let i = 0; i < ws.length; i++) {
            let t = ws[i].t.replace(/^[:=]+/, '').replace(/[:;]+$/, ''), cur = null, m; if ((m = t.match(/^(\p{L}[\p{L}.]{0,3}|[$€£₾₺])(\d.*)$/u)) && currencyOf(m[1])) { cur = currencyOf(m[1]); t = m[2]; } else if ((m = t.match(/^(.*\d)(\p{L}{2,3}|[$€£₾₺])$/u)) && currencyOf(m[2])) { cur = currencyOf(m[2]); t = m[1]; }
            if (!/^\d/.test(t)) continue; let j = i, conf = ws[i].conf, spaced = false; cur ??= currencyOf(ws[i - 1]?.t ?? '');
            while (/^\d{1,3}([ ]\d{3})*$/.test(t) && ws[j + 1] && /^\d{3}([.,]\d{2})?$/.test(ws[j + 1].t) && ws[j + 1].x0 - ws[j].x1 < (ws[j].y1 - ws[j].y0) * .8) { j++; t += ` ${ws[j].t}`; conf = Math.min(conf, ws[j].conf); spaced = true; }
            cur ??= currencyOf(ws[j + 1]?.t ?? ''); const n = parseNumber(t, cur); if (!n) { i = j; continue; }
            const box = { x0: ws[i].x0, y0: Math.min(ws[i].y0, ws[j].y0), x1: ws[j].x1, y1: Math.max(ws[i].y1, ws[j].y1) }, h = box.y1 - box.y0; const above = lines[li - 1], near = above && !/\d/.test(above.text) && box.y0 - Math.max(...above.words.map((w) => w.y1)) < h * 2.2 ? above.text : ''; const label = /\p{L}{3}/u.test(l.text.replace(ws.slice(i, j + 1).map((w) => w.t).join(' '), '')) && (GOOD.test(l.text) || SIDE.test(l.text)) ? l.text : near;
            const side = SIDE.test(label), good = !side && GOOD.test(label); if (!n.point && !cur && !good && !side) { i = j; continue; }
            out.push({ text: t, ...n, spaced, currency: cur, conf, box, h, kind: side ? 'side' : good ? (TOTAL.test(label) ? 'total' : 'amount') : 'plain' }); i = j;
        } }); return out;
}
const one = (list) => (new Set(list.map((c) => c.value)).size === 1 ? list.reduce((a, b) => (b.conf > a.conf ? b : a)) : null);
/** The amount that will be paid, or { many } when the screen shows several and nothing says which. */
export function pick(lines) {
    const all = candidates(lines).filter((c) => c.value > 0); for (const k of ['total', 'amount']) { const c = all.filter((x) => x.kind === k); if (c.length) { const o = one(c); /* a tip or a tax without a total: the total was not read */ if (o && k === 'amount' && lines.some((l) => /\b(tip|gratuity|tax|vat|service|fee|surcharge|sub\s*-?\s*total)\b/i.test(l.text) && /\d/.test(l.text))) return { many: all, all }; return o ? { best: o, all } : { many: c, all }; } }
    const plain = all.filter((x) => x.kind === 'plain'); if (!plain.length) return { all }; const o = one(plain); if (o) return { best: o, all }; const by = [...plain].sort((a, b) => b.h - a.h), next = by.find((c) => c.value !== by[0].value); return by[0].h > next.h * 1.4 ? { best: by[0], all } : { many: plain, all };
}

/** Collects readings and speaks only when they agree. */
export class Judge {
    constructor(want = null) { this.want = want; this.reads = []; }
    /** r: { value, alt, spaced, point, currency, checked }. checked: a second look at the number alone gave the same digits. Returns null until sure. */
    add(r, { final = false } = {}) {
        this.reads.push(r); if (this.reads.length > 8) this.reads.shift(); const good = this.reads.filter((x) => x.checked), mine = good.filter((x) => x.value === r.value), other = this.reads.filter((x) => x.value !== r.value); if (!r.checked || mine.length < (final ? 1 : 2) || other.length * 3 > mine.length) return null;
        const currency = mine.map((x) => x.currency).find(Boolean) ?? null, a = { value: r.value, currency }; if (r.alt !== null && r.alt !== undefined) { if (this.want === r.value || this.want === r.alt || this.want === null) return { ...a, verdict: 'unclear', alt: r.alt }; }
        if (this.want === null) return { ...a, verdict: 'read' }; if (r.value === this.want) return { ...a, verdict: 'match' };
        // "250.00" read as "25000": the point was lost, or it really is a hundred times more. Look for longer, then say so.
        if (!r.point && r.value === this.want * 100) return mine.length >= 4 ? { ...a, verdict: 'unclear', alt: this.want } : null;
        return { ...a, verdict: r.value > this.want ? 'more' : 'less', by: Math.abs(r.value - this.want) };
    }
}
export const show = (v) => { const a = Math.floor(v / 1000), f = v % 1000; return a + (f ? '.' + String(f).padStart(3, '0').replace(/^(\d\d)0$/, '$1') : ''); };
