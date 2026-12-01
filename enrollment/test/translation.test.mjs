import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fieldInventory, verifyDictionaryMappings } from '../translation-fields.mjs';
import { processTranslationFields, translateSource, translationSources, validateTranslation, TRANSLATION_RETRY_MINUTES } from '../translation.mjs';
import en from '../i18n/en.mjs';

const schema = JSON.parse(await readFile(new URL('../schema.json', import.meta.url), 'utf8'));
const answers = {
  'c.first': 'Synthetic',
  'p1.email': 'example@example.com',
  'h.allergy': 'yes',
  'h.allergyDesc': '  No dar 2 mg.  ',
  'h.chronic': 'no',
  'h.chronicDesc': 'Hidden answer',
  'pe.more': 'Already English.',
  'pe.routines': 'N/A',
};

test('the inventory maps canonical dictionary options and rejects missing keys', () => {
  const fields = fieldInventory(schema);
  assert.equal(fields.find(field => field.id === 'ec.release').repeatedRecord, 'ec');
  assert.deepEqual(fields.find(field => field.id === 'h.allergyDesc').condition, ['eq', 'h.allergy', 'yes']);
  verifyDictionaryMappings(fields, { en });
  const incomplete = structuredClone(en);
  delete incomplete.f['c.program'];
  assert.throws(() => verifyDictionaryMappings(fields, { en: incomplete }), /Missing en field dictionary entry/);
});

test('only applicable classified text reaches the adapter, with exact source text and a stable hash', async () => {
  const fields = await translationSources(schema, answers);
  assert.deepEqual(fields.map(field => field.field), ['h.allergyDesc', 'pe.more']);
  const source = fields[0];
  assert.equal(source.text, answers['h.allergyDesc']);
  assert.match(source.sourceHash, /^[a-f0-9]{64}$/);
  assert.equal((await translationSources(schema, answers))[0].sourceHash, source.sourceHash);
  const result = await translateSource(source, async ({ field, record, sourceHash, text, ...other }) => {
    assert.deepEqual(other, {});
    assert.equal(text, answers['h.allergyDesc']);
    return { field, record, sourceHash, sourceLanguage: 'es', english: 'Do not give 2 mg.', version: 'synthetic-v1' };
  });
  assert.equal(result.status, 'review_required');
  assert.equal(source.text, answers['h.allergyDesc']);
});

test('rejects invalid response shape, altered dosage, cross-field text and English rewriting', async () => {
  const [source, english] = await translationSources(schema, answers);
  const result = { field: source.field, record: null, sourceHash: source.sourceHash, sourceLanguage: 'mixed',
    english: 'Do not give 2 mg.', version: 'synthetic-v1' };
  assert.throws(() => validateTranslation(source, { ...result, tool: 'message' }, 'fixture'), /Unexpected/);
  assert.throws(() => validateTranslation(source, { ...result, english: 'Do not give 3 mg.' }, 'fixture'), /numeric/);
  assert.throws(() => validateTranslation(source, { ...result, english: 'Do not give 2 g.' }, 'fixture'), /numeric/);
  assert.throws(() => validateTranslation(source, { ...result, field: 'pe.more' }, 'fixture'), /mismatch/);
  const unchanged = { ...result, field: english.field, sourceHash: english.sourceHash, sourceLanguage: 'en', english: english.text };
  assert.equal(validateTranslation(english, unchanged, 'manual').status, 'not_required');
  assert.throws(() => validateTranslation(english, { ...unchanged, english: 'Rewritten.' }, 'manual'), /unchanged/);
  assert.deepEqual(TRANSLATION_RETRY_MINUTES, [5, 15, 60, 240, 720]);
});

test('resumes failed fields only, uses bounded retry delays and exposes no provider errors', async () => {
  const calls = [];
  const adapter = async ({ text, ...source }) => {
    calls.push(source.field);
    if (source.field === 'h.allergyDesc') throw new Error('sensitive answer or provider output');
    return { ...source, english: text, sourceLanguage: 'en', version: 'fixture-v1' };
  };
  let previous = [];
  for (let attempt = 0; attempt <= 5; ++attempt) {
    const result = await processTranslationFields({ schema, answers, previous, adapter, attempt });
    assert.equal(result.status, attempt === 5 ? 'manual_intervention' : 'retry');
    assert.equal(result.retryMinutes, TRANSLATION_RETRY_MINUTES[attempt]);
    assert.ok(!JSON.stringify(result).includes('sensitive answer'));
    previous = result.rows;
  }
  assert.equal(calls.filter(field => field === 'pe.more').length, 1);
  assert.equal(calls.filter(field => field === 'h.allergyDesc').length, 6);
  const unavailable = await processTranslationFields({ schema, answers });
  assert.equal(unavailable.status, 'manual_intervention');
  assert.ok(unavailable.rows.every(row => row.status === 'unavailable' && !('text' in row)));
});
