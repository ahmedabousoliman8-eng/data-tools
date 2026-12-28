// Made by build.mjs from pdf-access-api/src/check.js
// One PDF in, one accessibility report out. Only what a machine can decide; the rest is listed for a person.
import { labelledFields } from './labels.js';
import * as pdfjs from './lib/pdf.min.mjs';

const root = new URL('./lib', import.meta.url).href;
export const SETUP = { standardFontDataUrl: `${root}/standard_fonts/`, cMapUrl: `${root}/cmaps/`, cMapPacked: true, wasmUrl: `${root}/wasm/`, verbosity: 0, isEvalSupported: false };
export const MAX_PAGES = 300;
const { OPS } = pdfjs;
const IMAGES = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat, OPS.paintInlineImageXObjectGroup, OPS.paintImageMaskXObject]);

/** level: critical = a screen reader gets nothing or a jumble, serious = part of the content is lost, minor = harder to use. */
export const RULES = {
    scanned_pages: ['critical', '1.4.5, 1.1.1', 'These pages are pictures or drawings without text. A screen reader reads nothing.', 'Run text recognition (OCR), then add tags.'],
    not_tagged: ['critical', '1.3.1, 1.3.2', 'The file has no tags, so headings, lists, tables and the reading order are unknown.', 'Export again from the source document as a tagged PDF, or tag the file.'],
    unreadable_text: ['critical', '1.3.1', 'The letters on these pages are stored without their meaning and are read as nonsense.', 'Export again with embedded fonts that keep the text mapping, or run OCR.'],
    tags_not_connected: ['serious', '1.3.1, 1.3.2', 'The file has tags, but they are not linked correctly to these pages. Some screen readers cannot use them.', 'Export again as a tagged PDF, or rebuild the tags.'],
    access_blocked: ['serious', '4.1.2', 'The security settings forbid reading the text for accessibility.', 'Allow text access for screen readers in the security settings.'],
    missing_alt_text: ['serious', '1.1.1', 'Figures have no description.', 'Write a short description, or mark decoration as artifact.'],
    content_not_tagged: ['serious', '1.3.1', 'Text or pictures on these pages are outside the tags and can be skipped by a screen reader.', 'Add the content to the tags, or mark it as artifact.'],
    table_without_headers: ['serious', '1.3.1', 'Tables have no header cells, so the numbers have no names.', 'Mark the header cells as TH.'],
    form_field_without_label: ['serious', '4.1.2, 3.3.2', 'Form fields have no name that a screen reader can say.', 'Add a tooltip to every field.'],
    language_missing: ['serious', '3.1.1', 'The language of the document is not set, so it can be read with the wrong voice.', 'Set the language in the document properties.'],
    links_not_tagged: ['serious', '1.3.1, 2.1.1', 'Links are not in the tags.', 'Add the links to the tags.'],
    no_headings: ['serious', '1.3.1, 2.4.6', 'The document has no headings to move by.', 'Tag the titles of the sections as headings.'],
    heading_levels_skipped: ['minor', '1.3.1', 'A heading level is skipped, for example from 1 to 3.', 'Use the levels in order.'],
    title_missing: ['minor', '2.4.2', 'The document has no title in its properties.', 'Set a title that says what the document is.'],
    title_not_shown: ['minor', '2.4.2', 'The window shows the file name in place of the title.', 'Set the initial view to show the document title.'],
    tag_flag_missing: ['minor', '1.3.1', 'The file has tags but does not say that it is a tagged PDF.', 'Save it again as a tagged PDF.'],
    no_bookmarks: ['minor', '2.4.5', 'A document of more than 20 pages has no bookmarks.', 'Make bookmarks from the headings.'],
};
const BLOCKING = ['scanned_pages', 'not_tagged', 'unreadable_text'];
const SETTINGS = new Set(['language_missing', 'title_missing', 'title_not_shown', 'tag_flag_missing', 'no_bookmarks', 'access_blocked']);
export const BY_HAND = ['Do the descriptions say what the pictures show?', 'Is the reading order right?', 'Is the colour contrast strong enough?', 'Do the heading and table tags match what the page looks like?'];

const walk = (node, fn, up = []) => { fn(node, up); for (const c of node.children ?? []) walk(c, fn, [...up, node]); };
const firstContent = (node) => { if (node.type) return node.id; for (const c of node.children ?? []) { const id = firstContent(c); if (id) return id; } return null; };
const HAS_IMAGE_ROLE = new Set(['Figure', 'Formula']);

