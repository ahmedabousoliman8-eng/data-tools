/** Draws an answer the size of its box. make(w, h) gives a canvas; the browser joins and orders the Arabic letters. */
export function drawer(make, toPng, font = '"Segoe UI", Tahoma, Arial, sans-serif') {
    const ltrOnly = (s) => !/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/.test(s);
    return async ({ text, w, h, rtl, multiline, comb, max }) => {
        const k = Math.min(5, 4000 / Math.max(w, h)), c = make(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), g = c.getContext('2d'); g.scale(k, k); g.fillStyle = '#0b1f66'; g.textBaseline = 'middle';
        const set = (s) => { g.font = `${s}px ${font}`; }; const dir = ltrOnly(text) ? 'ltr' : 'rtl'; g.direction = dir;
        if (comb && max) { const cell = w / max; set(Math.min(h * .7, cell * 1.3, 16)); g.textAlign = 'center'; [...text].slice(0, max).forEach((ch, i) => g.fillText(ch, cell * (dir === 'rtl' ? max - 1 - i : i) + cell / 2, h / 2)); return toPng(c); }
        const wrap = (s) => { set(s); const out = []; for (const par of text.split('\n')) { let l = ''; for (const word of par.split(' ')) { const t = l ? `${l} ${word}` : word; if (l && g.measureText(t).width > w - 6) { out.push(l); l = word; } else l = t; } out.push(l); } return out; };
        let s = multiline ? Math.min(12, h * .7) : Math.min(h * .68, 13), lines = multiline ? wrap(s) : [text.replace(/\n/g, ' ')];
        while (s > 3 && (multiline ? lines.length * s * 1.35 > h - 2 || lines.some((l) => g.measureText(l).width > w - 4) : (set(s), g.measureText(lines[0]).width > w - 6))) { s -= .25; if (multiline) lines = wrap(s); }
        set(s); const right = rtl; g.textAlign = right ? 'right' : 'left'; const x = right ? w - 3 : 3;
        lines.forEach((l, i) => g.fillText(l, x, multiline ? s * .8 + i * s * 1.35 : h / 2)); return toPng(c);
    };
}
