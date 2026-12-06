// Synthetic render test for Parent Portal supplemental PDFs (all forms, five languages, mixed scripts). Writes samples if a folder is given.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { buildSupplementalPdf, supplementalFilename } from '../supplemental-pdf.mjs';
import { SUPPLEMENTAL_FORMS, validateSupplemental } from '../supplemental-forms.mjs';
const require = createRequire('/home/claude/h2h-tools/');
const pdf = require('@cantoo/pdf-lib'); const fontkit = require('@pdf-lib/fontkit');
const font = n => readFileSync(new URL('../../public/assets/fonts/' + n, import.meta.url));
const fonts = { notoRegular: font('NotoSans-Regular.subset.ttf'), notoBold: font('NotoSans-Bold.subset.ttf'), cairoRegular: font('Cairo-Regular.subset.ttf'), cairoBold: font('Cairo-Bold.subset.ttf') };
const out = process.argv[2]; if (out) mkdirSync(out, { recursive: true });
const png = readFileSync(new URL('./sig-sample.png', import.meta.url));
const text = bytes => { const p = '/tmp/supp-' + Math.random() + '.pdf'; writeFileSync(p, bytes); return execFileSync('pdftotext', ['-raw', p, '-']).toString(); };
const identity = lang => ({ childFirst: lang === 'ar' ? 'أمينة' : 'José', childLast: lang === 'ar' ? 'حداد' : 'Núñez-Prueba', childDob: '2022-03-04', reference: '',
  parentName: lang === 'ar' ? 'فاطمة الزهراء' : 'Leonor Núñez', parentRel: lang === 'es' ? 'Madre' : 'Mother', parentEmail: 'qa-parent@example.invalid', parentPhone: '216-555-0101' });
const answers = {
  'dcy-01236': { conditions: [{ name: 'Asma (العربية مخلوطة)', signs: 'Tos, silbido; ¿falta de aire?', avoidNA: true, care: 'Usar el inhalador 2 inhalaciones; «esperar» 20 minutos.', actions: ['call911', 'callParent', 'other'], actionsOther: 'Llamar a la Dra. Ríos', evac: 'Llevar el inhalador.', needsMed: 'yes' }],
    medsRequested: 'yes', weight: '15 kg', instructionsNA: true, unavailable: 'Llamar a la familia de inmediato.', medications: [{ name: 'Albuterol 90 mcg', dosage: '2 inhalaciones', symptoms: true }], validFrom: '2026-12-07', attest: ['info'],
    clinicianSignature: 'FORGED', staffTrained: true },
  'individual-allergy-care-record': { classroom: 'Preescolar', emergency: 'Leonor 216-555-0101', allergens: 'Cacahuate', severe: 'EpiPen y 911' },
  'transition-into-center': { start: '2027-01-04', language: 'Español', comfort: 'Canciones', supports: 'Siesta a las 12' },
  'transition-within-center': { reason: 'Cumple 3 años' },
  'transition-out-of-center': { reason: 'Mudanza', lastDay: '2027-01-29', receiving: 'Escuela Lincoln', referrals: 'Sí, autorizo transferir el expediente' },
  'parent-handbook-acknowledgment': { received: ['handbook', 'appendixC'], languageReceived: 'Español', suppliedOn: '2026-12-02' },
  'withdrawal-notice': { lastDay: '2027-01-29', contact: 'Correo electrónico', reason: 'Mudanza' },
  'review-request': { decisionDate: '2026-12-01', response: 'Solicito una reunión.', contact: 'Teléfono' },
};
let n = 0;
for (const form of Object.values(SUPPLEMENTAL_FORMS)) for (const lang of ['en', 'es', 'fr', 'ar', 'sw']) for (const mode of ['online', 'upload']) {
  const v = validateSupplemental(form, mode, identity(lang), answers[form.id]);
  assert.ok(v.ok, form.id + ' ' + JSON.stringify(v.errors));
  assert.equal(v.clean.clinicianSignature, undefined); assert.equal(v.clean.staffTrained, undefined);
  const submission = { formId: form.id, identity: v.identity, answers: v.clean, mode, language: lang, reference: 'H2H-S-20261206-0000ABCD', submittedAt: '2026-12-07T03:30:00Z',
    signature: { name: v.identity.parentName, method: lang === 'fr' ? 'drawn' : 'typed', png: lang === 'fr' ? png : undefined },
    attachments: mode === 'upload' ? [{ name: 'formulario.pdf', mime: 'application/pdf', bytes: 2048, sha256: 'a'.repeat(64) }] : [], route: 'Supplemental Files (unmatched)' };
  const r = await buildSupplementalPdf({ lib: { ...pdf, fontkit }, fonts, submission, translations: lang === 'en' ? {} : { 'conditions.0.care': 'Use the inhaler 2 puffs; "wait" 20 minutes.' } });
  assert.equal(r.missingGlyphs, 0, form.id + ' ' + lang);
  const t = text(r.bytes).replace(/\s+/g, ' ');
  assert.match(t, /RECEIVED — PENDING CENTER REVIEW/);
  assert.match(t, /Submitted Dec 6, 2026, 10:30 PM ET/, 'Eastern time');
  assert.doesNotMatch(t, /FORGED/);
  if (form.id === 'dcy-01236' && mode === 'online') { assert.match(t, /OUTSTANDING/); assert.match(t, /Documentation of administration/i); assert.match(t, /does not authorize medication administration/); }
  if (lang === 'es' && mode === 'online' && form.id === 'dcy-01236') assert.match(t, /Usar el inhalador 2 inhalaciones; «esperar» 20 minutos\./);
  if (out && (mode === 'online' || form.id === 'dcy-01236')) writeFileSync(`${out}/${form.id}-${lang}-${mode}.pdf`, r.bytes);
  n++;
}
assert.equal(supplementalFilename({ form: SUPPLEMENTAL_FORMS['dcy-01236'], reference: 'H2H-S-20261206-0000ABCD', childLast: 'Núñez', childFirst: 'José', submittedAt: '2026-12-07T03:30:00Z', reconcile: true }),
  'RECONCILE - DCY 01236 Health Care Plan & Medication Authorization - Núñez, José - 2026-12-06 - H2H-S-20261206-0000ABCD.pdf');
console.log('PASS supplemental PDFs:', n, 'renders across', Object.keys(SUPPLEMENTAL_FORMS).length, 'forms, 5 languages, online and upload; no missing glyphs; staff/clinician fields refused');
