import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fieldInventory, verifyDictionaryMappings } from '../translation-fields.mjs';
import { createLocalFixtureTranslator } from '../../supabase/functions/submit-enrollment/local-translation-fixture.ts';
import { presetCandidates } from './translation-preset-candidates.mjs';
import { fallbackCases } from './translation-benchmark-fixtures.mjs';

import { expandedCandidates } from './translation-expanded-candidates.mjs';
import { comfortExpected, expansionHoldouts } from './translation-expansion-holdouts.mjs';

const mode = process.argv[2] ?? 'optimized';
assert.ok(['baseline', 'optimized', 'unapproved', 'current', 'expanded'].includes(mode));
const baselineCommit = '31640878e288a2644e00febd01f993adcbf75fbd';
const comparison = mode === 'current' || mode === 'expanded';
const comparisonCommit = 'b4bf6d6537c22cc81557f78a04c8ce460ed9bf16';
const usePresets = mode === 'expanded' || mode === 'optimized';
const candidates = comparison ? expandedCandidates : presetCandidates;
const engine = mode === 'baseline' || mode === 'current'
  ? await import('data:text/javascript;base64,' + Buffer.from(
    execFileSync('git', ['show', (comparison ? comparisonCommit : baselineCommit) + ':enrollment/translation.mjs'], { cwd: new URL('../../', import.meta.url), encoding: 'utf8' })
      .replace(/from '(\.\/[^']+)'/g, (_, path) => "from '" + new URL(path, new URL('../', import.meta.url)).href + "'")
  ).toString('base64'))
  : await import('../translation.mjs');
const { processTranslationFields, translationSources } = engine;
const schema = JSON.parse(await readFile(new URL('../schema.json', import.meta.url)));
const dictionaries = Object.fromEntries(await Promise.all(Object.keys(fallbackCases).map(async locale =>
  [locale, (await import(`../i18n/${locale}.mjs`)).default])));
const inventory = fieldInventory(schema);
verifyDictionaryMappings(inventory, dictionaries);
const contexts = (locale, field) => {
  const key = field.replace(/^p2\./, 'p1.');
  return { question: dictionaries[locale].f[key], englishQuestion: dictionaries.en.f[key], locale };
};
const approvedPresets = new Map(candidates.map(([locale, field, text, english]) =>
  [JSON.stringify([locale, field, text]), { english, version: 'synthetic-preset-v1' }]));
assert.equal(approvedPresets.size, candidates.length);
for (const [locale, field] of candidates) {
  assert.ok(dictionaries[locale]);
  assert.ok(inventory.some(row => row.id === field && row.classification === 'translatable-free-text' && !row.requiresReview));
}
const stats = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const at = fraction => Number(sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(6));
  return { medianMs: at(0.5), p95Ms: at(0.95), totalMs: Number(sorted.reduce((a, b) => a + b, 0).toFixed(6)) };
};