/** Text of a page, split into tagged, artifact and loose. */
async function readText(page) {
    const { items } = await page.getTextContent({ includeMarkedContent: true });
    const stack = []; const n = { all: 0, loose: 0, bad: 0, tagged: 0 };
    for (const it of items) {
        if (it.type === 'beginMarkedContent' || it.type === 'beginMarkedContentProps') { stack.push(it.tag === 'Artifact' ? 'artifact' : it.id ? 'tagged' : ''); continue; }
        if (it.type === 'endMarkedContent') { stack.pop(); continue; }
        const s = it.str.replace(/\s/g, ''); if (!s) continue;
        n.all += s.length; n.bad += (s.match(/[\ufffd\ue000-\uf8ff\u0000-\u001f]/g) ?? []).length;
        if (stack.includes('artifact')) continue;
        if (stack.includes('tagged')) n.tagged += s.length; else n.loose += s.length;
    }
    return n;
}

/** Pictures of a page, split the same way. */
async function readImages(page) {
    const { fnArray, argsArray } = await page.getOperatorList();
    const stack = []; const n = { all: 0, loose: 0, lines: 0 }; let note = 0;
    const tagOf = (a) => a?.name ?? a; // the tag comes as a name object for BMC and as a string for BDC
    for (let i = 0; i < fnArray.length; i++) {
        const f = fnArray[i];
        if (f === OPS.beginAnnotation) note++; else if (f === OPS.endAnnotation) note--; if (note) continue; // the look of an annotation is not page content
        if (f === OPS.beginMarkedContent) stack.push(tagOf(argsArray[i]?.[0]) === 'Artifact' ? 'artifact' : '');
        else if (f === OPS.beginMarkedContentProps) stack.push(tagOf(argsArray[i]?.[0]) === 'Artifact' ? 'artifact' : Number.isInteger(argsArray[i]?.[1]) ? 'tagged' : '');
        else if (f === OPS.endMarkedContent) stack.pop();
        else if (f === OPS.constructPath) n.lines++;
        else if (IMAGES.has(f) && !stack.includes('artifact')) { n.all++; if (!stack.includes('tagged')) n.loose++; }
    }
    return n;
}

