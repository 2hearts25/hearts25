// Version 1.2.1 entry point: ONE stored application → TWO independent PDF documents sharing the same application ID.
// Portable (Node 22 / Deno). pdf-lib, fontkit and font bytes are injected.
import { buildOfficialDcyPdf } from './pdf-dcy-01234.mjs';
import { buildOhioPdf, ohioFilename, OHIO_TITLE } from './pdf-ohio.mjs';
import { buildH2hPdf, h2hFilename, H2H_TITLE } from './pdf-h2h.mjs';
import { FORM_VERSION } from './agreements.mjs';
import { easternParts } from './pdf-kit.mjs';
import { TRANSLATION_LOCALES, textSha256, translationSources, validateTranslation } from './translation.mjs';
export { fmtDate, fmtTime } from './pdf-kit.mjs';
export { ohioFilename, h2hFilename, OHIO_TITLE, H2H_TITLE };

export async function buildEnrollmentPdfs(args) {
  const meta = { ...args.meta, submittedAtEastern: easternParts(args.meta.submittedAt) };
  const a = { ...args, meta };
  const ohio = meta.dcy01234 === true && (meta.language === 'en' || meta.rendering?.classification === 'translation') ? await buildOfficialDcyPdf(a) : await buildOhioPdf(a);
  const h2h = await buildH2hPdf(a); // if this throws, nothing is returned: callers never see a half set
  return { ohio, h2h };
}

const expectedAgreements = ['contract', 'attendance', 'withdrawal-termination', 'financial-information', 'media-consent', 'acknowledgments'];
const localeName = new Intl.DisplayNames(['en'], { type: 'language' });

// Internal rendering entry point. Authorization and review persistence belong to the caller.
export async function buildEnglishCounterpartPdfs(args, { translations, agreementEvidence, generatedAt }) {
  const { data, meta, schema } = args;
  if (meta.language === 'en' || !TRANSLATION_LOCALES.includes(meta.language)
    || !/^H2H-\d{8}-[0-9A-F]{8}$/.test(meta.applicationId)
    || typeof generatedAt !== 'string' || !Number.isFinite(Date.parse(generatedAt))) {
    throw new Error('Invalid English counterpart provenance');
  }
  const required = meta.formVersion === FORM_VERSION ? [...expectedAgreements, 'pickup-authorization'] : expectedAgreements;
  for (const kind of [...new Set([...required, ...Object.keys(agreementEvidence)])]) {
    const evidence = agreementEvidence[kind];
    const metadata = meta.v130?.agreements?.find(row => row.kind === kind);
    if (!evidence?.textEn || !metadata?.enSha256 || metadata.version !== evidence.version
      || await textSha256(evidence.textEn) !== metadata.enSha256) {
      throw new Error('Signed agreement evidence is incomplete or does not match');
    }
  }
  const translatedFields = new Map();
  const unresolved = [];
  const fieldWarnings = new Map();
  const fields = await translationSources(schema, data);
  const keyOf = row => JSON.stringify([row.field, row.record, row.sourceHash]);
  const bySource = new Map(translations.map(row => [keyOf(row), row]));
  if (bySource.size !== translations.length) throw new Error('Duplicate translation results');
  for (const field of fields) {
    const result = bySource.get(keyOf(field));
    const key = JSON.stringify([field.field, field.record]);
    if ((result?.status === 'reviewed' && result.reviewedBy && result.reviewedAt)
      || (result?.status === 'not_required' && result.sourceLanguage === 'en' && result.english === field.text)
      || (!field.requiresReview && result?.status === 'translated' && !result.uncertain)) {
      const { record, sourceHash, sourceLanguage, english, version, uncertain, method } = result;
      validateTranslation(field, { field: result.field, record, sourceHash, sourceLanguage, english, version, uncertain }, method);
      translatedFields.set(key, result.english);
    } else {
      unresolved.push(field.field);
      if (result?.status === 'review_required') {
        const { record, sourceHash, sourceLanguage, english, version, uncertain, method } = result;
        validateTranslation(field, { field: result.field, record, sourceHash, sourceLanguage, english, version, uncertain }, method);
        translatedFields.set(key, english);
        fieldWarnings.set(key, { original: field.text, message: 'Translation verification required' });
      } else {
        translatedFields.set(key, field.text);
        fieldWarnings.set(key, { message: 'Translation unavailable — verification required' });
      }
    }
    bySource.delete(keyOf(field));
  }
  if (bySource.size) throw new Error('Unexpected translation source');
  const signedAcks = agreementEvidence.acknowledgments.textEn.split('\n');
  const ackIds = meta.acks ?? [];
  if (signedAcks.length !== ackIds.length || signedAcks.some(line => !line.startsWith('[x] '))) {
    throw new Error('Signed acknowledgment evidence does not match');
  }
  const verificationRequired = meta.formVersion === FORM_VERSION || unresolved.length > 0;
  const rendering = {
    classification: 'translation', language: 'en', sourceLanguage: localeName.of(meta.language),
    generatedAt, agreementEvidence, translatedFields, fieldWarnings, complete: !verificationRequired,
    signedAcks: new Map(ackIds.map((id, index) => [id, signedAcks[index].slice(4)])),
  };
  const pair = await buildEnrollmentPdfs({ ...args, meta: { ...meta, rendering } });
  return {
    ohio: { ...pair.ohio, filename: `${meta.applicationId}-Ohio-Enrollment-Health-en.pdf` },
    h2h: { ...pair.h2h, filename: `${meta.applicationId}-Center-Enrollment-en.pdf` },
    unresolved, verificationRequired,
  };
}
