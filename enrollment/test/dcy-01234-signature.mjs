// Targeted verification of the Parent Signature / Date mapping on page 2 of the official DCY 01234 (Rev. 7/2026) PDF.
// Rendering only: synthetic data, no network, no production access.   node enrollment/test/dcy-01234-signature.mjs [output-dir]
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { lib, fonts, schema, en, png } from './pdf-common.mjs';
import { buildEnrollmentPdfs } from '../pdf.mjs';
import { buildOfficialDcyPdf, dcySignatureCoverage, signatureDate, HANDBOOK_REVIEW_ACK, SIGNATURE_STATEMENT } from '../pdf-dcy-01234.mjs';
import { FORM_VERSION } from '../agreements.mjs';

const { getDocument } = await import(pathToFileURL('/home/claude/h2h-tools/node_modules/pdfjs-dist/legacy/build/pdf.mjs').href);
const out = process.argv[2];
if (out) await mkdir(out, { recursive: true });

const REVIEW = 'handbookReview';             // stands in for the future approved acknowledgment id (tests only)
const noHealth = { 'h.chronic': 'no', 'h.allergy': 'no', 'h.meds': 'no', 'h.diet': 'no', 'h.other': 'N/A', 'h.avoid': 'N/A' };
const dataFor = (first, last, over = {}) => ({ ...noHealth, 'c.first': first, 'c.last': last, 'c.dob': '2022-01-05', 'c.start': '2026-12-15',
  'c.addr': '101 Synthetic Avenue', 'c.city': 'Cleveland', 'c.state': 'OH', 'c.zip': '44113', 'p1.name': 'Test Guardian', 'p1.sameAddr': true,
  'p2.has': 'no', ec: [{ name: 'Synthetic Contact', phone: '2165550102', release: 'no' }], 'et.choice': 'give', 'ag.handbook': 'received', ...over });
const metaFor = (ref, language, signature, over = {}) => ({ applicationId: ref, submittedAt: '2026-12-06T18:00:00Z', language, formVersion: FORM_VERSION,
  dcy01234: true, acks: ['accuracy', 'esign', 'receipts', REVIEW], v130: { pickupEvidence: { 'pickup-authorization': { version: 'PICKUP-R1', textEn: 'Synthetic pickup evidence' } } }, signatures: [signature],
  ...(language === 'en' ? {} : { rendering: { classification: 'translation', language: 'en', translatedFields: new Map(), fieldWarnings: new Map(), signedAcks: new Map() } }), ...over });
const build = async (data, meta, signatureOptions) => (await buildEnrollmentPdfs({ lib, fonts, schema, en, data, meta, signatureOptions })).ohio;
// Official form only (the Heart to Heart report embeds stored images unvalidated; intake already guarantees valid PNGs).
const buildOhio = async (data, meta, signatureOptions) => buildOfficialDcyPdf({ lib, fonts, schema, en, data, meta, signatureOptions });

async function page2(bytes) {
  const doc = await getDocument({ data: new Uint8Array(bytes) }).promise;
  try {
    const page = await doc.getPage(2);
    const items = (await page.getTextContent()).items.filter(item => item.str.trim()).map(item => ({ s: item.str, x: item.transform[4], y: item.transform[5] }));
    const ops = await page.getOperatorList();
    const images = ops.fnArray.filter(fn => fn === 85 || fn === 83 || fn === 86).length; // paintImageXObject / inline / mask
    const info = await doc.getMetadata();
    return { items, images, keywords: info.info.Keywords ?? '', pages: doc.numPages };
  } finally { await (doc.loadingTask?.destroy?.() ?? doc.destroy?.()); }
}
const BAND = item => item.y >= 294 && item.y <= 320 && item.x >= 22 && item.x <= 576;
let checks = 0;
const ok = (condition, message) => { assert.ok(condition, message); checks++; };

// 0. Pure helpers.
ok(signatureDate('2026-12-01T03:22:35Z') === '11/30/2026', 'evening submission keeps the Eastern signing date');
ok(signatureDate('2026-12-06T18:00:00Z') === '12/06/2026', 'plain date');
ok(signatureDate(undefined) === null && signatureDate('nonsense') === null, 'no signing date => no date');
ok(HANDBOOK_REVIEW_ACK === null, 'production default: no stored acknowledgment states handbook review');

// 1. Production gate (the shipped configuration): nothing is added to the signature cells, whatever the stored acks are.
const drawn = { role: 'parent1', name: 'Test Guardian', method: 'drawn', png, signedAt: '2026-12-06T18:00:00Z' };
const typed = { role: 'parent1', name: 'Jordan Example-Test', method: 'typed', typedAck: true, signedAt: '2026-12-06T18:00:00Z' };
{
  const blank = await build(dataFor('Blank', 'Gate'), metaFor('H2H-20261206-00000001', 'en', drawn, { acks: ['accuracy', 'esign', 'receipts'] }));
  const gated = await build(dataFor('Blank', 'Gate'), metaFor('H2H-20261206-00000001', 'en', drawn));
  ok(gated.signature.status === 'withheld' && gated.signature.reasons.join() === 'evidence-handbook-reviewed', 'gate closed: ' + JSON.stringify(gated.signature));
  const a = await page2(blank.bytes), b = await page2(gated.bytes);
  ok(a.items.length === b.items.length && b.images === 0, 'withheld form carries no signature ink');
  const receiptOnly = dcySignatureCoverage(metaFor('x', 'en', drawn, { acks: ['accuracy', 'receipts'] }), dataFor('A', 'B'), { reviewAck: REVIEW });
  ok(!receiptOnly.covered && receiptOnly.missing.join() === 'handbook-reviewed', 'receipt + accuracy alone never imply review');
  ok(!dcySignatureCoverage(metaFor('x', 'en', drawn), dataFor('A', 'B', { 'ag.handbook': 'pending' }), { reviewAck: REVIEW }).covered, 'handbook not received => withheld');
  ok(!dcySignatureCoverage(metaFor('x', 'en', drawn, { acks: [REVIEW, 'receipts'] }), dataFor('A', 'B'), { reviewAck: REVIEW }).covered, 'accuracy missing => withheld');
}

