// Arabic and English amount-in-words (tafqeet) for invoices, cheques and receipts.
import { toWesternDigits } from './cleaner.js';

const UNITS_M = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
const UNITS_F = ['', 'واحدة', 'اثنتان', 'ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثمان', 'تسع'];
const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
const SCALES = [
    [1e12, ['تريليون', 'تريليونان', 'تريليونات', 'تريليوناً']],
    [1e9, ['مليار', 'ملياران', 'مليارات', 'ملياراً']],
    [1e6, ['مليون', 'مليونان', 'ملايين', 'مليوناً']],
    [1e3, ['ألف', 'ألفان', 'آلاف', 'ألفاً']],
];

// Counted nouns: [singular, dual, plural (3-10), accusative singular (11-99)], fem = feminine noun.
export const CURRENCIES = Object.freeze({
    EGP: {
        sub: 100,
        major: { fem: false, forms: ['جنيه', 'جنيهان', 'جنيهات', 'جنيهاً'] },
        minor: { fem: false, forms: ['قرش', 'قرشان', 'قروش', 'قرشاً'] },
        en: ['Egyptian Pound', 'Egyptian Pounds', 'Piaster', 'Piasters'],
    },
    SAR: {
        sub: 100,
        major: { fem: false, forms: ['ريال', 'ريالان', 'ريالات', 'ريالاً'] },
        minor: { fem: true, forms: ['هللة', 'هللتان', 'هللات', 'هللة'] },
        en: ['Saudi Riyal', 'Saudi Riyals', 'Halala', 'Halalas'],
    },
    AED: {
        sub: 100,
        major: { fem: false, forms: ['درهم', 'درهمان', 'دراهم', 'درهماً'] },
        minor: { fem: false, forms: ['فلس', 'فلسان', 'فلوس', 'فلساً'] },
        en: ['UAE Dirham', 'UAE Dirhams', 'Fils', 'Fils'],
    },
    KWD: {
        sub: 1000,
        major: { fem: false, forms: ['دينار', 'ديناران', 'دنانير', 'ديناراً'] },
        minor: { fem: false, forms: ['فلس', 'فلسان', 'فلوس', 'فلساً'] },
        en: ['Kuwaiti Dinar', 'Kuwaiti Dinars', 'Fils', 'Fils'],
    },
    QAR: {
        sub: 100,
        major: { fem: false, forms: ['ريال', 'ريالان', 'ريالات', 'ريالاً'] },
        minor: { fem: false, forms: ['درهم', 'درهمان', 'دراهم', 'درهماً'] },
        en: ['Qatari Riyal', 'Qatari Riyals', 'Dirham', 'Dirhams'],
    },
    BHD: {
        sub: 1000,
        major: { fem: false, forms: ['دينار', 'ديناران', 'دنانير', 'ديناراً'] },
        minor: { fem: false, forms: ['فلس', 'فلسان', 'فلوس', 'فلساً'] },
        en: ['Bahraini Dinar', 'Bahraini Dinars', 'Fils', 'Fils'],
    },
    OMR: {
        sub: 1000,
        major: { fem: false, forms: ['ريال', 'ريالان', 'ريالات', 'ريالاً'] },
        minor: { fem: true, forms: ['بيسة', 'بيستان', 'بيسات', 'بيسة'] },
        en: ['Omani Rial', 'Omani Rials', 'Baisa', 'Baisa'],
    },
    JOD: {
        sub: 1000,
        major: { fem: false, forms: ['دينار', 'ديناران', 'دنانير', 'ديناراً'] },
        minor: { fem: false, forms: ['فلس', 'فلسان', 'فلوس', 'فلساً'] },
        en: ['Jordanian Dinar', 'Jordanian Dinars', 'Fils', 'Fils'],
    },
    USD: {
        sub: 100,
        major: { fem: false, forms: ['دولار', 'دولاران', 'دولارات', 'دولاراً'] },
        minor: { fem: false, forms: ['سنت', 'سنتان', 'سنتات', 'سنتاً'] },
        en: ['US Dollar', 'US Dollars', 'Cent', 'Cents'],
    },
    EUR: {
        sub: 100,
        major: { fem: false, forms: ['يورو', 'يورو', 'يورو', 'يورو'] },
        minor: { fem: false, forms: ['سنت', 'سنتان', 'سنتات', 'سنتاً'] },
        en: ['Euro', 'Euros', 'Cent', 'Cents'],
    },
});

function below100(n, fem) {
    if (n === 0) return '';
    if (n < 10) return (fem ? UNITS_F : UNITS_M)[n];
    if (n === 10) return fem ? 'عشر' : 'عشرة';
    if (n === 11) return fem ? 'إحدى عشرة' : 'أحد عشر';
    if (n === 12) return fem ? 'اثنتا عشرة' : 'اثنا عشر';
    if (n < 20) return `${(fem ? UNITS_F : UNITS_M)[n - 10]} ${fem ? 'عشرة' : 'عشر'}`;
    const u = n % 10;
    const t = TENS[Math.floor(n / 10)];
    if (!u) return t;
    const unit = u === 1 ? (fem ? 'إحدى' : 'واحد') : (fem ? UNITS_F : UNITS_M)[u];
    return `${unit} و${t}`;
}

function below1000(n, fem) {
    const h = Math.floor(n / 100);
    const r = n % 100;
    return [HUNDREDS[h], below100(r, fem)].filter(Boolean).join(' و');
}

function scaleWords(g, forms) {
    if (g === 1) return forms[0];
    if (g === 2) return forms[1];
    const r = g % 100;
    const w = below1000(g, false);
    if (r >= 3 && r <= 10) return `${w} ${forms[2]}`;
    if (r >= 11) return `${w} ${forms[3]}`;
    return `${w} ${forms[0]}`;
}

