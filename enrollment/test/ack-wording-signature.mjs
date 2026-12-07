// Targeted verification for management decision 2026-12-06 (ack wording R4 + DCY 01234 / DCY 01234-SPA signature mapping).
// Rendering and wording only: synthetic data, no network, no production access.   node enrollment/test/ack-wording-signature.mjs [output-dir]
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { lib, fonts, schema, en, png } from './pdf-common.mjs';
import { sample } from './sample-data.mjs';
import { buildEnrollmentPdfs } from '../pdf.mjs';
import { buildSpanishDcyPdf } from '../pdf-dcy-01234-spa.mjs';
import { dcySignatureCoverage, signatureDate, SIGNATURE_STATEMENT } from '../pdf-dcy-01234.mjs';
import { ACK_WORDING_R3, ACK_WORDING_R4, ACK_WORDINGS, R3_ESIGN, ackDictionary, wordingOf } from '../ack-wording.mjs';
import { agreementTexts, documentReceiptEvidence } from '../evidence.mjs';
import { CONTRACT, DOCUMENT_RECEIPT_VERSION, FORM_VERSION, MEDIA_CONSENT_VERSION } from '../agreements.mjs';
import { validate, visibleAcks } from '../core.mjs';

const { getDocument } = await import(pathToFileURL('/home/claude/h2h-tools/node_modules/pdfjs-dist/legacy/build/pdf.mjs').href);
const out = process.argv[2];
if (out) await mkdir(out, { recursive: true });
const LANGS = ['en', 'es', 'fr', 'ar', 'sw'];
const R3_UI = {};
const dict = Object.fromEntries(await Promise.all(LANGS.map(async l => [l, (await import(`../i18n/${l}.mjs`)).default])));
let checks = 0;
const ok = (condition, message) => { assert.ok(condition, message); checks++; };
const eq = (a, b, message) => { assert.deepEqual(a, b, message); checks++; };

// ---------------------------------------------------------------------------------------------------------------------
// 1. Revised acknowledgment language and version
const HANDBOOK_EN = "I acknowledge that I have received and reviewed the Heart to Heart Enrichment Center Parent Handbook, including the center's policies and procedures.";
const ESIGN_ADD_EN = ' By signing electronically, I certify that the information provided in this enrollment application is accurate and authorize the use of my electronic signature on this application and the corresponding Ohio DCY 01234 Child Enrollment Form, including the acknowledgments I have made during this enrollment process.';
eq(dict.en.o['ag.handbook'].received, HANDBOOK_EN, 'approved English handbook acknowledgment is the translation master, verbatim');
eq(dict.en.o['ag.handbook'].pending, 'I have not yet received or reviewed the Parent Handbook. Please follow up with me.', 'approved English "not yet" option, verbatim');
eq(dict.en.ui.handbookHelp, 'Please indicate whether you have received and reviewed the Parent Handbook. If you have not yet received or reviewed it, select the second option so our staff can follow up with you.', 'approved English helper text, verbatim');
eq(dict.en.acks.esign, R3_ESIGN.en + ESIGN_ADD_EN, 'approved English e-signature language is incorporated into the existing acknowledgment, verbatim');
ok(ACK_WORDINGS.join() === 'R3,R4' && wordingOf(undefined) === 'R3' && wordingOf('R3') === 'R3' && wordingOf('R4') === 'R4' && wordingOf('R5') === null && wordingOf('') === null, 'wording versions: absent = R3, R4 known, anything else refused');
for (const lang of LANGS) {
  const L = dict[lang], legacy = ackDictionary(L, lang, ACK_WORDING_R3), current = ackDictionary(L, lang, ACK_WORDING_R4);
  ok(L.acks.esign.startsWith(R3_ESIGN[lang]) && L.acks.esign.length > R3_ESIGN[lang].length + 100 && /DCY 01234/.test(L.acks.esign), `${lang}: R4 e-signature acknowledgment extends the R3 text and names DCY 01234`);
  ok(L.o['ag.handbook'].received.length > 60 && L.o['ag.handbook'].received !== L.o._.received && /Heart to Heart Enrichment Center/.test(L.o['ag.handbook'].received), `${lang}: handbook acknowledgment is its own sentence`);
  ok(L.o['ag.handbook'].pending && L.o['ag.handbook'].pending !== L.o._.pending && L.o['ag.handbook'].pending !== L.o['ag.handbook'].received, `${lang}: parent can still disclose not received / not reviewed`);
  ok(legacy.acks.esign === R3_ESIGN[lang] && legacy.o['ag.handbook'] === undefined && legacy.o._.received === L.o._.received, `${lang}: R3 dictionary reproduces the published wording (handbook falls back to the shared option)`);
  ok(current === L, `${lang}: R4 dictionary is the shipped dictionary`);
  ok(typeof L.ui.handbookHelp === 'string' && L.ui.handbookHelp.length > 80 && legacy.ui.handbookHelp === undefined, `${lang}: handbook helper text exists in R4 and is absent from the R3 view`);
  ok(L.ui.receiptEdition === legacy.ui.receiptEdition, `${lang}: edition note for the other documents unchanged`);
  for (const other of ['received', 'pending', 'available']) ok(L.o._[other], `${lang}: shared option ${other} untouched for the other documents`);
}

