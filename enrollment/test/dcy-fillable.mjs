// Targeted verification: electronic administrator completion of the official Ohio State forms.
// Local rendering only, synthetic data, no network.   node enrollment/test/dcy-fillable.mjs [output-dir]
//
// What this proves: field inventory, preservation of every existing State-form pixel, parent signature preservation, fields that stay empty and
// fillable, save/reopen/re-save of administrator entries, English and Spanish.
// What it does NOT prove: behavior in Adobe Acrobat Reader itself (not available here). See the compatibility section of the handoff document.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { lib, fonts, schema, en, png } from './pdf-common.mjs';
import { sample } from './sample-data.mjs';
import { ENGLISH_ADMIN_FIELDS, ENGLISH_PARENT_FALLBACK_FIELDS, SPANISH_LIVE_ALWAYS, SPANISH_PARENT_FALLBACK } from '../pdf-dcy-fillable.mjs';
import { ackDictionary } from '../ack-wording.mjs';
import { agreementTexts, documentReceiptEvidence } from '../evidence.mjs';
import { CONTRACT, DOCUMENT_RECEIPT_VERSION, FORM_VERSION, MEDIA_CONSENT_VERSION } from '../agreements.mjs';

const root = new URL('../..', import.meta.url).pathname;
const out = process.argv[2] ?? mkdtempSync('/tmp/dcy-fillable-');
mkdirSync(out, { recursive: true });
let checks = 0;
const ok = (condition, message) => { assert.ok(condition, message); checks++; };
const eq = (a, b, message) => { assert.deepEqual(a, b, message); checks++; };

// Baseline = the accepted R4 commit, to prove nothing printed or drawn changed.
const base = mkdtempSync('/tmp/dcy-baseline-');
execFileSync('sh', ['-c', `git archive e127872 enrollment | tar -x -C ${base}`], { cwd: root });
const baseline = await import(`${base}/enrollment/pdf.mjs`);
const baselineSpa = await import(`${base}/enrollment/pdf-dcy-01234-spa.mjs`);
const current = await import('../pdf.mjs');
const currentSpa = await import('../pdf-dcy-01234-spa.mjs');
const es = (await import('../i18n/es.mjs')).default;
const enDict = (await import('../i18n/en.mjs')).default;

const acksAll = ['accuracy', 'authority', 'esign', 'emtrans', 'media', 'receipts', 'pending'];
const rows = (L, EN, data, wording) => {
  const recs = agreementTexts({ L, EN, data: { ...data, __formVersion: FORM_VERSION }, acks: acksAll, lang: 'en', ackWording: wording, mediaVersion: MEDIA_CONSENT_VERSION, contractVersion: CONTRACT.version });
  const receipts = documentReceiptEvidence({ L, EN, data, acks: acksAll, lang: 'en', acknowledgedAt: '2026-12-06T18:00:00Z', version: DOCUMENT_RECEIPT_VERSION, ackWording: wording });
  return [...recs, receipts].map(r => ({ kind: r.kind, version: r.version, ...(wording === 'R4' && ['acknowledgments', 'document-receipts'].includes(r.kind) ? { ackWording: 'R4' } : {}) }));
};
const data = (first, over = {}) => ({ 'h.chronic': 'no', 'h.allergy': 'no', 'h.meds': 'no', 'h.diet': 'no', 'h.other': 'N/A', 'h.avoid': 'N/A',
  'c.first': first, 'c.last': 'Fixture', 'c.dob': '2022-01-05', 'c.start': '2026-12-15', 'c.addr': '101 Synthetic Avenue', 'c.city': 'Cleveland', 'c.state': 'OH', 'c.zip': '44113',
  'p1.name': 'Test Guardian', 'p1.sameAddr': true, 'p2.has': 'no', ec: [{ name: 'Synthetic Contact', phone: '2165550102', release: 'no' }], 'et.choice': 'give', 'ag.handbook': 'received', ...over });
