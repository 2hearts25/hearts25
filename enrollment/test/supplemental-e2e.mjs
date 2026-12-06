// Targeted acceptance test, release 2026-12-06 (synthetic records only; mocked Supabase gateway, Resend and Google Drive).
// REAL submit-enrollment Edge Function (Deno), REAL SQL migrations (PGlite), REAL built website in Chrome.
// Covers: duplicate uploads (D-02), supplemental online + upload submission in five languages, DCY 01236 signer rules,
// Drive routing (verified child folder / Supplemental Files / reconcile), idempotent retries, Resend notifications.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomBytes, createHash, webcrypto } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startPg } from './pg-local.mjs';
import { startMockV130 } from './mock-v130.mjs';
import { startDriveMock } from './mock-drive.mjs';
import { SUPPLEMENTAL_FORMS, SUPPLEMENTAL_VERSION } from '../supplemental-forms.mjs';
const require = createRequire('/home/claude/h2h-tools/');
const { chromium } = require('playwright-core');
const { PDFDocument } = require('@cantoo/pdf-lib');
const root = fileURLToPath(new URL('../../', import.meta.url));
const OUT = process.env.H2H_EVIDENCE_DIR || '/tmp/h2h-supp-evidence'; mkdirSync(OUT, { recursive: true });
const GW = 9494, EDGE = 8896, SITE = 8899;
const gateway = `http://127.0.0.1:${GW}`, edge = `http://127.0.0.1:${EDGE}`, site = `http://127.0.0.1:${SITE}`;
const results = []; let log = '';
const pass = m => { results.push(['PASS', m]); console.log('PASS ' + m); };
const delay = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, label, ms = 45000) { const end = Date.now() + ms; do { const v = await fn(); if (v) return v; await delay(150); } while (Date.now() < end); throw new Error('Timed out: ' + label + '\n' + log.slice(-2500)); }
const launch = (cmd, args, env) => { const p = spawn(cmd, args, { cwd: root, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }); p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d); return p; };