// Published-site compatibility: the R3 view of today's dictionaries must equal, key for key, the dictionaries the published site was built from.
{
  const { execFileSync } = await import('node:child_process');
  const LIVE_001_KEYS = [['ui', 'pickupFromContact'], ['ui', 'pickupContactChanged'], ['ui', 'pickupNameReview'], ['ui', 'pickupNameConfirm'], ['ui', 'pickupNoLongerReleased'],
    ['ui', 'pickupContactRef'], ['err', 'pickupEmergencyMatchNamed'], ['err', 'pickupNoneReleased'], ['err', 'pickupNameReview']];
  const { mkdtempSync } = await import('node:fs');
  const tmp = mkdtempSync('/tmp/baseline-i18n-');
  const root = new URL('../..', import.meta.url).pathname;
  execFileSync('sh', ['-c', `git archive a56041a enrollment/i18n | tar -x -C ${tmp}`], { cwd: root });
  for (const lang of LANGS) {
    const published = (await import(`${tmp}/enrollment/i18n/${lang}.mjs`)).default;
    // LIVE-001 (2026-12-06) added interface strings only (pickup prefill notices and named pickup errors). They are listed
    // explicitly; every key of the published dictionary must still be byte-identical, so no existing wording can change.
    const view = structuredClone(ackDictionary(dict[lang], lang, ACK_WORDING_R3));
    for (const [section, key] of LIVE_001_KEYS) {
      assert.ok(typeof view[section][key] === 'string' && view[section][key].length > 0 && !(key in published[section]), `${lang}: LIVE-001 ${section}.${key} is a new string`);
      delete view[section][key];
    }
    eq(view, published, `${lang}: R3 view is identical to the dictionary the published website was built from (a56041a), apart from the listed LIVE-001 additions`);
    R3_UI[lang] = published.ui;
  }
  eq(JSON.parse(readFileSync(new URL('../schema.json', import.meta.url))), JSON.parse(execFileSync('git', ['show', 'a56041a:enrollment/schema.json'], { cwd: new URL('../..', import.meta.url).pathname, maxBuffer: 1 << 26 })), 'schema unchanged: the published site and the updated server validate the same fields');
}

