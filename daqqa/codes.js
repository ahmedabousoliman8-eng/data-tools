// Text <-> touch. Two codes: Morse (short and long) and braille beats (three rows from the top: left dot = short, right dot = long, both = two short, none = a tick). No page code here.
const table = (s) => new Map(s.trim().split(/\s+/).map((x) => [[...x][0], [...x].slice(1).join('')]));
const DIGIT = '0----- 1.---- 2..--- 3...-- 4....- 5..... 6-.... 7--... 8---.. 9----.', SIGN = '..-.-.- ,--..-- ?..--.. /-..-. @.--.-. :---... --....- %----..- =-...- +.-.-. (-.--. )-.--.-';
const MORSE = {
    latin: table(`a.- b-... c-.-. d-.. e. f..-. g--. h.... i.. j.--- k-.- l.-.. m-- n-. o--- p.--. q--.- r.-. s... t- u..- v...- w.-- x-..- y-.-- z--.. ${DIGIT}`),
    arabic: table(`ا.- ب-... ت- ث-.-. ج.--- ح.... خ--- د-.. ذ--.. ر.-. ز---. س... ش---- ص-..- ض...- ط..- ظ-.-- ع.-.- غ--. ف..-. ق--.- ك-.- ل.-.. م-- ن-. ه..-.. و.-- ي.. ء. ${DIGIT}`),
    persian: table(`ا.- ب-... پ.--. ت- ث-.-. ج.--- چ---. ح.... خ-..- د-.. ذ...- ر.-. ز--.. ژ--. س... ش---- ص.-.- ض..-.. ط..- ظ-.-- ع--- غ..-- ف..-. ق...--- ک-.- گ--.- ل.-.. م-- ن-. و.-- ه. ی.. ${DIGIT}`),
    cyrillic: table(`а.- б-... в.-- г--. д-.. е. ж...- з--.. и.. й.--- к-.- л.-.. м-- н-. о--- п.--. р.-. с... т- у..- ф..-. х.... ц-.-. ч---. ш---- щ--.- ъ--.-- ы-.-- ь-..- э..-.. ю..-- я.-.- ї.---. ${DIGIT}`),
    greek: table(`α.- β-... γ--. δ-.. ε. ζ--.. η.... θ-.-. ι.. κ-.- λ.-.. μ-- ν-. ξ-..- ο--- π.--. ρ.-. σ... τ- υ-.-- φ..-. χ---- ψ--.- ω.-- ${DIGIT}`),
    hebrew: table(`א.- ב-... ג--. ד-.. ה--- ו. ז--.. ח.... ט..- י.. כ-.- ל.-.. מ-- נ-. ס-.-. ע.--- פ.--. צ.-- ק--.- ר.-. ש... ת- ${DIGIT}`) };
const SIGNS = new Map(SIGN.split(' ').map((x) => [x[0], x.slice(1)])); for (const t of Object.values(MORSE)) for (const [k, v] of SIGNS) if (![...t.values()].includes(v)) t.set(k, v);
// braille dots: 1 2 3 down the left side, 4 5 6 down the right side
const dots = (s) => new Map(s.trim().split(/\s+/).map((x) => [[...x][0], [...x].slice(1).join('')]));
const LATIN = 'a1 b12 c14 d145 e15 f124 g1245 h125 i24 j245 k13 l123 m134 n1345 o135 p1234 q12345 r1235 s234 t2345 u136 v1236 w2456 x1346 y13456 z1356', BSIGN = '.256 ,2 ?236 :25 -36 /34 @4 =2356 +235 (126 )345 %146';
const BRAILLE = {
    latin: dots(`${LATIN} ${BSIGN}`),
    arabic: dots(`ا1 ب12 ت2345 ث1456 ج245 ح156 خ1346 د145 ذ2346 ر1235 ز1356 س234 ش146 ص12346 ض1246 ط23456 ظ123456 ع12356 غ126 ف124 ق12345 ك13 ل123 م134 ن1345 ه125 و2456 ي24 ء3 ة16 ى135 أ34 إ46 آ345 ؤ1256 ئ13456 .256 ,2 ?236 :25 -36`),
    cyrillic: dots(`а1 б12 в2456 г1245 д145 е15 ё16 ж245 з1356 и24 й12346 к13 л123 м134 н1345 о135 п1234 р1235 с234 т2345 у136 ф124 х125 ц14 ч12345 ш156 щ1346 ъ12356 ы2346 ь23456 э246 ю1256 я1246 .256 ,2 ?26 :25 -36`),
    greek: dots(`α1 β12 γ1245 δ145 ε15 ζ1356 η345 θ1456 ι24 κ13 λ123 μ134 ν1345 ξ1346 ο135 π1234 ρ1235 σ234 τ2345 υ13456 φ124 χ125 ψ12346 ω245 .256 ,2 :25 -36`),
    hebrew: dots(`א1 ב1236 ג1245 ד145 ה125 ו2456 ז1356 ח1346 ט2345 י245 כ16 ל123 מ134 נ1345 ס234 ע1246 פ124 צ2346 ק12345 ר1235 ש146 ת1256 .256 ,2 ?236 :25 -36`) };