export async function checkPdf(data, { password, late = () => false, costPerPage = 5 } = {}) {
    let doc; const copy = data.slice(); // the library takes the bytes away
    try { doc = await pdfjs.getDocument({ ...SETUP, data, password }).promise; } catch (e) {
        if (e?.name === 'PasswordException') throw Object.assign(new Error(password ? 'The password does not open this PDF.' : 'This PDF needs a password. Send it in "password".'), { code: 'password' });
        throw Object.assign(new Error('This file is not a PDF that can be read.'), { code: 'unreadable_pdf' });
    }
    try {
        const [{ info, metadata }, mark, view, rights, outline] = await Promise.all([doc.getMetadata(), doc.getMarkInfo(), doc.getViewerPreferences(), doc.getPermissions(), doc.getOutline().catch(() => null)]);
        const notes = []; const found = new Map(); const seen = new Set();
        const add = (rule, page, count = 1) => { const f = found.get(rule) ?? { count: 0, pages: new Set() }; f.count += count; if (page) f.pages.add(page); found.set(rule, f); };
        const pages = []; const fields = new Set(); const unnamed = []; const headings = []; let pictures = 0; let links = 0; let done = 0;
        for (let i = 1; i <= Math.min(doc.numPages, MAX_PAGES); i++) {
            if (late()) break;
            const page = await doc.getPage(i);
            const [text, images, tree, marks] = await Promise.all([readText(page), readImages(page), page.getStructTree().catch(() => null), page.getAnnotations().catch(() => [])]);
            pages.push({ i, text, images, tree, marks }); pictures += images.all; done = i;
            page.cleanup();
        }
        const cut = (p) => mark?.get('Marked') && p.text.tagged >= 10 && !p.tree?.children?.length; const broken = pages.some(cut);
        const tagged = broken || pages.some((p) => p.tree?.children?.length);
        for (const { i, text, images, tree, marks } of pages) {
            // a page that is one described picture is not a scan; letters drawn as shapes leave hundreds of paths and no text
            let described = false; if (tree && !images.loose) walk(tree, (n) => { if (n.role === 'Figure' && n.alt?.trim()) described = true; });
            if (text.all < 10 && !described && (images.all || images.lines > 300)) add('scanned_pages', i);
            if (text.all >= 20 && text.bad / text.all > 0.2) add('unreadable_text', i);
            for (const a of marks) {
                if (a.annotationFlags & 2) continue; // hidden
                if (a.subtype === 'Link') links++;
                if (a.subtype === 'Widget' && !a.pushButton && a.fieldType && !fields.has(a.fieldName)) { fields.add(a.fieldName); if (!a.alternativeText?.trim()) unnamed.push([a.fieldName, i]); }
            }
            if (!tagged) continue;
            if (cut({ text, tree })) { add('tags_not_connected', i); continue; }
            const inTags = new Set();
            if (tree) walk(tree, (n, up) => {
                if (n.type === 'annotation') inTags.add(n.id);
                if (!n.role) return;
                const key = `${n.role} ${firstContent(n) ?? `${i} ${up.length}`}`;
                if (/^H[1-6]?$/.test(n.role)) { if (!seen.has(key)) { seen.add(key); headings.push({ page: i, level: Number(n.role[1]) || 0 }); } }
                if (HAS_IMAGE_ROLE.has(n.role) && !n.alt?.trim() && !n.mathML && !up.some((u) => HAS_IMAGE_ROLE.has(u.role)) && firstContent(n) && !seen.has(key)) { seen.add(key); add('missing_alt_text', i); }
                if (n.role === 'Table' && !seen.has(key)) { seen.add(key); let th = false; let rows = 0; walk(n, (c) => { if (c.role === 'TH') th = true; if (c.role === 'TR') rows++; }); if (!th && rows > 1) add('table_without_headers', i); }
            });
            if (text.loose >= 10 || (images.loose && text.all >= 10)) add('content_not_tagged', i, (text.loose >= 10 ? 1 : 0) + images.loose);
            const loose = marks.filter((a) => a.subtype === 'Link' && !(a.annotationFlags & 2) && ![...inTags].some((id) => id.endsWith(`_${a.id}`) || id === a.id)).length;
            if (loose) add('links_not_tagged', i, loose);
        }
        if (unnamed.length) {
            const named = await labelledFields(copy); const left = unnamed.filter(([f]) => !named?.has(f)); for (const [, i] of left) add('form_field_without_label', i);
            if (!named && left.length) notes.push('The names of the form fields could not be read completely, so some of them may have a name.');
        }
        const words = pages.some((p) => p.text.all >= 10);
        if (!tagged && words) add('not_tagged');
        if (tagged && !mark?.get('Marked')) add('tag_flag_missing');
        if (tagged && !broken && words && !headings.length && doc.numPages >= 3 && done === doc.numPages) add('no_headings');
        for (let k = 1; k < headings.length; k++) if (headings[k].level && headings[k - 1].level && headings[k].level > headings[k - 1].level + 1) add('heading_levels_skipped', headings[k].page);
        if (rights && ![...rights].includes(pdfjs.PermissionFlag.COPY_FOR_ACCESSIBILITY)) add('access_blocked');
        if (!String(info?.Language ?? '').trim()) add('language_missing');
        const title = String(metadata?.get('dc:title') || info?.Title || '').trim();
        if (!title) add('title_missing'); else if (!view?.get('DisplayDocTitle')) add('title_not_shown');
        if (doc.numPages > 20 && !outline?.length) add('no_bookmarks');

        const order = ['critical', 'serious', 'minor'];
        const problems = Object.keys(RULES).filter((r) => found.has(r)).map((r) => {
            const [level, wcag, meaning, fix] = RULES[r]; const f = found.get(r); const list = [...f.pages].sort((a, b) => a - b);
            return { rule: r, level, wcag, count: f.count, pages: list.length > 50 ? list.slice(0, 50) : list, pageCount: list.length || null, meaning, fix };
        });
        const level = order.find((l) => problems.some((p) => p.level === l)) ?? null;
        const scope = new Set();
        if (found.has('not_tagged') || found.has('no_headings')) for (let i = 1; i <= doc.numPages; i++) scope.add(i);
        for (const [r, f] of found) if (!SETTINGS.has(r)) for (const p of f.pages) scope.add(p);
        const all = BLOCKING.some((r) => found.has(r)) && scope.size > doc.numPages / 2;
        if (done < doc.numPages) notes.push(`Only the first ${done} of ${doc.numPages} pages were checked.`);
        return {
            status: 'checked', result: problems.length ? 'problems_found' : 'no_problem_found_by_machine', worstLevel: level,
            pages: doc.numPages, pagesChecked: done, title: title || null, language: String(info?.Language ?? '').trim() || null,
            tagged, claimsPdfUa: /pdfuaid:part/.test(metadata?.getRaw?.() ?? ''), pictures, links, formFields: fields.size,
            repair: { effort: !problems.length ? 'none' : all ? 'whole_document' : scope.size ? 'some_pages' : 'settings_only', pagesToRepair: scope.size, costPerPage, estimatedCost: Math.round(scope.size * costPerPage * 100) / 100 },
            problems, checkByHand: BY_HAND, notes,
        };
    } finally { await doc.loadingTask.destroy(); }
}

/** Worst first; among equals, forms (people must use them) and then the files with more problems. */
export function rank(rows) {
    const w = { critical: 3, serious: 2, minor: 1 };
    const list = rows.filter((r) => r.status === 'checked' && r.problems.length).sort((a, b) => w[b.worstLevel] - w[a.worstLevel] || (b.formFields > 0) - (a.formFields > 0) || b.problems.length - a.problems.length || a.pages - b.pages);
    list.forEach((r, i) => { r.repairOrder = i + 1; });
    return rows;
}
