// More languages with the translator inside the browser (Chrome on computers). It works on the device: no text is sent away.
export const OWN = ['ar', 'en', 'ka']; // written by hand
const MORE = ['bn', 'de', 'el', 'es', 'fr', 'he', 'hi', 'id', 'it', 'ja', 'ko', 'mr', 'nl', 'pl', 'pt', 'ro', 'ru', 'ta', 'te', 'th', 'tr', 'uk', 'vi', 'zh', 'ur', 'fa', 'sw', 'am', 'hy', 'az', 'sv', 'da', 'fi', 'no', 'cs', 'hu', 'sk', 'bg', 'hr', 'sl', 'lt', 'gu', 'kn', 'ml', 'pa'];
const has = () => typeof self !== 'undefined' && 'Translator' in self; const done = new Set(), made = new Map(), kept = new Map();
const NAMES = { ar: 'العربية', en: 'English', ka: 'ქართული' }; // Chrome does not know the Georgian name
export const languageName = (l) => { if (NAMES[l]) return NAMES[l]; try { const n = new Intl.DisplayNames([l], { type: 'language' }).of(l); return /[\u10a0-\u10ff]/.test(n) ? n : n[0].toLocaleUpperCase(l) + n.slice(1); } catch { return l; } };
/** Only what this browser can really do. */
export async function available() { if (!has()) return []; const ok = await Promise.all(MORE.map((l) => self.Translator.availability({ sourceLanguage: 'en', targetLanguage: l }).then((a) => a !== 'unavailable', () => false))); return MORE.filter((_, i) => ok[i]); }
/** The first use of a language downloads it, and the browser allows that only right after a press or a choice. */
export function prepare(from, to, told) {
    if (from === to || !has()) return Promise.resolve(null); const k = `${from}>${to}`; if (made.has(k)) return made.get(k);
    const p = self.Translator.availability({ sourceLanguage: from, targetLanguage: to }).then((a) => (a === 'unavailable' ? null : self.Translator.create({ sourceLanguage: from, targetLanguage: to, monitor: (m) => m.addEventListener('downloadprogress', (e) => told?.(e.loaded)) }))).catch(() => null); made.set(k, p); p.then((t) => { if (t) done.add(k); else made.delete(k); }); return p;
}
/** 'ready', 'get' (needs a press first) or 'no'. */
export async function state(from, to) { if (from === to || done.has(`${from}>${to}`)) return 'ready'; if (!has()) return 'no'; try { const a = await self.Translator.availability({ sourceLanguage: from, targetLanguage: to }); if (a === 'available') return (await prepare(from, to)) ? 'ready' : 'get'; return a === 'unavailable' ? 'no' : 'get'; } catch { return 'no'; } }
/** 13,500 means thirteen and a half in many languages, so thousands go without a sign. */
export const oneNumber = (s) => s.replace(/\d{1,3}(?:[,٬]\d{3})+(?![\d])/g, (n) => n.replace(/[,٬]/g, ''));
export async function translate(text, from, to) { const s = String(text).trim(); if (!s || from === to || !/\p{L}/u.test(s)) return text; const k = `${from}>${to}:${s}`; if (kept.has(k)) return kept.get(k); if ((await state(from, to)) !== 'ready') return null; const t = await made.get(k.slice(0, k.indexOf(':'))); if (!t) return null; try { const r = await t.translate(oneNumber(s)); if (kept.size > 3000) kept.clear(); kept.set(k, r); return r; } catch { return null; } }
