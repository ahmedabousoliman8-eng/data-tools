// Pure, dependency-free Arabic text normalization.

const DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۜ۟-۪ۨ-ۭ]/g;
const TATWEEL = /ـ/g;
const ALEF_VARIANTS = /[آأإٱٲٳ]/g; // آ أ إ ٱ ٲ ٳ
const INVISIBLE = /[​-‏‪-‮⁠-⁤⁦-⁩﻿­]/g;
const ODD_SPACES = /[   -   　\t]/g;

export const DEFAULT_OPTIONS = Object.freeze({
    normalizeAlef: true,
    normalizeYaa: true,
    normalizeTaaMarbuta: false,
    normalizePersianLetters: true,
    removeDiacritics: true,
    removeTatweel: true,
    digits: 'western', // 'western' | 'keep'
    removeInvisible: true,
    collapseWhitespace: true,
});

export function toWesternDigits(text) {
    return String(text).replace(/[٠-٩۰-۹]/g, (d) => {
        const code = d.charCodeAt(0);
        return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
    });
}

export function cleanText(value, options = {}) {
    if (value === null || value === undefined) return value;
    if (typeof value !== 'string') return value;
    const o = { ...DEFAULT_OPTIONS, ...options };
    let s = value;

    if (o.removeInvisible) s = s.replace(INVISIBLE, '');
    if (o.removeDiacritics) s = s.replace(DIACRITICS, '');
    if (o.removeTatweel) s = s.replace(TATWEEL, '');
    if (o.normalizeAlef) s = s.replace(ALEF_VARIANTS, 'ا');
    if (o.normalizePersianLetters) {
        s = s.replace(/ی/g, 'ي') // Persian yeh -> Arabic yeh
            .replace(/ک/g, 'ك') // keheh -> kaf
            .replace(/ۀ/g, 'ة'); // heh with yeh -> taa marbuta
    }
    if (o.normalizeYaa) s = s.replace(/ى/g, 'ي'); // ى -> ي
    if (o.normalizeTaaMarbuta) s = s.replace(/ة/g, 'ه'); // ة -> ه
    if (o.digits === 'western') {
        s = toWesternDigits(s)
            .replace(/٫/g, '.') // Arabic decimal separator
            .replace(/٬/g, ','); // Arabic thousands separator
    }
    if (o.collapseWhitespace) {
        s = s.replace(ODD_SPACES, ' ').replace(/ {2,}/g, ' ').replace(/ *\r?\n */g, '\n').trim();
    }
    return s;
}

// Aggressive key used only for duplicate detection.
export function matchKey(value) {
    if (value === null || value === undefined) return '';
    return cleanText(String(value), {
        normalizeAlef: true,
        normalizeYaa: true,
        normalizeTaaMarbuta: true,
        normalizePersianLetters: true,
        removeDiacritics: true,
        removeTatweel: true,
        digits: 'western',
        removeInvisible: true,
        collapseWhitespace: true,
    }).toLowerCase();
}