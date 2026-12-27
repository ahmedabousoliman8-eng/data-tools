// Reads a form: lines of text, the boxes to fill and what each one asks for, and what to know before signing. No page code here.
const AR = /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff]/;
export const isArabic = (s) => AR.test(s);
export const tidy = (s) => String(s ?? '').normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();
/** One spelling for search: no vowel marks, one alef, one yaa, western digits. */
export const plain = (s) => tidy(s).replace(/[\u064b-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).toLowerCase();

/** Text pieces of one page -> lines from top to bottom, each with pieces in reading order. */
export function linesOf(items, page = 1) {
    const all = items.filter((i) => i.str?.trim()).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.height) || Math.hypot(i.transform[2], i.transform[3]) || 10 }));
    const rows = [];
    for (const it of all.sort((a, b) => b.y - a.y)) { const r = rows.find((q) => Math.abs(q.y - it.y) < Math.min(q.h, it.h) * 0.55); if (r) r.p.push(it); else rows.push({ y: it.y, h: it.h, p: [it] }); }
    return rows.map((r) => {
        const rtl = r.p.reduce((n, i) => n + (isArabic(i.s) ? i.s.length : 0), 0) * 2 >= r.p.reduce((n, i) => n + (i.s.match(/\p{L}/gu)?.length ?? 0), 0) && r.p.some((i) => isArabic(i.s));
        r.p.sort((a, b) => a.x - b.x);
        // Pieces that touch are one group; a wide gap starts a new one (two questions side by side).
        const groups = []; for (const i of r.p) { const g = groups.at(-1); if (g && i.x - g.x1 < r.h * 1.4) { g.p.push(i); g.x1 = Math.max(g.x1, i.x + i.w); } else groups.push({ x0: i.x, x1: i.x + i.w, p: [i] }); }
        const join = (p) => { const o = rtl ? order(p) : p; let t = ''; o.forEach((i, k) => { const q = o[k - 1]; const gap = q ? (Math.max(i.x, q.x) - Math.min(i.x + i.w, q.x + q.w)) : 0; t += (q && gap > r.h * 0.12 ? ' ' : '') + i.s; }); t = tidy(t); return rtl ? t.replace(/(^|\s)([.،؛])(\d[\d/.,-]*)$/, '$1$3$2') : t; };
        const gs = groups.map((g) => ({ x0: g.x0, x1: g.x1, text: join(g.p) }));
        return { page, y: r.y, h: r.h, rtl, groups: gs, text: tidy((rtl ? [...gs].reverse() : gs).map((g) => g.text).join('  ')) };
    });
}
// In a right-to-left line, neighbours without Arabic (a price, an English name) keep their own left-to-right order.
function order(p) { const out = []; let run = []; const flush = () => { out.push(...run); run = []; }; for (const i of [...p].reverse()) { if (isArabic(i.s) || !/[\p{L}\p{N}]/u.test(i.s)) { flush(); out.push(i); } else run.unshift(i); } flush(); return out; }

const cleanLabel = (s) => tidy(tidy(s).replace(/[._…]{2,}|\u0640{3,}/g, ' ').replace(/^[\s:：\-–•*()\d.]+(?=\p{L})|[\s:：\-–*]+$/gu, ''));

/** The text that belongs to a box: beside it on the side where reading comes from, then above, then the other side. */
export function labelFor(rect, lines, { choice = false, rtl = true } = {}) {
    const [x0, y0, x1, y1] = rect, mid = (y0 + y1) / 2; let best = null;
    for (const l of lines) {
        const ly = l.y + l.h * 0.35, same = Math.abs(ly - mid) < Math.max(l.h * 0.8, Math.min((y1 - y0) / 2, 14));
        for (const g of l.groups) {
            const t = cleanLabel(g.text); if (!/\p{L}/u.test(t)) continue; let d = null;
            const right = g.x0 - x1, left = x0 - g.x1, first = choice ? !rtl : rtl; // the caption of a tick box stands after it
            if (same && right > -4) d = right + (first ? 0 : 60); else if (same && left > -4) d = left + (first ? 60 : 0);
            else if (l.y >= y1 - 3 && l.y - y1 < 26 && g.x1 > x0 - 6 && g.x0 < x1 + 6) d = 34 + (l.y - y1) * 2;
            if (d != null && d < 260 && (!best || d < best.d)) best = { d, t };
        }
    }
    return best ?? { t: '', d: 999 };
}

