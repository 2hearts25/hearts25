import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import * as pdf from '@cantoo/pdf-lib';
import * as fontkit from 'fontkit';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import es from '../i18n/es.mjs';
import en from '../i18n/en.mjs';
import { DCY_01234_SPA } from '../dcy-01234-spa-template.mjs';
import { DCY_01234 } from '../dcy-01234-template.mjs';
import { buildLocalizedOriginalPdfs } from '../pdf-original.mjs';
import { buildEnglishCounterpartPdfs, buildEnrollmentPdfs } from '../pdf.mjs';
import { buildSpanishDcyPdf } from '../pdf-dcy-01234-spa.mjs';
import { FORM_VERSION } from '../agreements.mjs';
import { SPANISH_LIVE_ALWAYS, SPANISH_PARENT_FALLBACK, SPANISH_REMOVED } from '../pdf-dcy-fillable.mjs';
import { textSha256, translationSources } from '../translation.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const raw = Buffer.from(DCY_01234_SPA, 'base64');
assert.equal(sha(raw), '99a5e514658b36924939ef67568903fac06587ca4b9f3315c9cefc31bb29fa41');
assert.equal(sha(Buffer.from(DCY_01234, 'base64')), '1380d98046475b275f46f31d8582f161c58d5f1419fe6dac9550b9a77eea337b');
const schema = JSON.parse(await readFile(new URL('../schema.json', import.meta.url)));
const fontFiles = {
  notoRegular: 'NotoSans-Regular', notoBold: 'NotoSans-Bold', cairoRegular: 'Cairo-Regular', cairoBold: 'Cairo-Bold',
};
const fonts = Object.fromEntries(await Promise.all(Object.entries(fontFiles).map(async ([key, name]) => [
  key, await readFile(new URL('../../public/assets/fonts/' + name + '.subset.ttf', import.meta.url)),
])));
const load = bytes => getDocument({
  data: new Uint8Array(bytes),
  standardFontDataUrl: fileURLToPath(new URL('../../node_modules/pdfjs-dist/standard_fonts/', import.meta.url)).replace(/\\/g, '/'),
}).promise;
const template = await load(raw);
const pageItems = async page => (await page.getTextContent()).items.filter(item => item.str.trim());
const normalize = s => s.normalize('NFC').replace(/\s+/gu, ' ').trim();
async function content(bytes) {
  const doc = await load(bytes);
  try {
    const all = [];
    for (let i = 1; i <= doc.numPages; i++) all.push(...(await pageItems(await doc.getPage(i))).map(x => x.str));
    return normalize(all.join(' '));
  } finally {
    await doc.destroy();
  }
}
const originalWords = [];
const originalWidgets = [];
for (let i = 1; i <= template.numPages; i++) {
  const page = await template.getPage(i);
  originalWords.push((await pageItems(page)).map(v => [v.str, v.transform]));
  originalWidgets.push((await page.getAnnotations()).map(v => [v.fieldName, v.rect, v.fieldType]));
}
assert.equal(template.numPages, 5);
await template.destroy();

const exact570 = ('Call the emergency contact and keep the child with assigned staff. ').repeat(8) + ' Then use the alternate procedure.';
const exact584 = 'No autorizo el transporte de emergencia. ' +
  'Llame de inmediato a la persona designada, mantenga al menor acompañado y siga el protocolo del centro. '.repeat(5) +
  ' Confirme la recepción.';
const exact600 = 'No autorice el traslado. '.repeat(23) + 'Llame al contacto autorizado para apoyo familiar.';
assert.equal(exact570.length, 570);
assert.equal(exact584.length, 584);
const max600 = exact600.slice(0, 600).padEnd(600, '.');
assert.equal(max600.length, 600);
const shortRefusal = 'Llame al contacto autorizado.';
const choiceField = 'no tiene permiso para obtener transporte de emergencia para mi hijoa en caso de una enfermedad o lesión que requiera tratamiento de emergencia  Deseo que se tome la siguiente medida';
const pendingFields = [
  'Primer día en el programahogar', 'Firma de padremadre', 'Fecha', 'Firma de padremadre_2', 'Fecha_2',
  'Sí_3', 'No  marque uno', 'Firmas de padremadretutor', 'Fecha_3', 'Firma de administradordesignadoa', 'Fecha_4',
  'Iniciales padremadretutor', 'Iniciales padremadretutor_2', 'Iniciales padremadretutor_3',
  'Iniciales de administradordesignadoa', 'Iniciales de administradordesignadoa_2', 'Iniciales de administradordesignadoa_3',
  'Fecha de revisión', 'Fecha de revisión_2', 'Fecha de revisión_3', 'Fecha de revisión_4', 'Fecha de revisión_5', 'Fecha de revisión_6',
  'horas Indique si desea que se revise el pañal de su hijoa de acuerdo', 'horas',
];