const sig = { role: 'parent1', name: 'Test Guardian', method: 'drawn', png, signedAt: '2026-12-06T18:00:00Z' };
const meta = (ref, wording, signature = sig, language = 'en') => ({ applicationId: ref, submittedAt: '2026-12-06T18:00:00Z', language, formVersion: FORM_VERSION, dcy01234: true,
  ...(language === 'es' ? { dcy01234Spa: true } : {}), acks: acksAll, ...(wording === 'R4' ? { ackWording: 'R4' } : {}),
  v130: { pickupEvidence: { 'pickup-authorization': { version: 'PICKUP-R1', textEn: 'Synthetic pickup evidence' } }, agreements: rows(ackDictionary(enDict, 'en', wording), ackDictionary(enDict, 'en', wording), data('x'), wording) }, signatures: [signature] });

const buildEn = async (builder, d, m) => (await builder.buildEnrollmentPdfs({ lib, fonts, schema, en: ackDictionary(en, 'en', m.ackWording ?? 'R3'), data: d, meta: m })).ohio;
const buildEs = (builder, d, m) => builder.buildSpanishDcyPdf({ lib, fonts, schema, en: ackDictionary(es, 'es', m.ackWording ?? 'R3'), data: d, meta: m });

// The generated files are plain (qpdf and poppler read them as unencrypted). Only the JS library re-reads a stale encryption pointer left in the
// Ohio template's old cross-reference objects (already present in the accepted R4 output), so files are normalized by qpdf before the library reopens them.
const normalize = bytes => { const dir = mkdtempSync('/tmp/dcy-norm-'); writeFileSync(dir + '/in.pdf', bytes); try { execFileSync('qpdf', ['--object-streams=disable', dir + '/in.pdf', dir + '/out.pdf'], { stdio: 'pipe' }); } catch (error) { if (error.status !== 3) throw error; } return readFileSync(dir + '/out.pdf'); };
const load = bytes => lib.PDFDocument.load(normalize(bytes));
const names = async bytes => (await load(bytes)).getForm().getFields().map(field => field.getName());
const text = (file, page) => execFileSync('pdftotext', ['-f', String(page), '-l', String(page), '-layout', file, '-']).toString();
const render = (file, prefix) => { execFileSync('pdftoppm', ['-r', '72', '-gray', file, prefix]); };
const pgm = file => { const b = readFileSync(file); let i = 0, n = 0; while (n < 3) { if (b[i++] === 10) n++; } return { head: b.subarray(0, i).toString(), px: b.subarray(i) }; };
const diffBox = (a, b) => {
  const A = pgm(a), B = pgm(b); assert.equal(A.head, B.head, 'page size differs');
  const width = Number(A.head.split(/\s+/)[1]);
  let box = null;
  for (let i = 0; i < A.px.length; i++) if (A.px[i] !== B.px[i]) { const x = i % width, y = Math.floor(i / width); box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y]; }
  return box;
};
const write = (name, bytes) => { const file = `${out}/${name}`; writeFileSync(file, bytes); return file; };
const pageFiles = prefix => [1, 2, 3, 4, 5].map(n => [`${prefix}-${n}.pgm`, `${prefix}-0${n}.pgm`]).flat();
const rendered = (prefix, count) => Array.from({ length: count }, (_, i) => `${prefix}-${count > 9 ? String(i + 1).padStart(2, '0') : i + 1}.pgm`);
void pageFiles;

// ---------------------------------------------------------------------------------------------------------------------
// 1. English DCY 01234 (Rev. 7/2026): signed R4 application
const ENG_ADMIN = ENGLISH_ADMIN_FIELDS.map(item => item.name);
const signedMeta = meta('H2H-20261207-FILL0001', 'R4');
const newSigned = await buildEn(current, data('Signed'), signedMeta), oldSigned = await buildEn(baseline, data('Signed'), signedMeta);
const fSigned = write('en-signed.pdf', newSigned.bytes), fOldSigned = write('en-signed-baseline.pdf', oldSigned.bytes);
eq((await names(newSigned.bytes)).sort(), [...ENG_ADMIN].sort(), 'English signed: exactly the administrator signature, its date and the three annual-review rows are fillable');
ok(ENG_ADMIN.length === 14 && !(await names(newSigned.bytes)).some(name => name.startsWith('h2h_parent')), 'English signed: no fillable parent field (the captured signature is fixed content)');
ok(newSigned.signature.status === 'signed' && newSigned.pageCount === 2 && (await load(newSigned.bytes)).getPageCount() === 2, 'English signed: parent signature placed, two pages');
render(fSigned, `${out}/en-signed`); render(fOldSigned, `${out}/en-signed-baseline`);
for (const n of [1, 2]) eq(diffBox(`${out}/en-signed-${n}.pgm`, `${out}/en-signed-baseline-${n}.pgm`), null, `English signed: page ${n} renders pixel-identical to the accepted R4 output (nothing printed, drawn or signed changed)`);
for (const n of [1, 2]) eq(text(fSigned, n), text(fOldSigned, n), `English signed: page ${n} text identical to the accepted R4 output`);

