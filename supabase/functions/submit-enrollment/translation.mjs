import { evalCond } from './core.mjs';
import { fieldInventory } from './translation-fields.mjs';

export const TRANSLATION_LOCALES = ['en', 'es', 'fr', 'ar', 'sw'];
export const TRANSLATION_RETRY_MINUTES = [5, 15, 60, 240, 720];

// Add only reviewed entries keyed by [submission locale, question field ID, exact source text].
// Each entry contains the approved English text and a version identifying its approval.
const APPROVED_PRESETS = new Map();

const encoder = new TextEncoder();
export const textSha256 = async value => Array.from(
  new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))),
  byte => byte.toString(16).padStart(2, '0'),
).join('');

export async function translationSources(schema, answers) {
  const result = [];
  for (const field of fieldInventory(schema)) {
    if (field.classification !== 'translatable-free-text') continue;
    if ([field.repeatedRecord ? null : field.condition, field.parentCondition, field.stepCondition].some(condition => condition !== null && !evalCond(condition, answers, schema))) continue;
    const values = field.repeatedRecord
      ? (answers[field.repeatedRecord] ?? []).map(row => field.condition === null || evalCond(field.condition, row, schema) ? row[field.id.slice(field.repeatedRecord.length + 1)] : undefined)
      : [answers[field.id]];
    for (const [index, text] of values.entries()) {
      if (typeof text !== 'string' || !text.trim() || (field.type === 'textna' && text === 'N/A')) continue;
      const record = field.repeatedRecord ? index : null;
      result.push({ field: field.id, record, text, requiresReview: field.requiresReview });
    }
  }
  return Promise.all(result.map(async source => ({ ...source, sourceHash: await textSha256(source.text) })));
}

// A necessary integrity check. It does not replace human review of negation, medicine,
// units, identifying details or an ambiguous source.
const literalTokens = text => (text.match(/\S+@\S+\.[\p{L}]+|[\p{Nd}]+(?:[.,:/-][\p{Nd}]+)*(?:\s*(?:mcg|mg|kg|mL|ml|µg|g|oz|lb|%)(?![\p{L}\p{N}]))?/gu) ?? [])
  .map(token => token.replace(/\s+/g, '')).sort();
const identifier = /^[a-zA-Z0-9._-]{1,80}$/;
const sourceLanguages = new Set([...TRANSLATION_LOCALES, 'mixed', 'unknown']);

export function validateTranslation(source, response, method) {
  if (!response || typeof response !== 'object' || Array.isArray(response)) throw new Error('Invalid translation response');
  if (method !== 'manual' && method !== 'provider' && method !== 'fixture' && method !== 'preset') throw new Error('Invalid translation method');
  const { field, record, sourceHash, sourceLanguage, english, version, uncertain = false } = response;
  if (Object.keys(response).some(key => !['field', 'record', 'sourceHash', 'sourceLanguage', 'english', 'version', 'uncertain'].includes(key))) {
    throw new Error('Unexpected translation response property');
  }
  if (field !== source.field || record !== source.record || sourceHash !== source.sourceHash) throw new Error('Translation source mismatch');
  if (!sourceLanguages.has(sourceLanguage) || typeof version !== 'string' || !identifier.test(version)
    || typeof english !== 'string' || !english.trim() || english.length > 8000 || typeof uncertain !== 'boolean'
    || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(english)) {
    throw new Error('Invalid translation response');
  }
  if (sourceLanguage === 'en' && (english !== source.text || uncertain)) throw new Error('English source must remain unchanged');
  if (JSON.stringify(literalTokens(source.text)) !== JSON.stringify(literalTokens(english))) throw new Error('Translation changed numeric or contact literals');
  const status = sourceLanguage === 'en' ? 'not_required'
    : source.requiresReview || uncertain || sourceLanguage === 'unknown' ? 'review_required'
    : 'translated';
  return { field, record, sourceHash, sourceLanguage, english, version, method, uncertain, status };
}

// An approved adapter receives one field only. Identity, signatures and the rest of the
// application do not form part of this contract. No provider is configured here.
export async function translateSource(source, adapter, context = undefined) {
  const { field, record, sourceHash, text } = source;
  const response = await adapter({ field, record, sourceHash, text, ...(context ? { context } : {}) });
  return validateTranslation(source, response, 'provider');
}

// Job state can be sealed and resumed by a caller. Never include the original field text
// or a provider exception in returned processing metadata.
export async function processTranslationFields({ schema, answers, previous = [], adapter, attempt = 0, locale = undefined, dictionaries = undefined, approvedPresets = APPROVED_PRESETS }) {
  if (!Number.isInteger(attempt) || attempt < 0 || attempt > TRANSLATION_RETRY_MINUTES.length) {
    throw new Error('Invalid translation attempt');
  }
  const key = ({ field, record, sourceHash }) => JSON.stringify([field, record, sourceHash]);
  const existing = new Map(previous.map(row => [key(row), row]));
  const rows = [];
  let failed = false;
  let review = false;
  for (const source of await translationSources(schema, answers)) {
    const prior = existing.get(key(source));
    if (prior && ['not_required', 'translated', 'review_required', 'reviewed'].includes(prior.status)) {
      rows.push(prior);
      review ||= prior.status === 'review_required';
      continue;
    }
    const { field, record, sourceHash } = source;
    const preset = approvedPresets.size
      ? approvedPresets.get(JSON.stringify([locale, field, source.text]))
      : undefined;
    if (!preset && !adapter) {
      rows.push({ field, record, sourceHash, status: 'unavailable' });
      continue;
    }
    try {
      const dictionaryKey = field.replace(/^p2\./, 'p1.');
      const englishQuestion = dictionaries?.en?.f[dictionaryKey];
      const context = englishQuestion ? {
        question: dictionaries[locale]?.f[dictionaryKey] ?? englishQuestion,
        englishQuestion,
        locale,
      } : undefined;
      const translated = preset
        ? validateTranslation(source, { field, record, sourceHash, sourceLanguage: locale,
          english: preset.english, version: preset.version }, 'preset')
        : await translateSource(source, adapter, context);
      rows.push(translated);
      review ||= translated.status === 'review_required';
    } catch {
      rows.push({ field, record, sourceHash, status: 'failed' });
      failed = true;
    }
  }
  if (failed && attempt < TRANSLATION_RETRY_MINUTES.length) {
    return { status: 'retry', retryMinutes: TRANSLATION_RETRY_MINUTES[attempt], rows };
  }
  if (failed || rows.some(row => row.status === 'unavailable')) return { status: 'manual_intervention', rows };
  return { status: review ? 'review_required' : 'complete', rows };
}