const png = new Uint8Array(await readFile(new URL('./sig-sample.png', import.meta.url)));
const makeFixture = ({ index, denial, twoParents = false, drawn = false }) => {
  const data = {
    'c.first': index === 0 ? 'María José' : 'Ángel ' + index, 'c.last': 'Muñoz García',
    'c.dob': '2026-05-15', 'c.start': '2027-01-15', 'c.addr': '120 Calle Álamo', 'c.city': 'Cleveland',
    'c.state': 'OH', 'c.zip': '44113', 'c.phone': '2165550101',
    'p1.name': 'Leonor Núñez', 'p1.rel': 'Madre', 'p1.sameAddr': true, 'p1.sameHome': true, 'p1.reach': 'Por teléfono',
    'p1.share': 'yes', 'p1.shareWhat': ['email'], 'p1.email': 'fixture@example.invalid',
    'p2.has': twoParents ? 'yes' : 'no', 'p2.name': 'Ramón Muñoz', 'p2.rel': 'Padre',
    'p2.addr': '42 Avenida Sol', 'p2.city': 'Cleveland', 'p2.state': 'OH', 'p2.zip': '44114',
    'p2.share': 'no',
    ec: [
      { name: 'Juana Peña', city: 'Cleveland', state: 'OH', phone: '2165550102', rel: 'Tía', other: '2165550103', adult: 'yes', canResp: 'yes', release: 'yes' },
      { name: 'Raúl León', city: 'Lakewood', state: 'OH', phone: '2165550104', rel: 'Tío', adult: 'yes', canResp: 'yes', release: 'no' },
      { name: 'Celia Prueba', city: 'Cleveland', state: 'OH', phone: '2165550105', rel: 'Abuela', release: 'no' },
    ],
    'h.provName': 'Dra. Lucía Ríos', 'h.provAddr': '25 Avenida Floral', 'h.provCity': 'Cleveland',
    'h.provState': 'OH', 'h.provPhone': '2165550106', 'h.allergy': 'yes',
    'h.allergyTypes': ['food', 'medication', 'environmental'],
    'h.allergyDesc': index === 1 ? 'Evitar el látex de la rama familiar.' : 'Alergia al cacahuate y a la penicilina; evitar el contacto cruzado.',
    'h.allergyAction': 'yes', 'h.chronic': 'yes', 'h.chronicNeeds': ['monitor', 'procedure'],
    'h.chronicDesc': 'Asma. Vigilar la respiración durante el juego.', 'h.procedureDesc': 'Seguir el plan de atención.',
    'h.devDelay': 'yes', 'h.devDesc': 'Necesita apoyo en las transiciones.',
    'h.meds': 'yes', 'h.medsDesc': 'Alimento médico y medicamento conforme al plan adjunto.',
    'h.medsAtCare': 'yes', 'h.diet': 'yes', 'h.dietDesc': 'Excluir la leche líquida.', 'h.dietModified': 'yes',
    'h.history': 'Cirugía ambulatoria en junio.', 'h.other': 'N/A', 'h.accom': 'Ofrecer un espacio tranquilo.',
    'h.services': 'yes', 'h.serviceProv': 'Verificar sesiones con el programa.',
    'pe.devInfo': 'Anticipar el cambio con una canción.', 'pe.fears': 'Ruidos fuertes.', 'pe.comfort': 'Una manta suave.',
    'pe.routines': 'Asociar la siesta con una canción.', 'fe.infant': 'Usar el biberón identificado.',
    'fe.drinks': ['formula'], 'fe.amount': 'Según el plan de alimentación.', 'sl.nap': 'Una siesta después de comer.',
    'po.trained': 'no', 'po.method': 'Avisar antes de cambiar el pañal.', 'po.care': 'Usar las toallitas de la familia.',
    'po.diaperAck': true, 'et.choice': denial ? 'deny' : 'give', 'et.denyAction': denial,
    'ag.handbook': 'pending',
  };
  const meta = {
    applicationId: 'H2H-20261206-1234567' + index, submittedAt: '2026-12-06T18:00:00Z', language: 'es',
    formVersion: FORM_VERSION, dcy01234: true, dcy01234Spa: true, acks: ['receipts', 'emtrans'],
    v130: { pickupEvidence: { 'pickup-authorization': { version: 'PICKUP-R1', textEn: 'Synthetic pickup evidence' } } },
    signatures: [{ role: 'parent1', name: 'Leonor Núñez', method: drawn ? 'drawn' : 'typed', typedAck: true, ...(drawn ? { png } : {}) }],
  };
  return { lib: { ...pdf, fontkit }, fonts, schema, en: es, data, meta };
};