// Evidence: what the server stores for each declared wording.
const answers = { ...sample, 'ag.handbook': 'received', 'ag.appendixC': 'pending' };
const acksAll = ['accuracy', 'authority', 'esign', 'emtrans', 'media', 'receipts', 'pending'];
function evidenceRows(lang, wording, over = {}) {
  const L = ackDictionary(dict[lang], lang, wording), EN = ackDictionary(dict.en, 'en', wording);
  const data = { ...answers, ...over };
  const recs = agreementTexts({ L, EN, data: { ...data, __formVersion: FORM_VERSION }, acks: acksAll, lang, ackWording: wording, mediaVersion: MEDIA_CONSENT_VERSION, contractVersion: CONTRACT.version });
  const receipts = documentReceiptEvidence({ L, EN, data, acks: acksAll, lang, acknowledgedAt: '2026-12-06T18:00:00Z', version: DOCUMENT_RECEIPT_VERSION, ackWording: wording });
  return { recs, receipts, rows: [...recs, receipts].map(r => ({ kind: r.kind, version: r.version, ...(wording === ACK_WORDING_R4 && ['acknowledgments', 'document-receipts'].includes(r.kind) ? { ackWording: wording } : {}) })), L, EN };
}
for (const lang of LANGS) {
  const r4 = evidenceRows(lang, 'R4'), r3 = evidenceRows(lang, 'R3');
  const ack4 = r4.recs.find(r => r.kind === 'acknowledgments'), ack3 = r3.recs.find(r => r.kind === 'acknowledgments');
  ok(/\(wording R4\)$/.test(ack4.version) && /\(wording R3\)$/.test(ack3.version), `${lang}: acknowledgments evidence version records R4 / R3`);
  ok(ack4.text.includes('[x] ' + dict[lang].acks.esign) && ack4.textEn.includes('[x] ' + dict.en.acks.esign), `${lang}: R4 evidence stores the exact text shown, in the family language and in English`);
  ok(ack3.text.includes('[x] ' + R3_ESIGN[lang]) && !ack3.textEn.includes('By signing electronically'), `${lang}: R3 submissions keep recording the old text`);
  ok(r4.receipts.text.includes(dict[lang].o['ag.handbook'].received) && r4.receipts.textEn.includes(HANDBOOK_EN) && r4.receipts.ackWording === 'R4', `${lang}: R4 document-receipts evidence records the received-and-reviewed acknowledgment`);
  ok(!r3.receipts.textEn.includes('reviewed the Heart to Heart') && r3.receipts.textEn.includes('I received it') && r3.receipts.ackWording === undefined, `${lang}: R3 document-receipts evidence still reads "I received it"`);
  const appendix = r4.receipts.textEn.split('\n').find(line => line.includes('Appendix C')) ?? '';
  ok(!appendix.includes('reviewed'), `${lang}: other documents are not turned into review statements`);
  ok(r4.receipts.text.split('\n')[0] === dict[lang].ui.handbookHelp && r4.receipts.textEn.split('\n')[0] === dict.en.ui.handbookHelp, `${lang}: R4 receipts evidence records the helper text the parent saw above the handbook answer`);
  ok(r3.receipts.text.split('\n')[0] === R3_UI[lang].receiptEdition && !r3.receipts.text.includes(dict[lang].ui.handbookHelp), `${lang}: R3 receipts evidence unchanged (edition note first, no helper)`);
  const pending = evidenceRows(lang, 'R4', { 'ag.handbook': 'pending' }).receipts;
  ok(pending.textEn.includes(dict.en.o['ag.handbook'].pending) && !pending.textEn.includes(HANDBOOK_EN) && pending.status === 'follow_up_required', `${lang}: declining/pending is recorded as the parent's own disclosure`);
}

// ---------------------------------------------------------------------------------------------------------------------
// 2. Signature coverage gate: R4 evidence required; everything else fails closed
const drawn = { role: 'parent1', name: 'Test Guardian', method: 'drawn', png, signedAt: '2026-12-06T18:00:00Z' };
const typed = { role: 'parent1', name: 'Jordan Example-Test', method: 'typed', typedAck: true, signedAt: '2026-12-06T18:00:00Z' };
const pickup = { 'pickup-authorization': { version: 'PICKUP-R1', textEn: 'Synthetic pickup evidence' } };
const metaFor = (ref, lang, wording, signature, over = {}) => ({ applicationId: ref, submittedAt: '2026-12-06T18:00:00Z', language: lang, formVersion: FORM_VERSION,
  dcy01234: true, ...(lang === 'es' ? { dcy01234Spa: true } : {}), acks: acksAll, ...(wording === 'R4' ? { ackWording: 'R4' } : {}),
  v130: { pickupEvidence: pickup, agreements: evidenceRows(lang, wording).rows }, signatures: [signature],
  ...(lang === 'en' ? {} : { rendering: { classification: 'translation', language: 'en', translatedFields: new Map(), fieldWarnings: new Map(), signedAcks: new Map() } }), ...over });
