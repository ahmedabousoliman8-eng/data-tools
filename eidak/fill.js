// Writes the answers into the file. The answer is kept as real text (so a screen reader can read it back)
// and shown with a picture of the text, because PDF fonts do not join Arabic letters by themselves.
export class FillError extends Error { constructor(code) { super(code); this.code = code; } }

/** answers: Map name -> text | true/false | option value. draw({text,w,h,rtl,multiline,comb,max}) -> PNG bytes. */
export async function fillPdf(lib, data, qs, answers, draw) {
    const { PDFDocument, PDFName, PDFHexString, PDFBool } = lib; let doc;
    try { doc = await PDFDocument.load(data, { updateMetadata: false }); } catch (e) { throw new FillError(/encrypt/i.test(e.message) ? 'locked' : 'broken'); }
    const form = doc.getForm(), fields = new Map(form.getFields().map((f) => [f.getName(), f])), N = (s) => PDFName.of(s); const missed = [];
    form.acroForm.dict.set(N('NeedAppearances'), PDFBool.False);
    const picture = async (o) => { const img = await doc.embedPng(await draw(o)); await img.embed(); return img; };
    for (const q of qs) {
        const v = answers.get(q.name); if (v === undefined) continue; const f = fields.get(q.name); if (!f) { missed.push(q); continue; }
        try {
            if (q.kind === 'check' || q.kind === 'radio') {
                const on = f.acroField.getOnValues?.() ?? []; const want = q.kind === 'radio' ? on.find((x) => x.decodeText() === String(v)) ?? on[(f.acroField.getExportValues?.() ?? []).findIndex((x) => x.decodeText() === String(v))] : v ? f.acroField.getOnValue() ?? N('Yes') : N('Off'); if (!want) { missed.push(q); continue; }
                f.acroField.setValue(want); if (f.needsAppearancesUpdate()) f.defaultUpdateAppearances(); continue;
            }
            const text = q.kind === 'list' ? q.options.find((o) => o.value === v)?.label ?? String(v) : String(v); const d = f.acroField.dict;
            const isSig = f.acroField.FT?.()?.toString() === '/Sig' || f.constructor.name === 'PDFSignature' || q.places.length && q.kind === 'signature' && !f.acroField.getMaxLength;
            if (!isSig) { d.set(N('V'), PDFHexString.fromText(String(v))); if (q.kind === 'list') d.delete(N('I')); }
            for (const w of f.acroField.getWidgets()) {
                const r = w.getRectangle(); if (r.width < 1 || r.height < 1) continue; const s = { width: Math.abs(r.width), height: Math.abs(r.height) };
                let ap; if (text) { const img = await picture({ text, w: s.width, h: s.height, rtl: q.rtl, multiline: q.multiline, comb: q.comb, max: q.max }); ap = doc.context.stream(`/Tx BMC q ${s.width} 0 0 ${s.height} 0 0 cm /T Do Q EMC`, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, s.width, s.height], Resources: { XObject: { T: img.ref } } }); }
                else ap = doc.context.stream('/Tx BMC EMC', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, s.width, s.height] });
                w.dict.set(N('AP'), doc.context.obj({ N: doc.context.register(ap) })); w.dict.delete(N('AS'));
                const F = w.dict.lookup(N('F'))?.asNumber?.() ?? 0; w.dict.set(N('F'), doc.context.obj((F | 4) & ~2 & ~32)); // printed and visible
            }
        } catch { missed.push(q); }
    }
    return { bytes: await doc.save({ updateFieldAppearances: false }), missed };
}