// 2. Mapping, with the review acknowledgment injected (tests only; the server never passes signatureOptions).
const baseline = await page2((await build(dataFor('Base', 'Line'), metaFor('H2H-20261206-00000002', 'en', drawn))).bytes);
const signedCases = [
  ['en', 'drawn', drawn], ['es', 'drawn', drawn], ['fr', 'typed', { ...typed, name: 'Zoë Müller-Test' }],
  ['ar', 'typed', { ...typed, name: 'فاطمة الأحمد' }], ['sw', 'drawn', drawn], ['en', 'typed-evening', { ...typed, signedAt: '2026-12-01T03:22:35Z' }],
];
for (const [index, [language, label, signature]] of signedCases.entries()) {
  const ref = 'H2H-20261206-1000000' + index;
  const result = await build(dataFor('Child' + index, 'Signed'), metaFor(ref, language, signature), { reviewAck: REVIEW });
  const page = await page2(result.bytes);
  const added = page.items.filter(item => !baseline.items.some(base => base.s === item.s && Math.abs(base.x - item.x) < 1 && Math.abs(base.y - item.y) < 1))
    .filter(item => !/Child|Signed|01\/05|2022/.test(item.s));
  ok(result.signature.status === 'signed' && result.pageCount === 2 && page.pages === 2, `${language}/${label}: signed, two pages`);
  const expectedDate = signatureDate(signature.signedAt);
  ok(added.some(item => item.s === expectedDate), `${language}/${label}: date ${expectedDate} is the original signing date`);
  ok(added.some(item => item.s === SIGNATURE_STATEMENT), `${language}/${label}: statement present`);
  if (signature.method === 'drawn') ok(page.images >= 1, `${language}/${label}: captured signature image embedded`);
  else {
    ok(page.images === 0, `${language}/${label}: typed signature adds no image`);
    ok(added.some(item => item.s.replace(/\s+/g, ' ').includes('/s/')), `${language}/${label}: /s/ marker rendered`);
  }
  ok(added.every(BAND), `${language}/${label}: every added item sits in the signature/date band: ` + JSON.stringify(added.filter(item => !BAND(item))));
  ok(page.keywords.includes(ref) && page.keywords.includes(result.signature.evidenceSha256), `${language}/${label}: evidence reference tied to ${ref}`);
  if (out) await writeFile(`${out}/${ref}-${language}-${label}.pdf`, result.bytes);
}

// 3. Sibling enrollment: separate applications keep separate signatures and evidence references.
{
  const first = await build(dataFor('Elle', 'Sibling'), metaFor('H2H-20261206-20000001', 'en', { ...typed, name: 'Parent One' }), { reviewAck: REVIEW });
  const second = await build(dataFor('Mason', 'Sibling'), metaFor('H2H-20261206-20000002', 'en', { ...typed, name: 'Parent One', signedAt: '2026-12-06T20:55:00Z' }), { reviewAck: REVIEW });
  const third = await build(dataFor('Nora', 'Sibling'), metaFor('H2H-20261206-20000003', 'en', drawn), { reviewAck: REVIEW });
  ok(first.signature.evidenceSha256 === second.signature.evidenceSha256 && first.signature.evidenceSha256 !== third.signature.evidenceSha256, 'evidence follows each application’s own signature');
  const [pa, pb] = [await page2(first.bytes), await page2(second.bytes)];
  ok(pa.keywords.includes('20000001') && !pa.keywords.includes('20000002') && pb.keywords.includes('20000002'), 'each PDF references only its own application');
}

// 4. Fail closed (never manufacture): invalid drawn image, unsupported method, missing signature, missing date.
for (const [label, signature, reason] of [
  ['bad png', { ...drawn, png: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) }, 'drawn-signature-image-invalid'],
  ['no png', { ...drawn, png: undefined }, 'drawn-signature-image-invalid'],
  ['typed without agreement', { ...typed, typedAck: false }, 'signature-method-unsupported'],
  ['no date', { ...drawn, signedAt: undefined }, 'no-signing-date'],
]) {
  const result = await buildOhio(dataFor('Fail', 'Closed'), metaFor('H2H-20261206-30000001', 'en', signature), { reviewAck: REVIEW });
  ok(result.signature.status === 'withheld' && result.signature.reasons.includes(reason), `${label}: withheld (${reason})`);
  ok((await page2(result.bytes)).items.length === baseline.items.length, `${label}: nothing drawn`);
}
{
  const result = await buildOhio(dataFor('Fail', 'Closed'), metaFor('H2H-20261206-30000002', 'en', drawn, { signatures: [] }), { reviewAck: REVIEW });
  ok(result.signature.reasons.includes('no-parent-signature'), 'no stored signature: withheld');
}
console.log(`dcy-01234-signature: ${checks} checks passed`);