// fields sit in the free band of their cells and never over printed labels (labels are the top 13 pt of each cell)
{
  const cells = { admin: [216.6, 254.9], 1: [178.4, 216.6], 2: [140.1, 178.4], 3: [102.0, 140.1], parent: [293.5, 332.4] };
  const doc = await load(newSigned.bytes), form = doc.getForm();
  for (const item of [...ENGLISH_ADMIN_FIELDS, ...ENGLISH_PARENT_FALLBACK_FIELDS]) {
    const [x1, y1, x2, y2] = item.rect;
    const cell = item.name.includes('review_') ? cells[item.name.match(/review_(\d)/)[1]] : item.name.includes('parent_') || item.name === 'h2h_parent_signature' ? cells.parent : cells.admin;
    ok(y1 >= cell[0] + 1 && y2 <= cell[1] - 13 && x1 >= 22.4 && x2 <= 576.1 && y2 - y1 >= 20, `${item.name}: inside its cell, below the printed label`);
  }
  for (const field of form.getFields()) ok((field.getText() ?? '') === '', `${field.getName()}: delivered empty`);
}

// administrator completes in a reader, saves, reopens, saves again
{
  const doc = await load(newSigned.bytes), form = doc.getForm();
  form.getTextField('h2h_admin_signature').setText('Dana Director');
  form.getTextField('h2h_admin_signature_date').setText('12/07/2026');
  form.getTextField('h2h_review_1_parent_initials').setText('TG');
  form.getTextField('h2h_review_1_parent_date').setText('12/06/2027');
  form.getTextField('h2h_review_1_admin_initials').setText('DD');
  form.getTextField('h2h_review_1_admin_date').setText('12/07/2027');
  form.updateFieldAppearances(await doc.embedFont('Helvetica'));
  const saved1 = await doc.save();
  const second = await load(saved1); const saved2 = await second.save();
  const f2 = write('en-completed-resaved.pdf', saved2);
  const reopened = (await load(saved2)).getForm();
  eq([['h2h_admin_signature', 'Dana Director'], ['h2h_admin_signature_date', '12/07/2026'], ['h2h_review_1_parent_initials', 'TG'], ['h2h_review_1_admin_initials', 'DD'], ['h2h_review_1_admin_date', '12/07/2027']]
    .map(([name]) => reopened.getTextField(name).getText()), ['Dana Director', '12/07/2026', 'TG', 'DD', '12/07/2027'], 'English: administrator entries survive save, reopen and save again');
  const p2 = text(f2, 2);
  ok(p2.includes('Dana Director') && p2.includes('12/07/2026') && p2.includes('12/07/2027'), 'English: completed signature, date and review entries render on page 2 after reopening');
  render(f2, `${out}/en-completed`);
  const box = diffBox(`${out}/en-completed-2.pgm`, `${out}/en-signed-2.pgm`);
  ok(box && box[1] >= 792 - 254.9 - 2 && box[3] <= 792 - 102, 'English: the only pixels that changed are inside the administrator and review areas');
  eq(diffBox(`${out}/en-completed-1.pgm`, `${out}/en-signed-1.pgm`), null, 'English: page 1 unchanged after completion');
  ok((await load(saved2)).getKeywords?.() === (await load(newSigned.bytes)).getKeywords?.(), 'English: parent signature evidence reference (document keywords) survives');
  ok(execFileSync('qpdf', ['--check', f2]).toString().includes('No syntax or stream encoding errors'), 'English: completed PDF passes qpdf structural check');
}