const noHealth = { 'h.chronic': 'no', 'h.allergy': 'no', 'h.meds': 'no', 'h.diet': 'no', 'h.other': 'N/A', 'h.avoid': 'N/A' };
const dataFor = (first, last, over = {}) => ({ ...noHealth, 'c.first': first, 'c.last': last, 'c.dob': '2022-01-05', 'c.start': '2026-12-15', 'c.addr': '101 Synthetic Avenue', 'c.city': 'Cleveland',
  'c.state': 'OH', 'c.zip': '44113', 'p1.name': 'Test Guardian', 'p1.sameAddr': true, 'p2.has': 'no', ec: [{ name: 'Synthetic Contact', phone: '2165550102', release: 'no' }], 'et.choice': 'give', 'ag.handbook': 'received', ...over });
const gate = (meta, data = dataFor('A', 'B')) => dcySignatureCoverage(meta, data);
const base = metaFor('H2H-20261206-00000001', 'en', 'R4', drawn);
ok(gate(base).covered, 'R4 evidence + received-and-reviewed answer + accepted acknowledgments: covered');
ok(gate(metaFor('x', 'en', 'R3', drawn)).missing.join() === 'handbook-reviewed', 'historical R3 receipt-only record: never review evidence');
ok(gate({ ...base, ackWording: undefined }).missing.join() === 'handbook-reviewed', 'application not marked R4: withheld even if its evidence rows say R4');
ok(gate({ ...base, v130: { ...base.v130, agreements: base.v130.agreements.map(row => ({ ...row, ackWording: undefined })) } }).missing.join() === 'handbook-reviewed', 'no R4 evidence rows: withheld');
ok(gate({ ...base, v130: { ...base.v130, agreements: base.v130.agreements.map(row => row.kind === 'acknowledgments' ? { ...row, version: row.version.replace('R4', 'R3') } : row) } }).missing.join() === 'handbook-reviewed', 'acknowledgments evidence version is R3: withheld');
ok(gate({ ...base, v130: { ...base.v130, agreements: base.v130.agreements.filter(row => row.kind !== 'document-receipts') } }).missing.join() === 'handbook-reviewed', 'document-receipts evidence missing: withheld');
ok(gate(base, dataFor('A', 'B', { 'ag.handbook': 'pending' })).missing.join() === 'handbook-received', 'declined / not yet received or reviewed: withheld');
ok(gate({ ...base, acks: acksAll.filter(id => id !== 'esign') }).missing.join() === 'handbook-reviewed', 'e-signature acknowledgment not accepted: withheld');
ok(gate({ ...base, acks: acksAll.filter(id => id !== 'receipts') }).missing.join() === 'handbook-received', 'receipt acknowledgment not accepted: withheld');
ok(gate({ ...base, acks: acksAll.filter(id => id !== 'accuracy') }).missing.join() === 'accuracy', 'accuracy acknowledgment not accepted: withheld');