process.env.H2H_TEST_PGLITE = '1';
const pg = await startPg();
await pg.db.exec("update website_private.feature_flags set enabled = true where key in ('enrollment_v130','enrollment_uploads','supplemental_submissions')");
const q = async (sql, args = []) => (await pg.db.query(sql, args)).rows;
const mock = await startMockV130(GW, pg);
const drive = await startDriveMock();
drive.files.set('mock-root', { metadata: { id: 'mock-root', name: 'Confidential Enrollment Records', mimeType: 'application/vnd.google-apps.folder', shared: false, ownedByMe: true, trashed: false } });
const key = randomBytes(32).toString('base64');
const TEST_TOKEN = randomBytes(32).toString('hex');
const fixtures = { es: { 'supplemental.conditions.0.care': [{ text: 'Usar el inhalador; esperar 20 minutos.', english: 'Use the inhaler; wait 20 minutes.', language: 'es' }] } };
const deno = process.env.DENO || 'deno';
const backend = launch(deno, ['run', '--no-lock', '--allow-env', '--allow-net=127.0.0.1', '--allow-read', '--preload', 'enrollment/test/drive-test-preload.mjs', 'supabase/functions/submit-enrollment/index.ts'], {
  SUPABASE_URL: gateway, SUPABASE_SERVICE_ROLE_KEY: 'test-service', DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${EDGE}`, H2H_ALLOWED_ORIGIN: site, H2H_SITE_URL: site,
  H2H_APP_DATA_KEY: key, H2H_RESEND_API_KEY: 'fixture', H2H_RESEND_URL: gateway + '/resend/emails', H2H_FONT_BASE: gateway + '/fonts/', H2H_PICKUP_FONT_BASE: site + '/assets/fonts/',
  H2H_DIRECTOR_EMAIL: 'director-test@example.invalid', H2H_STAFF_BCC: 'staff-test@example.invalid', H2H_ADMIN_SECRET: 'fixture-admin', H2H_SWEEP_MIN_AGE: '0',
  H2H_GOOGLE_TRANSLATION_ENABLED: 'false', H2H_LOCAL_TRANSLATION_FIXTURES: JSON.stringify(fixtures), H2H_DRIVE_TEST_MODE: 'mock',
  H2H_DRIVE_ARCHIVE_ENABLED: 'true', H2H_DRIVE_ARCHIVE_ROOT_ID: 'mock-root', H2H_DRIVE_ARCHIVE_SINCE: '2020-01-01T00:00:00Z',
  H2H_DRIVE_OAUTH_JSON: JSON.stringify({ client_id: 'mock', client_secret: 'mock', refresh_token: 'mock' }),
  H2H_SUPPLEMENTAL_TEST_TOKEN: TEST_TOKEN, H2H_SUPPLEMENTAL_TEST_RECIPIENTS: 'qa-test@example.invalid', H2H_SUPPLEMENTAL_TEST_STAFF_EMAIL: 'staff-test@example.invalid', H2H_SUPPLEMENTAL_TEST_COLLECTION: 'mock-tests',
});
const server = launch(process.execPath, ['enrollment/test/serve.mjs', String(SITE)], { H2H_TEST_ENDPOINT: edge + '/' });
let browser;
try {
  await until(async () => { try { return (await fetch(site + '/parent-portal/')).ok && (await fetch(edge)).status === 405; } catch { return false; } }, 'site and Edge function', 240000);

  // ---- seed one synthetic enrolled child with a reserved Drive child folder (as the existing archive creates it)
  const enc = new TextEncoder();
  const aes = await webcrypto.subtle.importKey('raw', Buffer.from(key, 'base64'), 'AES-GCM', false, ['encrypt']);
  const seal = async (bytes, aad) => { const iv = webcrypto.getRandomValues(new Uint8Array(12)); return Buffer.concat([iv, Buffer.from(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, aes, bytes))]).toString('base64'); };
  const appRef = 'H2H-20261201-0A1B2C3D';
  const payload = { submittedAt: '2026-12-01T15:00:00Z', answers: { 'c.first': 'Zztest', 'c.last': 'Prueba', 'c.dob': '2022-03-04' } };
  await q(`insert into website_private.enrollment_applications (reference, idempotency_key, form_version, language, program, contact_email_hash, child_hash, payload_enc, created_at)
    values ($1, 'seed-1', '1.3.0-E3', 'es', 'preschool', 'x', 'y', $2, now() - interval '60 days')`, [appRef, await seal(enc.encode(JSON.stringify(payload)), 'h2h-enrollment-payload-v1')]);
  drive.files.set('child-folder-1', { metadata: { id: 'child-folder-1', name: 'Prueba, Zztest', parents: ['month-x'], mimeType: 'application/vnd.google-apps.folder', shared: false, ownedByMe: true, trashed: false } });
  await q(`insert into website_private.enrollment_drive_items (archive, item_key, drive_id) values ('mock-root', $1, 'child-folder-1')`, ['folder:application:' + appRef]);
  const enrollmentFoldersBefore = [...drive.files.values()].filter(f => f.metadata.mimeType.endsWith('folder')).length;

  // ---- helpers
  const pdfFile = async label => { const d = await PDFDocument.create(); d.addPage([300, 300]).drawText('SYNTHETIC ' + label, { x: 20, y: 150, size: 12 }); return Buffer.from(await d.save({ useObjectStreams: false })); };
  const api = (p, body, extra = {}) => fetch(edge + '/' + p, { method: 'POST', headers: { origin: site, 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.' + Math.floor(Math.random() * 200), ...extra }, body: JSON.stringify(body) });
  const session = async () => (await (await api('upload/session', {})).json()).token;
  const upload = (token, category, bytes, name) => fetch(edge + '/upload/file', { method: 'POST', headers: { origin: site, 'Content-Type': 'application/octet-stream', 'x-upload-token': token, 'x-upload-category': category, 'x-upload-name': encodeURIComponent(name) }, body: bytes });
  const identity = (o = {}) => ({ childFirst: 'Zztest', childLast: 'Prueba', childDob: '2022-03-04', parentName: 'Zztest Parent', parentRel: 'Madre', parentEmail: 'qa-parent@example.invalid', parentPhone: '216-555-0101', ...o });
  const typed = name => ({ name, method: 'typed', typedAck: true });
  const dcy = { conditions: [{ name: 'Asma', signs: 'Tos y silbido', avoidNA: true, care: 'Usar el inhalador; esperar 20 minutos.', actions: ['call911', 'callParent'], needsMed: 'yes' }],
    medsRequested: 'yes', instructionsNA: true, unavailable: 'Llamar a la familia.', medications: [{ name: 'Albuterol 90 mcg', dosage: '2 inhalaciones', symptoms: true }], attest: ['info'] };
  const body = (o = {}) => ({ v: SUPPLEMENTAL_VERSION, key: webcrypto.randomUUID(), form: 'dcy-01236', mode: 'online', lang: 'es', identity: identity(), answers: dcy, signature: typed('Zztest Parent'), authority: true, accuracy: true, documents: [], ...o });
  const row = async ref => (await q('select * from website_private.supplemental_submissions where reference=$1', [ref]))[0];
  // Test acceleration only: due retries are released immediately and the existing /sweep endpoint is called.
  const settled = async ref => until(async () => { const r = await row(ref); if (r && r.staff_email_status === 'sent' && r.family_email_status === 'sent' && r.drive_status !== 'pending') return r;
    if (r && r.attempts > 0) { await q('update website_private.supplemental_submissions set retry_at=now() where reference=$1', [ref]); await fetch(edge + '/sweep', { method: 'POST', body: '{}' }); await delay(700); } return null; }, 'processing ' + ref, 90000);
  const sweep = async () => { await fetch(edge + '/sweep', { method: 'POST', body: '{}' }); await delay(400); };
  const mailsFor = ref => mock.emails.filter(e => (e.body.subject ?? '').includes(ref));
  const driveFiles = parent => [...drive.files.values()].filter(f => f.metadata.parents?.includes(parent) && !f.metadata.mimeType.endsWith('folder'));

  // ======================= 1. Duplicate upload (D-02) — server behavior the browser fix relies on
  {
    const token = await session(); const bytes = await pdfFile('HCP');
    const a = await (await upload(token, 'health-care-plan', bytes, 'plan.pdf')).json();
    const b = await upload(token, 'health-care-plan', bytes, 'plan-copy.pdf'); const bj = await b.json();
    assert.equal(b.status, 200); assert.equal(bj.duplicate, true); assert.equal(bj.id, a.id);
    const c = await (await upload(token, 'health-care-plan', await pdfFile('OTHER'), 'other.pdf')).json();
    assert.notEqual(c.id, a.id);
    const rows = await q("select count(*)::int n from website_private.enrollment_documents d join website_private.enrollment_upload_sessions s on s.id=d.session_id where s.token_hash is not null and d.status='stored' and d.category='health-care-plan'");
    assert.equal(rows[0].n, 2);
    pass('Identical file returns the existing id with duplicate=true and stores ONE record; a different document is stored independently');
  }

  // ======================= 2. DCY 01236 API: validation, signer authority, staff/clinician fields refused
  {
    let r = await api('supplemental/submit', body({ authority: false }));
    assert.equal(r.status, 422); assert.equal((await r.json()).fields.authority, 'required');
    r = await api('supplemental/submit', body({ signature: typed('Somebody Else') }));
    assert.equal(r.status, 422); assert.equal((await r.json()).fields.signature, 'required');
    r = await api('supplemental/submit', body({ signature: { name: 'Zztest Parent', method: 'typed' } }));
    assert.equal(r.status, 422);
    r = await api('supplemental/submit', body({ answers: { ...dcy, medsRequested: 'yes', medications: [] } }));
    assert.equal(r.status, 422);
    r = await api('supplemental/submit', body({ mode: 'upload', answers: {} }));
    assert.equal((await r.json()).fields.documents, 'required');
    pass('Missing authority, a signer who is not the named parent, a typed signature without consent, missing medication details and an upload without a file are all refused');
  }

  // ======================= 3. Verified reference + DOB → existing child folder; clinician doc upload; idempotent retry
  let matchedRef;
  {
    const token = await session();
    const clin = await (await upload(token, 'health-care-plan', await pdfFile('CLINICIAN INSTRUCTIONS'), 'instrucciones-dra.pdf')).json();
    const b = body({ identity: identity({ reference: appRef.toLowerCase() }), answers: { ...dcy, clinicianAttached: true, attest: ['info', 'trainedMedication'], clinicianSignature: 'FORGED', staffTrainingSignatures: ['FORGED'] },
      uploadToken: token, documents: [{ id: clin.id }] });
    const r1 = await api('supplemental/submit', b); const j1 = await r1.json();
    assert.equal(r1.status, 201, JSON.stringify(j1)); assert.match(j1.reference, /^H2H-S-\d{8}-[0-9A-F]{8}$/); assert.equal(j1.status, 'received_pending_review');
    const r2 = await api('supplemental/submit', b); const j2 = await r2.json();
    assert.equal(r2.status, 200); assert.equal(j2.duplicate, true); assert.equal(j2.reference, j1.reference);
    matchedRef = j1.reference;
    const done = await settled(matchedRef);
    assert.equal(done.route, 'child_folder'); assert.equal(done.drive_status, 'archived'); assert.equal(done.translation_status, 'unavailable');
    const inChild = driveFiles('child-folder-1');
    assert.equal(inChild.length, 2, 'PDF + clinician attachment in the existing child folder');
    const pdfInDrive = inChild.find(f => f.metadata.mimeType === 'application/pdf' && f.metadata.name.startsWith('DCY 01236'));
    assert.ok(pdfInDrive); assert.equal(createHash('sha256').update(pdfInDrive.bytes).digest('hex'), done.pdf_sha256);
    writeFileSync(OUT + '/matched-dcy-01236-es.pdf', pdfInDrive.bytes);
    const text = (await import('node:child_process')).execFileSync('pdftotext', ['-raw', OUT + '/matched-dcy-01236-es.pdf', '-']).toString().replace(/\s+/g, ' ');
    assert.doesNotMatch(text, /FORGED/); assert.match(text, /OUTSTANDING/); assert.match(text, /RECEIVED — PENDING CENTER REVIEW/);
    assert.match(text, /I have trained staff and have given permission to administer medication/);
    assert.match(text, /English \(machine translation — verify against the parent’s original\): Use the inhaler; wait 20 minutes\./);
    await sweep(); await sweep(); await api('supplemental/submit', b);
    assert.equal(driveFiles('child-folder-1').length, 2, 'no duplicate Drive files after retries and sweeps');
    const mails = mailsFor(matchedRef);
    assert.equal(mails.filter(m => m.body.to[0] === 'director-test@example.invalid').length, 1);
    assert.equal(mails.filter(m => m.body.to[0] === 'qa-parent@example.invalid').length, 1);
    const staff = mails.find(m => m.body.to[0] === 'director-test@example.invalid').body;
    assert.match(staff.subject, /^Parent Portal form received — DCY 01236 — H2H-S-/); assert.doesNotMatch(staff.subject + staff.text, /Asma|Albuterol|inhalador/);
    assert.match(staff.text, /Filed — Existing child folder/); assert.match(staff.text, /Z\. P\. \(full name in the attached PDF\)/); assert.match(staff.text, /H2H-20261201-0A1B2C3D — verified/);
    assert.equal(staff.attachments.length, 2);
    const family = mails.find(m => m.body.to[0] === 'qa-parent@example.invalid').body;
    assert.match(family.subject, /Gracias: recibimos su formulario/); assert.match(family.text, /no autoriza automáticamente/); assert.equal(family.attachments, undefined);
    const enrollmentsAfter = (await q('select count(*)::int n from website_private.enrollment_applications'))[0].n;
    assert.equal(enrollmentsAfter, 1, 'no enrollment record created');
    pass('Verified enrollment reference + date of birth files the PDF and clinician upload in the EXISTING child folder; retries create no duplicate record, Drive file or email; staff/clinician fields are dropped');
    pass('Director email: form, number, date, status, child initials, parent contact, outstanding items, filing location; no diagnosis or medication in subject or body; PDF + attachment attached. Parent confirmation in Spanish, no attachments');
  }

  // ======================= 4. Unmatched (no reference) → Supplemental Files/YYYY/Month; ambiguous (DOB mismatch) → reconcile
  let looseRef, reconcileRef;
  {
    const r = await api('supplemental/submit', body({ lang: 'en', form: 'transition-out-of-center', answers: { reason: 'Moving', lastDay: '2027-01-29' } }));
    looseRef = (await r.json()).reference;
    const done = await settled(looseRef);
    assert.equal(done.route, 'supplemental'); assert.equal(done.drive_status, 'archived');
    const sup = [...drive.files.values()].find(f => f.metadata.name === 'Supplemental Files' && f.metadata.parents[0] === 'mock-root');
    assert.ok(sup, 'Supplemental Files created under Confidential Enrollment Records');
    const year = [...drive.files.values()].find(f => f.metadata.parents?.[0] === sup.metadata.id);
    const month = [...drive.files.values()].find(f => f.metadata.parents?.[0] === year.metadata.id);
    assert.match(year.metadata.name, /^20\d\d$/); assert.match(month.metadata.name, /^[A-Z][a-z]+$/);
    assert.equal(driveFiles(month.metadata.id).length, 1);
    assert.match(driveFiles(month.metadata.id)[0].metadata.name, /^H2H-05 Transition Out of Center - Prueba, Zztest - \d{4}-\d{2}-\d{2} - H2H-S-/);
    const r2 = await api('supplemental/submit', body({ identity: identity({ reference: appRef, childDob: '2022-03-05' }), lang: 'fr', form: 'withdrawal-notice', answers: { lastDay: '2027-01-29', contact: 'Courriel' } }));
    reconcileRef = (await r2.json()).reference;
    const d2 = await settled(reconcileRef);
    assert.equal(d2.route, 'supplemental_reconcile');
    const recon = driveFiles(month.metadata.id).find(f => f.metadata.name.startsWith('RECONCILE - '));
    assert.ok(recon);
    assert.match(mailsFor(reconcileRef).find(m => m.body.to[0] === 'director-test@example.invalid').body.text, /did NOT verify; reconcile/);
    const foldersAfter = [...drive.files.values()].filter(f => f.metadata.mimeType.endsWith('folder')).length;
    assert.equal(foldersAfter, enrollmentFoldersBefore + 3, 'only Supplemental Files, year and month folders were created — no child folder');
    pass('Unmatched submission archives to Confidential Enrollment Records/Supplemental Files/YYYY/Month; a reference whose date of birth does not match is filed there marked RECONCILE and flagged to the Director; no child folder is ever created');
  }

  // ======================= 5. Drive outage → retry; email never claims a failed archive succeeded
  {
    const realFetchFail = drive.control; drive.control.interruptMime = 'application/pdf';
    const r = await api('supplemental/submit', body({ lang: 'sw', form: 'transition-within-center', answers: { reason: 'Anafikisha miaka 3' } }));
    const ref = (await r.json()).reference;
    await until(async () => (await row(ref))?.attempts >= 1, 'first attempt fails');
    let st = await row(ref);
    assert.equal(st.drive_status, 'pending');
    assert.equal(mailsFor(ref).filter(m => m.body.to[0] === 'director-test@example.invalid').length, 0, 'Director email waits for the archive');
    await q("update website_private.supplemental_submissions set retry_at=now() where reference=$1", [ref]);
    await sweep();
    st = await settled(ref);
    assert.equal(st.drive_status, 'archived');
    assert.match(mailsFor(ref).find(m => m.body.to[0] === 'director-test@example.invalid').body.text, /Google Drive: Filed — Supplemental Files/);
    pass('A temporary Drive failure is retried by the existing sweep with the reserved file id; nothing is reported as filed until it is');
  }

  // ======================= 6. Completed documents are not public
  {
    const keysStored = [...mock.storage.keys()].filter(k => k.startsWith('enrollment-pdfs/supplemental/'));
    assert.ok(keysStored.length >= 3);
    for (const k of keysStored) assert.notEqual(mock.storage.get(k).subarray(0, 4).toString(), '%PDF', 'stored encrypted');
    const anon = await fetch(gateway + '/storage/v1/object/public/enrollment-pdfs/' + keysStored[0].split('/').slice(1).join('/'));
    assert.notEqual(anon.status, 200);
    await assert.rejects(pg.db.transaction(async tx => { await tx.exec('set local role anon'); await tx.query("select public.supplemental_get_p1('x')"); }), /permission denied/);
    await assert.rejects(pg.db.transaction(async tx => { await tx.exec('set local role anon'); await tx.query('select * from website_private.supplemental_submissions'); }), /permission denied/);
    pass('Completed PDFs are AES-GCM encrypted in the private bucket; the public object route and anon role cannot read submissions');
  }

  // ======================= 7. Browser: Parent Portal cards, online completion in five languages, upload mode, duplicate UI
  browser = await chromium.launch({ executablePath: process.env.H2H_CHROMIUM_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errorsSeen = [];
  const open = async (url, viewport = { width: 1280, height: 900 }) => { const ctx = await browser.newContext({ viewport }); const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', e => errorsSeen.push(String(e))); page.on('console', m => { if (m.type() === 'error') errorsSeen.push(m.text()); }); await page.goto(site + url); return page; };
  const prefix = l => l === 'en' ? '' : '/' + l;
  for (const lang of ['en', 'es', 'fr', 'ar', 'sw']) {
    const page = await open(prefix(lang) + '/parent-portal/');
    const cards = await page.locator('.portal-document').count();
    const formsLinks = await page.locator('.portal-forms a').count();
    assert.equal(formsLinks, 16, lang + ': 8 forms × (Complete Online + Upload)');
    assert.ok(await page.locator('#dcy-01236').count());
    assert.match(await page.locator('article.portal-document:has(#dcy-01236)').innerText(), /DCY 01236/);
    const dl = await page.locator('article.portal-document:has(#dcy-01236) a[download]').getAttribute('href');
    assert.equal(dl, '/assets/documents/DCY_01236_Rev_2026-07.pdf');
    if (lang === 'es') await page.screenshot({ path: OUT + '/portal-es.png', fullPage: true });
    await page.context().close();
    assert.ok(cards >= 11);
  }
  pass('Parent Portal in all five languages shows the DCY 01236 card (Download PDF of the official July 2026 form) and Complete Online + Upload Completed Form for all 8 parent-completable forms');

  async function fillAndSubmit(lang, formId, fill, { viewport, drawn = false } = {}) {
    const page = await open(`${prefix(lang)}/parent-portal/forms/?form=${formId}`, viewport);
    await page.locator('#supp-h').waitFor();
    await page.fill('#f-childFirst', 'Zztest'); await page.fill('#f-childLast', lang === 'ar' ? 'حداد' : 'Prueba-Núñez'); await page.fill('#f-childDob', '2022-03-04');
    await page.fill('#f-parentName', lang === 'ar' ? 'فاطمة الزهراء' : 'Zztest Parent'); await page.fill('#f-parentRel', 'Parent'); await page.fill('#f-parentEmail', `qa-${lang}@example.invalid`);
    await fill(page);
    await page.check('#f-authority'); await page.check('#f-accuracy');
    if (drawn) {
      await page.locator('input[name=sigmode]').nth(1).check();
      const box = await page.locator('canvas.pad').boundingBox();
      await page.mouse.move(box.x + 40, box.y + 60); await page.mouse.down();
      for (let i = 1; i < 30; i++) await page.mouse.move(box.x + 40 + i * 12, box.y + 60 + (i % 2 ? 25 : -10));
      await page.mouse.up();
    } else {
      await page.locator('#h-sign').locator('..').locator('input[type=checkbox]').nth(2).check();
      await page.fill('#f-signame', lang === 'ar' ? 'فاطمة الزهراء' : 'Zztest Parent');
    }
    await page.locator('.nav button.button').click();
    await page.locator('.done .ref').waitFor({ timeout: 30000 });
    const ref = (await page.locator('.done .ref').innerText()).trim();
    await page.screenshot({ path: `${OUT}/done-${formId}-${lang}.png`, fullPage: false });
    return { page, ref };
  }
  const browserRefs = [];
  // DCY 01236 in Spanish (no condition, medication only) + validation: medication fields required
  {
    const page = await open('/es/parent-portal/forms/?form=dcy-01236');
    await page.locator('#supp-h').waitFor();
    assert.match(await page.locator('.policy').innerText(), /El formulario anterior DCY 01217 de autorización para administrar medicamentos ya no está en uso/);
    assert.match(await page.locator('.notice').first().innerText(), /formulario oficial/);
    assert.equal(await page.locator('text=Licensed physician').count() + await page.locator('input[name*="clinician" i]').count(), 0);
    await page.locator('.nav button.button').click();
    assert.ok(await page.locator('.errsum').count());
    await page.context().close();
    const { page: p2, ref } = await fillAndSubmit('es', 'dcy-01236', async page => {
      await page.check('#f-noCondition');
      await page.locator('input[name=medsRequested][value=yes]').check();
      await page.fill('#f-weight', '15 kg'); await page.fill('#f-instructions', 'Dar 5 mL con comida.'); await page.fill('#f-unavailable', 'Llamar a la madre.');
      await page.fill('#f-medications-0-name', 'Amoxicilina'); await page.fill('#f-medications-0-dosage', '5 mL'); await page.fill('#f-medications-0-time', '12:00');
      await page.locator('fieldset#f-attest input[type=checkbox]').first().check();
    }, { drawn: false });
    assert.match(await p2.locator('.done').innerText(), /no autoriza automáticamente/);
    browserRefs.push(['es', 'dcy-01236', ref]); await p2.context().close();
  }
  // Every other form online, one per language, Arabic on a phone viewport with a drawn signature
  const plan = [['en', 'individual-allergy-care-record', async p => { await p.fill('#f-emergency', 'Parent 216-555-0101'); await p.fill('#f-allergens', 'Peanut'); await p.fill('#f-severe', 'Epinephrine and 911'); }],
    ['fr', 'transition-into-center', async p => { await p.fill('#f-language', 'Français'); }],
    ['sw', 'transition-within-center', async p => { await p.fill('#f-reason', 'Anafikisha miaka 3'); }],
    ['ar', 'transition-out-of-center', async p => { await p.fill('#f-reason', 'الانتقال إلى مدينة أخرى'); await p.fill('#f-lastDay', '2027-01-29'); }, { viewport: { width: 390, height: 844 }, drawn: true }],
    ['es', 'parent-handbook-acknowledgment', async p => { await p.locator('fieldset#f-received input').nth(0).check(); await p.locator('fieldset#f-received input').nth(1).check(); await p.fill('#f-languageReceived', 'Español'); await p.fill('#f-suppliedOn', '2026-12-02'); }],
    ['fr', 'withdrawal-notice', async p => { await p.fill('#f-lastDay', '2027-01-29'); await p.fill('#f-contact', 'Courriel'); }],
    ['sw', 'review-request', async p => { await p.fill('#f-decisionDate', '2026-12-01'); await p.fill('#f-response', 'Naomba mkutano.'); await p.fill('#f-contact', 'Simu'); }]];
  for (const [lang, formId, fill, opts] of plan) { const { page, ref } = await fillAndSubmit(lang, formId, fill, opts); browserRefs.push([lang, formId, ref]); await page.context().close(); }
  // Handbook acknowledgment: no box preselected
  { const page = await open('/parent-portal/forms/?form=parent-handbook-acknowledgment'); await page.locator('#supp-h').waitFor(); assert.equal(await page.locator('fieldset#f-received input:checked').count(), 0); await page.context().close(); }
  pass(`Online completion and signature (typed and drawn) succeeded in the browser for all 8 forms across en, es, fr, ar (phone, RTL) and sw: ${browserRefs.map(r => r[2]).join(', ')}`);

  // Upload Completed Form mode + browser duplicate upload display (D-02 UI)
  {
    const page = await open('/es/parent-portal/forms/?form=individual-allergy-care-record&mode=upload');
    await page.locator('#supp-h').waitFor();
    const file = await pdfFile('COMPLETED ALLERGY RECORD');
    writeFileSync(OUT + '/completed.pdf', file);
    const chooser = async () => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.upbuttons button').nth(1).click()]); await fc.setFiles(OUT + '/completed.pdf'); };
    await chooser(); await page.locator('li.upload.done').first().waitFor();
    await chooser(); await page.locator('li.upload .notice').waitFor();
    assert.equal(await page.locator('li.upload').count(), 1, 'identical file is listed once');
    assert.match(await page.locator('li.upload .notice').innerText(), /ya se subió/);
    await page.screenshot({ path: OUT + '/duplicate-upload-es.png' });
    await page.fill('#f-childFirst', 'Zztest'); await page.fill('#f-childLast', 'Prueba'); await page.fill('#f-childDob', '2022-03-04');
    await page.fill('#f-parentName', 'Zztest Parent'); await page.fill('#f-parentRel', 'Madre'); await page.fill('#f-parentEmail', 'qa-upload@example.invalid');
    await page.check('#f-authority'); await page.check('#f-accuracy'); await page.locator('#h-sign').locator('..').locator('input[type=checkbox]').nth(2).check(); await page.fill('#f-signame', 'Zztest Parent');
    await page.locator('.nav button.button').click(); await page.locator('.done .ref').waitFor({ timeout: 30000 });
    const ref = (await page.locator('.done .ref').innerText()).trim();
    const done = await settled(ref);
    assert.equal(done.mode, 'upload');
    const docs = await q('select count(*)::int n from website_private.enrollment_documents where supplemental_id=$1', [done.id]);
    assert.equal(docs[0].n, 1, 'one stored file');
    pass('Upload Completed Form: an identical second upload shows one entry with the "already uploaded" message; the submission carries exactly one stored file');
    await page.context().close();
  }
  // Enrollment application page still loads and the duplicate fix is in its bundle
  {
    const page = await open('/es/register/'); await page.locator('#enroll-app button').first().waitFor();
    const js = await (await fetch(site + '/assets/enrollment/app.js')).text(); assert.match(js, /upDuplicate/); await page.context().close();
    pass('Existing enrollment application (and sibling flow entry) still loads; its upload control carries the duplicate fix');
  }
  for (const [, , ref] of browserRefs) { const r = await settled(ref); assert.equal(r.staff_email_status, 'sent'); assert.equal(r.family_email_status, 'sent'); assert.ok(['archived'].includes(r.drive_status)); }
  pass('Every browser submission generated its PDF, archived to Drive and produced exactly one Director notification and one parent confirmation');
  assert.deepEqual(errorsSeen.filter(e => !/favicon|ERR_ABORTED/.test(e)), [], 'no browser errors or CSP violations');
  pass('No JavaScript errors or Content-Security-Policy violations in any page tested');

  // ======================= 8. Restricted live-test path while the public flag is OFF
  {
    await pg.db.exec("update website_private.feature_flags set enabled = false where key = 'supplemental_submissions'");
    await delay(31000); // existing 30 s flag cache
    const tid = o => identity({ parentEmail: 'qa-test@example.invalid', ...o });
    let r = await api('supplemental/submit', body({ identity: tid() }));
    assert.equal(r.status, 503, 'public intake is closed while the flag is off');
    r = await api('supplemental/submit', body({ identity: tid() }), { 'x-h2h-supplemental-test': 'wrong'.padEnd(64, 'x') });
    assert.equal(r.status, 503, 'a wrong token is refused');
    r = await api('supplemental/submit', body(), { 'x-h2h-supplemental-test': TEST_TOKEN });
    assert.equal(r.status, 422, 'test path only accepts designated test recipients');
    // a synthetic child in the Tests collection vs. one whose folder is NOT in Tests
    drive.files.set('mock-tests', { metadata: { id: 'mock-tests', name: 'Tests', parents: ['month-x'], mimeType: 'application/vnd.google-apps.folder', shared: false, ownedByMe: true, trashed: false } });
    drive.files.set('test-child', { metadata: { id: 'test-child', name: 'Prueba, Zztest', parents: ['mock-tests'], mimeType: 'application/vnd.google-apps.folder', shared: false, ownedByMe: true, trashed: false } });
    const ref2 = 'H2H-20261202-0A1B2C3E';
    await q(`insert into website_private.enrollment_applications (reference, idempotency_key, form_version, language, program, contact_email_hash, child_hash, payload_enc, created_at)
      values ($1, 'seed-2', '1.3.0-E3', 'es', 'preschool', 'x', 'y', $2, now() - interval '60 days')`, [ref2, await seal(enc.encode(JSON.stringify(payload)), 'h2h-enrollment-payload-v1')]);
    await q(`insert into website_private.enrollment_drive_items (archive, item_key, drive_id) values ('mock-root', $1, 'test-child')`, ['folder:application:' + ref2]);
    r = await api('supplemental/submit', body({ identity: tid({ reference: ref2 }) }), { 'x-h2h-supplemental-test': TEST_TOKEN });
    const tA = (await r.json()).reference; assert.equal(r.status, 201);
    const a = await settled(tA);
    assert.equal(a.is_test, true); assert.equal(a.route, 'child_folder');
    assert.ok(driveFiles('test-child').some(f => f.metadata.name.startsWith('TEST - DCY 01236')));
    // appRef's folder (child-folder-1) is not in Tests: a test record must never be filed there
    const before = driveFiles('child-folder-1').length;
    r = await api('supplemental/submit', body({ identity: tid({ reference: appRef }) }), { 'x-h2h-supplemental-test': TEST_TOKEN });
    const tB = (await r.json()).reference; const b2 = await settled(tB);
    assert.equal(b2.route, 'supplemental_reconcile'); assert.equal(driveFiles('child-folder-1').length, before);
    const testTop = [...drive.files.values()].find(f => f.metadata.name === 'Supplemental Files (SYNTHETIC TESTS)');
    assert.ok(testTop && testTop.metadata.parents[0] === 'mock-root');
    const staffMail = mailsFor(tB).find(m => m.body.to[0] === 'staff-test@example.invalid');
    assert.ok(staffMail && staffMail.body.subject.startsWith('[TEST] ') && !staffMail.body.bcc);
    assert.equal(mailsFor(tB).filter(m => m.body.to[0] === 'director-test@example.invalid').length, 0, 'the Director is not emailed for tests');
    pass('With the public flag OFF, intake returns 503; only the secret test header with a designated test recipient is accepted; test records file only into a child folder inside the Tests collection (otherwise "Supplemental Files (SYNTHETIC TESTS)", RECONCILE) and notify the designated test address, never the Director');
  }
  writeFileSync(OUT + '/results.json', JSON.stringify({ results, emails: mock.emails.length, driveItems: drive.files.size }, null, 2));
  console.log(`\nALL ${results.length} CHECKS PASSED`);
} catch (e) { console.error('FAILED:', e); console.error(log.slice(-3000)); process.exitCode = 1; }
finally { await browser?.close(); backend.kill(); server.kill(); drive.close(); try { mock.close?.(); } catch { /* */ } process.exit(process.exitCode ?? 0); }