/** Arabic words for a non-negative integer (fem = gender of the counted noun). */
export function integerToArabic(n, fem = false) {
    if (!Number.isSafeInteger(n) || n < 0) throw new Error(`Unsupported number: ${n}`);
    if (n === 0) return 'صفر';
    const parts = [];
    let rest = n;
    for (const [value, forms] of SCALES) {
        const g = Math.floor(rest / value);
        if (g) parts.push(scaleWords(g, forms));
        rest %= value;
    }
    if (rest) parts.push(below1000(rest, fem));
    return parts.join(' و');
}

/** Number + counted noun with correct Arabic agreement. */
export function countedPhrase(n, noun) {
    const [one, two, plural, acc] = noun.forms;
    if (n === 0) return `صفر ${one}`;
    if (n === 1) return `${one} ${noun.fem ? 'واحدة' : 'واحد'}`;
    if (n === 2) return two;
    // A scale word followed by a noun loses its tanween: «خمسون ألفاً» but «خمسون ألف جنيه».
    const words = integerToArabic(n, noun.fem).replace(/(ألف|مليون|مليار|تريليون)اً$/, '$1');
    const r = n % 100;
    if (r >= 3 && r <= 10) return `${words} ${plural}`;
    if (r >= 11) return `${words} ${acc}`;
    return `${words} ${one}`;
}

/** Parse "1,924.50", "١٬٩٢٤٫٥٠", "EGP 1924.5" … into a number. Returns NaN if impossible. */
export function parseAmount(value) {
    if (typeof value === 'number') return value;
    if (value === null || value === undefined) return NaN;
    let s = toWesternDigits(String(value)).replace(/٫/g, '.').replace(/[٬\s]/g, '');
    const negative = /^-|^\(.*\)$|-$/.test(s);
    s = s.replace(/[^0-9.,]/g, '');
    if (!s) return NaN;
    // "1.234,56" (European) vs "1,234.56"
    if (s.includes(',') && s.includes('.')) {
        if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
        else s = s.replace(/,/g, '');
    } else if (s.includes(',')) {
        const parts = s.split(',');
        s = parts.length === 2 && parts[1].length !== 3 ? parts.join('.') : parts.join('');
    }
    const n = Number(s);
    return negative ? -n : n;
}

function splitAmount(amount, sub) {
    const minorTotal = Math.round(Math.abs(amount) * sub);
    return { major: Math.floor(minorTotal / sub), minor: minorTotal % sub };
}

/** Full Arabic tafqeet. options: { currency: 'EGP', wrap: true } */
export function amountToArabic(amount, { currency = 'EGP', wrap = true } = {}) {
    const n = parseAmount(amount);
    if (!Number.isFinite(n)) throw new Error(`Not a number: ${amount}`);
    let text;
    if (currency === 'NONE') {
        const [intPart, frac = ''] = Math.abs(n).toString().split('.');
        text = integerToArabic(Number(intPart));
        if (frac) text += ` فاصل ${integerToArabic(Number(frac))}`;
    } else {
        const cur = CURRENCIES[currency];
        if (!cur) throw new Error(`Unknown currency: ${currency}`);
        const { major, minor } = splitAmount(n, cur.sub);
        const parts = [];
        if (major || !minor) parts.push(countedPhrase(major, cur.major));
        if (minor) parts.push(countedPhrase(minor, cur.minor));
        text = parts.join(' و');
    }
    if (n < 0) text = `سالب ${text}`;
    return wrap && currency !== 'NONE' ? `فقط ${text} لا غير` : text;
}

const EN_ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const EN_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const EN_SCALES = [
    [1e12, 'Trillion'],
    [1e9, 'Billion'],
    [1e6, 'Million'],
    [1e3, 'Thousand'],
];

function enBelow1000(n) {
    const h = Math.floor(n / 100);
    const r = n % 100;
    const out = [];
    if (h) out.push(`${EN_ONES[h]} Hundred`);
    if (r) out.push(r < 20 ? EN_ONES[r] : EN_TENS[Math.floor(r / 10)] + (r % 10 ? `-${EN_ONES[r % 10]}` : ''));
    return out.join(' ');
}

export function integerToEnglish(n) {
    if (n === 0) return 'Zero';
    const parts = [];
    let rest = n;
    for (const [value, name] of EN_SCALES) {
        const g = Math.floor(rest / value);
        if (g) parts.push(`${enBelow1000(g)} ${name}`);
        rest %= value;
    }
    if (rest) parts.push(enBelow1000(rest));
    return parts.join(' ');
}

export function amountToEnglish(amount, { currency = 'EGP', wrap = true } = {}) {
    const n = parseAmount(amount);
    if (!Number.isFinite(n)) throw new Error(`Not a number: ${amount}`);
    if (currency === 'NONE') {
        const [intPart, frac = ''] = Math.abs(n).toString().split('.');
        let t = integerToEnglish(Number(intPart));
        if (frac) t += ` Point ${frac.split('').map((d) => (d === '0' ? 'Zero' : EN_ONES[Number(d)])).join(' ')}`;
        return n < 0 ? `Minus ${t}` : t;
    }
    const cur = CURRENCIES[currency];
    if (!cur) throw new Error(`Unknown currency: ${currency}`);
    const [one, many, subOne, subMany] = cur.en;
    const { major, minor } = splitAmount(n, cur.sub);
    const parts = [];
    if (major || !minor) parts.push(`${integerToEnglish(major)} ${major === 1 ? one : many}`);
    if (minor) parts.push(`${integerToEnglish(minor)} ${minor === 1 ? subOne : subMany}`);
    let text = parts.join(' and ');
    if (n < 0) text = `Minus ${text}`;
    return wrap ? `${text} Only` : text;
}