// ---------------------------------------------------------------------------------------------------------------------
// 3. English State form (DCY 01234 Rev. 7/2026) and the four counterpart languages: drawn and typed, R4 vs historical R3
async function readPage(bytes, pageNumber) {
  const task = getDocument({ data: new Uint8Array(bytes) });
  const doc = await task.promise;
  try {
    const page = await doc.getPage(pageNumber);
    const items = (await page.getTextContent()).items.filter(item => item.str.trim()).map(item => ({ s: item.str, x: item.transform[4], y: item.transform[5] }));
    const ops = await page.getOperatorList();
    const info = await doc.getMetadata();
    return { items, images: ops.fnArray.filter(fn => fn === 85 || fn === 83 || fn === 86).length, keywords: info.info.Keywords ?? '', pages: doc.numPages };
  } finally { await task.destroy(); }
}
const build = async (data, meta) => (await buildEnrollmentPdfs({ lib, fonts, schema, en, data, meta })).ohio;
const blankEnglish = await readPage((await build(dataFor('Base', 'Line'), metaFor('H2H-20261206-00000002', 'en', 'R3', drawn))).bytes, 2);
const inBand = item => item.y >= 294 && item.y <= 320 && item.x >= 22 && item.x <= 576;
const newItems = (page, baseline) => page.items.filter(item => !baseline.items.some(known => known.s === item.s && Math.abs(known.x - item.x) < 1 && Math.abs(known.y - item.y) < 1)).filter(item => !/Child|Signed|01\/05|2022/.test(item.s));
for (const [index, [lang, signature]] of [['en', drawn], ['es', { ...typed, name: 'Lucía Núñez' }], ['fr', drawn], ['ar', { ...typed, name: 'فاطمة الأحمد' }], ['sw', typed], ['en', { ...typed, signedAt: '2026-12-01T03:22:35Z' }]].entries()) {
  const ref = 'H2H-20261206-1000000' + index;
  const result = await build(dataFor('Child' + index, 'Signed'), metaFor(ref, lang, 'R4', signature));
  const page = await readPage(result.bytes, 2);
  const added = newItems(page, blankEnglish);
  ok(result.signature.status === 'signed' && page.pages === 2, `${lang}/${signature.method}: signed through the production gate (no test override), two pages`);
  ok(added.some(item => item.s === signatureDate(signature.signedAt)) && added.some(item => item.s === SIGNATURE_STATEMENT) && added.every(inBand), `${lang}/${signature.method}: original date + statement, ink only in the signature/date cells`);
  ok(signature.method === 'drawn' ? page.images >= 1 : (page.images === 0 && added.some(item => item.s.includes('/s/'))), `${lang}/${signature.method}: image or /s/ marker`);
  ok(page.keywords.includes(ref) && page.keywords.includes(result.signature.evidenceSha256), `${lang}/${signature.method}: evidence reference tied to ${ref}`);
  const historical = await build(dataFor('Child' + index, 'Signed'), metaFor(ref, lang, 'R3', signature));
  const hp = await readPage(historical.bytes, 2);
  ok(historical.signature.status === 'withheld' && hp.items.length === blankEnglish.items.length + 0 && hp.images === 0, `${lang}: the same application under R3 wording keeps blank signature cells`);
  if (out) await writeFile(`${out}/en-${lang}-${index}-${signature.method}.pdf`, result.bytes);
}

// ---------------------------------------------------------------------------------------------------------------------
// 4. Spanish State form (DCY 01234-SPA Rev. 7/2025): page 5 acknowledgment, signature and date
const spa = (data, meta) => buildSpanishDcyPdf({ lib, fonts, schema, en: dict.es, data, meta });
const spaData = (first, over = {}) => dataFor(first, 'Prueba', { 'et.choice': 'give', ...over });
const blankSpa = await spa(spaData('Base'), metaFor('H2H-20261206-50000000', 'es', 'R3', drawn));
const blankSpa5 = await readPage(blankSpa.bytes, 5);
// qpdf-normalized reload (the Ohio template's stale encryption pointer confuses only the JS library; see dcy-fillable.mjs).
const normalizePdf = bytes => { const dir = mkdtempSync('/tmp/ack-norm-'); writeFileSync(dir + '/in.pdf', bytes); try { execFileSync('qpdf', ['--object-streams=disable', dir + '/in.pdf', dir + '/out.pdf'], { stdio: 'pipe' }); } catch (error) { if (error.status !== 3) throw error; } return readFileSync(dir + '/out.pdf'); };
// Dark pixels inside the page 5 Sí box (the tick is fixed page content now, no longer a field).
const siInk = bytes => { const dir = mkdtempSync('/tmp/ack-si-'); writeFileSync(dir + '/f.pdf', bytes); execFileSync('pdftoppm', ['-r', '288', '-f', '5', '-l', '5', '-gray', dir + '/f.pdf', dir + '/p']);
  const b = readFileSync(dir + '/p-5.pgm'); let i = 0, n = 0; while (n < 3) { if (b[i++] === 10) n++; } const width = 612 * 4; let dark = 0;
  for (let y = Math.round((792 - 744.1) * 4); y < Math.round((792 - 735.8) * 4); y++) for (let x = Math.round(451 * 4); x < Math.round(458.8 * 4); x++) if (b[i + y * width + x] < 100) dark++; return dark; };
