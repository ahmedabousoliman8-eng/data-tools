import { lookupBank } from './banks.js';

// IBAN lengths from the SWIFT IBAN registry.
export const LENGTHS = {
    AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BI: 27, BR: 29, BY: 28,
    CH: 21, CR: 22, CY: 28, CZ: 24, DE: 22, DJ: 27, DK: 18, DO: 28, EE: 20, EG: 29, ES: 24, FI: 18,
    FK: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23, GL: 18, GR: 27, GT: 28, HR: 21, HU: 28, IE: 22,
    IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30, KZ: 20, LB: 28, LC: 32, LI: 21, LT: 20, LU: 20,
    LV: 21, LY: 25, MC: 27, MD: 24, ME: 22, MK: 19, MN: 20, MR: 27, MT: 31, MU: 30, NI: 28, NL: 18,
    NO: 15, OM: 23, PK: 24, PL: 28, PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, RU: 33, SA: 24, SC: 31,
    SD: 18, SE: 24, SI: 19, SK: 24, SM: 27, SO: 23, ST: 25, SV: 28, TL: 23, TN: 24, TR: 26, UA: 29,
    VA: 22, VG: 24, XK: 20, YE: 30,
};

// Countries where IBAN-like numbers circulate but IBAN is not in the official registry.
const NOT_OFFICIAL = new Set(['MA', 'DZ', 'SY']);

// Structure of the part after the check digits, for Arab countries.
// bank: [start, end) inside the BBAN.  account: [start, end).  branch optional.
const RULES = {
    SA: { re: /^\d{2}[A-Z0-9]{18}$/, bank: [0, 2], account: [2, 20] },
    AE: { re: /^\d{19}$/, bank: [0, 3], account: [3, 19] },
    EG: { re: /^\d{25}$/, bank: [0, 4], branch: [4, 8], account: [8, 25] },
    KW: { re: /^[A-Z]{4}[A-Z0-9]{22}$/, bank: [0, 4], account: [4, 26] },
    QA: { re: /^[A-Z]{4}[A-Z0-9]{21}$/, bank: [0, 4], account: [4, 25] },
    BH: { re: /^[A-Z]{4}[A-Z0-9]{14}$/, bank: [0, 4], account: [4, 18] },
    JO: { re: /^[A-Z]{4}\d{4}[A-Z0-9]{18}$/, bank: [0, 4], branch: [4, 8], account: [8, 26] },
    OM: { re: /^\d{3}[A-Z0-9]{16}$/, bank: [0, 3], account: [3, 19] },
    LB: { re: /^\d{4}[A-Z0-9]{20}$/, bank: [0, 4], account: [4, 24] },
    IQ: { re: /^[A-Z]{4}\d{15}$/, bank: [0, 4], branch: [4, 7], account: [7, 19] },
    PS: { re: /^[A-Z]{4}[A-Z0-9]{21}$/, bank: [0, 4], account: [4, 25] },
    TN: { re: /^\d{20}$/, bank: [0, 2], branch: [2, 5], account: [5, 20] },
    LY: { re: /^\d{21}$/, bank: [0, 3], branch: [3, 6], account: [6, 21] },
    SD: { re: /^\d{14}$/, bank: [0, 2], account: [2, 14] },
    MR: { re: /^\d{23}$/, bank: [0, 5], branch: [5, 10], account: [10, 23] },
    YE: { re: /^[A-Z]{4}\d{4}[A-Z0-9]{18}$/, bank: [0, 4], branch: [4, 8], account: [8, 26] },
};

const ARABIC_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };

const namesEn = new Intl.DisplayNames(['en'], { type: 'region' });
const namesAr = new Intl.DisplayNames(['ar'], { type: 'region' });
function countryName(code, dn) {
    try {
        const n = dn.of(code);
        return n && n !== code ? n : '';
    } catch {
        return '';
    }
}