// ---------------------------------------------------------------------------------------------------------------------
// 2. English: historical R3 application (signature NOT populated): parent signature stays obtainable electronically
{
  const m = meta('H2H-20261124-FILL0002', 'R3');
  const old = await buildEn(baseline, data('Historic'), m), now = await buildEn(current, data('Historic'), m);
  const fNow = write('en-historic.pdf', now.bytes), fOld = write('en-historic-baseline.pdf', old.bytes);
  eq((await names(now.bytes)).sort(), [...ENG_ADMIN, ...ENGLISH_PARENT_FALLBACK_FIELDS.map(item => item.name)].sort(), 'English historical: parent signature and date added to the fillable fields; nothing auto-populated');
  ok(now.signature.status === 'withheld', 'English historical: signature withheld (R3 evidence)');
  render(fNow, `${out}/en-historic`); render(fOld, `${out}/en-historic-baseline`);
  for (const n of [1, 2]) eq(diffBox(`${out}/en-historic-${n}.pgm`, `${out}/en-historic-baseline-${n}.pgm`), null, `English historical: page ${n} pixel-identical to the accepted output`);
  const doc = await load(now.bytes), form = doc.getForm();
  form.getTextField('h2h_parent_signature').setText('Test Guardian'); form.getTextField('h2h_parent_signature_date').setText('12/07/2026');
  form.updateFieldAppearances(await doc.embedFont('Helvetica'));
  const reopened = await load(await doc.save());
  ok(text(write('en-historic-parent-signed.pdf', await reopened.save()), 2).includes('Test Guardian'), 'English historical: a parent signature entered electronically renders after save and reopen');
}

// ---------------------------------------------------------------------------------------------------------------------
// 3. Spanish DCY 01234-SPA (Rev. 7/2025)
{
  const m = meta('H2H-20261207-FILL0003', 'R4', sig, 'es'), d = data('Nina', { 'et.choice': 'give' });
  const now = await buildEs(currentSpa, d, m), old = await buildEs(baselineSpa, d, m);
  const fNow = write('es-signed.pdf', now.bytes), fOld = write('es-signed-baseline.pdf', old.bytes);
  eq((await names(now.bytes)).sort(), [...SPANISH_LIVE_ALWAYS].sort(), 'Spanish signed: only administrator, annual-review and emergency-transportation signature fields remain fillable');
  ok(now.signature.status === 'signed' && now.pageCount === 5 && (await load(now.bytes)).getPageCount() === 5, 'Spanish signed: parent signature placed, five pages');
  const form = (await load(now.bytes)).getForm();
  ok(!(await names(now.bytes)).some(name => /Sí_3|Firmas de padremadretutor|Fecha_3|Nombre del|Text7|Reset/.test(name)), 'Spanish signed: no field left for parent information, the Sí box, the parent signature/date or the Reset button');
  for (const field of form.getFields()) ok((field.getText() ?? '') === '', `Spanish: ${field.getName()} delivered empty`);
  render(fNow, `${out}/es-signed`); render(fOld, `${out}/es-signed-baseline`);
  let removedOnly = true;
  for (let n = 1; n <= 5; n++) {
    const box = diffBox(`${out}/es-signed-${n}.pgm`, `${out}/es-signed-baseline-${n}.pgm`);
    if (box) { ok(n === 5 && box[0] >= 275 && box[2] <= 357 && box[1] >= 792 - 427 && box[3] <= 792 - 403, `Spanish signed: page ${n} differs from the accepted output only where the removed Reset button was`); removedOnly = false; }
    else eq(box, null, `Spanish signed: page ${n} pixel-identical to the accepted output`);
    const plain = file => text(file, n).split('\n').filter(line => line.trim() && !/Reset Form/.test(line)).join('\n');
    eq(plain(fNow), plain(fOld), `Spanish signed: page ${n} text identical to the accepted output (apart from the removed Reset Form button)`);
  }
  void removedOnly;
  // administrator completes; save; reopen; save
  const doc = await load(now.bytes), f = doc.getForm();
  f.getTextField('Firma de administradordesignadoa').setText('Dana Director'); f.getTextField('Fecha_4').setText('12/07/2026');
  f.getTextField('Iniciales padremadretutor').setText('TG'); f.getTextField('Fecha de revisión_2').setText('12/07/2027');
  f.updateFieldAppearances(await doc.embedFont('Helvetica'));
  const saved2 = await (await load(await doc.save())).save();
  const f2 = write('es-completed-resaved.pdf', saved2);
  const reopened = (await load(saved2)).getForm();
  eq(['Firma de administradordesignadoa', 'Fecha_4', 'Iniciales padremadretutor', 'Fecha de revisión_2'].map(name => reopened.getTextField(name).getText()), ['Dana Director', '12/07/2026', 'TG', '12/07/2027'], 'Spanish: administrator entries survive save, reopen and save again');
  ok(text(f2, 5).includes('Dana Director') && text(f2, 5).includes('12/07/2026'), 'Spanish: completed administrator signature and date render on page 5 after reopening');
  render(f2, `${out}/es-completed`);
  for (let n = 1; n <= 4; n++) eq(diffBox(`${out}/es-completed-${n}.pgm`, `${out}/es-signed-${n}.pgm`), null, `Spanish: page ${n} unchanged by administrator completion`);
  const box = diffBox(`${out}/es-completed-5.pgm`, `${out}/es-signed-5.pgm`);
  ok(box && box[1] >= 792 - 640 && box[3] <= 792 - 490, 'Spanish: the only pixels that changed are in the administrator signature and annual-review areas');
  ok(execFileSync('qpdf', ['--check', f2]).toString().includes('No syntax or stream encoding errors'), 'Spanish: completed PDF passes qpdf structural check');
  const encryption = execFileSync('qpdf', ['--show-encryption', fNow]).toString();
  const acro = JSON.parse(execFileSync('qpdf', ['--json', '--json-key=acroform', fNow]).toString()).acroform;
  ok(encryption.includes('not encrypted') && !/\/XFA/.test(readFileSync(fNow, 'latin1')) && acro.fields.every(item => item.fieldtype === '/Tx') && acro.fields.length === 18, 'Spanish: reads as unencrypted, no XFA, 18 plain text fields, no signature field (plain fillable form)');
}