const SECRET = /قومي|هويه|جواز|حساب|ايبان|بطاق|رقم سري|كلمه السر|iban|passport|account|card|cvv|\bpin\b|password|ssn|social security|taxpayer|national id|id number|sort code|routing|პირადი ნომ|პასპორტ|ანგარიშ|პაროლ/;
export const isSecret = (label) => SECRET.test(plain(label));

/** Turns the widgets of all pages into questions. */
export function questions(pages) {
    const out = [], byName = new Map(); let signed = false;
    for (const { page, lines, widgets } of pages) {
        const ar = lines.filter((l) => l.rtl).length * 2 >= lines.length && lines.length > 0;
        for (const w of widgets) {
            if (w.fieldType === 'Sig' && w.hasOwnValue) signed = true;
            if (w.hidden || w.pushButton || (w.readOnly && w.fieldType !== 'Sig') || !w.rect || w.rect[2] - w.rect[0] < 1) continue;
            const kind = w.fieldType === 'Sig' ? 'signature' : w.checkBox ? 'check' : w.radioButton ? 'radio' : w.fieldType === 'Ch' ? 'list' : w.fieldType === 'Tx' ? 'text' : null; if (!kind) continue;
            const { t: near, d: far } = labelFor(w.rect, lines, { choice: kind === 'check' || kind === 'radio', rtl: ar }); const tip = tidy(w.alternativeText);
            if (byName.has(w.fieldName)) { const q = byName.get(w.fieldName); q.places.push({ page, rect: w.rect }); if (kind === 'radio') q.options.push({ value: w.buttonValue, label: near || tip }); continue; }
            const q = { name: w.fieldName, kind, page, places: [{ page, rect: w.rect }], label: kind === 'radio' ? groupTitle(w.rect, lines) || tip : tip || near, guessed: !tip, far, required: !!w.required, multiline: !!w.multiLine, comb: !!w.comb, max: w.maxLen || 0, now: Array.isArray(w.fieldValue) ? w.fieldValue[0] ?? '' : w.fieldValue ?? '', rtl: ar, y: w.rect[3], x: ar ? -w.rect[2] : w.rect[0] };
            if (kind === 'text' && !w.multiLine && q.label.length < 45 && /توقيع|الامضاء|امضاء|signature|sign here|ხელმოწერა/.test(plain(q.label)) && !/تاريخ|date|თარიღ/.test(plain(q.label))) q.kind = 'signature';
            if (kind === 'radio') { q.options = [{ value: w.buttonValue, label: near || tip }]; q.now = w.fieldValue; } if (kind === 'list') q.options = (w.options ?? []).map((o) => ({ value: o.exportValue, label: tidy(o.displayValue) || o.exportValue })).filter((o) => o.label);
            if (kind === 'check' && /^(نعم|لا|yes|no)$/.test(plain(q.label))) { const ask = questionOf(w.rect, lines); if (ask) q.label = `${ask}: ${q.label}`; }
            if (kind === 'check') { q.on = w.exportValue; q.now = !!w.fieldValue && w.fieldValue !== 'Off'; }
            byName.set(w.fieldName, q); out.push(q);
        }
    }
    out.sort((a, b) => a.page - b.page || (Math.abs(a.y - b.y) < 9 ? a.x - b.x : b.y - a.y));
    const seen = new Map(); for (const q of out) if (q.label) seen.set(q.label, (seen.get(q.label) ?? 0) + 1); const nth = new Map();
    out.forEach((q, i) => { q.n = i + 1; q.known = !!q.label;
        // A guess from running text can be wrong, and a wrong name is worse than none: the page then says that it is not sure.
        const o = (q.label.match(/\(/g) ?? []).length !== (q.label.match(/\)/g) ?? []).length; q.sure = !q.guessed || q.known && q.far < 60 && q.label.length <= (q.kind === 'check' ? 400 : 70) && !/^(?![\u10a0-\u10ff])\p{Ll}/u.test(q.label) && !(o && q.guessed);
        q.short = q.label; q.more = ''; if (q.label.length > 60) { const m = /^(.{6,90}?)\s*[(:.؛](?=\s|\p{L})/u.exec(q.label); q.short = m && m[1].length < q.label.length - 8 ? m[1] : q.label.length > 110 ? `${q.label.slice(0, 100).replace(/\s\S*$/, '')}…` : q.label; if (q.short !== q.label) q.more = q.label; }
        if (seen.get(q.label) > 1) { const k = (nth.get(q.label) ?? 0) + 1; nth.set(q.label, k); q.nth = k; q.of = seen.get(q.label); } q.secret = isSecret(q.label); });
    return { questions: out, signed };
}
/** The sentence that a yes/no box answers: on the same line or just above. */
function questionOf(rect, lines) { const mid = (rect[1] + rect[3]) / 2; const l = lines.filter((x) => x.y + x.h * .35 > mid - 8 && x.y - mid < 60).sort((a, b) => a.y - b.y).map((x) => cleanLabel(x.text).replace(/\s*(نعم|لا|yes|no)(\s+(نعم|لا|yes|no))*$/i, '')).find((x) => x.length > 12); return l ?? ''; }
function groupTitle(rect, lines) { const mid = (rect[1] + rect[3]) / 2; const near = lines.filter((l) => l.y + l.h * .35 > mid - 8 && l.y - mid < 45).sort((a, b) => a.y - b.y); for (const l of near) { const g = (l.rtl ? [...l.groups].reverse() : l.groups).find((k) => /[:؟?]\s*$/.test(k.text)); if (g) return cleanLabel(g.text); } return ''; }

/** What to hear before signing. Found by words, so it can miss things: the page must say so. */
const RULES = [
    ['penalty', /شرط جزاي|شرط جزائي|غرام|جزاء|تعويض قدره|penalt|liquidated damages|late (fee|charge)|\bfined?\b|early termination|ჯარიმ|პირგასამტეხლ|საურავ/],
    ['money', /(\d[\d,.٬٫]*\s*(جنيه|ريال|درهم|دينار|دولار|يورو|لاري|egp|sar|aed|usd|eur|%|٪))|([$€£]\s*\d)|((جنيه|ريال|درهم|دولار)\S*\s*\d)|\d[\d,.]*\s*في الم|\d[\d,. ]*\s*(ლარ|₾|gel)|₾\s*\d/],
    ['renew', /يتجدد|تجدد تلقاي|يجدد تلقاي|تلقائيا|auto-?renew|automatically renew|renews? automatically|ავტომატურად .{0,25}(გაგრძელ|გრძელდ|განახლ)|(გაგრძელ|გრძელდ|განახლ)\S* ავტომატურ/],
    ['refund', /غير قابل\S* للاسترداد|لا يرد|لا ترد|لا يسترد|لا يحق .{0,40}استرداد|non-?refundable|no refund|not (be )?(returned|refunded)|forfeit|არ (და)?ბრუნდება|არ დაუბრუნდება|უკან დაბრუნებას არ/],
    ['waive', /تنازل|يسقط حق|لا يحق ل|\bwaives?\b|waiver|gives? up .{0,20}right|hold .{0,20}harmless|indemnif|უარს (ვ)?ამბობ|უარი თქვა|კარგავს უფლებას/],
    ['power', /تفويض|يفوض|افوض|توكيل|اوكل|power of attorney|authori[sz]e|მინდობილობ|ანიჭებს უფლებას|უფლებამოსილებას ანიჭებ/],
    ['guarantee', /كفيل|ضامن|متضامن|شيك|كمبياله|ايصال امانه|guarantor|promissory|jointly and severally|liable for the debt|თავდებ|გარანტორ|სოლიდარულად|თამასუქ/],
    ['interest', /فايده|فائده|فوائد|خصم من حساب|interest (rate|of|at)|\bapr\b|direct debit|(charge|debit)\S* (to |from )?your (account|card)|საპროცენტო|წლიური პროცენტ|ჩამოეჭრება/],
    ['declare', /^اقر |اقر انا|اقر بان|نقر بان|i declare|i certify|under penalt|ვადასტურებ|ვაცხადებ/],
    ['date', /\d{1,2}\s*[/-]\s*\d{1,2}\s*[/-]\s*\d{2,4}|\d{4}\s*[/-]\s*\d{1,2}\s*[/-]\s*\d{1,2}|مده .{0,25}(سنه|سنوات|شهر|يوم)|خلال .{0,14}(يوم|شهر)|within \d+ days|\b(january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}, \d{4}|(term|period) of .{0,20}(year|month)|\d{1,2} (იანვ|თებერ|მარტ|აპრილ|მაის|ივნის|ივლის|აგვისტ|სექტემბ|ოქტომბ|ნოემბ|დეკემბ)|ვადით|\d+ (დღის|თვის|წლის) (ვად|განმავლ)/]];
const DANGER = new Set(['penalty', 'waive', 'power', 'guarantee', 'refund', 'renew', 'interest']);

/** Lines joined to sentences first, because contracts break them anywhere. */
export function review(pages) {
    const found = [], scans = [], blanks = [];
    for (const { page, lines, widgets } of pages) {
        if (lines.reduce((n, l) => n + l.text.length, 0) < 25) { scans.push(page); continue; }
        for (const l of lines) for (const g of l.groups) if (/([._…]\s?){6,}/.test(g.text) && !widgets.some((w) => w.rect[0] < g.x1 && w.rect[2] > g.x0 && Math.abs((w.rect[1] + w.rect[3]) / 2 - l.y) < 16)) blanks.push({ page, text: cleanLabel(l.text) });
        let buf = []; const flush = () => { if (!buf.length) return; const text = tidy(buf.map((l) => l.text).join(' ')); buf = []; for (const s of text.split(/(?<=[.؛;!؟?])\s+(?=\D)/)) { const p = plain(s), kinds = RULES.filter((r) => r[1].test(p)); if (kinds.length && /\p{L}/u.test(p)) found.push({ page, text: s, kinds: kinds.map((k) => k[0]), danger: kinds.some((k) => DANGER.has(k[0])) }); } };
        lines.forEach((l, i) => { const q = lines[i - 1]; if (q && (q.y - l.y > Math.max(q.h, l.h) * 2.1 || Math.abs(q.h - l.h) > 2.5 || /[:؟?]\s*$/.test(q.text))) flush(); buf.push(l); }); flush();
    }
    found.sort((a, b) => b.danger - a.danger || a.page - b.page);
    return { found, scans, blanks };
}

/** What looks wrong in an answer; the page says it in its own language and never blocks. */
export function hint(q, v) {
    const l = plain(q.label), d = plain(v).replace(/\D/g, ''); if (!v) return null;
    if (/قومي|egyptian national id/.test(l) && (d.length !== 14 || !/^[23]\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/.test(d))) return { code: 'nid', n: d.length };
    if (/بريد|ايميل|e-?mail/.test(l) && !/^\S+@\S+\.\S+$/.test(v.trim())) return { code: 'mail' };
    if (/موبايل|محمول|تليفون|هاتف|phone|mobile/.test(l) && (d.length < 7 || d.length > 15)) return { code: 'phone', n: d.length };
    if (q.max && [...v].length > q.max) return { code: 'long', n: [...v].length, max: q.max };
    return null;
}
/** Title: the biggest line near the top of the first page. */
export const titleOf = (pages) => { const l = (pages[0]?.lines ?? []).slice(0, 8).filter((x) => /\p{L}{3}/u.test(x.text)); return l.length ? cleanLabel(l.reduce((a, b) => (b.h > a.h + 0.5 ? b : a)).text) : ''; };

/** Reads the file with pdf.js. */
export async function readPdf(pdfjs, data, opts = {}) {
    const doc = await pdfjs.getDocument({ data: data.slice(), isEvalSupported: false, ...opts }).promise; const pages = [];
    for (let n = 1; n <= Math.min(doc.numPages, 60); n++) { const p = await doc.getPage(n); const [t, a] = await Promise.all([p.getTextContent(), p.getAnnotations({ intent: 'display' })]); pages.push({ page: n, lines: linesOf(t.items, n), widgets: a.filter((x) => x.subtype === 'Widget') }); p.cleanup(); }
    const more = doc.numPages > 60 ? doc.numPages : 0; const total = doc.numPages; await doc.loadingTask.destroy();
    return { total, more, title: titleOf(pages), pages, ...questions(pages), review: review(pages) };
}
