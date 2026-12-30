// What a word means, in Arabic. Arabic WordNet 4 by Salah Abdo (CC BY 4.0), derived from Open English WordNet and Princeton WordNet. Its texts were made with the help of AI.
let all = null; const load = () => (all ??= Promise.all([1, 2].map(async (n) => { const r = await fetch(new URL(`./model/words-${n}.json`, import.meta.url)); if (!r.ok) throw Error(`${r.status}`); return r.json(); })).then((p) => new Map(p.flatMap((x) => Object.entries(x)))).catch((e) => { all = null; throw e; }));
const bare = (w) => w.replace(/[^\u0621-\u064a]|\u0640/g, '').replace(/[أإآ]/g, 'ا');
const MANY = Object.fromEntries('اسعار:سعر كتب:كتاب اموال:مال رسوم:رسم فواتير:فاتورة شروط:شرط حقوق:حق عقود:عقد بنود:بند اطباء:طبيب ادوية:دواء امراض:مرض اوراق:ورقة رسائل:رسالة مدارس:مدرسة بيوت:بيت ابواب:باب اعمال:عمل بنوك:بنك وثائق:وثيقة مواعيد:موعد ضرائب:ضريبة طلاب:طالب اسباب:سبب نتائج:نتيجة تقارير:تقرير تعليمات:تعليم اطفال:طفل'.split(' ').map((x) => x.split(':')));
/** The word itself first, then without what is joined to it: "وبالسيارات" -> "سيارة". */
export function forms(w) {
    const k = bare(w), out = new Set([k]), heads = [k]; for (const h of ['وبال', 'فبال', 'وكال', 'وال', 'فال', 'بال', 'كال', 'ولل', 'لل', 'ال', 'و', 'ف', 'ب', 'ل', 'ك']) if (k.startsWith(h) && k.length - h.length >= 3) { heads.push(k.slice(h.length)); out.add(k.slice(h.length)); }
    for (const x of heads) for (const [e, r] of [['يات', 'ى'], ['يات', 'ية'], ['ات', 'ة'], ['ات', ''], ['تها', 'ة'], ['تهم', 'ة'], ['تنا', 'ة'], ['تكم', 'ة'], ['ته', 'ة'], ['تي', 'ة'], ['تك', 'ة'], ['ه', 'ة'], ['هما', ''], ['هم', ''], ['ها', ''], ['كم', ''], ['نا', ''], ['ون', ''], ['ين', ''], ['ان', ''], ['ه', ''], ['ي', ''], ['ك', ''], ['ا', ''], ['ي', 'ى'], ['ة', '']]) if (x.endsWith(e) && x.length - e.length >= 2 + !r) out.add(x.slice(0, -e.length) + r); for (const x of heads) if (MANY[x]) out.add(MANY[x]); return [...out];
}
/** -> { word, means } or null. */
export async function define(w) { const m = await load(); for (const f of forms(w)) if (m.has(f)) return { word: f, means: m.get(f) }; return null; }
