import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import * as pdf from '@cantoo/pdf-lib';
import * as fontkit from 'fontkit';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { programHealthAnswer } from '../pdf-dcy-01234.mjs';
import { DCY_01234 } from '../dcy-01234-template.mjs';
import { buildLocalizedOriginalPdfs } from '../pdf-original.mjs';
import { translationSources, textSha256 } from '../translation.mjs';
import { buildEnrollmentPdfs, buildEnglishCounterpartPdfs } from '../pdf.mjs';
import { FORM_VERSION } from '../agreements.mjs';
import en from '../i18n/en.mjs';

const schema = JSON.parse(await readFile(new URL('../schema.json', import.meta.url)));
const fonts = Object.fromEntries(await Promise.all(Object.entries({
  notoRegular: 'NotoSans-Regular', notoBold: 'NotoSans-Bold', cairoRegular: 'Cairo-Regular', cairoBold: 'Cairo-Bold',
}).map(async ([key, name]) => [key, await readFile(new URL('../../public/assets/fonts/' + name + '.subset.ttf', import.meta.url))])));
const rawTemplate = Buffer.from(DCY_01234, 'base64');
assert.equal(createHash('sha256').update(rawTemplate).digest('hex'), '1380d98046475b275f46f31d8582f161c58d5f1419fe6dac9550b9a77eea337b');
const readPdf = bytes => getDocument({ data: new Uint8Array(bytes) }).promise;
const text = async (doc, page) => (await (await doc.getPage(page)).getTextContent()).items
  .filter(item => item.str.trim()).map(item => item.str);
const normal = value => value.normalize('NFC').replace(/\s+/gu, ' ').trim();
async function content(file) {
  const doc = await readPdf(file.bytes);
  try {
    const pages = [];
    for (let page = 1; page <= doc.numPages; page++) pages.push(normal((await text(doc, page)).join(' ')));
    return pages;
  } finally {
    await doc.destroy();
  }
}
async function preserved(current, baseline) {
  const original = await content(baseline);
  const supplemented = await content(current);
  const footer = /(?:\d+ *\/ *\d+|Page \d+ of \d+)(?= (?:Heart to Heart|الصفحة)|$)/gu;
  assert.ok(supplemented.length > original.length);
  for (const [index, page] of original.entries()) {
    assert.equal(supplemented[index].replace(footer, 'PAGE_COUNT'), page.replace(footer, 'PAGE_COUNT'));
  }
  return supplemented.slice(original.length).join(' ');
}
const instructions570 = ('Call the emergency contact and keep the child with assigned staff. ').repeat(8)
  + ' Then use the alternate procedure.';
assert.equal(instructions570.length, 570);
const instructions600 = 'Contact the child’s guardian first. '.repeat(16).padEnd(600, 'A');
assert.equal(instructions600.length, 600);
const template = await readPdf(rawTemplate);
const pages = await Promise.all([text(template, 1), text(template, 2)]);
const output = process.argv[2];
if (output) await mkdir(output, { recursive: true });

const noHealth = { 'h.chronic': 'no', 'h.allergy': 'no', 'h.meds': 'no', 'h.diet': 'no', 'h.other': 'N/A', 'h.avoid': 'N/A' };
assert.equal(programHealthAnswer(noHealth), 'no');
assert.equal(programHealthAnswer({ ...noHealth, 'h.allergy': 'yes', 'h.allergyAction': 'yes' }), 'yes');
assert.equal(programHealthAnswer({ ...noHealth, 'h.meds': 'yes', 'h.medsAtCare': 'yes' }), 'yes');
assert.equal(programHealthAnswer({ ...noHealth, 'h.chronic': 'yes' }), 'yes');
assert.equal(programHealthAnswer({ ...noHealth, 'h.diet': 'yes' }), undefined);