async function run(locale, cases, suite) {
  const entries = cases.map(([field, text, english, language = locale, failFirst, uncertain]) =>
    ({ field, text, english, language, failFirst, uncertain }));
  const answers = Object.freeze({
    'h.meds': 'yes', 'pu.restrict': 'yes', 'c.first': 'Synthetic', 'p1.email': 'synthetic@example.com',
    'c.program': 'full', 'h.chronic': 'no', 'h.chronicDesc': 'Hidden answer',
    ...Object.fromEntries(entries.map(row => [row.field, row.text])),
  });
  const snapshot = structuredClone(answers);
  const active = await translationSources(schema, answers);
  assert.deepEqual(active.map(row => row.field).sort(), entries.map(row => row.field).sort());
  const config = JSON.stringify({ [locale]: Object.fromEntries(entries.map(row => [row.field, [row]])) });
  const durations = [];
  const byField = {};
  const fieldElapsed = {};
  let attempts, compared, requests;
  async function execute(input, attempt = 0, previous = [], recordAdapter = false) {
    const fixture = createLocalFixtureTranslator(config, locale, attempt);
    const calls = [];
    const adapter = request => {
      calls.push(request);
      const start = performance.now();
      try { return fixture(request); }
      finally { if (recordAdapter) (byField[request.field] ??= []).push(performance.now() - start); }
    };
    const start = performance.now();
    const result = await processTranslationFields({
      schema, answers: input, adapter, attempt, previous, locale, dictionaries,
      ...(usePresets ? { approvedPresets } : {}),
    });
    const elapsed = performance.now() - start;
    if (mode !== 'baseline') for (const request of calls) {
      assert.deepEqual(request.context, contexts(locale, request.field));
    }
    return { result, calls: calls.map(request => request.field), elapsed };
  }
  for (let i = -20; i < 200; i++) {
    const first = await execute(answers, 0, [], i >= 0);
    const failed = entries.filter(row => row.failFirst);
    assert.equal(first.result.status === 'retry', failed.length > 0);
    for (const entry of failed) {
      assert.equal(first.result.rows.find(row => row.field === entry.field).status, 'failed');
    }
    if (failed.length) assert.equal(first.result.retryMinutes, 5);
    const second = failed.length ? await execute(answers, 1, first.result.rows, i >= 0) : null;
    if (second) assert.deepEqual(second.calls, failed.map(row => row.field));
    const final = second?.result ?? first.result;
    assert.equal(final.status, locale !== 'en' && suite === 'holdout' ? 'review_required' : 'complete');
    assert.equal(final.rows.length, entries.length);
    for (const row of final.rows) {
      const expected = entries.find(entry => entry.field === row.field);
      assert.equal(row.english, expected.english);
      assert.equal(row.method, suite === 'common' && usePresets ? 'preset' : 'provider');
      assert.equal(row.sourceLanguage, expected.language);
      assert.equal(row.status, expected.language === 'en' ? 'not_required' :
        /^(h\.|pu\.)/.test(row.field) || expected.uncertain ? 'review_required' : 'translated');
    }
    requests = first.calls.length + (second?.calls.length ?? 0);
    assert.equal(requests, suite === 'common' && usePresets ? 0 : entries.length + failed.length);
    attempts = second ? 2 : 1;
    compared = final.rows.length;
    if (i >= 0) durations.push(first.elapsed + (second?.elapsed ?? 0));
  }
  for (const entry of entries) {
    const input = { ...answers };
    for (const other of entries) if (other.field !== entry.field) delete input[other.field];
    const samples = [];
    for (let i = -10; i < 100; i++) {
      const first = await execute(input);
      const second = entry.failFirst ? await execute(input, 1, first.result.rows) : null;
      if (i >= 0) samples.push(first.elapsed + (second?.elapsed ?? 0));
    }
    fieldElapsed[entry.field] = stats(samples);
  }
  assert.deepEqual(answers, snapshot);
  return { locale, suite, attempts, requests, expectedOutputsMatched: compared, application: stats(durations),
    isolatedFieldProcessing: fieldElapsed, fixtureLookup: Object.fromEntries(Object.entries(byField).map(([key, values]) => [key, stats(values)])) };
}

const results = [];
for (const locale of Object.keys(dictionaries)) {
  const common = candidates.filter(row => row[0] === locale).map(row => row.slice(1));
  const holdout = [...fallbackCases[locale]];
  if (comparison) {
    const [comfort, sleep] = expansionHoldouts[locale];
    holdout.push(['pe.comfort', comfort, comfortExpected[locale]]);
    holdout.push(['sl.comfort', sleep, locale === 'en' ? sleep : 'A blanket, but never over the face.']);
  }
  for (const [field, text] of holdout) assert.ok(!approvedPresets.has(JSON.stringify([locale, field, text])));
  results.push(await run(locale, common, 'common'));
  results.push(await run(locale, holdout, 'holdout'));
}
if (usePresets) {
  const [locale, field, text] = candidates.find(row => row[0] === 'es' && row[1] === (comparison ? 'pe.comfort' : 'f.pets'));
  const misses = [['fr', field, text], [locale, 'pe.more', text], [locale, field, text.toUpperCase()],
    [locale, field, text.slice(0, -1)]];
  for (const [submissionLocale, question, source] of misses) {
    let requests = 0;
    const fixture = createLocalFixtureTranslator('{}', submissionLocale, 5);
    const result = await processTranslationFields({
      schema, answers: { [question]: source }, locale: submissionLocale, dictionaries, approvedPresets,
      adapter: request => { requests++; return fixture(request); }, attempt: 5,
    });
    assert.equal(requests, 1);
    assert.equal(result.status, 'manual_intervention');
    assert.equal(result.rows[0].status, 'failed');
  }
}
console.log(JSON.stringify({ mode, baselineCommit: comparison ? comparisonCommit : baselineCommit, runtime: process.version, applications: results }, null, 2));