const fieldsOf = async bytes => {
  const form = (await lib.PDFDocument.load(normalizePdf(bytes))).getForm();
  // Fields the family's answers filled are flattened into fixed content (administrator-completion release); a missing field reads as empty.
  const text = name => { try { return form.getTextField(name).getText() ?? ''; } catch { return ''; } };
  const box = name => { try { return form.getCheckBox(name).isChecked(); } catch { return false; } };
  return { signature: text('Firmas de padremadretutor'), date: text('Fecha_3'), yes: box('Sí_3'), no: box('No  marque uno'),
    admin: text('Firma de administradordesignadoa'), adminDate: text('Fecha_4'), transportL: text('Firma de padremadre') + text('Fecha'), transportR: text('Firma de padremadre_2') + text('Fecha_2'),
    review: ['Iniciales padremadretutor', 'Fecha de revisión', 'Iniciales de administradordesignadoa', 'Fecha de revisión_2', 'Iniciales padremadretutor_3', 'Fecha de revisión_6'].map(text).join('') };
};
ok(blankSpa.signature.status === 'withheld' && JSON.stringify(await fieldsOf(blankSpa.bytes)).includes('"yes":false'), 'Spanish form under R3: Sí box and signature cells stay blank');
for (const [index, signature] of [drawn, { ...typed, name: 'Lucía Núñez-Prueba' }, { ...typed, name: 'فاطمة الأحمد', signedAt: '2026-12-01T03:22:35Z' }].entries()) {
  const ref = 'H2H-20261206-5000000' + (index + 1);
  const result = await spa(spaData('Nina' + index), metaFor(ref, 'es', 'R4', signature));
  const page = await readPage(result.bytes, 5), added = newItems(page, blankSpa5), fields = await fieldsOf(result.bytes);
  ok(result.signature.status === 'signed' && result.pageCount === 5 && page.pages === 5, `es/${signature.method}#${index}: signed through the production gate, five pages`);
  ok(siInk(result.bytes) > siInk(blankSpa.bytes) + 8, `es/${signature.method}#${index}: Sí box ticked (fixed content), No box untouched`);
  ok(added.some(item => item.s === signatureDate(signature.signedAt)) && added.some(item => item.s === SIGNATURE_STATEMENT), `es/${signature.method}#${index}: original date and statement`);
  ok(added.every(item => item.y >= 640 && item.y <= 672 && item.x >= 36 && item.x <= 576), `es/${signature.method}#${index}: ink only inside the parent signature / date cells`);
  ok(signature.method === 'drawn' ? page.images >= 1 : (page.images === 0 && added.some(item => item.s.includes('/s/'))), `es/${signature.method}#${index}: image or /s/ marker`);
  ok(fields.admin === '' && fields.adminDate === '' && fields.review === '' && fields.transportL === '' && fields.transportR === '', `es/${signature.method}#${index}: administrator, annual-review and emergency-transport signature blocks stay blank`);
  ok(page.keywords.includes(ref) && page.keywords.includes(result.signature.evidenceSha256), `es/${signature.method}#${index}: evidence reference tied to ${ref}`);
  for (const pageNumber of [1, 2, 3, 4]) {
    const a = await readPage(blankSpa.bytes, pageNumber), b = await readPage(result.bytes, pageNumber);
    ok(b.items.filter(item => !/Nina|Base/.test(item.s)).length === a.items.filter(item => !/Nina|Base/.test(item.s)).length, `es/${signature.method}#${index}: page ${pageNumber} printed content unchanged`);
  }
  if (out) await writeFile(`${out}/es-spa-${index}-${signature.method}.pdf`, result.bytes);
}
const spaWithheld = [['declined (pending)', 'R4', { 'ag.handbook': 'pending' }, drawn], ['historical R3 received', 'R3', {}, drawn], ['R4 invalid image', 'R4', {}, { ...drawn, png: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) }], ['R4 no signature date', 'R4', {}, { ...drawn, signedAt: undefined }]];
for (const [label, wording, over, signature] of spaWithheld) {
  const result = await spa(spaData('Closed', over), metaFor('H2H-20261206-50000009', 'es', wording, signature));
  const fields = await fieldsOf(result.bytes);
  ok(result.signature.status === 'withheld' && fields.yes === false && fields.signature === '' && (await readPage(result.bytes, 5)).images === 0, `es: ${label}: Sí box, signature and date stay blank (${result.signature.reasons.join()})`);
}

