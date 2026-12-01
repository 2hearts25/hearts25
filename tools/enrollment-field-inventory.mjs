import { readFile } from 'node:fs/promises';
import { fieldInventory, verifyDictionaryMappings } from '../enrollment/translation-fields.mjs';

const schema = JSON.parse(await readFile(new URL('../enrollment/schema.json', import.meta.url), 'utf8'));
const dictionaries = {};
for (const locale of ['en', 'es', 'fr', 'ar', 'sw']) {
  dictionaries[locale] = (await import(`../enrollment/i18n/${locale}.mjs`)).default;
}
const fields = fieldInventory(schema);
verifyDictionaryMappings(fields, dictionaries);
console.log(JSON.stringify({
  formVersion: schema.version,
  fields,
  evidence: [
    { id: 'signatures', classification: 'signature-evidence', documents: ['ohio', 'h2h'] },
    { id: 'submittedAt', classification: 'date-or-time', documents: ['ohio', 'h2h'] },
    { id: 'applicationReference', classification: 'protected-identity-information', documents: ['ohio', 'h2h'] },
    { id: 'agreementEvidence', classification: 'signing-and-consent-evidence', documents: ['h2h'] },
  ],
}, null, 2));
