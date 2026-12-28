// Names of form fields that are written on the field and not on its box (the usual way for radio buttons and repeated fields).
import { PDFDocument, PDFDict, PDFArray, PDFName, PDFString, PDFHexString } from './lib/pdf-lib.esm.min.js';
const text = (o) => (o instanceof PDFString || o instanceof PDFHexString ? o.decodeText().trim() : '');

/** Full names of the fields that have a tooltip of their own or from the field above; null when the file cannot be read. */
export async function labelledFields(data) {
    try {
        const doc = await PDFDocument.load(data, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false }); const { context } = doc;
        const form = context.lookup(doc.catalog.get(PDFName.of('AcroForm'))); const top = form instanceof PDFDict ? context.lookup(form.get(PDFName.of('Fields'))) : null; if (!(top instanceof PDFArray)) return null;
        const out = new Set(); const seen = new Set(); const get = (d, k) => context.lookup(d.get(PDFName.of(k)));
        const go = (ref, name, above, depth) => {
            const d = context.lookup(ref); if (!(d instanceof PDFDict) || depth > 20 || seen.has(d)) return; seen.add(d);
            const t = text(get(d, 'T')); const full = t ? (name ? `${name}.${t}` : t) : name; const own = text(get(d, 'TU')); const has = !!own && (!!get(d, 'FT') || above.ft) || above.label;
            if (own || has) out.add(full); const kids = get(d, 'Kids'); if (kids instanceof PDFArray) for (const k of kids.asArray()) go(k, full, { label: has, ft: above.ft || !!get(d, 'FT') }, depth + 1);
        };
        for (const f of top.asArray()) go(f, '', { label: false, ft: false }, 0);
        return out;
    } catch { return null; }
}