// ---------------------------------------------------------------------------------------------------------------------
// 5. Independent sibling signatures (English and Spanish forms)
{
  const a = await build(dataFor('Elle', 'Love'), metaFor('H2H-20261204-A0000001', 'en', 'R4', { ...typed, name: 'Parent One' }));
  const b = await build(dataFor('Mason', 'Love'), metaFor('H2H-20261206-A0000002', 'en', 'R4', { ...typed, name: 'Parent One', signedAt: '2026-12-06T20:55:00Z' }));
  const c = await build(dataFor('Nora', 'Love'), metaFor('H2H-20261206-A0000003', 'en', 'R4', drawn));
  const d = await build(dataFor('Ivy', 'Love'), metaFor('H2H-20261206-A0000004', 'en', 'R3', typed));
  ok(a.signature.evidenceSha256 === b.signature.evidenceSha256 && a.signature.evidenceSha256 !== c.signature.evidenceSha256, 'English siblings: each PDF carries its own signature evidence');
  ok((await readPage(a.bytes, 2)).keywords.includes('A0000001') && !(await readPage(a.bytes, 2)).keywords.includes('A0000002'), 'English siblings: references stay separate');
  ok(d.signature.status === 'withheld' && a.signature.status === 'signed', 'siblings under different wording versions are decided independently');
  const s1 = await spa(spaData('Uno'), metaFor('H2H-20261206-B0000001', 'es', 'R4', drawn)), s2 = await spa(spaData('Dos'), metaFor('H2H-20261206-B0000002', 'es', 'R4', { ...drawn, name: 'Other Parent', signedAt: '2026-12-06T21:00:00Z' }));
  const s3 = await spa(spaData('Tres'), metaFor('H2H-20261206-B0000003', 'es', 'R3', drawn));
  ok(s1.signature.evidenceSha256 === s2.signature.evidenceSha256 && (await readPage(s1.bytes, 5)).keywords.includes('B0000001') && !(await readPage(s1.bytes, 5)).keywords.includes('B0000002'), 'Spanish siblings: references stay separate');
  ok(s3.signature.status === 'withheld', 'Spanish siblings: an R3 sibling stays unsigned beside an R4 sibling');
}

// ---------------------------------------------------------------------------------------------------------------------
// 6. Historical application compatibility: a stored R3 application re-rendered today prints the wording its family saw
{
  const stored = pairs => Object.fromEntries(pairs);
  const text = async (bytes, last) => { const parts = []; for (let n = 1; n <= last; n++) parts.push((await readPage(bytes, n)).items.map(item => item.s).join(' ')); return parts.join(' '); };
  const legacyEn = ackDictionary(dict.en, 'en', wordingOf(undefined)), currentEn = ackDictionary(dict.en, 'en', wordingOf('R4'));
  const fullMeta = wording => ({ ...metaFor('H2H-20261124-SAMPLE01', 'en', wording, drawn), dcy01234: undefined, formVersion: '1.3.0-E2', v130: { documents: [], contractVersion: 'PPC-2026.11-R1', agreements: [] } });
  const h2hLegacy = await buildEnrollmentPdfs({ lib, fonts, schema, en: legacyEn, data: answers, meta: fullMeta('R3') });
  const h2hCurrent = await buildEnrollmentPdfs({ lib, fonts, schema, en: currentEn, data: answers, meta: fullMeta('R4') });
  const legacyText = await text(h2hLegacy.h2h.bytes, h2hLegacy.h2h.pageCount) + await text(h2hLegacy.ohio.bytes, h2hLegacy.ohio.pageCount);
  const currentText = await text(h2hCurrent.h2h.bytes, h2hCurrent.h2h.pageCount) + await text(h2hCurrent.ohio.bytes, h2hCurrent.ohio.pageCount);
  ok(!legacyText.includes('received and reviewed the Heart to Heart') && /I received it/.test(legacyText), 'R3 application re-rendered: printed handbook answer is still "I received it"');
  ok(currentText.includes('received and reviewed the Heart to Heart'), 'R4 application: printed handbook answer is the received-and-reviewed acknowledgment');
  ok(h2hLegacy.ohio.bytes.length > 0 && h2hCurrent.ohio.bytes.length > 0, 'pre-R4 and R4 non-State renderings both build');
  void stored;
}

