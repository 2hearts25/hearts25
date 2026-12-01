import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createGoogleTranslator } from '../../supabase/functions/submit-enrollment/google-translation.mjs';
import { processTranslationFields } from '../translation.mjs';
import { fallbackCases } from './translation-benchmark-fixtures.mjs';
import { comfortExpected, expansionHoldouts } from './translation-expansion-holdouts.mjs';

const [directory, output] = process.argv.slice(2);
assert.ok(directory && output);
const schema = JSON.parse(await readFile(new URL('../schema.json', import.meta.url)));
const locales = ['es', 'fr', 'ar', 'sw'];
const dictionaries = Object.fromEntries(await Promise.all(['en', ...locales].map(async locale =>
  [locale, (await import(`../i18n/${locale}.mjs`)).default])));
const report = { budget: 10000, translationRequests: 0, contentCharacters: 0, translationBodyCharacters: 0, authRequests: [], applications: [] };
let active;
try {
  let account;
  for (const file of await readdir(directory, { withFileTypes: true })) {
    if (!file.isFile() || !file.name.toLowerCase().endsWith('.json')) continue;
    let candidate;
    try { candidate = JSON.parse(await readFile(join(directory, file.name), 'utf8')); } catch { continue; }
    if (candidate?.type !== 'service_account' ||
      candidate.client_email !== `h2h-translation-engine@${candidate.project_id}.iam.gserviceaccount.com`) continue;
    if (account) throw new Error('Multiple matching service account files');
    account = candidate;
  }
  if (!account) throw new Error('Matching service account file unavailable');
  const google = createGoogleTranslator(JSON.stringify(account), async (url, options) => {
    const auth = url === 'https://oauth2.googleapis.com/token';
    if (!auth) {
      const size = Array.from(options.body).length;
      if (report.translationBodyCharacters + size > report.budget) throw new Error('Live character budget reached');
      report.translationBodyCharacters += size;
      report.contentCharacters += JSON.parse(options.body).contents.reduce((sum, text) => sum + Array.from(text).length, 0);
      report.translationRequests++;
      active.requests++;
    }
    const start = performance.now();
    let status = 'network_failure';
    try {
      const response = await fetch(url, options);
      status = response.status;
      return response;
    } finally {
      (auth ? report.authRequests : active.http).push({ status, ms: performance.now() - start });
    }
  });
  for (const locale of locales) {
    const [comfort, sleep] = expansionHoldouts[locale];
    const cases = [...fallbackCases[locale], ['pe.comfort', comfort, comfortExpected[locale]],
      ['sl.comfort', sleep, 'A blanket, but never over the face.']];
    const samples = cases.map(([field, source, expected]) => ({ field, source, expected, attempts: [] }));
    active = { locale, requests: 0, http: [], samples };
    report.applications.push(active);
    const answers = Object.freeze({ 'h.meds': 'yes', 'pu.restrict': 'yes', ...Object.fromEntries(samples.map(row => [row.field, row.source])) });
    const adapter = async request => {
      const sample = samples.find(row => row.field === request.field);
      const start = performance.now();
      const observation = {};
      sample.attempts.push(observation);
      try {
        const result = await google(request);
        Object.assign(observation, { english: result.english, language: result.sourceLanguage });
        return result;
      } finally {
        observation.ms = performance.now() - start;
      }
    };
    const start = performance.now();
    let result = await processTranslationFields({ schema, answers, locale, dictionaries, adapter });
    active.initialStatus = result.status;
    if (result.status === 'retry' && report.authRequests.some(row => row.status === 200)) {
      result = await processTranslationFields({ schema, answers, locale, dictionaries, adapter, previous: result.rows, attempt: 1 });
    }
    active.processingMs = performance.now() - start;
    active.status = result.status;
    for (const row of result.rows) samples.find(sample => sample.field === row.field).status = row.status;
    if (!report.authRequests.some(row => row.status === 200)) break;
  }
} catch (error) {
  report.blocker = error.code ?? error.message;
} finally {
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
}
if (!report.authRequests.some(row => row.status === 200)) process.exitCode = 1;
