// Makes a PDF readable for screen readers: tags in reading order, headings, links, form names, language, title, and a hidden text layer on scanned pages.
// The look of the pages does not change: only marks and invisible text are added.
import { operators, pieces, rewrite, txt } from './stream.js'; import { visualLabel } from './bidi.js';
/** Words of a line as they are read. In a right-to-left line, neighbours in Latin letters or digits keep their own order. */
function readingOrder(words, back) { const x = [...words].sort((a, q) => a.x0 - q.x0); if (!back) return x; const out = []; let run = []; for (const w of x.reverse()) { if (RTL.test(w.t) || !/[\p{L}\p{N}]/u.test(w.t)) { out.push(...run, w); run = []; } else run.unshift(w); } return [...out, ...run]; }
export class RepairError extends Error { constructor(code) { super(code); this.code = code; } }
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/; const num = (x) => String(Math.round(x * 1000) / 1000); const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);

/** options: lang, title, mode 'settings' | 'tags', ocr: Map page -> { width, height, paras: [{ lines: [{ box:[x0,y0,x1,y1], words:[{t,x0,x1}] }], size }] }, font: bytes of the glyphless font, names: Map field -> label, outline: true */
export async function repairPdf(lib, bytes, o = {}) {
    const { PDFDocument, PDFName, PDFDict, PDFArray, PDFRef, PDFRawStream, PDFStream, PDFHexString, PDFString, PDFBool, PDFNumber, decodePDFRawStream } = lib; let doc;
    try { doc = await PDFDocument.load(bytes, { updateMetadata: false }); } catch (e) { throw new RepairError(/encrypt/i.test(e.message) ? 'locked' : 'broken'); }
    const c = doc.context, N = (s) => PDFName.of(s), T = (s) => PDFHexString.fromText(s), cat = doc.catalog; const report = { pages: 0, tagged: 0, headings: 0, pictures: 0, links: 0, fieldsNamed: 0, ocrPages: 0, skipped: [], list: [] };
    const get = (d, k) => { try { return d.lookup(N(k)); } catch { return undefined; } };

    // names of form fields
    const named = o.names ?? new Map(); if (named.size) { try { for (const f of doc.getForm().getFields()) { const want = named.get(f.getName()); if (want && !f.acroField.dict.get(N('TU'))) { f.acroField.dict.set(N('TU'), T(want)); report.fieldsNamed++; } } } catch { /* the form stays as it is */ } }

    if (o.mode !== 'settings') await tagPages();
    settings(); return { bytes: await doc.save({ updateFieldAppearances: false, useObjectStreams: true }), report };

    function settings() {
        if (o.lang) cat.set(N('Lang'), PDFString.of(o.lang)); if (o.title) { doc.setTitle(o.title); const meta = cat.get(N('Metadata')); if (meta) fixMeta(meta); }
        let v = get(cat, 'ViewerPreferences'); if (!(v instanceof PDFDict)) { v = c.obj({}); cat.set(N('ViewerPreferences'), v); } v.set(N('DisplayDocTitle'), PDFBool.True);
        if (get(cat, 'StructTreeRoot')) { let m = get(cat, 'MarkInfo'); if (!(m instanceof PDFDict)) { m = c.obj({}); cat.set(N('MarkInfo'), m); } m.set(N('Marked'), PDFBool.True); for (const p of doc.getPages()) if (get(p.node, 'Annots')) p.node.set(N('Tabs'), N('S')); }
    }
    /** An empty title in the XMP part would win over the new one, so it is replaced there too. */
    function fixMeta(ref) { try { const s = c.lookup(ref); let x = new TextDecoder().decode(s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getUnencodedContents()); const safe = o.title.replace(/&/g, '&amp;').replace(/</g, '&lt;'), t = `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${safe}</rdf:li></rdf:Alt></dc:title>`; if (/<dc:title[\s>]/.test(x)) x = x.replace(/<dc:title[\s>][\s\S]*?<\/dc:title>|<dc:title\s*\/>/, () => t); else if (/xmlns:dc=/.test(x)) return; const u = new TextEncoder().encode(x); cat.set(N('Metadata'), c.register(PDFRawStream.of(c.obj({ Type: 'Metadata', Subtype: 'XML', Length: u.length }), u))); } catch { cat.delete(N('Metadata')); } }

    async function tagPages() {
        const pages = doc.getPages(), plans = []; report.pages = pages.length;
        pages.forEach((page, i) => {
            const n = i + 1, node = page.node, plan = { n, page, node, items: [], ocr: o.ocr?.get(n) }; plans.push(plan);
            try {
                const cs = node.get(N('Contents')), parts = []; const add = (r) => { const s = c.lookup(r); if (s instanceof PDFArray) s.asArray().forEach(add); else if (s instanceof PDFRawStream) parts.push(decodePDFRawStream(s).decode()); else if (s instanceof PDFStream) parts.push(s.getUnencodedContents()); }; if (cs) add(cs);
                const len = parts.reduce((a, p) => a + p.length + 1, 0), d = new Uint8Array(len); let k = 0; for (const p of parts) { d.set(p, k); k += p.length; d[k++] = 10; } plan.d = d; plan.ops = operators(d);
                const res = node.Resources(), fonts = res && get(res, 'Font'), xs = res && get(res, 'XObject');
                const isWide = (f) => { const x = fonts && get(fonts, f); return x instanceof PDFDict && String(get(x, 'Subtype')) === '/Type0'; };
                const isBold = (f) => { const x = fonts && get(fonts, f); return x instanceof PDFDict && /bold|black|heavy|demi/i.test(String(get(x, 'BaseFont') ?? '')); };
                const kindOf = (name) => { const x = xs && get(xs, name); if (!(x instanceof PDFStream)) return 'drawing'; if (String(get(x.dict, 'Subtype')) === '/Image') return 'picture'; return hasText(x, 0) ? 'form' : hasPicture(x) ? 'picture' : 'drawing'; };
                Object.assign(plan, pieces(d, plan.ops, { kindOf, isWide, isBold }));
            } catch { plan.failed = true; report.skipped.push(n); }
        });
        // body size: the size most letters have
        const sizes = new Map(); for (const p of plans) if (!p.ocr && p.list) for (const x of p.list) if (x.kind === 'text' && x.chars) { const s = Math.round(x.size * 2) / 2; sizes.set(s, (sizes.get(s) ?? 0) + x.chars); } const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
        const paras = []; for (const p of plans) { if (p.failed) continue; if (p.ocr) p.blocks = p.ocr.paras.map((q) => ({ kind: 'text', ocr: q, size: q.size, chars: q.lines.reduce((a, l) => a + l.words.reduce((b, w) => b + [...w.t].length, 0), 0) })); else p.blocks = group(p.list, body, page0(p)); for (const b of p.blocks) if (b.kind === 'text') paras.push([p, b]); }
        const scanned = paras.filter(([p]) => p.ocr).map(([, b]) => b).sort((a, b) => a.size - b.size); let ocrBody = 0, seen = 0; const half = scanned.reduce((a, b) => a + b.chars, 0) / 2; for (const b of scanned) { seen += b.chars; if (seen >= half) { ocrBody = b.size; break; } }
        for (const [p, b] of paras) { const base = p.ocr ? ocrBody : body, k = p.ocr ? 1.35 : 1.15; b.big = base && b.size >= base * k && b.chars >= 2 && b.chars <= 160 && (p.ocr ? b.ocr.lines.length <= 3 && !/[.؟?!。।۔։،,;؛]\s*$/.test(b.ocr.lines.at(-1).words.at(-1)?.t ?? '') : true) ? Math.round((b.size / base) * 10) / 10 : 0; }
        // a short paragraph that is bold as a whole is a heading too, when bold is not the normal look of the file
        const boldAll = paras.reduce((a, [, b]) => a + (b.boldChars ?? 0), 0) / Math.max(1, paras.reduce((a, [, b]) => a + b.chars, 0)); if (boldAll < .35) for (const [, b] of paras) if (!b.big && b.boldChars && b.boldChars === b.chars && b.chars >= 3 && b.chars <= 90 && b.size >= body * .95) b.big = 1;
        const steps = [...new Set(paras.map(([, b]) => b.big).filter(Boolean))].sort((a, b) => b - a); const levelOf = new Map(); steps.forEach((s, i) => levelOf.set(s, Math.min(3, i + 1))); if (steps.length > 3) steps.forEach((s) => levelOf.set(s, s >= steps[0] * .9 ? 1 : s >= steps[0] * .7 ? 2 : 3));
        let before = 0; for (const [, b] of paras) if (b.big) { b.level = Math.min(levelOf.get(b.big), before + 1); before = b.level; report.headings++; }

        // the old tree goes away as a whole; it did not work or was not there
        cat.delete(N('StructTreeRoot')); for (const p of plans) { p.node.delete(N('StructParents')); for (const a of annots(p.node)) a.dict.delete(N('StructParent')); }
        const rootRef = c.nextRef(), docRef = c.nextRef(), kids = [], nums = []; let key = 0; const font = [...plans].some((p) => p.ocr) ? invisible() : null;
        for (const p of plans) {
            const mine = [], refs = []; const elem = (role, extra = {}) => { const mcid = mine.length, r = c.register(c.obj({ Type: 'StructElem', S: role, P: docRef, Pg: p.page.ref, K: mcid, ...extra })); mine.push(r); refs.push(r); return mcid; };
            if (!p.failed) {
                let out;
                if (p.ocr) { out = rewrite(p.d, p.ops, [], p.strip, () => ''); const name = fontName(p.node, font), layer = ocrLayer(p, name, (b) => elem(b.level ? `H${b.level}` : 'P', b.rtl ? { ActualText: T(b.text) } : {})); out = join([ascii('/Artifact BMC q\n'), out, ascii('\nQ EMC\n'), layer]); report.ocrPages++; }
                else { const open = new Map(); for (const b of p.blocks) { if (b.kind === 'artifact') { if (!b.kept) for (const x of b.items) open.set(x, '/Artifact BMC'); continue; } const role = b.kind === 'picture' ? 'Figure' : b.level ? `H${b.level}` : 'P'; let alt; if (b.kind === 'picture') { const x = b.items[0], id = report.list.length; report.list.push({ id, page: p.n, box: x.box }); alt = o.alts?.get(id); if (alt === '') { open.set(x, '/Artifact BMC'); continue; } report.pictures++; } const r = c.nextRef(), ids = []; for (const x of b.items) { ids.push(mine.length); open.set(x, `/${role} <</MCID ${mine.length}>> BDC`); mine.push(r); } c.assign(r, c.obj({ Type: 'StructElem', S: role, P: docRef, Pg: p.page.ref, K: ids.length === 1 ? ids[0] : ids, ...(alt ? { Alt: T(alt) } : {}) })); refs.push(r); }
                    out = join([ascii('q\n'), rewrite(p.d, p.ops, p.list, p.strip, (x) => open.get(x) ?? ''), ascii('\nQ\n')]); }
                p.node.set(N('Contents'), c.register(c.flateStream(out)));
                if (mine.length) { p.node.set(N('StructParents'), PDFNumber.of(key)); nums.push([key++, c.register(c.obj(mine))]); report.tagged++; }
            }
            for (const a of annots(p.node)) { const t = String(get(a.dict, 'Subtype')), F = get(a.dict, 'F')?.asNumber?.() ?? 0; if (F & 2 || (t !== '/Link' && t !== '/Widget')) continue; const r = c.register(c.obj({ Type: 'StructElem', S: t === '/Link' ? 'Link' : 'Form', P: docRef, Pg: p.page.ref, K: { Type: 'OBJR', Obj: a.ref, Pg: p.page.ref } })); a.dict.set(N('StructParent'), PDFNumber.of(key)); nums.push([key++, r]); refs.push(r); if (t === '/Link') { report.links++; const uri = get(a.dict, 'A') instanceof PDFDict ? get(get(a.dict, 'A'), 'URI') : null; if (!get(a.dict, 'Contents') && uri?.decodeText) a.dict.set(N('Contents'), T(uri.decodeText())); } }
            kids.push(...refs);
        }
        c.assign(docRef, c.obj({ Type: 'StructElem', S: 'Document', P: rootRef, K: kids })); const flat = []; for (const [k, r] of nums) flat.push(PDFNumber.of(k), r); c.assign(rootRef, c.obj({ Type: 'StructTreeRoot', K: docRef, ParentTree: c.register(c.obj({ Nums: flat })), ParentTreeNextKey: key })); if (kids.length) cat.set(N('StructTreeRoot'), rootRef);
    }
    function page0(p) { const b = p.page.getMediaBox(); return b.width * b.height; }
    function annots(node) { const a = get(node, 'Annots'); if (!(a instanceof PDFArray)) return []; return a.asArray().flatMap((r, i) => { const d = c.lookup(r); if (!(d instanceof PDFDict)) return []; if (r instanceof PDFRef) return [{ ref: r, dict: d }]; const ref = c.register(d); a.set(i, ref); return [{ ref, dict: d }]; }); }
    function inside(x) { return x instanceof PDFRawStream ? decodePDFRawStream(x).decode() : x.getUnencodedContents(); }
    function hasText(x, depth) { if (depth > 3) return false; try { const d = inside(x), s = txt(d, 0, Math.min(d.length, 400000)); if (/\sTJ?\b|\)\s*['"]/.test(s) && /\bBT\b/.test(s)) return true; const r = get(x.dict, 'Resources'), xs = r instanceof PDFDict ? get(r, 'XObject') : null; return xs instanceof PDFDict && xs.keys().some((k) => { const y = xs.lookup(k); return y instanceof PDFStream && String(get(y.dict, 'Subtype')) === '/Form' && hasText(y, depth + 1); }); } catch { return false; } }
    function hasPicture(x) { const r = get(x.dict, 'Resources'), xs = r instanceof PDFDict ? get(r, 'XObject') : null; return xs instanceof PDFDict && xs.keys().some((k) => { const y = xs.lookup(k); return y instanceof PDFStream && String(get(y.dict, 'Subtype')) === '/Image'; }); }

    /** Text pieces -> paragraphs, in the order of the file (writing programs store text in reading order). */
    function group(list, body, area) {
        const out = []; let cur = null, last = null;
        for (const x of list) {
            if (x.kind === 'artifact') { out.push({ kind: 'artifact', kept: true, items: [x] }); continue; }
            if (x.kind === 'drawing') { out.push({ kind: 'artifact', items: [x] }); continue; } // lines and boxes; they do not end a paragraph
            if (x.kind === 'picture') { const tiny = x.w * x.h < 400 || Math.min(x.w, x.h) < 6, back = x.w * x.h > area * .85; if (tiny || back) out.push({ kind: 'artifact', items: [x] }); else { out.push({ kind: 'picture', items: [x] }); cur = null; } continue; }
            if (x.kind === 'form') { out.push({ kind: 'text', items: [x], size: body, chars: 1000 }); cur = null; continue; }
            if (!x.chars || x.render === 7) { if (cur) cur.items.push(x); else out.push({ kind: 'artifact', items: [x] }); continue; }
            const s = Math.max(x.size, 1), dy = last ? last.y - x.y : 0, sameLine = last && Math.abs(dy) < Math.max(s, last.size) * .6; const joins = cur && last && (sameLine || (dy > 0 && dy < Math.max(s, last.size) * 1.75 && Math.abs(s - cur.size) < cur.size * .1));
            if (!joins) { cur = { kind: 'text', items: [], size: 0, chars: 0, boldChars: 0, by: new Map() }; out.push(cur); } cur.items.push(x); cur.chars += x.chars; if (x.bold) cur.boldChars += x.chars; cur.by.set(s, (cur.by.get(s) ?? 0) + x.chars); cur.size = [...cur.by].sort((a, b) => b[1] - a[1])[0][0]; last = x;
        }
        return out;
    }

    // ---------- hidden text on scanned pages ----------
    function invisible() { // font without shapes whose codes are plain UTF-16 (glyphless font of the Tesseract project)
        const file = c.register(c.flateStream(o.font, { Length1: o.font.length })), desc = c.register(c.obj({ Type: 'FontDescriptor', FontName: 'GlyphLessFont', Flags: 5, FontBBox: [0, 0, 500, 1000], ItalicAngle: 0, Ascent: 1000, Descent: -1, CapHeight: 1000, StemV: 80, FontFile2: file })); const gid = new Uint8Array(131072); for (let i = 1; i < gid.length; i += 2) gid[i] = 1;
        const cid = c.register(c.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'GlyphLessFont', CIDToGIDMap: c.register(c.flateStream(gid)), CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Identity'), Supplement: 0 }, FontDescriptor: desc, DW: 500 })); const map = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identify-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n1 beginbfrange\n<0000> <FFFF> <0000>\nendbfrange\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n';
        return c.register(c.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'GlyphLessFont', Encoding: 'Identity-H', DescendantFonts: [cid], ToUnicode: c.register(c.flateStream(ascii(map))) }));
    }
    function fontName(node, ref) { node.normalizeResources?.(); const res = (() => { const r = node.Resources(); if (r) { const own = r.clone(c); node.set(N('Resources'), own); return own; } const e = c.obj({}); node.set(N('Resources'), e); return e; })(); const f = get(res, 'Font'); const fonts = f instanceof PDFDict ? f.clone(c) : c.obj({}); res.set(N('Font'), fonts); let k = 'OcrText'; while (fonts.has(N(k))) k += 'x'; fonts.set(N(k), ref); return k; }
    function ocrLayer(p, name, elem) {
        const box = p.page.getCropBox(), turn = ((p.page.getRotation().angle % 360) + 360) % 360, W = turn % 180 ? box.height : box.width, H = turn % 180 ? box.width : box.height, k = W / p.ocr.width; const at = (px, py) => { let x = px * k, y = py * k; if (p.ocr.map) { [x, y] = p.ocr.map(px, py); x *= W; y *= H; } /* read from a flattened photo: back to its place on the photo */ return turn === 90 ? [box.x + y, box.y + x] : turn === 180 ? [box.x + W - x, box.y + y] : turn === 270 ? [box.x + H - y, box.y + W - x] : [box.x + x, box.y + H - y]; };
        const hex = (s) => { let h = ''; for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0'); return `<${h}>`; }; let s = 'q\n';
        for (const b of p.blocks) {
            b.text = b.ocr.lines.map((l) => l.words.map((w) => w.t).join(' ')).join(' '); if (!b.text.trim()) continue; b.rtl = RTL.test(b.text); const id = elem(b); s += `/${b.level ? `H${b.level}` : 'P'} <</MCID ${id}>> BDC\nBT 3 Tr\n`;
            for (const l of b.ocr.lines) { const [, y0, , y1] = l.box, base = y1 - .22 * (y1 - y0), words = [...l.words].sort((a, q) => a.x0 - q.x0); const back = b.rtl && l.words.filter((w) => RTL.test(w.t)).length * 2 >= l.words.length, say = p.ocr.map || l.words.some((w) => RTL.test(w.t)) ? readingOrder(l.words, back).map((w) => w.t).join(' ') : ''; if (say) s += `/Span <</ActualText <feff${hex(say).slice(1)}>> BDC\n`; if (p.ocr.map) { // on a tilted photo a line stays one piece, else programs cut it up and read parts twice
                const ws = words.filter((w) => w.t && w.x1 - w.x0 >= .5); if (ws.length) { const x0 = ws[0].x0, x1 = ws.at(-1).x1, a = at(x0, base), e = at(x1, base), t = at(x0, y0), len = Math.hypot(e[0] - a[0], e[1] - a[1]), size = Math.hypot(t[0] - a[0], t[1] - a[1]) || 8, unit = len / (x1 - x0), wide = ws.reduce((q, w) => q + (w.x1 - w.x0), 0) * unit, z = (.86 * wide) / (ws.reduce((q, w) => q + w.t.length, 0) * .5 * size); /* room between words, else Firefox joins them */ const cos = (e[0] - a[0]) / len, sin = (e[1] - a[1]) / len, up = (t[0] - a[0]) * -sin + (t[1] - a[1]) * cos < 0 ? -1 : 1; let pos = 0; const parts = ws.map((w, i) => { const str = (RTL.test(w.t) ? visualLabel(w.t) : w.t) + (i < ws.length - 1 ? ' ' : ''), move = (w.x0 - x0) * unit - pos; pos += move + str.length * .5 * size * z; return `${i ? num((-1000 * move) / (size * z)) : ''} ${hex(str)}`; }); s += `/${name} ${num(size)} Tf ${num(100 * z)} Tz ${[cos, sin, -sin * up, cos * up, ...a].map(num).join(' ')} Tm [${parts.join(' ')}] TJ\n`; }
            } else words.forEach((w, i) => { const shown = RTL.test(w.t) ? visualLabel(w.t) : w.t, n = shown.length; if (!n || w.x1 - w.x0 < .5) return; const a = at(w.x0, base), e = at(w.x1, base), t = at(w.x0, y0), len = Math.hypot(e[0] - a[0], e[1] - a[1]), size = Math.hypot(t[0] - a[0], t[1] - a[1]) || 8; s += `/${name} ${num(size)} Tf ${num((100 * len) / (n * .5 * size))} Tz ${[(e[0] - a[0]) / len, (e[1] - a[1]) / len, (t[0] - a[0]) / size, (t[1] - a[1]) / size, ...a].map(num).join(' ')} Tm ${hex(shown)} Tj\n`; const nx = words[i + 1]; if (nx) { const g = at(nx.x0, base), gap = Math.hypot(g[0] - e[0], g[1] - e[1]); if (nx.x0 > w.x1 && gap > .05) s += `${num((100 * gap) / (.5 * size))} Tz ${hex(' ')} Tj\n`; } }); if (say) s += 'EMC\n'; }
            s += 'ET\nEMC\n';
        }
        return ascii(`${s}Q\n`);
    }
    function join(parts) { const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let k = 0; for (const p of parts) { all.set(p, k); k += p.length; } return all; }
}