const originalNotes = {
  es: 'Necesita tiempo adicional.',
  fr: 'A besoin de plus de temps.',
  ar: 'يحتاج إلى وقت إضافي.',
  sw: 'Anahitaji muda zaidi.',
};
const translatedNote = 'Needs additional time.';
const refusalInstructions = {
  es: 'Llame a Test Guardian al 2165550101.',
  ar: 'اتصل بولي الأمر على الرقم 2165550101.',
  sw: 'Mpigie Test Guardian kwa nambari 2165550101.',
};
const translatedRefusal = 'Call Test Guardian at 2165550101.';
const png = new Uint8Array(await readFile(new URL('./sig-sample.png', import.meta.url)));
const cases = [
  ['en', 'Infant', '2026-08-01', false, false], ['es', 'Lucía', '2022-01-05', true, false],
  ['fr', 'Zoë', '2017-03-04', true, true], ['ar', 'ليلى', '2020-08-09', false, false],
  ['sw', 'Amani', '2023-11-10', true, false],
];
for (const [index, [language, first, dob, twoParents, allow]] of cases.entries()) {
  const data = {
    ...noHealth, 'c.first': first, 'c.last': 'Synthetic', 'c.dob': dob, 'c.start': '2026-12-15',
    'c.addr': '101 Synthetic Avenue', 'c.city': 'Cleveland', 'c.state': 'OH', 'c.zip': '44113',
    'p1.name': 'Test Guardian', 'p1.email': 'guardian@example.com', 'p1.cell': '2165550101', 'p1.sameAddr': true,
    'p2.has': twoParents ? 'yes' : 'no', 'p2.name': 'Second Guardian', 'p2.sameAddr': index !== 1,
    'p2.addr': '202 Fictional Avenue', 'p2.city': 'Cleveland', 'p2.state': 'OH', 'p2.zip': '44113',
    ec: [{ name: 'Synthetic Contact', phone: '2165550102', release: allow ? 'yes' : 'no' },
      ...(twoParents ? [{ name: 'Optional Contact', phone: '2165550103', release: allow ? 'no' : 'yes' }] : [])],
    'h.allergy': index === 1 ? 'yes' : 'no', 'h.allergyAction': 'yes',
    'h.chronic': index === 2 ? 'yes' : 'no', 'h.chronicNeeds': ['avoid'],
    'h.accom': index === 2 ? 'Prévoir plus de temps pour les transitions.' : 'N/A', 'h.services': index === 2 ? 'yes' : 'no',
    'h.serviceProv': 'Provider details awaiting on-site confirmation', 'et.choice': allow ? 'give' : 'deny',
    'et.denyAction': language === 'en' ? instructions570 : refusalInstructions[language], 'ag.handbook': allow ? 'received' : 'pending',
    'pe.devInfo': originalNotes[language] ?? 'A short synthetic observation.',
    ...(index === 0 ? { 'pe.more': 'A long synthetic supplemental observation. '.repeat(15) } : {}),
  };
  const meta = { applicationId: 'H2H-20261206-0000000' + index, submittedAt: '2026-12-06T18:00:00Z',
    language, formVersion: FORM_VERSION, dcy01234: true, acks: ['receipts'],
    v130: { pickupEvidence: { 'pickup-authorization': { version: 'PICKUP-R1', textEn: 'Synthetic pickup evidence' } } },
    signatures: [{ role: 'parent1', name: 'Test Guardian', method: twoParents ? 'drawn' : 'typed', typedAck: true, ...(twoParents ? { png } : {}) }] };
  const args = { lib: { ...pdf, fontkit }, fonts, schema, en, meta, data };
  const historical = { ...args, meta: { ...meta, dcy01234: undefined } };
  const pkg = [];
  let candidate;
  if (language === 'en') {
    const pair = await buildEnrollmentPdfs(args);
    const appendix = await preserved(pair.h2h, (await buildEnrollmentPdfs(historical)).h2h);
    assert.ok(appendix.includes(normal(instructions570)), appendix);
    const longStateAnswers = {
      ...data, 'h.accom': 'Provide a quiet space and extra time. '.repeat(22) + 'End of accommodation.',
      'h.services': 'yes', 'h.serviceProv': 'Confirm provider and frequency with the Director. '.repeat(11) + 'End of provider note.',
      'h.history': 'Earlier medical history. '.repeat(38),
      'h.other': 'Care note for supplementary review. '.repeat(27),
      'tp.choice': 'authorize', 'tp.instructions': 'Topical instructions in the signed application. '.repeat(18),
      ec: Array.from({ length: 6 }, (_, index) => ({ name: 'Supplemental Contact ' + index, phone: '2165550102', other: 'Alternate detail ' + index, release: 'no' })),
    };
    const overflow = await buildEnrollmentPdfs({ ...args, data: longStateAnswers });
    const old = await buildEnrollmentPdfs({ ...historical, data: longStateAnswers });
    const overflowAppendix = await preserved(overflow.h2h, old.h2h);
    assert.ok(overflow.h2h.pageCount - old.h2h.pageCount >= 2);
    for (const value of [longStateAnswers['h.history'], longStateAnswers['h.other'], longStateAnswers['tp.instructions']]) {
      // A page header can appear between consecutive lines of a long response.
      assert.ok(overflowAppendix.includes(normal(value).slice(0, 100)));
    }
    assert.ok(overflowAppendix.includes('Supplemental Contact 5'));
    assert.ok((await content(overflow.h2h)).join(' ').includes('End of accommodation.'));
    assert.ok((await content(overflow.h2h)).join(' ').includes('End of provider note.'));
    const overflowOfficial = (await content(overflow.ohio)).join(' ');
    assert.ok(overflowOfficial.includes('See Heart to Heart supplemental record'));

    const assetFonts = name => gunzipSync(Buffer.from(awaitableFontBytes[name]));
    const awaitableFontBytes = Object.fromEntries(await Promise.all(['unifont-15.0.06.ttf.gz', 'unifont_upper-15.0.06.ttf.gz']
      .map(async name => [name, await readFile(new URL('../../public/assets/fonts/' + name, import.meta.url))])));
    const unicode = await buildEnrollmentPdfs({ ...args,
      fonts: { ...fonts, pickupBmp: assetFonts('unifont-15.0.06.ttf.gz'), pickupUpper: assetFonts('unifont_upper-15.0.06.ttf.gz') },
      data: { ...data, 'et.denyAction': 'Call the contact 李𐐀 and follow the signed instructions.' },
    });
    assert.ok((await content(unicode.h2h)).join(' ').replace(/\s/gu, '').includes('李𐐀'));


    const longest = await buildEnrollmentPdfs({ ...args, data: { ...data, 'et.denyAction': instructions600 } });
    assert.ok((await content(longest.h2h)).join(' ').replace(/A +(?=A)/gu, 'A').includes(normal(instructions600)));
    candidate = pair.ohio;
    pkg.push(['center-en', pair.h2h]);
  } else {
    const agreementEvidence = Object.fromEntries(
      ['contract', 'attendance', 'withdrawal-termination', 'financial-information', 'media-consent', 'acknowledgments', 'pickup-authorization']
        .map(kind => [kind, { version: 'synthetic', text: '[x] Synthetic ' + kind, textEn: '[x] Synthetic ' + kind }]),
    );
    meta.v130.agreements = await Promise.all(Object.entries(agreementEvidence).map(async ([kind, record]) => ({
      kind, version: record.version, enSha256: await textSha256(record.textEn),
    })));
    const dictionary = (await import('../i18n/' + language + '.mjs')).default;
    const original = await buildLocalizedOriginalPdfs({ ...args, en: dictionary }, agreementEvidence);
    const olderOriginal = await buildLocalizedOriginalPdfs({ ...historical, en: dictionary }, agreementEvidence);
    const originalAppendix = await preserved(original.h2h, olderOriginal.h2h);
    if (!allow && language !== 'ar') assert.ok(originalAppendix.includes(normal(refusalInstructions[language])));
    if (language === 'ar') assert.match(originalAppendix, /2165550101 [\p{Script=Arabic} ]{5,}/u);
    assert.ok(original.ohio.pageCount > 2);
    const sources = await translationSources(schema, data);
    const expectedEnglish = {
      'pe.devInfo': translatedNote,
      ...(language === 'fr' ? { 'h.accom': 'Allow extra time for transitions.' } : {}),
      ...(!allow && language !== 'ar' ? { 'et.denyAction': translatedRefusal } : {}),
    };
    const translations = sources.filter(source => Object.hasOwn(expectedEnglish, source.field)).map(({ field, record, sourceHash }) => ({
      field, record, sourceHash, status: 'review_required', sourceLanguage: language, english: expectedEnglish[field],
      version: 'synthetic-v1', uncertain: true, method: 'manual',
    }));
    const options = { translations, agreementEvidence, generatedAt: meta.submittedAt };
    const english = await buildEnglishCounterpartPdfs(args, options);
    const olderEnglish = await buildEnglishCounterpartPdfs(historical, options);
    assert.equal(english.verificationRequired, true);
    const englishAppendix = await preserved(english.h2h, olderEnglish.h2h);
    if (!allow && language !== 'ar') assert.ok(englishAppendix.includes(translatedRefusal));
    if (language === 'ar') assert.ok(englishAppendix.includes('Translation unavailable'));
    candidate = english.ohio;
    pkg.push(['ohio-information-' + language, original.ohio], ['center-' + language, original.h2h], ['center-en', english.h2h]);
  }
  pkg.push(['official-dcy-01234-en', candidate]);
  assert.equal(pkg.length, language === 'en' ? 2 : 4);
  const doc = await readPdf(candidate.bytes);
  assert.equal(doc.numPages, 2);
  for (const page of [1, 2]) {
    const rendered = await text(doc, page);
    assert.deepEqual(rendered.slice(0, pages[page - 1].length), pages[page - 1]);
    const additions = rendered.slice(pages[page - 1].length).join(' ');
    assert.match(additions, /Synthetic/);
    assert.doesNotMatch(additions, /12\/15\/2026|[?]/);
    if (page === 2) {
      assert.doesNotMatch(additions, /Test Guardian$/);
      if (language === 'en') assert.ok(additions.includes('See Heart to Heart supplemental record'));
      else {
        assert.ok(additions.includes(translatedNote));
        assert.ok(!additions.includes(originalNotes[language]));
        if (!allow) assert.ok(additions.includes(language === 'ar' ? 'Translation pending' : translatedRefusal));
        if (language === 'fr') assert.ok(additions.includes('Allow extra time for transitions.'));
      }
    }
  }
  if (output) {
    const dir = output + '/' + language;
    await mkdir(dir, { recursive: true });
    for (const [name, file] of pkg) await writeFile(dir + '/' + name + '.pdf', file.bytes);
  }
  console.log(language + ': both official pages, source wording and synthetic overlay checked');
}