// Spanish: signature withheld (historical): parent Sí box, signature and date stay fillable
{
  const m = meta('H2H-20261124-FILL0004', 'R3', sig, 'es'), d = data('Historica', { 'et.choice': 'give' });
  const now = await buildEs(currentSpa, d, m), old = await buildEs(baselineSpa, d, m);
  eq((await names(now.bytes)).sort(), [...SPANISH_LIVE_ALWAYS, ...SPANISH_PARENT_FALLBACK].sort(), 'Spanish historical: Sí/No, parent signature and date stay fillable; nothing auto-populated');
  const f = write('es-historic.pdf', now.bytes), g = write('es-historic-baseline.pdf', old.bytes);
  render(f, `${out}/es-historic`); render(g, `${out}/es-historic-baseline`);
  for (let n = 1; n <= 4; n++) eq(diffBox(`${out}/es-historic-${n}.pgm`, `${out}/es-historic-baseline-${n}.pgm`), null, `Spanish historical: page ${n} pixel-identical`);
  const doc = await load(now.bytes), form = doc.getForm();
  form.getCheckBox('Sí_3').check(); form.getTextField('Firmas de padremadretutor').setText('Test Guardian'); form.getTextField('Fecha_3').setText('12/07/2026');
  form.updateFieldAppearances(await doc.embedFont('Helvetica'));
  const saved = await (await load(await doc.save())).save();
  const reopened = (await load(saved)).getForm();
  ok(reopened.getCheckBox('Sí_3').isChecked() && reopened.getTextField('Firmas de padremadretutor').getText() === 'Test Guardian', 'Spanish historical: parent entries survive save and reopen');
}

// ---------------------------------------------------------------------------------------------------------------------
// 4. Independent siblings; every output form is a plain AcroForm without scripts
{
  const a = await buildEn(current, data('Ana'), meta('H2H-20261207-SIB00001', 'R4')), b = await buildEn(current, data('Bea'), meta('H2H-20261207-SIB00002', 'R3'));
  ok(a.signature.status === 'signed' && b.signature.status === 'withheld' && (await names(a.bytes)).length === 14 && (await names(b.bytes)).length === 16, 'siblings: signed and unsigned applications get their own field sets');
  for (const bytes of [a.bytes, b.bytes]) { const raw = Buffer.from(bytes).toString('latin1'); ok(!/\/JavaScript|\/JS\b/.test(raw) && !/\/Encrypt/.test(raw) && !/\/XFA/.test(raw), 'English output: no scripts, encryption or XFA'); }
}
console.log(`dcy-fillable: ${checks} checks passed (outputs in ${out})`);
void rendered;
