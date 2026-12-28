// A voice of the device itself is taken first, because some voices of browsers are made on a server.
export function voiceFor(lang) { const p = lang.split('-')[0], v = speechSynthesis.getVoices().filter((x) => x.lang.replace('_', '-').split('-')[0] === p); return v.find((x) => x.localService && x.lang === lang) ?? v.find((x) => x.localService) ?? v[0] ?? null; }
try { speechSynthesis.getVoices(); } catch { /* no voices here */ }
