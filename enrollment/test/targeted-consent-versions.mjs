// Consent and agreement version identifiers (December 1, 2026): current identifiers are recorded for new evidence, and a
// regenerated record of an earlier application still shows the identifiers it was signed under. Synthetic data only.
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { buildEnrollmentPdfs } from '../pdf.mjs';
import { agreementTexts } from '../evidence.mjs';
import { CONTRACT, MEDIA_CONSENT_VERSION, POLICIES, CONSENT_WORDING, PRIOR_CONSENT_WORDING } from '../agreements.mjs';
import { lib, fonts, schema, en, baseMeta } from './pdf-common.mjs';
import { sample130 } from './sample-data.mjs';

let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok', name); };
const tmp = mkdtempSync(tmpdir() + '/cv-');
const text = bytes => { const p = tmp + '/' + n + '.pdf'; writeFileSync(p, bytes); return execFileSync('pdftotext', ['-layout', p, '-']).toString().replace(/\s+/g, ' '); };
const I = {}; for (const l of ['en', 'es', 'fr', 'ar', 'sw']) I[l] = (await import(`../i18n/${l}.mjs`)).default;

await t('every language carries the same current consent identifiers', () => {
  for (const [l, L] of Object.entries(I)) assert.deepEqual({ comms: L.comms.version, emergency: L.comms.emergencyVersion, newsletter: L.nl.version }, CONSENT_WORDING, l);
});

await t('new agreement evidence carries the December 1 identifiers in every language', () => {
  assert.equal(CONTRACT.version, 'PPC-2026.12-R3'); assert.equal(MEDIA_CONSENT_VERSION, 'MEDIA-R2');
  for (const [l, L] of Object.entries(I)) {
    const v = Object.fromEntries(agreementTexts({ L, EN: I.en, data: { ...sample130, __formVersion: '1.3.0-E2' }, acks: ['media'], lang: l, mediaVersion: MEDIA_CONSENT_VERSION }).map(a => [a.kind, a.version]));
    assert.deepEqual(v, { contract: CONTRACT.version, 'withdrawal-termination': 'v1.1', 'financial-information': CONTRACT.version, attendance: POLICIES.attendance.revision, 'media-consent': MEDIA_CONSENT_VERSION, acknowledgments: 'form 1.3.0-E2 (wording R2)' }, l);
  }
});

const build = async v130 => text((await buildEnrollmentPdfs({ lib, fonts, schema, en, data: sample130, meta: baseMeta({ v130 }) })).h2h.bytes);

await t('an application stored before this release regenerates with the identifiers it was signed under', async () => {
  const h = await build({ documents: [], contractVersion: 'PPC-2026.11-R2', agreements: [{ kind: 'attendance', version: 'approved 2026-11-24', status: 'acknowledged', sha256: 'a'.repeat(64) }] });
  for (const s of ['PPC-2026.11-R2', PRIOR_CONSENT_WORDING.comms, PRIOR_CONSENT_WORDING.emergency, PRIOR_CONSENT_WORDING.newsletter]) assert.ok(h.includes(s), 'missing ' + s);
  for (const s of [CONTRACT.version, '(wording R2)', ...Object.values(CONSENT_WORDING)]) assert.ok(!h.includes(s), 'later identifier shown on an earlier record: ' + s);
});

await t('a new application prints the identifiers stored with it', async () => {
  const h = await build({ documents: [], contractVersion: CONTRACT.version, consentVersions: CONSENT_WORDING, agreements: [{ kind: 'attendance', version: POLICIES.attendance.revision, status: 'acknowledged', sha256: 'b'.repeat(64) }] });
  for (const s of [CONTRACT.version, '(wording R2)', ...Object.values(CONSENT_WORDING)]) assert.ok(h.includes(s), 'missing ' + s);
  for (const s of ['PPC-2026.11', ...Object.values(PRIOR_CONSENT_WORDING)]) assert.ok(!h.includes(s), 'superseded identifier on a new record: ' + s);
});

console.log(`${n}/4 consent version checks passed`);