const evidence = Object.fromEntries([
  'contract', 'attendance', 'withdrawal-termination', 'financial-information', 'media-consent', 'acknowledgments', 'pickup-authorization',
].map(kind => [kind, { version: 'synthetic', text: '[x] Prueba ' + kind, textEn: '[x] Test ' + kind }]));
evidence.acknowledgments = { version: 'synthetic', text: '[x] Recibos\n[x] ' + es.acks.emtrans, textEn: '[x] Receipts\n[x] English authorization test' };

// D-05 (2026-12-06): the approved electronic administrator completion (DCY_01234_ADMIN_ELECTRONIC_COMPLETION_2026-12-06.md) turns
// every answer the family submitted into fixed page content. The delivered Spanish form therefore keeps only the approved live
// fields — administrator signature/date, the annual-review rows, the two emergency-transportation signature/date blocks and, when
// the parent's signature was not placed, the page 5 Sí/No, parent signature and date — at their original State-form positions,
// all empty; the Reset control is removed. Every word the State form prints is still printed, unchanged and in order, and the
// family's answers are now printed as text on the page instead of being editable values.
// Dark pixels inside a checkbox, rendered at 144 dpi (the box outline is excluded by a 1.5 pt inset). A flattened checkbox has no
// field value any more, so whether it is ticked is read from what the page actually shows.
function boxInk(bytes, pageNo, [x1, y1, x2, y2]) {
  const dir = mkdtempSync('/tmp/dcy-spa-ink-'); writeFileSync(dir + '/f.pdf', bytes);
  execFileSync('pdftoppm', ['-r', '144', '-gray', '-f', String(pageNo), '-l', String(pageNo), dir + '/f.pdf', dir + '/p']);
  const buf = readFileSync(dir + '/' + readdirSync(dir).find(name => name.endsWith('.pgm')));
  const header = /^P5\s+(\d+)\s+(\d+)\s+\d+\s/.exec(buf.subarray(0, 40).toString('latin1'));
  const [w, h, start] = [Number(header[1]), Number(header[2]), header[0].length];
  const k = w / 612; let dark = 0;
  for (let y = Math.ceil((792 - y2 + 1.5) * k); y < Math.floor((792 - y1 - 1.5) * k); y++)
    for (let x = Math.ceil((x1 + 1.5) * k); x < Math.floor((x2 - 1.5) * k); x++) if (buf[start + y * w + x] < 128) dark++;
  assert.ok(h > 0);
  return dark;
}
const widgetRect = (page, name) => originalWidgets[page - 1].find(([field]) => field === name)?.[1];
const isSubsequence = (needle, hay) => { let k = 0; for (const item of hay) if (k < needle.length && JSON.stringify(item) === JSON.stringify(needle[k])) k++; return k === needle.length; };
async function checkOfficial(file, fixture) {
  const doc = await load(file.bytes);
  try {
    assert.equal(doc.numPages, 5);
    // These fixtures leave the handbook acknowledgment pending, so the parent signature is never placed: fallback fields stay live.
    const live = new Set([...SPANISH_LIVE_ALWAYS, ...SPANISH_PARENT_FALLBACK]);
    const seen = new Map();
    const pages = [];
    for (let i = 1; i <= 5; i++) {
      const page = await doc.getPage(i);
      assert.deepEqual(page.view, [0, 0, 612, 792]);
      const annotations = (await page.getAnnotations()).filter(v => v.fieldName);
      const expected = originalWidgets[i - 1].filter(([name]) => live.has(name));
      assert.deepEqual(annotations.map(v => [v.fieldName, v.rect, v.fieldType]), expected, 'page ' + i + ': only the approved live fields, at the State positions');
      for (const annotation of annotations) seen.set(annotation.fieldName, annotation.fieldValue);
      const items = (await pageItems(page)).map(v => [v.str, v.transform]);
      assert.ok(isSubsequence(originalWords[i - 1], items), 'page ' + i + ': every printed word of the State form is preserved in order');
      pages.push(normalize(items.map(([str]) => str).join(' ')));
    }
    assert.deepEqual([...seen.keys()].sort(), [...live].sort(), 'exactly the approved live fields');
    for (const name of SPANISH_REMOVED) assert.ok(!seen.has(name), name + ' removed');
    for (const [name, value] of seen) assert.ok(['', 'Off', undefined, null].includes(value), name + ' is delivered empty');
    const data = fixture.data;
    const text = pages.join(' ');
    const has = (value, why) => assert.ok(text.includes(normalize(value)), why + ': ' + value);
    has(data['c.first'] + ' ' + data['c.last'], 'child name printed');
    if (data['p2.has'] === 'yes') has(data['p2.name'], 'second parent printed');
    has(data.ec[0].name, 'emergency contact 1 printed'); has(data.ec[1].name, 'emergency contact 2 printed');
    has(data['h.allergyDesc'], 'allergy description printed');
    has('Alimento médico', 'medication/medical food printed');
    has(data['h.history'], 'health history printed');
    has('manta suave', 'comfort item printed'); has('biberón identificado', 'infant feeding printed'); has('cambiar el pañal', 'diapering printed');
    if (data['et.choice'] === 'give' || data['et.choice'] === 'deny') has('Heart to Heart Enrichment Center', 'program name printed in the transport block');
    // Checkmarks drawn from the family's answers (previously read as 'On'/'Off' field values).
    for (const [field, on] of [['Alimentos', true], ['No_3', false]]) {
      const page = originalWidgets.findIndex(list => list.some(([name]) => name === field)) + 1;
      const ink = boxInk(file.bytes, page, widgetRect(page, field));
      assert.ok(on ? ink > 20 : ink === 0, `${field} ${on ? 'ticked' : 'empty'} (ink ${ink})`);
    }
    if (data['et.denyAction'] === shortRefusal) has(shortRefusal, 'refusal action printed');
    else if (data['et.choice'] === 'deny') has('Ver el informe de Heart to Heart', 'long refusal points to the companion report');
  } finally {
    await doc.destroy();
  }
}

