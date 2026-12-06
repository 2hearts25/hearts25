// LIVE restricted acceptance tests (2026-12-06 authorization), production submit-enrollment with the public flag OFF.
// Synthetic records only; designated test inbox; segregated Drive folders. Reads the test token from a private file
// (H2H_SUPP_TEST_TOKEN_FILE) and never prints it. Usage: node supplemental-live.mjs <A|B|C|probe> [ref-file]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire('/home/claude/h2h-tools/');
const { PDFDocument, StandardFonts } = require('@cantoo/pdf-lib');
const E = 'https://zebeclcvrdmisnxkwode.supabase.co/functions/v1/submit-enrollment';
const ANON = process.env.H2H_ANON; const TOKEN = readFileSync(process.env.H2H_SUPP_TEST_TOKEN_FILE, 'utf8').trim();
const STATE = process.env.H2H_LIVE_STATE || '/home/claude/live-state.json';
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 2));
const base = { apikey: ANON, Authorization: 'Bearer ' + ANON, Origin: 'https://hearts25.com' };
const post = (p, body, extra = {}) => fetch(E + '/' + p, { method: 'POST', headers: { ...base, 'Content-Type': 'application/json', ...extra }, body: JSON.stringify(body) });
const testHeader = { 'x-h2h-supplemental-test': TOKEN };
const PARENT = 'justin.landes+zztest@gmail.com';
const joaquin = { childFirst: 'ZZTEST-Joaquín', childLast: 'ZZTEST-Dúbois-Ibáñez', childDob: '2022-08-15', reference: 'H2H-20261204-AB94A63D',
  parentName: 'ZZTEST Padre Prueba', parentRel: 'Padre (prueba sintética)', parentEmail: PARENT, parentPhone: '216-555-0142' };
const sig = name => ({ name, method: 'typed', typedAck: true });
const show = async (label, r) => { const j = await r.json().catch(() => ({})); console.log(label, r.status, JSON.stringify(j)); return j; };
const mode = process.argv[2];

if (mode === 'probe') {
  await show('no token (public):', await post('supplemental/submit', { v: 'SUPP-2026.12-R1' }));
  await show('wrong token:', await post('supplemental/submit', {}, { 'x-h2h-supplemental-test': '0'.repeat(64) }));
  const nonTest = { v: 'SUPP-2026.12-R1', key: randomUUID(), form: 'transition-within-center', mode: 'online', lang: 'en',
    identity: { ...joaquin, reference: '', parentEmail: 'not-a-test-recipient@example.com', parentName: 'ZZTEST Parent' }, answers: { reason: 'ZZTEST synthetic' },
    signature: sig('ZZTEST Parent'), authority: true, accuracy: true, documents: [] };
  await show('valid token, non-test recipient:', await post('supplemental/submit', nonTest, testHeader));
}

if (mode === 'A') { // Tests A + D: Spanish DCY 01236, verified synthetic child, clinician attachment
  const s = await (await post('upload/session', {})).json();
  const doc = await PDFDocument.create(); const f = await doc.embedFont(StandardFonts.Helvetica);
  const pg = doc.addPage([612, 792]);
  pg.drawText('ZZTEST - SYNTHETIC CLINICIAN INSTRUCTIONS - NOT A REAL MEDICAL DOCUMENT', { x: 40, y: 740, size: 11, font: f });
  pg.drawText('Heart to Heart live acceptance test, 2026-12-06. No real child or clinician.', { x: 40, y: 715, size: 10, font: f });
  const bytes = Buffer.from(await doc.save({ useObjectStreams: false }));
  const up = await fetch(E + '/upload/file', { method: 'POST', headers: { ...base, 'Content-Type': 'application/octet-stream', 'x-upload-token': s.token, 'x-upload-category': 'health-care-plan', 'x-upload-name': encodeURIComponent('ZZTEST_instrucciones_sinteticas.pdf') }, body: bytes });
  const u = await show('upload:', up);
  const body = { v: 'SUPP-2026.12-R1', key: randomUUID(), form: 'dcy-01236', mode: 'online', lang: 'es', identity: joaquin,
    answers: { clinicianAttached: true,
      conditions: [{ name: 'ZZTEST asma sintética', signs: 'Tos y silbido al jugar (dato de prueba).', avoidNA: true, care: 'Usar el inhalador; esperar 20 minutos.', actions: ['call911', 'callParent'], evac: 'Llevar el inhalador en la mochila de evacuación.', needsMed: 'yes' }],
      medsRequested: 'yes', weight: '18 kg', instructionsNA: true, unavailable: 'Llamar a la familia de inmediato.',
      medications: [{ name: 'ZZTEST Albuterol 90 mcg', dosage: '2 inhalaciones', symptoms: true }], attest: ['info'] },
    signature: sig(joaquin.parentName), authority: true, accuracy: true, uploadToken: s.token, documents: [{ id: u.id }] };
  const j = await show('submit A:', await post('supplemental/submit', body, testHeader));
  state.A = { reference: j.reference, body, uploadId: u.id }; save();
}

if (mode === 'B') { // Test B: reference that does not verify -> Supplemental Files (SYNTHETIC TESTS)/YYYY/Month, RECONCILE
  const body = { v: 'SUPP-2026.12-R1', key: randomUUID(), form: 'transition-out-of-center', mode: 'online', lang: 'en',
    identity: { childFirst: 'ZZTEST-Unmatched', childLast: 'ZZTEST-Sample', childDob: '2021-01-02', reference: 'H2H-20261206-0000FFFF',
      parentName: 'ZZTEST Parent', parentRel: 'Parent (synthetic test)', parentEmail: PARENT, parentPhone: '216-555-0143' },
    answers: { reason: 'ZZTEST synthetic acceptance test — not a real withdrawal.', lastDay: '2027-01-29' },
    signature: sig('ZZTEST Parent'), authority: true, accuracy: true, documents: [] };
  const j = await show('submit B:', await post('supplemental/submit', body, testHeader));
  state.B = { reference: j.reference, body }; save();
}

if (mode === 'C') { // Test C: retry A and B with the same one-time keys
  for (const k of ['A', 'B']) await show('retry ' + k + ':', await post('supplemental/submit', state[k].body, testHeader));
}
