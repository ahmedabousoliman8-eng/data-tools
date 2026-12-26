import * as pdfjs from './vendor/pdf.min.mjs';
import { findVersions, readVersion, compareVersions, markWords } from './engine.js';

const base = (p) => new URL(`vendor/${p}`, import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = base('pdf.worker.min.mjs');
const OPTIONS = { cMapUrl: base('cmaps/'), cMapPacked: true, standardFontDataUrl: base('standard_fonts/'), wasmUrl: base('wasm/') };
const $ = (id) => document.getElementById(id);
const MAX_MB = 80; const MAX_VERSIONS = 40; const MAX_LOOK = 60;
let S = null; // the open file
let job = 0;

const show = (id) => { for (const s of ['start', 'wait', 'result']) $(s).hidden = s !== id; $('again').hidden = id !== 'result'; };
const progress = (text, value) => { $('waitText').textContent = text; if (value === undefined) $('bar').removeAttribute('value'); else $('bar').value = value; };
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function openWithPassword(bytes, end, state) {
    for (;;) {
        try { return await readVersion(pdfjs, bytes, end, { ...OPTIONS, password: state.password }); } catch (e) {
            if (e?.name !== 'PasswordException') throw e;
            const p = window.prompt(state.password ? 'That password did not open the file. Try again:' : 'This PDF has a password. It is used only on this page:');
            if (p === null) throw new Error('The PDF needs its password to be opened.');
            state.password = p;
        }
    }
}

async function openFile(bytes, name) {
    const mine = ++job; $('problem').hidden = true; show('wait'); progress('Looking for earlier versions…');
    try {
        const old = S?.versions || []; S = null;
        for (const v of old) v.close().catch(() => {});
        if (bytes.length > MAX_MB * 1e6) throw new Error(`This file is larger than ${MAX_MB} MB.`);
        const ends = findVersions(bytes); const skipped = Math.max(0, ends.length - MAX_VERSIONS); const use = skipped ? [ends[0], ...ends.slice(-(MAX_VERSIONS - 1))] : ends;
        const versions = []; const broken = []; const state = {};
        for (const [i, end] of use.entries()) {
            progress(`Reading version ${i + 1} of ${use.length}…`, i / use.length);
            try { versions.push(await openWithPassword(bytes, end, state)); } catch (e) { if (i === use.length - 1 || /password/i.test(e.message)) throw e; broken.push(i + 1); }
            if (mine !== job) return;
        }
        const steps = versions.slice(1).map((v, i) => compareVersions(versions[i], v));
        const total = versions.length > 1 ? compareVersions(versions[0], versions.at(-1)) : [];
        S = { bytes, name, versions, steps, total, broken, skipped, at: versions.length - 1, page: 0, hidden: [] };
        progress('Looking for text you cannot see…');
        S.hidden = await findHidden(versions.at(-1));
        S.looks = total.length ? [] : await findLooks(versions);
        if (mine !== job) return;
        report();
    } catch (e) {
        if (mine !== job) return;
        console.error(e); show('start');
        $('problem').textContent = /Invalid PDF|InvalidPDF/i.test(`${e.name} ${e.message}`) ? 'This file is not a PDF that can be read. Choose another one.' : e.message; $('problem').hidden = false;
    }
}

/** A box in PDF units as two corners on the drawn page. */
function toView(viewport, [x1, y1, x2, y2]) {
    const [a, b, c, d, e, f] = viewport.transform; const at = (x, y) => [a * x + c * y + e, b * x + d * y + f];
    return [...at(x1, y1), ...at(x2, y2)];
}

async function draw(page, scale) {
    const viewport = page.getViewport({ scale }); const canvas = el('canvas', { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
    const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    return { canvas, ctx, viewport };
}

/** Text that is in the file but not visible on the page: one flat colour where letters should be. */
async function findHidden(version) {
    const out = [];
    for (let i = 0; i < Math.min(version.pages.length, MAX_LOOK); i++) {
        const lines = version.pages[i].lines; if (!lines.length) continue;
        const { canvas, ctx, viewport } = await draw(await version.doc.getPage(i + 1), 1.5);
        for (const l of lines) {
            const [a, b, c, d] = toView(viewport, l.box); const x = Math.max(0, Math.floor(Math.min(a, c))); const y = Math.max(0, Math.floor(Math.min(b, d))); const w = Math.min(canvas.width, Math.ceil(Math.max(a, c))) - x; const h = Math.min(canvas.height, Math.ceil(Math.max(b, d))) - y;
            if (l.text.length < 3) continue;
            if (w < 3 || h < 3) { out.push({ page: i, text: l.text, box: l.box, off: true }); continue; }
            // The middle band of the line, so that a neighbouring rule or border does not count as letters.
            const px = ctx.getImageData(x, y + Math.floor(h * 0.3), w, Math.max(2, Math.floor(h * 0.4))).data; let lo = 255; let hi = 0;
            for (let k = 0; k < px.length; k += 4) { const v = px[k] * 0.3 + px[k + 1] * 0.59 + px[k + 2] * 0.11; if (v < lo) lo = v; if (v > hi) hi = v; }
            if (hi - lo < 10) out.push({ page: i, text: l.text, box: l.box });
        }
        canvas.width = 0;
    }
    return out;
}

/** Pages that look different although no words changed: pictures, drawings, signatures. */
async function findLooks(versions) {
    if (versions.length < 2) return [];
    const [a, b] = [versions[0], versions.at(-1)]; const out = [];
    if (a.numPages !== b.numPages) return out;
    for (let i = 0; i < Math.min(b.pages.length, 25); i++) {
        const [p, q] = await Promise.all([a, b].map(async (v) => draw(await v.doc.getPage(i + 1), 0.7)));
        if (p.canvas.width !== q.canvas.width || p.canvas.height !== q.canvas.height) { out.push(i); continue; }
        const x = p.ctx.getImageData(0, 0, p.canvas.width, p.canvas.height).data; const y = q.ctx.getImageData(0, 0, q.canvas.width, q.canvas.height).data; let n = 0;
        for (let k = 0; k < x.length; k += 4) if (Math.abs(x[k] - y[k]) + Math.abs(x[k + 1] - y[k + 1]) + Math.abs(x[k + 2] - y[k + 2]) > 90) n++;
        if (n > 25) out.push(i);
    }
    return out;
}

function report() {
    const { versions, total, steps, looks, broken, skipped } = S; const n = versions.length; const back = steps.flat().length;
    $('name').textContent = S.name; show('result');
    const textual = total.filter((c) => c.kind === 'text' || c.kind === 'field' || c.kind === 'page').length;
    let title; let more;
    if (n === 1) { title = 'Only one version is in this file'; more = 'No earlier text was found inside it. That does not prove the file is original: exporting or printing to a new PDF removes the older versions.'; }
    else if (textual) { title = `${plural(textual, 'change')} since the first version`; more = `The file carries ${n} versions. Move the slider to see the page as it was.`; }
    else if (total.length) { title = 'Notes or signatures were added'; more = `The file carries ${n} versions. The words of the pages are the same in the first and the last one.`; }
    else if (looks.length) { title = `The look of ${plural(looks.length, 'page')} changed, the words did not`; more = `The file carries ${n} versions. A picture, drawing or signature is different on page ${looks.map((p) => p + 1).join(', ')}. Move the slider to see it.`; }
    else if (back) { title = 'Something was changed and changed back'; more = `The file carries ${n} versions. The first and the last one say the same; a version in between does not.`; }
    else { title = `Saved ${n} times, nothing readable changed`; more = 'The versions have the same words, notes and look.'; }
    if (versions.at(-1).numPages > versions.at(-1).pages.length) more += ` Only the first ${versions.at(-1).pages.length} pages are compared.`;
    if (broken.length) more += ` ${plural(broken.length, 'earlier version')} could not be read.`;
    if (skipped) more += ` ${skipped} versions in between are left out.`;
    $('verdict').textContent = title; $('explain').textContent = more;
    $('tape').hidden = n === 1; $('when').max = n - 1;
    S.page = total[0] ? total[0].pageNow ?? total[0].pageBefore : looks[0] ?? S.hidden[0]?.page ?? 0;
    tells(); go(n - 1);
    $('verdict').tabIndex = -1; $('verdict').focus({ preventScroll: true }); scrollTo(0, 0);
}

/** At the last version the list compares it with the first; at an older one it shows what came next. */
const changesAt = (at) => (at === S.versions.length - 1 ? S.total : S.steps[at]);

async function go(at, page = S.page, focus = null) {
    const last = S.versions.length - 1; S.at = at; const v = S.versions[at];
    S.page = Math.max(0, Math.min(page, v.pages.length - 1));
    $('when').value = at; $('when').setAttribute('aria-valuetext', `Version ${at + 1} of ${last + 1}`);
    const date = at === 0 ? v.info.created || v.info.modified : v.info.modified;
    $('stamp').textContent = `Version ${at + 1} of ${last + 1}${date ? `, saved ${date} according to the file` : ''}${v.info.producer ? ` with ${v.info.producer}` : ''}`;
    $('saveOld').textContent = at === last ? 'Go to the first version' : 'Download this version'; $('saveOld').className = 'quiet';
    const list = changesAt(at); const older = at !== last;
    $('listTitle').textContent = last === 0 ? '' : older ? `What changed in version ${at + 2}` : 'First version compared with the file as received';
    $('changes').replaceChildren(...list.slice(0, 400).map((c) => {
        const [a, b] = markWords(c.before || '', c.now || ''); const marks = (parts, cls, full) => parts.map((p) => (p.changed && !full && p.s.trim() ? el('mark', { className: cls }, p.s) : p.s));
        const row = el('span', { className: 'row' }); row.dir = 'ltr';
        if (c.before) row.append(el('b', { className: 'o' }, 'Before'), el('span', { dir: 'auto' }, ...marks(a, 'wm', !c.now)));
        if (c.now) row.append(el('b', { className: 'n' }, 'Now'), el('span', { dir: 'auto' }, ...marks(b, 'nm', !c.before)));
        const p = older ? c.pageBefore ?? c.pageNow : c.pageNow ?? c.pageBefore;
        const btn = el('button', { type: 'button' }, el('span', { className: 'kind' }, `${c.label}, page ${p + 1}`), row); btn.onclick = () => go(S.at, p, c); if (c === focus) btn.className = 'on';
        return el('li', {}, btn);
    }));
    if (last > 0 && !list.length) $('changes').append(el('li', { className: 'kind' }, 'No difference in words, form fields or notes.'));
    await paint(focus);
}

let paintJob = 0;
async function paint(focus) {
    const mine = ++paintJob; const v = S.versions[S.at]; const stage = document.querySelector('.stage'); stage.classList.add('busy');
    const page = await v.doc.getPage(S.page + 1); const wide = page.getViewport({ scale: 1 }).width;
    const { canvas, viewport } = await draw(page, Math.min(3, (Math.max(stage.clientWidth, 300) * Math.min(devicePixelRatio || 1, 2)) / wide));
    if (mine !== paintJob) return;
    const sheet = $('sheet'); sheet.width = canvas.width; sheet.height = canvas.height; sheet.getContext('2d').drawImage(canvas, 0, 0); stage.classList.remove('busy');
    sheet.setAttribute('role', 'img'); sheet.setAttribute('aria-label', `Page ${S.page + 1}, version ${S.at + 1}`);
    $('pageNo').textContent = `Page ${S.page + 1} of ${v.numPages}`; $('prev').disabled = S.page === 0; $('next').disabled = S.page >= v.pages.length - 1;
    const older = S.at !== S.versions.length - 1; const marks = [];
    const add = (box, cls, on) => { const [a, b, c, d] = toView(viewport, box); const m = el('div', { className: `mark ${cls}${on ? ' on' : ''}` }); Object.assign(m.style, { left: `${(Math.min(a, c) / viewport.width) * 100}%`, top: `${(Math.min(b, d) / viewport.height) * 100}%`, width: `${(Math.abs(c - a) / viewport.width) * 100}%`, height: `${(Math.abs(d - b) / viewport.height) * 100}%` }); marks.push(m); return m; };
    for (const c of changesAt(S.at)) { const box = older ? c.rectBefore : c.rectNow; if (box && (older ? c.pageBefore : c.pageNow) === S.page) add(box, older ? 'old' : 'new', c === focus); }
    if (!older) for (const h of S.hidden) if (h.page === S.page && !h.off) add(h.box, 'hiddenText', h === focus);
    $('marks').replaceChildren(...marks);
    if (focus) document.querySelector('.mark.on')?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}

function tells() {
    const { info } = S.versions.at(-1); const dl = el('dl'); const add = (k, v) => { if (v && (!(v instanceof Node) || v.childNodes.length)) dl.append(el('dt', {}, k), el('dd', {}, v)); };
    if (S.versions.length > 1) add('Earlier versions', `${S.versions.length - 1}, readable by anyone who has the file`);
    if (S.hidden.length) add('Text that is not visible', el('ul', {}, ...S.hidden.slice(0, 30).map((h) => { const b = el('button', { type: 'button', className: 'link', dir: 'auto' }, h.text); b.onclick = () => go(S.versions.length - 1, h.page, h); return el('li', {}, b, ` (page ${h.page + 1}, can still be copied)`); }), ...(S.hidden.length > 30 ? [el('li', {}, `and ${S.hidden.length - 30} more lines`)] : [])));
    add('Author', info.author); add('Title', info.title); add('Made with', [info.creator, info.producer].filter((x, i, a) => x && a.indexOf(x) === i).join(', '));
    add('Created', info.created); add('Last saved', info.modified);
    if (!dl.childNodes.length) dl.append(el('dt', {}, 'Nothing found'), el('dd', {}, 'No author, dates, hidden text or earlier versions.'));
    $('tells').replaceChildren(dl);
}

const take = async (file) => { if (file) openFile(new Uint8Array(await file.arrayBuffer()), file.name); };
$('file').onchange = (e) => { take(e.target.files[0]); e.target.value = ''; };
$('sample').onclick = async () => { const r = await fetch('sample-invoice.pdf'); openFile(new Uint8Array(await r.arrayBuffer()), 'sample-invoice.pdf (fictional)'); };
$('again').onclick = () => { job++; show('start'); $('file').focus(); };
$('when').oninput = (e) => go(Number(e.target.value));
$('prev').onclick = () => go(S.at, S.page - 1); $('next').onclick = () => go(S.at, S.page + 1);
$('saveOld').onclick = () => { if (S.at === S.versions.length - 1) { go(0); return; } const url = URL.createObjectURL(new Blob([S.bytes.slice(0, S.versions[S.at].end)], { type: 'application/pdf' })); el('a', { href: url, download: `${S.name.replace(/(\.pdf)?( \(fictional\))?$/i, '')}-version-${S.at + 1}.pdf` }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000); };
for (const t of ['dragover', 'dragleave', 'drop']) addEventListener(t, (e) => { e.preventDefault(); $('drop').classList.toggle('over', t === 'dragover'); if (t === 'drop') take(e.dataTransfer.files[0]); });
let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (S && !$('result').hidden) paint(); }, 250); });