const output = process.argv[2];
const baselineRoot = process.env.H2H_V37_ENROLLMENT_BASE;
const baselineOriginal = baselineRoot ? (await import(new URL('pdf-original.mjs', baselineRoot))).buildLocalizedOriginalPdfs : buildLocalizedOriginalPdfs;
const baselineModule = baselineRoot ? await import(new URL('pdf.mjs', baselineRoot)) : { buildEnglishCounterpartPdfs, buildEnrollmentPdfs };
for (const [index, denial] of [exact584, undefined, shortRefusal, exact570, max600].entries()) {
  const fixture = makeFixture({ index, denial, twoParents: index % 2 === 0, drawn: index % 2 === 0 });
  const historical = { ...fixture, meta: { ...fixture.meta, dcy01234Spa: undefined } };
  const pair = await buildLocalizedOriginalPdfs(fixture, evidence);
  await checkOfficial(pair.ohio, fixture);
  const baseline = await baselineOriginal(historical, evidence);
  assert.equal(sha(pair.h2h.bytes), sha(baseline.h2h.bytes));
  assert.deepEqual([...baseline.ohio.printed].filter(field => !pair.h2h.printed.has(field)), [],
    'every applicable field in the old Spanish Ohio report remains in the Spanish branded companion');
  const companion = await content(pair.h2h.bytes);
  if (denial) assert.ok(companion.includes(normalize(denial)));
  for (const answer of ['Celia Prueba', 'Leonor Núñez', fixture.data['h.allergyDesc'], 'Seguir el plan de atención.', 'Usar las toallitas de la familia.']) {
    assert.ok(companion.includes(normalize(answer)), answer);
  }
  if (index === 1) assert.doesNotMatch(companion, /cacahuate y a la penicilina/);
  if (index !== 0) continue;
  fixture.meta.v130.agreements = await Promise.all(Object.entries(evidence).map(async ([kind, row]) => ({
    kind, version: row.version, enSha256: await textSha256(row.textEn),
  })));
  const translations = (await translationSources(schema, fixture.data)).filter(x => x.field === 'et.denyAction').map(x => ({
    field: x.field, record: x.record, sourceHash: x.sourceHash, status: 'review_required', sourceLanguage: 'es',
    english: 'I do not authorize emergency transportation. Call the designated person immediately. Keep the child accompanied, follow the center protocol, and confirm receipt.',
    version: 'fixture-v1', uncertain: true, method: 'manual',
  }));
  const options = { translations, agreementEvidence: evidence, generatedAt: '2026-12-06T18:05:00Z' };
  const englishArgs = { ...fixture, en };
  const english = await buildEnglishCounterpartPdfs(englishArgs, options);
  const oldEnglish = await baselineModule.buildEnglishCounterpartPdfs(
    { ...englishArgs, meta: { ...fixture.meta, dcy01234Spa: undefined } }, options,
  );
  assert.equal(english.verificationRequired, true);
  assert.equal(english.ohio.pageCount, 2);
  assert.equal(sha(english.ohio.bytes), sha(oldEnglish.ohio.bytes));
  assert.equal(sha(english.h2h.bytes), sha(oldEnglish.h2h.bytes));
  if (output) {
    await mkdir(output, { recursive: true });
    for (const [filename, file] of Object.entries({
      'DCY-01234-SPA-es.pdf': pair.ohio, 'Heart-to-Heart-es.pdf': pair.h2h,
      'DCY-01234-en.pdf': english.ohio, 'Heart-to-Heart-en.pdf': english.h2h,
    })) await writeFile(output + '/' + filename, file.bytes);
  }
  for (const language of ['fr', 'ar', 'sw']) {
    const dictionary = (await import('../i18n/' + language + '.mjs')).default;
    const other = { ...fixture, en: dictionary, meta: { ...fixture.meta, language } };
    const current = await buildLocalizedOriginalPdfs(other, evidence);
    const old = await baselineOriginal({ ...other, meta: { ...other.meta, dcy01234Spa: undefined } }, evidence);
    assert.equal(sha(current.ohio.bytes), sha(old.ohio.bytes), language);
    assert.equal(sha(current.h2h.bytes), sha(old.h2h.bytes), language);
  }
  const direct = { ...fixture, en, meta: { ...fixture.meta, language: 'en' } };
  const directCurrent = await buildEnrollmentPdfs(direct);
  const directOld = await baselineModule.buildEnrollmentPdfs({ ...direct, meta: { ...direct.meta, dcy01234Spa: undefined } });
  assert.equal(sha(directCurrent.ohio.bytes), sha(directOld.ohio.bytes));
  assert.equal(sha(directCurrent.h2h.bytes), sha(directOld.h2h.bytes));
}

const ambiguous = makeFixture({ index: 0 });
Object.assign(ambiguous.data, { 'h.devDelay': 'yes', 'h.chronic': 'no', 'h.chronicNeeds': ['procedure'],
  'h.allergy': 'no', 'h.allergyAction': 'yes', 'h.diet': 'no', 'h.dietModified': 'na', 'po.trained': 'learning' });
{ // Ambiguous answers tick nothing: the three boxes are delivered empty (flattened, so read from the rendered page).
  const bytes = (await buildSpanishDcyPdf(ambiguous)).bytes;
  for (const field of ['No_4', 'No_6', 'Sí se debe completar un Plan de atención médicafísica infantil para el cuidado infantil DCY 01236_2']) {
    assert.equal(boxInk(bytes, 2, widgetRect(2, field)), 0, field + ' left unticked');
  }
}
console.log('PASS exact five-page Spanish form, conditional mappings, preserved original/signature evidence, refusal lengths, and deterministic v37 document comparison');
