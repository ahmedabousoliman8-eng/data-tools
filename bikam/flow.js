// Written Arabic with its vowels -> the same words spelled as a good reader says them, for a voice engine that reads letter by letter.
// Words flow into each other ("هُوَ اللهُ" -> "huwallahu"), and letters that are written but not said are left out.
const V = '\u064b-\u0650', LETTERS = /([^\u064b-\u0652])([\u064b-\u0652]*)/g;
/** The doubling mark stands before its vowel; the other way round the engine loses the vowel: "الرَّحمن" was said "ارّحمن". */
export const order = (t) => t.replace(new RegExp(`([${V}\u0652])\u0651`, 'g'), '\u0651$1');
/** The long hamza is spelled out: "الآيَة" was said "الآييَة". */
export const hamza = (t) => order(t).replace(/آ/g, 'ءَا').replace(/(\u064eا)ي(?=ا)/g, '$1يَ');
const ONE = 'صِفْر وَاحِد اثْنَان ثَلَاثَة أَرْبَعَة خَمْسَة سِتَّة سَبْعَة ثَمَانِيَة تِسْعَة عَشَرَة'.split(' '), TEN = 'x عَشْر عِشْرُون ثَلَاثُون أَرْبَعُون خَمْسُون سِتُّون سَبْعُون ثَمَانُون تِسْعُون'.split(' '), HUN = 'x مِئَة مِئَتَان ثَلَاثُمِئَة أَرْبَعُمِئَة خَمْسُمِئَة سِتُّمِئَة سَبْعُمِئَة ثَمَانِمِئَة تِسْعُمِئَة'.split(' ');
/** 83 -> "ثَلَاثَة وَثَمَانُون" */
export function count(n) {
    if (n <= 10) return ONE[n]; if (n === 11) return 'أَحَدَ عَشَر'; if (n === 12) return 'اثْنَا عَشَر'; if (n < 20) return `${ONE[n - 10]}َ عَشَر`.replace('ةَ', 'ةَ');
    if (n < 100) return (n % 10 ? `${ONE[n % 10]} وَ` : '') + TEN[Math.floor(n / 10)]; if (n < 1000) return HUN[Math.floor(n / 100)] + (n % 100 ? ` وَ${count(n % 100)}` : '');
    const k = Math.floor(n / 1000), head = k === 1 ? 'أَلْف' : k === 2 ? 'أَلْفَان' : k <= 10 ? `${count(k)} آلَاف` : `${count(k)} أَلْف`; return head + (n % 1000 ? ` وَ${count(n % 1000)}` : '');
}
/** "الآية 3" -> "الآية رقم 3", "الآيات 1–12" -> "الآيات من 1 إلى 12" */
export const verseNo = (t) => t.replace(/((?:ال|لل|ب|و|ف)*[آا]\u064e?ي[\u064b-\u0652]*[ةه][\u064b-\u0652]*) (?=[\d٠-٩])/g, '$1 رَقْمْ ').replace(/([\d٠-٩]+)\s*[–—-]\s*([\d٠-٩]+)(?=\s*\))/g, 'مِنْ $1 إِلَى $2');
/** Whole numbers -> words; fractions, clock times and long numbers stay for the engine. */
export const counted = (t) => t.replace(/(?<![\d.,:\/])\d{1,6}(?![\d:\/]|[.,]\d)/g, (d) => (d.length > 1 && d[0] === '0' ? d : count(Number(d)).replace(/ة(?= وَ)/g, 'ةٌ').replace(/ة(?= )/g, 'ةُ').replace(/ة$/, 'ه')));
const cut = (w) => [...w.matchAll(LETTERS)].map((m) => [m[1], m[2]]), join = (l) => l.map(([c, v]) => c + v).join('');
/** One word by itself. */
function word(w) {
    const l = cut(w), plain = l.map((x) => x[0]).join(''), n = l.length;
    /* the name of God: its long a is not written */
    const g = /^([وفبكتأ]?)(ا?)لله(م?)$/.exec(plain);
    if (g && !/ا.*ا/.test(plain)) { const end = l.slice(g[3] ? -2 : -1), head = g[1] ? [l[0]] : [], name = [['ل', '\u0651\u064e'], ['ا', ''], ...end]; if (!g[2] && !g[1]) return join([['ل', '\u0650'], ...name]); if (!g[1]) return join([['ا', ''], ['ل', ''], ...name]); return join([...head, ...(g[2] ? [] : [['ل', '\u0650']]), ...name]); }
    /* "بِالْبَيْتِ" -> "بِلْبَيْتِ", "بِالشَّمْسِ" -> "بِشَّمْسِ", "وَانْطَلَقَ" -> "وَنْطَلَقَ" */
    const k = l[0]?.[0] === 'و' || l[0]?.[0] === 'ف' ? (/^[بك]$/.test(l[1]?.[0] ?? '') && l[2]?.[0] === 'ا' && l[3]?.[0] === 'ل' ? 2 : 1) : 1;
    if (n > k + 2 && /^[وفبك]$/.test(l[k - 1][0]) && /[\u064e\u0650]/.test(l[k - 1][1]) && l[k][0] === 'ا' && !l[k][1]) { const a = l[k + 1], b = l[k + 2]; if (a[0] === 'ل' && !/[\u064e-\u0650]/.test(a[1]) && /\u0651/.test(b[1])) l.splice(k, 2); else if (/\u0652/.test(a[1]) || (a[0] === 'ل' && !a[1])) l.splice(k, 1); else if (a[0] === 'ل' && /\u0651/.test(a[1])) l.splice(k, 1); }
    /* "قَالُوا" -> "قَالُو" */
    if (l.length > 2 && l.at(-1)[0] === 'ا' && !l.at(-1)[1] && l.at(-2)[0] === 'و' && ((!l.at(-2)[1] && /\u064f/.test(l.at(-3)[1])) || l.at(-2)[1] === '\u0652')) l.pop();
    return join(l);
}
/** Does the word begin with an alif that is silent after another word? */
const silent = (l) => l.length > 2 && l[0][0] === 'ا' && !l[0][1] && (/[\u0651\u0652]/.test(l[1][1]) || (l[1][0] === 'ل' && !l[1][1]));
export function flow(t) {
    const bits = order(t.replace(/ٱ/g, 'ا')).split(/([\u0621-\u0652]+)/); for (let i = 1; i < bits.length; i += 2) bits[i] = word(bits[i]);
    for (let i = 3; i < bits.length; i += 2) {
        const l = cut(bits[i]), p = cut(bits[i - 2]); if (!/^ +$/.test(bits[i - 1]) || !silent(l) || p.length < 2) continue; const z = p.at(-1), y = p.at(-2);
        if (/[اى]/.test(z[0]) && !z[1] && /\u064e/.test(y[1])) p.pop(); else if (z[0] === 'ي' && !z[1] && /\u0650/.test(y[1])) p.pop(); else if (z[0] === 'و' && !z[1] && /\u064f/.test(y[1])) p.pop(); else if (/\u0652/.test(z[1])) z[1] = z[1].replace('\u0652', /\u0652|\u064e/.test(y[1]) && z[0] === 'و' ? '\u064f' : '\u0650'); else if (!/[\u064e-\u0650]/.test(z[1])) continue;
        l.shift(); if (l[0][0] === 'ل' && !/[\u0651\u064e-\u0650]/.test(l[0][1]) && /\u0651/.test(l[1]?.[1] ?? '')) l.shift(); bits[i - 2] = join(p); bits[i] = join(l);
    }
    return hamza(bits.join(''));
}