/** Clean what people paste: Arabic/Persian digits, spaces, dashes, dots, "IBAN:" labels, RTL marks. */
export function normalizeIban(raw) {
    let s = String(raw ?? '');
    s = s.replace(/[٠-٩]/g, (d) => ARABIC_DIGITS[d]).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
    s = s.replace(/[‎‏‪-‮⁦-⁩﻿]/g, '');
    s = s.toUpperCase();
    s = s.replace(/^\s*(IBAN|آيبان|ايبان|الآيبان|الايبان|رقم\s*الآيبان|رقم\s*الايبان)\s*[:#.\-]?\s*/u, '');
    return s.replace(/[\s\-._/]/g, '');
}

/** ISO 13616 mod-97 check. */
export function mod97(iban) {
    const rearranged = iban.slice(4) + iban.slice(0, 4);
    let remainder = 0;
    for (const ch of rearranged) {
        const code = ch.charCodeAt(0);
        const part = code >= 65 && code <= 90 ? String(code - 55) : ch;
        for (const digit of part) remainder = (remainder * 10 + Number(digit)) % 97;
    }
    return remainder;
}

export function formatIban(iban) {
    return iban.replace(/(.{4})/g, '$1 ').trim();
}

/** Compute the correct check digits for a country + BBAN (used to suggest a fix). */
export function computeCheckDigits(country, bban) {
    const r = mod97(`${country}00${bban}`);
    return String(98 - r).padStart(2, '0');
}

const ERR = {
    empty: ['No IBAN given', 'لا يوجد رقم آيبان'],
    chars: ['Contains characters that are not allowed in an IBAN', 'يحتوي على رموز غير مسموحة في الآيبان'],
    country: ['Does not start with a valid country code', 'لا يبدأ برمز دولة صحيح'],
    notOfficial: ['This country does not use IBAN officially', 'هذه الدولة لا تستخدم الآيبان رسمياً'],
    unknown: ['Unknown IBAN country code', 'رمز دولة غير معروف للآيبان'],
    length: ['Wrong length', 'الطول غير صحيح'],
    structure: ['Bank/account part has the wrong format for this country', 'تركيب رقم البنك أو الحساب غير صحيح لهذه الدولة'],
    checksum: ['Check digits do not match (typo in the number)', 'أرقام التحقق غير مطابقة (يوجد خطأ في كتابة الرقم)'],
};

function fail(result, key, extraEn = '', extraAr = '') {
    result.valid = false;
    result.error_code = key;
    result.error_en = ERR[key][0] + extraEn;
    result.error_ar = ERR[key][1] + extraAr;
    return result;
}

export function validateIban(raw) {
    const iban = normalizeIban(raw);
    const result = {
        iban_input: raw === null || raw === undefined ? '' : String(raw),
        iban,
        iban_formatted: '',
        valid: false,
        error_code: '',
        error_en: '',
        error_ar: '',
        country_code: '',
        country_en: '',
        country_ar: '',
        check_digits: '',
        bank_code: '',
        bank_short: '',
        bank_name_en: '',
        bank_name_ar: '',
        bank_legacy: false,
        branch_code: '',
        account_number: '',
        suggested_check_digits: '',
    };
    if (!iban) return fail(result, 'empty');
    if (!/^[A-Z0-9]+$/.test(iban)) return fail(result, 'chars');
    const country = iban.slice(0, 2);
    if (!/^[A-Z]{2}$/.test(country)) return fail(result, 'country');
    result.country_code = country;
    result.country_en = countryName(country, namesEn);
    result.country_ar = countryName(country, namesAr);
    if (NOT_OFFICIAL.has(country)) return fail(result, 'notOfficial');
    const expected = LENGTHS[country];
    if (!expected) return fail(result, 'unknown');
    if (!/^\d{2}$/.test(iban.slice(2, 4))) return fail(result, 'chars');
    result.check_digits = iban.slice(2, 4);
    if (iban.length !== expected) {
        return fail(
            result,
            'length',
            `: ${iban.length} characters, ${country} IBANs have ${expected}`,
            `: ${iban.length} خانة، والآيبان في ${result.country_ar || country} يتكون من ${expected} خانة`,
        );
    }
    const bban = iban.slice(4);
    const rule = RULES[country];
    if (rule) {
        result.bank_code = bban.slice(...rule.bank);
        if (rule.branch) result.branch_code = bban.slice(...rule.branch);
        result.account_number = bban.slice(...rule.account);
        const bank = lookupBank(country, result.bank_code);
        if (bank) {
            result.bank_short = bank.short;
            result.bank_name_en = bank.en;
            result.bank_name_ar = bank.ar;
            result.bank_legacy = Boolean(bank.legacy);
        }
    }
    result.iban_formatted = formatIban(iban);
    if (rule && !rule.re.test(bban)) return fail(result, 'structure');
    if (mod97(iban) !== 1) {
        result.suggested_check_digits = computeCheckDigits(country, bban);
        return fail(result, 'checksum');
    }
    result.valid = true;
    return result;
}

/** Find IBAN-looking numbers inside free text (messages, invoices, PDFs). */
export function extractIbans(text) {
    const src = String(text ?? '')
        .replace(/[٠-٩]/g, (d) => ARABIC_DIGITS[d])
        .replace(/[‎‏‪-‮⁦-⁩]/g, '')
        .toUpperCase();
    const re = /\b([A-Z]{2}\d{2}(?:[ \-]?[A-Z0-9]){10,30})\b/g;
    const found = [];
    for (const m of src.matchAll(re)) {
        const candidate = m[1].replace(/[ \-]/g, '');
        const country = candidate.slice(0, 2);
        const len = LENGTHS[country];
        if (!len) continue;
        // a greedy match can swallow following words; trim to the country's length
        found.push(candidate.length >= len ? candidate.slice(0, len) : candidate);
    }
    return [...new Set(found)];
}