const NUM = '3456', DIG = { 1: '1', 2: '12', 3: '14', 4: '145', 5: '15', 6: '124', 7: '1245', 8: '125', 9: '24', 0: '245' };

// ---------- writings without a table of their own are spelled in Latin letters ----------
const KA = Object.fromEntries('აa ბb გg დd ეe ვv ზz თt იi კk ლl მm ნn ოo პp ჟzh რr სs ტt უu ფp ქk ღgh ყq შsh ჩch ცts ძdz წts ჭch ხkh ჯj ჰh'.split(' ').map((x) => [x[0], x.slice(1)]));
const HY = Object.fromEntries('աa բb գg դd եe զz էe ըy թt ժzh իi լl խkh ծts կk հh ձdz ղgh ճch մm յy նn շsh ոo չch պp ջj ռr սs վv տt րr ցts ւw փp քk օo ֆf ևev'.split(' ').map((x) => [x[0], x.slice(1)]));
// The writings of India share one plan in Unicode: the same place in every block is the same sound.
const IN_C = 'k kh g gh ng ch chh j jh ny t th d dh n t th d dh n n p ph b bh m y r r l l l v sh sh s h'.split(' '), IN_V = { 5: 'a', 6: 'aa', 7: 'i', 8: 'ee', 9: 'u', 10: 'oo', 11: 'ri', 14: 'e', 15: 'e', 16: 'ai', 18: 'o', 19: 'o', 20: 'au' }, IN_M = { 62: 'aa', 63: 'i', 64: 'ee', 65: 'u', 66: 'oo', 67: 'ri', 70: 'e', 71: 'e', 72: 'ai', 74: 'o', 75: 'o', 76: 'au' };
const ET_C = ['h', 'l', 'h', 'm', 's', 'r', 's', 'sh', 'q', 'q', 'q', 'q', 'b', 'v', 't', 'ch', 'h', 'h', 'n', 'ny', '', 'k', 'k', 'k', 'k', 'k', 'w', '', 'z', 'zh', 'y', 'd', 'd', 'j', 'g', 'g', 'g', 't', 'ch', 'p', 'ts', 'ts', 'f', 'p'], ET_V = ['e', 'u', 'i', 'a', 'e', '', 'o', 'wa'];
const KO = [['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'], ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'], ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't']];
const JA = {}; [['', 'アイウエオ'], ['k', 'カキクケコ'], ['s', 'サシスセソ'], ['t', 'タチツテト'], ['n', 'ナニヌネノ'], ['h', 'ハヒフヘホ'], ['m', 'マミムメモ'], ['r', 'ラリルレロ'], ['g', 'ガギグゲゴ'], ['z', 'ザジズゼゾ'], ['d', 'ダヂヅデド'], ['b', 'バビブベボ'], ['p', 'パピプペポ']].forEach(([c, r]) => [...r].forEach((k, i) => { JA[k] = c + 'aiueo'[i]; })); Object.assign(JA, { シ: 'shi', チ: 'chi', ツ: 'tsu', フ: 'fu', ジ: 'ji', ヤ: 'ya', ユ: 'yu', ヨ: 'yo', ワ: 'wa', ヲ: 'o', ン: 'n', ャ: 'ya', ュ: 'yu', ョ: 'yo', ッ: '', ー: '' });
/** Letters of the Latin alphabet for a word that has no code of its own; null when that is not possible (Chinese, Thai). */
export function romanize(s) {
    let o = ''; const cs = [...s.normalize('NFC').toLowerCase()];
    for (let i = 0; i < cs.length; i++) { const c = cs[i], n = c.codePointAt(0);
        if (KA[c] ?? HY[c]) o += KA[c] ?? HY[c]; else if (n >= 0xac00 && n < 0xd7a4) { const k = n - 0xac00; o += KO[0][k / 588 | 0] + KO[1][(k % 588) / 28 | 0] + KO[2][k % 28]; }
        else if (n >= 0x3041 && n <= 0x30fc) o += JA[n < 0x3097 ? String.fromCodePoint(n + 96) : c] ?? '';
        else if (n >= 0x900 && n < 0xd80) { const k = (n - 0x900) % 128, next = cs[i + 1] ? cs[i + 1].codePointAt(0) : 0, m = next >= 0x900 && next < 0xd80 ? (next - 0x900) % 128 : -1; if (k >= 21 && k <= 57) o += IN_C[k - 21] + (m === 77 || (m >= 62 && m <= 76) || !/\p{L}|\p{M}/u.test(cs[i + 1] ?? '') ? '' : 'a'); else if (IN_V[k]) o += IN_V[k]; else if (IN_M[k]) o += IN_M[k]; else if (k === 2 || k === 1 || k === 112) o += 'n'; else if (k === 3) o += 'h'; else if (k >= 102 && k <= 111) o += k - 102; }
        else if (n >= 0x1200 && n < 0x1360) o += ET_C[(n - 0x1200) >> 3] + ET_V[(n - 0x1200) & 7]; else if (/\p{L}/u.test(c)) { if (/\p{Script=Latin}/u.test(c)) o += c; else return null; } else if (!/\p{M}/u.test(c)) o += c; }
    return o;
}
const scriptOf = (s) => (/[پچژگکیٹڈڑںے]/.test(s) ? 'persian' : /\p{Script=Arabic}/u.test(s) ? 'arabic' : /\p{Script=Cyrillic}/u.test(s) ? 'cyrillic' : /\p{Script=Greek}/u.test(s) ? 'greek' : /\p{Script=Hebrew}/u.test(s) ? 'hebrew' : 'latin');
export const alphabet = (lang, code) => (({ fa: 'persian', ur: 'persian', ar: 'arabic', ru: 'cyrillic', uk: 'cyrillic', bg: 'cyrillic', sr: 'cyrillic', el: 'greek', he: 'hebrew' })[lang] ?? 'latin').replace(code === 'braille' ? 'persian' : '\0', 'arabic');
/** One spelling before the text goes to the hand: signs that carry no meaning leave, digits become 0-9, 4,500 becomes 4500. */
export function clean(s) { return String(s).normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u0640\u064b-\u0652\u0670]/g, '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/(\d)[,٬](?=\d{3}(?!\d))/g, '$1').replace(/٫/g, '.').replace(/[؟]/g, '?').replace(/[،؛;]/g, ',').replace(/[–—]/g, '-').replace(/[._…]{3,}/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase(); }
const SIMPLE = { أ: 'ا', إ: 'ا', آ: 'ا', ٱ: 'ا', ى: 'ي', ة: 'ه', ؤ: 'و', ئ: 'ي', ם: 'מ', ן: 'נ', ץ: 'צ', ף: 'פ', ך: 'כ', ς: 'σ', ё: 'е', є: 'э', і: 'и', ґ: 'г' }, PERS = { ك: 'ک', ي: 'ی', ى: 'ی', ٹ: 'ت', ڈ: 'د', ڑ: 'ر', ں: 'ن', ے: 'ی', ھ: 'ه', ہ: 'ه', ۃ: 'ه' };
function spelled(w, code) { let sc = scriptOf(w); if (sc === 'latin' && /[^\p{Script=Latin}\P{L}]/u.test(w)) w = romanize(w); if (w == null) return null; if (code === 'braille' && sc === 'persian') { sc = 'arabic'; w = [...w].map((c) => ({ ک: 'ك', ی: 'ي', پ: 'ب', چ: 'ج', ژ: 'ز', گ: 'ك' })[c] ?? c).join(''); } const t = (code === 'braille' ? BRAILLE : MORSE)[sc]; const out = []; for (let c of w) { if (!t.has(c)) { if (sc === 'persian') c = PERS[c] ?? SIMPLE[c] ?? c; else c = SIMPLE[c] ?? c; } if (!t.has(c) && !/\d/.test(c)) { const d = [...c.normalize('NFD')][0]; if (d !== c && t.has(d)) c = d; else if (/[ßæœøłđıð]/.test(c)) { out.push(...({ ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ı: 'i', ð: 'd' })[c]); continue; } else if (/\p{L}/u.test(c)) { const r = romanize(c); if (r) out.push(...r); continue; } else if (/[$€£₾]/.test(c)) { out.push(...({ $: 'usd', '€': 'eur', '£': 'gbp', '₾': 'gel' })[c]); continue; } else continue; } out.push(c); } return { sc, t, out }; }
/** Text -> words, each a list of letters { c, code }. Words that cannot be written in the code are marked lost. */
export function encode(text, code = 'morse') {
    return clean(text).split(' ').filter(Boolean).map((word) => { const s = spelled(word, code); if (!s) return { word, lost: true, letters: [] }; const letters = []; let num = false; for (const c of s.out) { let k = s.t.get(c); if (code === 'braille') { if (/\d/.test(c)) { if (!num) letters.push({ c: '#', code: NUM }); num = true; k = DIG[c]; } else if (num && !/[.,]/.test(c)) num = false; } if (!k && /[a-z]/.test(c)) k = (code === 'braille' ? BRAILLE : MORSE).latin.get(c); if (k) letters.push({ c, code: k }); } return { word, letters }; }).filter((w) => w.lost || w.letters.length);
}
/** One letter back from what was tapped. */
export function letter(k, lang = 'en', code = 'morse') { const t = (code === 'braille' ? BRAILLE : MORSE)[alphabet(lang, code)]; const n = code === 'braille' ? [...k].sort().join('') : k; for (const [c, v] of t) if (v === n) return c; if (code !== 'braille') for (const [c, v] of SIGNS) if (v === n) return c; return null; }
export const brailleDigit = (k) => Object.keys(DIG).find((d) => DIG[d] === [...k].sort().join('')) ?? null; export const NUMBER = NUM;
export const letters = (lang, code) => [...(code === 'braille' ? BRAILLE : MORSE)[alphabet(lang, code)]].filter(([c]) => /\p{L}/u.test(c)).map(([c, k]) => ({ c, code: k })).sort((a, b) => a.code.length - b.code.length);

/** Letters -> [on, off, on, off ...] in milliseconds. unit = the shortest beat; space stretches only the pauses, so letters keep their rhythm while learning. */
export function beats(word, { code = 'morse', unit = 90, space = 1 } = {}) {
    const p = []; const on = (n) => p.push(n * unit), off = (n) => { if (p.length % 2) p.push(n * unit); else if (p.length) p[p.length - 1] += n * unit; };
    word.letters.forEach((l, i) => { if (i) off(code === 'braille' ? 7 * space : 3 * space); if (code !== 'braille') [...l.code].forEach((x, k) => { if (k) off(1); on(x === '-' ? 3 : 1); }); else for (let r = 0; r < 3; r++) { const a = l.code.includes(String(r + 1)), b = l.code.includes(String(r + 4)); if (!a && !b) { on(.35); if (r < 2) off(2); } else { if (a && b) { on(1); off(.8); on(1); } else on(a ? 1 : 3); if (r < 2) off(2); } } }); return p.map(Math.round);
}
export const gap = ({ code = 'morse', unit = 90, space = 1 } = {}) => Math.round((code === 'braille' ? 12 : 7) * unit * space); export const lengthOf = (p) => p.reduce((a, b) => a + b, 0);
export const time = (text, o) => encode(text, o?.code).reduce((a, w) => a + lengthOf(beats(w, o)) + gap(o), 0);