// ---------------------------------------------------------------------------------------------------------------------
// 7. Frontend / backend consistency
{
  const modernSchema = schema;
  for (const answersCase of [{ ...sample, 'ag.handbook': 'received' }, { ...sample, 'ag.handbook': 'pending', 'ag.appendixC': 'pending', 'ag.resCommunity': 'pending', 'ag.transIn': 'pending', 'ag.transWithin': 'pending', 'ag.transOut': 'pending' }]) {
    const required = visibleAcks(answersCase, modernSchema).map(item => item.id);
    ok(required.includes('esign') && required.includes('accuracy') && required.includes('pending'), 'e-signature, accuracy and pending acknowledgments required for every application (browser and server share visibleAcks)');
    ok(required.includes('receipts') === (answersCase['ag.handbook'] === 'received'), 'receipts acknowledgment is required exactly when a document is answered "received"');
  }
  const base = validate({ ...sample, 'ag.handbook': 'received' }, schema, { today: '2026-12-06' }).errors;
  ok(!('ag.handbook' in base), 'both answers are accepted by the shared validator: required choice only');
  ok('ag.handbook' in validate({ ...sample, 'ag.handbook': undefined }, schema, { today: '2026-12-06' }).errors && 'ag.handbook' in validate({ ...sample, 'ag.handbook': 'maybe' }, schema, { today: '2026-12-06' }).errors, 'missing or invalid handbook answer is rejected');
  eq(schema.acks.map(item => item.id), JSON.parse(readFileSync(new URL('../schema.json', import.meta.url))).acks.map(item => item.id), 'acknowledgment ids unchanged: the published site and the new server agree on what must be ticked');
  const app = readFileSync(new URL('../../public/assets/enrollment/app.js', import.meta.url), 'utf8');
  const index = readFileSync(new URL('../../supabase/functions/submit-enrollment/index.ts', import.meta.url), 'utf8');
  const build = readFileSync(new URL('../../build.mjs', import.meta.url), 'utf8');
  const sync = readFileSync(new URL('../../tools/sync-enrollment-function.mjs', import.meta.url), 'utf8');
  ok(/ackWording: ACK_WORDING_R4/.test(app) && /import \{ ACK_WORDING_R4 \} from '\.\/ack-wording\.js'/.test(app), 'new site declares R4 and imports the published module');
  ok(/'ack-wording','agreements','evidence'/.test(build) && /'ack-wording\.mjs'/.test(sync), 'website build publishes ack-wording.js; sync copies it to the Edge function');
  ok(/const ackWording = wordingOf\(body\.ackWording\);\s+if \(current && ackWording === null\) return json\(\{ ok: false, error: "version" \}/.test(index), 'server accepts an absent declaration (published site) and R3/R4, refuses unknown wording');
  ok(!/ackWording[^\n]*required/.test(index) && !/ackWording === undefined\)\s*return json/.test(index), 'no production validation requires the new wording');
  for (const name of ['ack-wording.mjs', 'evidence.mjs', 'agreements.mjs', 'pdf-dcy-01234.mjs', 'pdf-dcy-01234-spa.mjs']) {
    ok(readFileSync(new URL('../' + name, import.meta.url), 'utf8') === readFileSync(new URL('../../supabase/functions/submit-enrollment/' + name, import.meta.url), 'utf8'), `${name}: Edge function copy equals the shared source`);
  }
  const published = ['ack-wording', 'evidence'].map(name => readFileSync(new URL(`../${name}.mjs`, import.meta.url), 'utf8').match(/from '\.\/([a-z-]+)\.mjs'/g) ?? []);
  ok(published[1].includes("from './ack-wording.mjs'"), 'evidence.mjs imports ack-wording.mjs, which the build now publishes (rewritten to .js)');
}
console.log(`ack-wording-signature: ${checks} checks passed`);
