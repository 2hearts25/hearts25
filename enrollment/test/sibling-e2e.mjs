import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { crc32 } from 'node:zlib';
import { startMockV130 } from './mock-v130.mjs';
import { startDriveMock } from './mock-drive.mjs';
import { checkSupportingArchive } from './supporting-archive-e2e.mjs';
import { sample130 } from './sample-data.mjs';
import { loadKeys, unseal, unb64 } from '../../supabase/functions/submit-enrollment/crypto.ts';
import { acceptedReference, IDLE_MS, reusableFamily, WARNING_MS } from '../sibling.mjs';
import { pickupAuthorizationScope } from '../core.mjs';
import { MAX_FILE_BYTES } from '../file-check.mjs';
import { siblingCopy } from '../sibling-copy.mjs';
import { CONTRACT, MULTILINGUAL_DOCUMENT_RECEIPT_VERSION, handbookReceipt, LIVE_R4_CONTRACT, PICKUP_AUTHORIZATION_VERSION, PRIOR_FORM_VERSION, documentReceipts, withdrawalEdition } from '../agreements.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { PDFDocument } = require('@cantoo/pdf-lib');
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const { getDocument } = await import(pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
const root = new URL('../../', import.meta.url);
const load = file => readFile(new URL(file, root), 'utf8');
const schema = JSON.parse(await load('enrollment/schema.json'));
const site = 'http://127.0.0.1:8899';
const edge = 'http://127.0.0.1:8894';
const gateway = 'http://127.0.0.1:9494';
const submitted = [];
const supportFixtures = new Map();
const reference = /^H2H-\d{8}-[0-9A-F]{8}$/;
const key = randomBytes(32).toString('base64');
const keys = await loadKeys(key);
const db = await PGlite.create({ extensions: { pgcrypto } });
let mock, drive, backend, server, browser;
let backendLog = '';
let intercept;

function pass(message) { console.log('PASS ' + message); }

async function until(read, label, timeout = 45000) {
  const deadline = Date.now() + timeout;
  do {
    const result = await read();
    if (result) return result;
    await delay(100);
  } while (Date.now() < deadline);
  throw new Error('Timed out waiting for ' + label + '\n' + backendLog.slice(-1500));
}

function launch(command, args, env) {
  const proc = spawn(command, args, { cwd: fileURLToPath(root), env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stdout.on('data', data => { backendLog += data; });
  proc.stderr.on('data', data => { backendLog += data; });
  proc.on('error', error => { backendLog += String(error); });
  return proc;
}

async function open(locale, viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const cdp = await context.newCDPSession(page);
  cdp.on('Runtime.exceptionThrown', ({ exceptionDetails: error }) => {
    backendLog += '\nRuntime: ' + (error.exception?.description ?? error.text) + ' at ' + error.url + ':' + (error.lineNumber + 1) + ':' + (error.columnNumber + 1);
  });
  await cdp.send('Runtime.enable');
  page.on('pageerror', error => { backendLog += '\nBrowser: ' + error.message; });
  page.on('console', message => {
    if (message.type() === 'error') backendLog += '\nBrowser console: ' + message.text();
  });
  await context.route('**/*', async route => {
    const request = route.request();
    const origin = new URL(request.url()).origin;
    if (![edge, site].includes(origin)) return route.abort();
    if (request.url() === edge + '/' && request.method() === 'POST') {
      submitted.push(request.postDataJSON());
      if (intercept) return intercept(route);
    }
    return route.continue();
  });
  await page.goto(site + (locale === 'en' ? '' : '/' + locale) + '/register/');
  await page.locator('#lang-sel').waitFor().catch(async error => {
    console.error('Enrollment root:', await page.locator('#enroll-app').textContent());
    throw error;
  });
  return { page, context };
}

const fieldId = path => '#f-' + path.replace(/[^\w]/g, '-');
async function fillField(page, field, val, path = field.id) {
  if (val === undefined || val === '' || field.t === 'upload') return;
  const target = fieldId(path);
  const locator = page.locator(target);
  if (path === 'nl.choice') return page.locator('#nl-' + val).check();
  if (field.t === 'radio') {
    if (await page.locator(target + '-' + val).count()) await page.locator(target + '-' + val).check();
  } else if (field.t === 'checks') {
    for (const value of val) if (await page.locator(target + '-' + value).count()) await page.locator(target + '-' + value).check();
  } else if (await locator.count()) {
    if (field.t === 'select' || field.t === 'state') await locator.selectOption(val);
    else if (field.t === 'check') await locator.setChecked(val);
    else if (field.t === 'textna' && val === 'N/A') await page.locator(target + '-na').check();
    else if (await locator.isEnabled() && await locator.inputValue() !== val) await locator.fill(val);
  }
}

async function fillStep(page, step, data) {
  for (const field of step.fields) {
    if (field.t !== 'rep') { await fillField(page, field, data[field.id]); continue; }
    const rows = data[field.id] || [];
    const repeater = page.locator('.repeater');
    if (!await repeater.count()) continue;
    while (await repeater.locator('.card').count() > rows.length) await repeater.locator('.card').last().getByRole('button').click();
    for (const [index, row] of rows.entries()) {
      if (await repeater.locator('.card').count() === index) await page.locator('.repeater + button').click();
      for (const column of field.f) await fillField(page, column, row[column.id], field.id + '[' + index + '].' + column.id);
    }
  }
}

const advance = page => page.locator('#enroll-app .nav button.button:not(.secondary)').first().click();
const selectStep = (page, title) => page.locator('#step-h').filter({ hasText: title });
const start = async page => advance(page);

function maxPng() {
  const base = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jef8AAAAASUVORK5CYII=', 'base64');
  const filler = Buffer.alloc(MAX_FILE_BYTES - base.length, 65);
  filler.writeUInt32BE(filler.length - 12, 0);
  filler.write('tEXtFixture\0', 4);
  filler.writeUInt32BE(crc32(filler.subarray(4, -4)), filler.length - 4);
  return Buffer.concat([base.subarray(0, -12), filler, base.subarray(-12)]);
}

async function fileFixture(page, child) {
  const document = await PDFDocument.create();
  document.addPage([300, 300]).drawText('Synthetic document for ' + child, { x: 10, y: 150, size: 12 });
  const file = Buffer.from(await document.save({ useObjectStreams: false }));
  const uploads = [{ name: 'fixture.pdf', mimeType: 'application/pdf', buffer: file }];
  if (child === 'Single') {
    document.addPage().drawText('Second file with the same name');
    uploads.push({ name: 'fixture.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await document.save({ useObjectStreams: false })) },
      { name: 'fixture.PNG', mimeType: 'image/png', buffer: maxPng() });
  }
  for (const [index, item] of uploads.entries()) {
    supportFixtures.set(createHash('sha256').update(item.buffer).digest('hex'), item);
    await page.locator('#f-up-immun input[type=file][multiple]').setInputFiles(item);
    const result = page.locator('#f-up-immun .upload.done, #f-up-immun .upload.failed').nth(index);
    await result.waitFor({ timeout: 30000 });
    assert.equal(await result.evaluate(node => node.classList.contains('done')), true, await result.textContent());
  }
  if (child === 'Single') {
    // D-02 (release 2026-12-06): an identical re-upload is listed once with an "already uploaded" message, so no second row
    // exists that could later be removed together with the shared file.
    await page.locator('#f-up-immun input[type=file][multiple]').setInputFiles(uploads[0]);
    await page.locator('#f-up-immun .upload .notice').waitFor({ timeout: 30000 });
    assert.equal(await page.locator('#f-up-immun .upload').count(), uploads.length);
    assert.equal(await page.locator('#f-up-immun .upload.done').count(), uploads.length);
  }
}

async function fillApplication(page, locale, data, { sibling = false, upload = false, inspect = () => {} } = {}) {
  const dictionary = (await import('../i18n/' + locale + '.mjs')).default;
  for (const step of schema.steps) {
    if (['intro', 'review', 'sign'].includes(step.id)) continue;
    const title = step.id === 'comms' ? dictionary.ui.cmHeading : step.id === 'pickup' ? dictionary.ui.pickupTitle : dictionary.steps[step.id];
    if (await page.locator('#step-h').textContent() !== title) continue;
    await inspect(step.id, 'before');
    if (step.id === 'media') await page.getByRole('heading', { name: dictionary.mediaConsent.title }).waitFor();
    await fillStep(page, step, data);
    await inspect(step.id, 'after');
    if (upload && step.id === 'docs') await fileFixture(page, data['c.first']);
    if (sibling) for (const checkbox of await page.locator('input[id^=confirm-]').all()) await checkbox.check();
    await advance(page);
    if (step.id === 'financial') assert.equal(await page.locator('#fin-continue, #fin-number').count(), 0);
    assert.equal(await page.locator('#errsum').count(), 0, step.id + ' unexpectedly had validation errors');
  }
  await selectStep(page, dictionary.steps.review).waitFor();
  await advance(page);
  const signer = page.locator('#sn-parent1');
  await signer.waitFor();
  if (sibling) {
    assert.equal(await signer.inputValue(), '');
    assert.equal(await page.locator('#sr-parent1').inputValue(), '');
    assert.equal(await page.locator('[id^=ack-]:checked').count(), 0);
    assert.equal(await page.locator('#ta-parent1').isChecked(), false);
  }
  await signer.fill(data['p1.name']);
  await page.locator('#sr-parent1').fill(data['p1.rel']);
  for (const checkbox of await page.locator('[id^=ack-]').all()) await checkbox.check();
  await page.locator('#ta-parent1').check();
  if (await page.locator('#p2m-later').count()) {
    assert.equal(await page.locator('input[name=p2mode]:checked').count(), 0);
    await page.locator('#p2m-later').check();
  }
}

async function receipt(page, n) {
  await page.locator('[data-enroll-ref]').nth(n - 1).waitFor();
  const refs = await page.locator('[data-enroll-ref]').allTextContents();
  assert.equal(refs.length, n);
  assert.equal(new Set(refs).size, n);
  refs.forEach(ref => assert.match(ref, reference));
  return refs;
}

async function checkBlank(page) {
  await page.locator('#lang-sel').waitFor();
  assert.equal(await page.locator('[data-enroll-ref]').count(), 0);
  await start(page);
  for (const path of ['c.first', 'c.last', 'c.dob', 'c.addr', 'c.phone']) assert.equal(await page.locator(fieldId(path)).inputValue(), '');
  assert.equal(await page.locator('[id^=carried-]').count(), 0);
}

function dataFor(first, last, email, overrides = {}) {
  const data = { ...structuredClone(sample130), 'c.first': first, 'c.last': last, 'p1.email': email,
    'p1.name': 'Clara Example-Fixture', 'c.commLang': 'es', 'p1.authEmail': true,
    pu: [{ last: 'Aunt-Test', first: 'Grace', phone: '(216) 555-0147', relationship: 'aunt-uncle', authorized: true }], ...overrides };
  if (data['pu.none']) data.ec.forEach(contact => { contact.release = 'no'; });
  return data;
}

// LIVE-001: on arrival at Step 4, every emergency contact released in Step 3 is already listed once, prefilled from the
// contact, never pre-authorized; Back/Next does not duplicate it. Without released contacts the list starts empty as before.
async function assertPickupArrival(page, L, data) {
  const released = (data.ec ?? []).filter(contact => contact.release === 'yes');
  if (!released.length) {
    await advance(page);
    assert.ok((await page.locator('#errsum').textContent()).includes(L.err.pickupChoice));
    await page.locator('#add-pickup').click();
    assert.equal(await page.locator('#f-pu-0--authorized').isChecked(), false);
    return;
  }
  const cards = page.locator('#f-pu .card');
  assert.equal(await cards.count(), released.length, 'one prefilled entry per released emergency contact');
  for (const [i, contact] of released.entries()) {
    const [first, ...rest] = contact.name.split(' ');
    assert.equal(await page.locator(`#f-pu-${i}--first`).inputValue(), first);
    assert.equal(await page.locator(`#f-pu-${i}--last`).inputValue(), rest.join(' '));
    assert.equal(await page.locator(`#f-pu-${i}--phone`).inputValue(), contact.phone);
    assert.equal(await page.locator(`#f-pu-${i}--authorized`).isChecked(), false, 'authorization is never preselected');
    assert.ok((await page.locator('#pu-note-' + i).textContent()).includes(contact.name));
  }
  if (released[0].rel === 'Aunt') assert.equal(await page.locator('#f-pu-0--relationship').inputValue(), 'aunt-uncle');
  await advance(page);
  const summary = await page.locator('#errsum').textContent();
  assert.ok(summary.includes(L.err.pickupAuthorize) && !summary.includes(L.err.pickupChoice), summary);
  await page.locator('#enroll-app .nav button.secondary').first().click();
  await selectStep(page, L.steps.contacts).waitFor();
  await advance(page);
  await selectStep(page, L.ui.pickupTitle).waitFor();
  assert.equal(await cards.count(), released.length, 'Back/Next does not duplicate prefilled entries');
}

async function pdfText(bytes, keepPages = false) {
  const task = getDocument({ data: new Uint8Array(bytes), stopAtErrors: true });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      pages.push((await page.getTextContent()).items.map(item => item.str).join(' '));
    }
    return keepPages ? pages : pages.join(' ');
  } finally { await task.destroy(); }
}

async function checkWithdrawal(heldEdge) {
  const references = [];
  for (const locale of ['en', 'es', 'fr', 'ar', 'sw']) {
    const edition = withdrawalEdition(locale);
    const choice = ['fr', 'sw'].includes(locale) ? 'noaccess' : 'ack';
    const fixture = dataFor('Policy-' + locale, 'Synthetic', 'policy-' + locale + '@example.com', {
      'p2.has': 'no', 'ag.wt': choice, 'c.commLang': locale, 'nl.choice': 'no',
    });
    const { page, context } = await open(locale, { width: locale === 'ar' ? 390 : 1000, height: 850 });
    await start(page);
    await fillApplication(page, locale, fixture, { inspect: async (step, phase) => {
      if (step === 'pickup' && phase === 'before') {
        const L = (await import('../i18n/' + locale + '.mjs')).default;
        assert.equal(await page.locator('#enroll-app').getAttribute('dir'), L.dir);
        assert.ok((await page.locator('#enroll-app').textContent()).includes(L.pickup.introduction[3]));
        await assertPickupArrival(page, L, fixture);
        assert.ok((await page.locator('label:has(#f-pu-0--authorized)').textContent()).includes(L.ui.pickupAuthorization));
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      }
      if (step === 'agreements' && phase === 'before') {
        const block = page.locator('section[aria-labelledby=wt-h] [data-document=withdrawal-and-termination]');
        const links = block.getByRole('link');
        assert.equal(await links.count(), 2);
        const view = new URL(await links.nth(0).getAttribute('href'));
        const download = new URL(await links.nth(1).getAttribute('href'));
        assert.equal(decodeURIComponent(view.pathname.split('/').at(-1)), edition.object);
        assert.equal(download.searchParams.get('download'), edition.object);
        assert.match(await block.textContent(), /H2H-07.*v1\.2/);
        assert.equal(await block.locator('.portal-pending').count(), 0);
        assert.equal(await page.locator('#f-ag-wt-ack, #f-ag-wt-noaccess').count(), 2);
      }
      if (step === 'contract' && phase === 'before') {
        const copy = await page.locator('.contract').textContent();
        assert.ok(copy.includes(CONTRACT.version) && copy.includes('v1.2') && !copy.includes('v1.1'));
      }
    } });
    await page.locator('#submit-btn').click();
    const [ref] = await receipt(page, 1);
    references.push({ ref, locale, edition, choice });
    await context.close();
  }
  const body = submitted.find(value => value.lang === 'en');
  const postHeld = payload => fetch(heldEdge + '/', { method: 'POST', headers: { Origin: site, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const historical = { ...body, v: PRIOR_FORM_VERSION, key: randomUUID(), acks: [...body.acks, 'pickup'], data: { ...body.data,
    'c.first': 'Policy-R4', 'p1.email': 'policy-r4@example.com', pu: sample130.pu, 'pu.has': 'yes', 'pu.idAck': true } };
  assert.equal((await postHeld(historical)).status, 409);
  const acceptedR4 = await postHeld({ ...historical, contractVersion: LIVE_R4_CONTRACT });
  assert.equal(acceptedR4.status, 201);
  const r4 = (await acceptedR4.json()).reference;
  references.push({ ref: r4, locale: 'en', edition: withdrawalEdition('en', LIVE_R4_CONTRACT), choice: 'ack' });
  pass('R5 hold rejects R5 and preserves live R4 intake');

  for (const { ref, locale, edition, choice } of references) {
    const row = await until(async () => {
      const result = await db.query("select * from website_private.enrollment_applications where reference=$1 and pdf_status='generated'", [ref]);
      return result.rows[0];
    }, 'PDF generation for ' + locale);
    const result = await db.query("select version, status, payload_enc, text_sha256 from website_private.enrollment_agreements where application_id=$1 and kind='withdrawal-termination'", [row.id]);
    const record = result.rows[0];
    assert.equal(record.version, edition.revision);
    assert.equal(record.status, choice === 'ack' ? 'acknowledged' : 'not_received');
    const signed = JSON.parse(new TextDecoder().decode(await unseal(keys, unb64(record.payload_enc), 'h2h-agreement-v1:withdrawal-termination')));
    const pickup = await db.query("select version from website_private.enrollment_agreements where application_id=$1 and kind='pickup-authorization'", [row.id]);
    assert.deepEqual(pickup.rows.map(item => item.version), ref === r4 ? [] : [PICKUP_AUTHORIZATION_VERSION]);
    assert.equal(createHash('sha256').update(signed.text).digest('hex'), record.text_sha256);
    assert.deepEqual(signed.document, edition.documentId ? edition : undefined);
    assert.ok(signed.signers.length && signed.submittedAt);
    const bytes = mock.storage.get('enrollment-pdfs/' + row.h2h_pdf_path);
    const pdf = await unseal(keys, bytes, 'h2h-enrollment-pdf-v2:' + ref + ':h2h');
    const words = (await pdfText(pdf)).replace(/\s+/g, '');
    assert.ok(words.includes(edition.revision), 'PDF must show the signed revision');
    if (edition.documentId) assert.ok(words.includes(edition.documentId) && words.includes(edition.sha256), 'PDF must contain signed document identity and checksum');
    else assert.ok(!words.includes('H2H-07'), 'R4 keeps the historic policy evidence');
    assert.ok(words.includes(ref), 'PDF must match the application');
    assert.equal(words.includes(PICKUP_AUTHORIZATION_VERSION), ref !== r4);
  }
  pass('localized preview/download, encrypted acknowledgment or pending receipt, and PDF evidence in all five languages');

  const counterparts = await until(async () => {
    await fetch(edge + '/admin', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-secret': 'fixture-admin' },
      body: JSON.stringify({ action: 'sweep', minAge: 0 }),
    });
    const { rows } = await db.query(`select a.reference, d.application_id, d.source_revision, d.object_path, d.sha256
      from website_private.enrollment_document_representations d join website_private.enrollment_applications a on a.id=d.application_id
      where d.classification='translation' and d.kind='h2h'`);
    return rows.length === 4 && rows;
  }, 'four English center counterparts', 90000);
  for (const row of counterparts) {
    const { edition } = references.find(({ ref }) => ref === row.reference);
    const bytes = mock.storage.get('enrollment-pdfs/' + row.object_path);
    const aad = ['h2h-enrollment-translations-v1', row.application_id, row.source_revision, 'h2h', row.sha256].join(':');
    const pdf = await unseal(keys, bytes, aad);
    assert.ok((await pdfText(pdf)).replace(/\s+/g, '').includes(edition.sha256), 'counterpart must retain the source policy edition');
  }
  const officialForms = await db.query(`select a.reference, d.application_id, d.source_revision, d.object_path, d.sha256, d.review_status
    from website_private.enrollment_document_representations d join website_private.enrollment_applications a on a.id=d.application_id
    where d.classification='translation' and d.kind='ohio' and d.template_version='DCY-01234-2026-07'`);
  assert.equal(officialForms.rows.length, 4);
  for (const row of officialForms.rows) {
    assert.equal(row.review_status, 'verification_required');
    const ciphertext = mock.storage.get('enrollment-pdfs/' + row.object_path);
    assert.notEqual(Buffer.from(ciphertext).subarray(0, 5).toString(), '%PDF-');
    const aad = ['h2h-enrollment-translations-v1', row.application_id, row.source_revision, 'ohio', row.sha256].join(':');
    const pdf = await unseal(keys, ciphertext, aad);
    assert.equal(createHash('sha256').update(pdf).digest('hex'), row.sha256);
    const pages = await pdfText(pdf, true);
    assert.equal(pages.length, 2);
    for (const page of pages) assert.match(page.replace(/\s+/g, ''), /DCY01234\(Rev\.7\/2026\)/);
  }
  pass('English counterparts retain the acknowledged source-language edition');
}

try {
  for (const copy of Object.values(siblingCopy)) {
    assert.deepEqual(Object.keys(copy), Object.keys(siblingCopy.en));
    assert.ok(Object.values(copy).every(value => value.trim()));
    assert.match(copy.siblingIdleCountdown, /\{s\}/);
  }
  const projected = reusableFamily({ ...sample130, 'new.unclassified': 'secret' });
  assert.equal(projected['new.unclassified'], undefined);
  assert.equal(projected['p2.has'], 'yes');
  for (const parent of ['p1', 'p2']) {
    assert.equal(projected[parent + '.reach'], sample130[parent + '.reach']);
    assert.ok(!Object.hasOwn(projected, parent + '.share'));
    assert.ok(!Object.hasOwn(projected, parent + '.shareWhat'));
  }
  assert.deepEqual(Object.keys(reusableFamily({ ...sample130, 'p2.has': 'no' })).filter(key => key.startsWith('p2.')), ['p2.has']);
  assert.deepEqual(Object.keys(projected.ec[0]), ['name', 'rel', 'city', 'state', 'phone', 'other', 'adult']);
  assert.ok(!JSON.stringify(projected).includes('Synthetic example: a named person'));
  assert.equal(acceptedReference(200, { ok: true, reference: 'H2H-20261201-1234ABCD' }), null);
  assert.equal(acceptedReference(201, { ok: true, reference: 'H2H-00000000-00000000' }), null);
  pass('five-language strings, allowlist, unclassified data and acceptance contract');

  await db.exec(await load('supabase/tests/stubs.sql'));
  for (const file of (await readdir(new URL('supabase/migrations/', root))).sort()) {
    await db.exec((await load('supabase/migrations/' + file)).replace(/create extension if not exists pg_(net|cron)[^;]*;/gi, ''));
  }
  await db.exec("update website_private.feature_flags set enabled = true where key in ('enrollment_v130','enrollment_uploads','parent_document_access','comms_capture')");
  await db.exec("update website_private.feature_flags set enabled = true, updated_at = now() - interval '1 minute' where key = 'child_records'");
  const rpc = (name, args) => db.transaction(async tx => {
    assert.match(name, /^[a-z0-9_]+$/);
    const entries = Object.entries(args);
    for (const [arg] of entries) assert.match(arg, /^[a-z0-9_]+$/);
    await tx.exec('set local role service_role');
    const result = await tx.query('select public.' + name + '(' + entries.map(([arg], i) => arg + ' => $' + (i + 1)).join(',') + ') as value',
      entries.map(([, value]) => typeof value === 'object' && value !== null ? JSON.stringify(value) : value));
    return result.rows[0].value;
  });
  mock = await startMockV130(9494, { rpc });
  drive = await startDriveMock();
  drive.files.set('mock-child-root', { metadata: { id: 'mock-child-root', name: 'Confidential Child Records', mimeType: 'application/vnd.google-apps.folder', shared: false, ownedByMe: true, trashed: false } });
  drive.files.set('mock-root', { metadata: {
    id: 'mock-root', name: 'Confidential Enrollment Records', mimeType: 'application/vnd.google-apps.folder',
    shared: false, ownedByMe: true, trashed: false,
  } });
  const edgeArgs = ['run', '--cached-only', '--no-lock', ...(process.env.H2H_TEST_LOCAL_NPM === '1' ? ['--node-modules-dir=manual'] : []), '--allow-env', '--allow-net=127.0.0.1',
    '--preload', 'enrollment/test/drive-test-preload.mjs', 'supabase/functions/submit-enrollment/index.ts'];
  const edgeEnvironment = {
    SUPABASE_URL: gateway, SUPABASE_SERVICE_ROLE_KEY: 'test-service', DENO_SERVE_ADDRESS: 'tcp:127.0.0.1:8894',
    H2H_ALLOWED_ORIGIN: site, H2H_SITE_URL: site, H2H_APP_DATA_KEY: key, H2H_FINANCIAL_KEY: '', H2H_RESEND_API_KEY: 'fixture',
    H2H_RESEND_URL: gateway + '/resend/emails', H2H_FONT_BASE: gateway + '/fonts/', H2H_DIRECTOR_EMAIL: 'director@example.com',
    H2H_STAFF_BCC: 'staff@example.com', H2H_ADMIN_SECRET: 'fixture-admin', H2H_DUAL_LANGUAGE_PDFS: 'true',
    H2H_GOOGLE_TRANSLATION_ENABLED: 'false', H2H_LOCAL_TRANSLATION_FIXTURES: '{}', H2H_DRIVE_TEST_MODE: 'mock',
    H2H_DRIVE_ARCHIVE_ENABLED: 'true', H2H_DRIVE_ARCHIVE_ROOT_ID: 'mock-root', H2H_DRIVE_ARCHIVE_SINCE: '2020-01-01T00:00:00Z',
    H2H_DRIVE_OAUTH_JSON: JSON.stringify({ client_id: 'mock', client_secret: 'mock', refresh_token: 'mock' }),
    H2H_ENROLLMENT_R5_ENABLED: 'true', H2H_CHILD_RECORDS_ROOT_ID: 'mock-child-root',
  };
  backend = launch(process.env.DENO || 'deno', edgeArgs, edgeEnvironment);
  server = launch(process.execPath, ['enrollment/test/serve.mjs', '8899'], { H2H_TEST_ENDPOINT: edge + '/' });
  await until(async () => {
    try { return (await fetch(site + '/register/')).ok && (await fetch(edge)).status === 405; } catch { return false; }
  }, 'local website and Edge function');
  const staleIntake = await fetch(edge, {
    method: 'POST', headers: { origin: site, 'Content-Type': 'application/json' },
    body: JSON.stringify({ v: '1.2.0-E1' }),
  });
  assert.equal(staleIntake.status, 409);
  assert.deepEqual(await staleIntake.json(), { ok: false, error: 'version' });
  pass('active modern intake directs stale legacy forms to refresh before accepting a new application');
  browser = await chromium.launch({ executablePath: process.env.H2H_CHROMIUM_PATH || undefined, ignoreDefaultArgs: ['--disable-back-forward-cache'] });

  if (process.argv.includes('--withdrawal-only')) {
    const heldEdge = 'http://127.0.0.1:8895';
    const held = launch(process.env.DENO || 'deno', edgeArgs, {
      ...edgeEnvironment, DENO_SERVE_ADDRESS: 'tcp:127.0.0.1:8895', H2H_ENROLLMENT_R5_ENABLED: 'false',
    });
    try {
      await until(async () => {
        try { return (await fetch(heldEdge)).status === 405; } catch { return false; }
      }, 'held enrollment function');
      await checkWithdrawal(heldEdge);
    } finally {
      held.kill();
    }
  } else {
    await runSiblingTests();
  }
} catch (error) {
  console.error(backendLog.slice(-3000));
  throw error;
} finally {
  await browser?.close();
  backend?.kill();
  server?.kill();
  mock?.close();
  drive?.close();
  await db.close();
}

async function runSiblingTests() {
  const { page: single, context: singleContext } = await open('en', { width: 1280, height: 900 });
  await single.clock.install();
  await start(single);
  await fillApplication(single, 'en', dataFor('Single', 'Example-Fixture', 'single@example.com'), { upload: true });
  intercept = route => route.fulfill({ status: 409, json: { ok: false, error: 'version' }, headers: { 'access-control-allow-origin': site } });
  await single.locator('#submit-btn').click();
  await single.getByText(siblingCopy.en.siblingReload).waitFor();
  assert.equal(await single.locator('[data-enroll-ref]').count(), 0);
  intercept = undefined;
  await single.locator('#submit-btn').click();
  const [singleRef] = await receipt(single, 1);
  assert.equal(await single.locator('#step-h').evaluate(el => el === document.activeElement), true);
  await single.clock.fastForward(IDLE_MS - WARNING_MS + 1000);
  await single.locator('#idle-dialog').waitFor();
  assert.deepEqual(await receipt(single, 1), [singleRef]);
  await single.locator('#idle-continue').click();
  await single.locator('#enroll-another').focus();
  await single.keyboard.press('Tab');
  assert.equal(await single.locator('#finish-enrollment').evaluate(el => el === document.activeElement), true);
  await single.keyboard.press('Enter');
  await selectStep(single, siblingCopy.en.siblingFinished).waitFor();
  assert.equal(await single.getByText(singleRef).count(), 0);
  await advance(single);
  await checkBlank(single);
  await singleContext.close();
  pass('one enrollment, keyboard focus, finish and blank shared-device restart');

  const { page, context } = await open('es', { width: 768, height: 1024 });
  const email = 'siblings@example.com';
  const refusal = 'Llame inmediatamente al contacto de emergencia. '.repeat(9) + 'Siga el protocolo alternativo de Alba.';
  const first = dataFor('Alba', 'García-Fixture', email, { 'h.allergyDesc': 'Alba peanut fixture', 'h.dietDesc': 'Alba diet fixture', 'ag.handbook': 'received',
    'pu.restrictText': 'Alba custody fixture', 'f.arrangements': 'Alba family custody fixture', 'et.choice': 'deny', 'et.denyAction': refusal });
  first.pu.push(...Array.from({ length: 7 }, (_, i) => ({ last: 'Pickup-Synthetic-' + (i + 1), first: i === 2 ? '李𐐀' : 'نور', phone: '(216) 555-017' + i,
    relationship: 'other', relationshipOther: 'Amistad de la familia', email: 'person' + i + '@example.invalid', authorized: true })));
  const twin = dataFor('Bruno', 'Méndez-Fixture', email, { 'p2.has': 'no', 'p1.rel': 'Tutor', 'p1.name': 'Clara Tutor-Fixture',
    'h.allergyDesc': 'Bruno dairy fixture', 'h.dietDesc': 'Bruno diet fixture', 'pu.restrict': 'none', 'f.arrangements': 'Bruno family custody fixture',
    'p1.authEmail': false, 'nl.choice': 'no', 'm.internal': 'no' });
  const infant = dataFor('Ciro', 'Méndez-Fixture', email, { 'p2.has': 'no', 'p1.rel': 'Tutor',
    'c.dob': '2026-06-12', 'c.program': 'infant-toddler', 'c.payment': 'assist', 'pu.none': true, pu: [], 'pu.restrict': 'none',
    'h.allergyDesc': 'Ciro egg fixture', 'h.dietDesc': 'Ciro diet fixture', 'fe.infant': 'Ciro requires infant formula fixture', 'nl.choice': undefined });
  await start(page);
  await fillApplication(page, 'es', first, { upload: true, inspect: async (step, phase) => {
    if (step !== 'pickup') return;
    const L = (await import('../i18n/es.mjs')).default;
    if (phase === 'before') {
      await assertPickupArrival(page, L, first);
    } else {
      const check = page.locator('#f-pu-1--authorized');
      const phone = page.locator('#f-pu-1--phone');
      const email = page.locator('#f-pu-1--email');
      await phone.fill('123');
      await email.fill('invalid');
      await advance(page);
      assert.ok((await page.locator('#err-f-pu-1--phone').textContent()).includes(L.err.phone));
      assert.ok((await page.locator('#err-f-pu-1--email').textContent()).includes(L.err.email));
      await phone.fill(first.pu[1].phone);
      await email.fill(first.pu[1].email);
      await check.check();
      await page.locator('#f-pu-1--first').fill('نورا');
      assert.equal(await check.isChecked(), false);
      await advance(page);
      assert.match(await page.locator('#errsum').textContent(), new RegExp(L.err.pickupAuthorize.slice(0, 20)));
      await page.locator('#f-pu-1--first').fill(first.pu[1].first);
      await check.check();
      await page.locator('#f-pu-none').check();
      await advance(page);
      // LIVE-001: the conflict names the released emergency contact that requires attention.
      const conflict = await page.locator('#errsum').textContent();
      assert.ok(conflict.includes(L.err.pickupNoneReleased.split('{')[0].trim()) && conflict.includes(first.ec[0].name), conflict);
      assert.ok(!conflict.includes(L.err.pickupConflict), conflict);
      await page.locator('#f-pu-none').uncheck();
    }
  } });
  await page.locator('#submit-btn').click();
  const [firstRef] = await receipt(page, 1);
  await page.locator('#enroll-another').evaluate(el => { el.click(); el.click(); });
  assert.equal(await page.locator('#f-c-first').inputValue(), '');
  assert.equal(await page.locator('#f-c-addr').inputValue(), first['c.addr']);
  await page.locator('#f-c-first').fill('Discard me');
  await page.locator('#cancel-sibling').click();
  await page.getByRole('dialog').getByRole('button', { name: siblingCopy.es.siblingCancel }).click();
  assert.deepEqual(await receipt(page, 1), [firstRef]);
  await page.locator('#enroll-another').click();
  assert.equal(await page.locator('#f-c-first').inputValue(), '');
  await fillApplication(page, 'es', twin, { sibling: true, upload: true, inspect: async (step, phase) => {
    if (phase === 'before' && step === 'parents') {
      assert.equal(await page.locator('#f-p1-email').inputValue(), email);
      assert.equal(await page.locator('#f-p2-has-yes').isChecked(), true);
      assert.equal(await page.locator('#f-p1-reach').inputValue(), first['p1.reach']);
      assert.equal(await page.locator('#f-p2-reach').inputValue(), first['p2.reach']);
      assert.equal(await page.locator('input[id^=f-p1-share-]:checked, input[id^=f-p2-share-]:checked').count(), 0);
    }
    if (phase === 'after' && step === 'parents') assert.equal(await page.locator('#f-p2-reach').count(), 0);
    if (phase === 'before' && step === 'child') assert.equal(await page.locator('#f-c-payment-private').count(), 0);
    if (phase === 'before' && step === 'contacts') {
      assert.equal(await page.locator('#f-ec-0--name').inputValue(), first.ec[0].name);
      assert.equal(await page.locator('input[id*=canResp]:checked, input[id*=release]:checked').count(), 0);
    }
    if (phase === 'before' && step === 'pickup') {
      assert.equal(await page.locator('#f-pu .card').count(), first.pu.length, 'carried entries are matched, not duplicated');
      assert.equal(await page.locator('#f-pu-0--last').inputValue(), first.pu[0].last);
      assert.equal(await page.locator('input[id$=--authorized]:checked').count(), 0);
      assert.equal(await page.locator('#f-pu-none').isChecked(), false);
    }
    if (phase === 'before' && step === 'health') assert.equal(await page.locator('input[id^=f-h-allergy-]:checked').count(), 0);
    if (phase === 'before' && step === 'docs') assert.equal(await page.locator('.upload.done').count(), 0);
    if (phase === 'before' && step === 'comms') assert.equal(await page.locator('#f-p1-authEmail').isChecked(), false);
    if (phase === 'after' && step === 'child') {
      await advance(page);
      await page.locator('#errsum').waitFor();
      await page.locator('#confirm-child').check();
      await page.locator('#f-c-addr').fill('4321 Edited Example Avenue');
      assert.equal(await page.locator('#confirm-child').isChecked(), false);
    }
  } });
  await page.locator('#submit-btn').click();
  const [, twinRef] = await receipt(page, 2);
  await page.locator('#enroll-another').click();
  assert.equal(await page.locator('#f-c-addr').inputValue(), '4321 Edited Example Avenue');
  await fillApplication(page, 'es', infant, { sibling: true, inspect: async (step, phase) => {
    if (phase === 'before' && step === 'pickup') {
      assert.equal(await page.locator('#f-pu-0--last').inputValue(), twin.pu[0].last);
      assert.equal(await page.locator('#f-pu-0--authorized').isChecked(), false);
      await page.locator('#f-pu-0--authorized').check();
    }
    if (phase === 'after' && step === 'pickup') assert.equal(await page.locator('input[id$=--authorized]').count(), 0);
    if (phase === 'before' && step === 'daily') {
      await page.locator('#f-fe-infant').waitFor();
      assert.equal(await page.locator('#f-fe-infant').inputValue(), '');
      assert.equal(await page.locator('#f-fe-infant').getAttribute('aria-required'), 'true');
      assert.equal(await page.locator('#f-sl-nap').inputValue(), '');
    }
    if (phase === 'before' && step === 'contract') assert.equal(await page.locator('#f-pf-auth-pending').count(), 0);
  } });
  let sent;
  intercept = async route => { sent = await route.fetch(); await route.abort(); };
  await page.locator('#submit-btn').evaluate(el => { el.click(); el.click(); });
  await page.getByText(siblingCopy.es.siblingRetry).waitFor();
  assert.equal(sent.status(), 201);
  intercept = undefined;
  await page.locator('#submit-btn').click();
  const [a, b, c] = await receipt(page, 3);
  assert.deepEqual([a, b], [firstRef, twinRef]);
  const siblings = submitted.filter(payload => payload.data['p1.email'] === email);
  assert.equal(siblings.length, 4);
  assert.equal(new Set(siblings.map(payload => payload.key)).size, 3);
  assert.deepEqual(siblings[2], siblings[3]);
  assert.deepEqual([siblings[0].data['c.dob'], siblings[1].data['c.dob']], [first['c.dob'], first['c.dob']]);
  assert.notEqual(siblings[0].uploadToken, siblings[1].uploadToken);
  assert.notDeepEqual(siblings[0].data['up.immun'], siblings[1].data['up.immun']);
  assert.equal(siblings[2].uploadToken, undefined);
  assert.equal(siblings[1].data.pu.length, 1);
  assert.notEqual(siblings[0].data.pu[0].authorizationFor, siblings[1].data.pu[0].authorizationFor);
  assert.equal(siblings[2].data.pu.length, 0);
  assert.equal(siblings[2].data['pu.none'], true);
  assert.equal(siblings[1].data['pu.restrictText'], undefined);
  assert.equal(siblings[2].data['fe.infant'], infant['fe.infant']);
  assert.equal(siblings[2].data['pf.ack'], undefined);
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length), 0);
  pass('three Spanish siblings, twins, cancellation, separate uploads, confirmation and invalidation, infant requirements, signed retry and duplicate clicks');
  await page.locator('#lang-top').selectOption('ar');
  await selectStep(page, (await import('../i18n/ar.mjs')).default.ui.doneTitle).waitFor();
  assert.equal(await page.locator('#enroll-app').getAttribute('dir'), 'rtl');
  assert.deepEqual(await receipt(page, 3), [a, b, c]);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.locator('#finish-enrollment').click();
  assert.equal(await page.locator('[data-enroll-ref]').count(), 0);
  await context.close();
  pass('Arabic RTL and mobile-width confirmation preserve references before finish and clear them afterward');

  for (const [locale, size] of [['fr', { width: 1024, height: 768 }], ['sw', { width: 390, height: 844 }]]) {
    const { page: privacy, context: privacyContext } = await open(locale, size);
    await privacy.clock.install();
    await start(privacy);
    await privacy.locator('#f-c-first').fill('Transient');
    await privacy.clock.fastForward(IDLE_MS - WARNING_MS);
    const warning = privacy.getByRole('dialog', { name: siblingCopy[locale].siblingIdleTitle });
    await warning.waitFor();
    assert.equal(await privacy.locator('#idle-continue').evaluate(el => el === document.activeElement), true);
    await privacy.keyboard.press('Enter');
    await warning.waitFor({ state: 'hidden' });
    await privacy.clock.fastForward(WARNING_MS + 1000);
    assert.equal(await privacy.locator('#f-c-first').inputValue(), 'Transient');
    await privacy.clock.fastForward(IDLE_MS);
    await privacy.getByText(siblingCopy[locale].siblingExpired).waitFor();
    await checkBlank(privacy);
    await privacy.locator('#f-c-first').fill('DiscardOnRefresh');
    await privacy.reload();
    await checkBlank(privacy);
    await privacy.locator('#f-c-first').fill('DiscardOnLeave');
    await privacy.goto(site + '/contact/');
    await privacy.goBack({ waitUntil: 'commit' });
    await checkBlank(privacy);
    await privacy.goForward({ waitUntil: 'commit' });
    await privacy.goBack({ waitUntil: 'commit' });
    await checkBlank(privacy);
    await privacy.locator('#f-c-first').fill('DiscardOnRestoration');
    await privacy.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await checkBlank(privacy);
    await privacy.locator('#f-c-first').fill('DiscardOnEnd');
    await privacy.clock.fastForward(IDLE_MS - WARNING_MS);
    await privacy.locator('#idle-end').click();
    await checkBlank(privacy);
    await privacyContext.close();
  }
  pass('French and Swahili warning and focus, countdown reset, suspended-clock expiration, refresh, Back/Forward, restored-page clearing and explicit end');

  const { page: pending, context: pendingContext } = await open('en', { width: 1280, height: 900 });
  await start(pending);
  await fillApplication(pending, 'en', dataFor('Delayed', 'Example-Fixture', 'delay@example.com'));
  let deliver;
  const held = new Promise(resolve => { deliver = resolve; });
  let pendingRef;
  intercept = async route => {
    const reply = await route.fetch();
    pendingRef = (await reply.json()).reference;
    await held;
    await route.fulfill({ response: reply });
  };
  await pending.locator('#submit-btn').click();
  await until(() => pendingRef, 'delayed response already accepted by backend');
  await pending.evaluate(milliseconds => {
    const now = Date.now();
    Date.now = () => now + milliseconds;
    window.dispatchEvent(new Event('focus'));
  }, IDLE_MS + 1000);
  await pending.getByText(siblingCopy.en.siblingExpired).waitFor();
  const response = pending.waitForResponse(edge + '/');
  deliver();
  await response;
  await checkBlank(pending);
  assert.equal(await pending.locator('[data-enroll-ref]').count(), 0);
  intercept = undefined;
  await pendingContext.close();
  pass('late accepted submission completes in the backend without repopulating an expired session');

  const allRefs = [singleRef, a, b, c, pendingRef];
  const stored = await until(async () => {
    const { rows } = await db.query("select * from website_private.enrollment_applications where status = 'complete'");
    return rows.length === allRefs.length && rows;
  }, 'independent completed applications');
  assert.deepEqual(new Set(stored.map(row => row.reference)), new Set(allRefs));
  const storedAnswers = await Promise.all([a, b, c].map(async ref => {
    const row = stored.find(x => x.reference === ref);
    return JSON.parse(new TextDecoder().decode(await unseal(keys, unb64(row.payload_enc), 'h2h-enrollment-payload-v1')));
  }));
  const staleMedia = { ...submitted.find(body => body.data['c.first'] === 'Alba'), mediaVersion: 'MEDIA-R1' };
  const post = body => fetch(edge + '/', { method: 'POST', headers: { Origin: site, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await post(staleMedia)).status, 409);
  const missingAuthority = { ...staleMedia, mediaVersion: submitted.find(body => body.data['c.first'] === 'Alba').mediaVersion };
  missingAuthority.acks = missingAuthority.acks.filter(id => id !== 'authority');
  assert.equal((await post(missingAuthority)).status, 422);
  const pickupBody = submitted.find(body => body.data['c.first'] === 'Alba');
  const rejectedPickup = async (alter, path, error) => {
    const body = structuredClone(pickupBody);
    body.key = randomUUID();
    alter(body.data);
    const response = await post(body);
    assert.equal(response.status, 422);
    assert.equal((await response.json()).errors[path], error);
  };
  await rejectedPickup(data => { data.pu[0].authorized = false; }, 'pu[0].authorized', 'pickupAuthorize');
  await rejectedPickup(data => { data.pu[0].last = 'Changed-Fixture'; }, 'pu[0].authorized', 'pickupAuthorize');
  await rejectedPickup(data => { data['c.first'] = 'Different-Fixture'; }, 'pu[0].authorized', 'pickupAuthorize');
  await rejectedPickup(data => { data['pu.none'] = true; }, 'pu.none', 'pickupConflict');
  await rejectedPickup(data => { data.pu = []; data['pu.none'] = true; }, 'pu', 'pickupEmergencyMatch');
  await rejectedPickup(data => { data.pu.push(data.pu[0]); }, 'pu', 'max');
  await rejectedPickup(data => { data.pu[1].phone = '123'; }, 'pu[1].phone', 'phone');
  await rejectedPickup(data => { data.pu[1].email = 'invalid'; }, 'pu[1].email', 'email');
  for (const record of storedAnswers) {
    const pickup = record.evidence.find(item => item.kind === 'pickup-authorization');
    assert.equal(pickup.version, PICKUP_AUTHORIZATION_VERSION);
    assert.equal(pickup.language, 'es');
    const signedPickup = JSON.parse(new TextDecoder().decode(await unseal(keys, unb64(pickup.payload_enc), 'h2h-agreement-v1:pickup-authorization')));
    assert.equal(signedPickup.pickup.persons.length, record.answers.pu.length);
    assert.equal(signedPickup.pickup.none, record.answers['pu.none'] === true);
    assert.equal(signedPickup.submittedAt, record.submittedAt);
    assert.equal(signedPickup.signers[0].name, record.signatures[0].name);
    assert.ok(signedPickup.text.includes(createHash('sha256').update(JSON.stringify(signedPickup.pickup)).digest('hex')));
    for (const row of record.answers.pu) assert.equal(row.authorizationFor, pickupAuthorizationScope(row, record.answers));
    assert.ok(record.acks.includes('authority'));
    const evidence = record.evidence.find(item => item.kind === 'acknowledgments');
    assert.match(evidence.version, /wording R4/);
    const signedAck = JSON.parse(new TextDecoder().decode(await unseal(keys, unb64(evidence.payload_enc), 'h2h-agreement-v1:acknowledgments')));
    assert.ok(signedAck.text.includes((await import('../i18n/es.mjs')).default.acks.authority));
    assert.ok(record.agreements.some(item => item.kind === 'media-consent' && item.version === 'MEDIA-R2'));
  }
  assert.ok([...mock.storage.entries()].filter(([path]) => path.startsWith('enrollment-pdfs/'))
    .every(([, bytes]) => !bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))));
  pass('server rejects stale media and unsigned authority; signed records retain authority wording and media version; stored PDF bytes are sealed');
  assert.equal(storedAnswers[0].answers['pu.restrictText'], first['pu.restrictText']);
  assert.equal(storedAnswers[0].answers['c.addr'], first['c.addr']);
  assert.equal(storedAnswers[1].answers['c.addr'], '4321 Edited Example Avenue');
  assert.equal(storedAnswers[1].signatures[0].relation, 'Tutor');
  assert.equal(storedAnswers[2].answers['fe.infant'], infant['fe.infant']);
  const receiptRows = await db.query(
    "select a.reference, e.version, e.language, e.payload_enc from website_private.enrollment_agreements e join website_private.enrollment_applications a on a.id = e.application_id where e.kind = 'document-receipts'",
  );
  assert.deepEqual(new Set(receiptRows.rows.map(row => row.reference)), new Set(allRefs));
  for (const row of receiptRows.rows) {
    const payload = JSON.parse(new TextDecoder().decode(await unseal(keys, unb64(row.payload_enc), 'h2h-agreement-v1:document-receipts')));
    assert.equal(payload.receipts.length, 6);
    assert(payload.receipts.every(receipt => receipt.deliveredAt === null && /^[a-f0-9]{64}$/.test(receipt.sha256)));
    const handbook = payload.receipts.find(receipt => receipt.documentId === 'H2H-01');
    // D-02: every language now records receipt R3 — Parent Handbook v2.7 in the family's own language, with that edition's checksum.
    assert.equal(row.version, MULTILINGUAL_DOCUMENT_RECEIPT_VERSION);
    const edition = handbookReceipt(row.language);
    assert.equal(handbook.revision, 'v2.7');
    assert.equal(handbook.documentLanguage, edition.documentLanguage);
    assert.equal(handbook.sha256, edition.sha256);
    assert.deepEqual(payload.receipts.filter(r => r.documentId !== 'H2H-01').map(r => r.documentLanguage), Array(5).fill('en-US'));
    assert.equal(handbook.status, row.reference === a ? 'parent_reported_received' : 'pending');
    assert.equal(handbook.acknowledgedAt, row.reference === a ? payload.submittedAt : null);
  }
  pass('each application stores its own encrypted versioned receipts without inferring delivery');

  const unauthorized = await fetch(edge + '/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'resend', reference: a }) });
  assert.ok([401, 403, 404].includes(unauthorized.status));
  const pickupMarketing = await db.query("select email from website_private.marketing_contacts where email like '%@example.invalid'");
  assert.equal(pickupMarketing.rows.length, 0);
  const contacts = await db.query("select id, status from website_private.marketing_contacts where email = $1", [email]);
  assert.deepEqual(contacts.rows.map(row => row.status), ['subscribed']);
  const events = await db.query('select event from website_private.marketing_consent_events where contact_id = $1 order by id', [contacts.rows[0].id]);
  assert.deepEqual(events.rows.map(row => row.event), ['opt_in', 'ignored_unverified']);
  const channel = await db.query("select status from website_private.contact_channel_consents where contact_id=$1 and channel='operational_email'", [contacts.rows[0].id]);
  assert.deepEqual(channel.rows.map(row => row.status), ['granted']);
  pass('immutable stored payloads and signatures, one shared contact and newsletter subscription, preserved operational email permission');

  // Give the integrity and recovery fixtures control of when supporting files first run.
  await db.exec(`insert into website_private.enrollment_drive_failures (archive, object_path, attempts, retry_at)
    select 'mock-root', 'support:' || id, 1, now() + interval '1 hour'
    from website_private.enrollment_documents where application_id is not null`);
  const archiveReceipts = await until(async () => {
    await db.exec("update website_private.enrollment_drive_failures set retry_at=now() where object_path not like 'support:%'");
    await fetch(edge + '/admin', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-secret': 'fixture-admin' },
      body: JSON.stringify({ action: 'sweep', minAge: 0 }) });
    const result = await db.query("select * from website_private.enrollment_drive_items where item_key like 'pdf:%' and uploaded_at is not null");
    return result.rows.length === 16 && result.rows;
  }, 'all 16 PDF archive receipts', 60000);
  assert.equal(new Set(archiveReceipts.map(row => row.drive_id)).size, 16);
  for (const [ref, fixture] of [[a, first], [b, twin], [c, infant]]) {
    const folder = [...drive.files.values()].find(file => file.metadata.name === fixture['c.last'] + ', ' + fixture['c.first']);
    assert.ok(folder, 'child-named archive folder');
    const driveFiles = [...drive.files.values()].filter(file => file.bytes && file.metadata.parents.includes(folder.metadata.id));
    assert.equal(driveFiles.length, 4);
    assert.ok(driveFiles.every(file => file.metadata.name.includes(ref)));
    const pdfContents = await Promise.all(driveFiles.map(file => pdfText(file.bytes)));
    const officialIndexes = pdfContents.flatMap((pdf, i) => pdf.includes('CHILD ENROLLMENT FORM FOR EARLY CARE') ? [i] : []);
    assert.equal(officialIndexes.length, 1);
    assert.match(driveFiles[officialIndexes[0]].metadata.name, /-en\.pdf$/);
    const official = pdfContents[officialIndexes[0]];
    assert.ok(official.includes(fixture['c.first']));
    for (const other of [first, twin, infant].filter(x => x !== fixture)) {
      assert.ok(!official.includes(other['c.first']));
    }
    const spanishFile = driveFiles.find(file => /Ohio-Enrollment-Health-es\.pdf$/.test(file.metadata.name));
    const spanishPages = await pdfText(spanishFile.bytes, true);
    assert.equal(spanishPages.length, 5);
    assert.ok(spanishPages.every(page => /DCY01234-SPA\(Rev\.7\/2025\)/.test(page.replace(/\s+/g, ''))));
    // The accepted administrator-fillable release flattens parent answers into the existing page artwork.
    assert.ok(spanishPages[0].replace(/\s+/g, ' ').includes(fixture['c.first'] + ' ' + fixture['c.last']));
    if (fixture === first) assert.ok(spanishPages[3].replace(/\s+/g, ' ').includes('Ver el informe de Heart to Heart'));
    const spanishTask = getDocument({ data: new Uint8Array(spanishFile.bytes) });
    try {
      const spanishPdf = await spanishTask.promise;
      const parentFields = await (await spanishPdf.getPage(1)).getAnnotations();
      const adminFields = await (await spanishPdf.getPage(5)).getAnnotations();
      assert.ok(!parentFields.some(field => field.fieldName === 'Nombre delde la niñoa'));
      assert.ok(adminFields.some(field => field.fieldName === 'Firma de administradordesignadoa'));
    } finally {
      await spanishTask.destroy();
    }
    assert.ok(spanishFile.metadata.shared === false && spanishFile.metadata.ownedByMe === true);
    const words = pdfContents.join(' ');
    const centerIndexes = driveFiles.flatMap((file, i) => file.metadata.name.includes('Center-Enrollment') ? [i] : []);
    assert.equal(centerIndexes.length, 2);
    for (const i of centerIndexes) {
      const center = pdfContents[i];
      assert.ok(center.includes(PICKUP_AUTHORIZATION_VERSION));
      for (const row of fixture.pu) assert.ok(center.includes(row.last), 'pickup name retains the exact spelling');
      if (fixture === first) assert.ok(center.replace(/\s/g, '').includes('李𐐀'), 'PDF retains the submitted characters from both Unicode planes');
      if (fixture.pu.length === 8) {
        const pages = await pdfText(driveFiles[i].bytes, true);
        assert.ok(pages.findIndex(text => text.includes(fixture.pu[7].last)) > pages.findIndex(text => text.includes(fixture.pu[0].last)));
      }
    }
    assert.ok(words.includes(fixture['h.dietDesc']), 'PDF retains this child’s distinct diet');
    assert.ok(words.replace(/\s+/g, ' ').includes('I confirm that I am authorized to enroll this child.'));
    assert.ok(words.includes(CONTRACT.version));
    assert.ok(words.includes('H2H-01') && words.includes(documentReceipts(MULTILINGUAL_DOCUMENT_RECEIPT_VERSION).find(item => item.documentId === 'H2H-01').revision));
    assert.ok(!words.includes('Coming soon — no revision issued'));
    for (const other of [first, twin, infant].filter(x => x !== fixture)) {
      for (const field of ['h.allergyDesc', 'h.dietDesc', 'pu.restrictText', 'f.arrangements']) {
        assert.ok(!other[field] || !words.includes(other[field]), 'PDF excludes sibling ' + field);
      }
    }
    const staffMail = mock.emails.filter(mail => mail.body.to.includes('director@example.com') && mail.body.subject.includes(ref));
    assert.equal(staffMail.length, 2);
    assert.ok(staffMail.every(mail => mail.body.attachments.length >= 2));
    const directorCenter = staffMail.flatMap(mail => mail.body.attachments).filter(file => file.filename.includes('Center-Enrollment'));
    assert.equal(directorCenter.length, 2);
    for (const attachment of directorCenter) {
      const bytes = Buffer.from(attachment.content, 'base64');
      const archived = driveFiles.find(file => file.metadata.name === attachment.filename);
      assert.deepEqual(createHash('sha256').update(bytes).digest('hex'), archived.metadata.sha256Checksum);
      assert.ok(bytes.equals(Buffer.from(archived.bytes)));
      const body = (await pdfText(bytes)).replace(/\s+/gu, ' ');
      assert.equal(body.includes(refusal), fixture === first);
    }
    const spanishAttachment = staffMail.flatMap(mail => mail.body.attachments).find(file => file.filename === spanishFile.metadata.name);
    assert.ok(Buffer.from(spanishAttachment.content, 'base64').equals(Buffer.from(spanishFile.bytes)));
    assert.ok(staffMail.some(mail => mail.body.text.includes('Official Spanish DCY 01234-SPA (Rev. 7/2025)')));
    assert.ok(staffMail.some(mail => mail.body.text.includes('Translation verification is required')));
    const parentMail = mock.emails.filter(mail => mail.body.to.includes(email) && (mail.body.subject.includes(ref) || mail.body.html.includes(ref)));
    assert.ok(parentMail.length > 0);
  }
  const englishFolder = [...drive.files.values()].find(file => file.metadata.name === 'Example-Fixture, Single');
  assert.equal([...drive.files.values()].filter(file => file.bytes && file.metadata.parents.includes(englishFolder.metadata.id)).length, 2);
  for (const [ref, official] of [[singleRef, true], [a, false]]) {
    const link = mock.emails.find(mail => mail.body.html?.includes(ref) && mail.body.html.includes('register/documents/#t='));
    const token = /#t=([A-Za-z0-9_-]+)/.exec(link?.body.html ?? '')?.[1];
    assert.ok(token, 'secure parent access link');
    const { rows: [row] } = await db.query("select payload_enc, pdf_sha256 from website_private.enrollment_applications where reference=$1", [ref]);
    const payload = JSON.parse(new TextDecoder().decode(await unseal(keys, unb64(row.payload_enc), 'h2h-enrollment-payload-v1')));
    const post = (route, body) => fetch(edge + '/access/' + route, {
      method: 'POST', headers: { origin: site, 'Content-Type': 'application/json' }, body: JSON.stringify({ token, ...body }),
    });
    assert.equal((await post('open', { dob: '1900-01-01' })).status, 401);
    const response = await post('download', { dob: payload.answers['c.dob'], document: 'ohio' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(createHash('sha256').update(bytes).digest('hex'), row.pdf_sha256);
    assert.equal((await pdfText(bytes)).includes('CHILD ENROLLMENT FORM FOR EARLY CARE'), official);
    if (!official) {
      const pages = await pdfText(bytes, true);
      assert.equal(pages.length, 5);
      assert.match(pages[0].replace(/\s+/g, ''), /DCY01234-SPA\(Rev\.7\/2025\)/);
    }
  }
  pass('parent retrieval verifies DOB, private download headers, original document routing and exact stored hash');
  assert.ok(!mock.rpcLog.includes('enrollment_translation_correct_p1'));
  pass('four PDFs for each Spanish sibling, two English PDFs, per-child text separation, independent parent and Director messages, independent Drive folders and no translation approval');
  {
    // Master child records for real website enrollments (2026-12-06): one record per child, Pending Enrollment, shortcut to the
    // child's own original enrollment folder, line in the Director email; siblings never share a record.
    const linked = await until(async () => {
      await db.exec("update website_private.child_records set retry_at = now() where provision_status = 'pending'");
      await fetch(edge + '/sweep', { method: 'POST', body: '{}' }); await delay(800);
      const rows = (await db.query(`select a.reference, c.child_id, c.status, c.is_test, c.provision_status, c.drive_folder_id from website_private.enrollment_applications a
        left join website_private.child_record_applications l on l.application_id = a.id left join website_private.child_records c on c.id = l.child_record`)).rows;
      return rows.length && rows.every(r => r.provision_status === 'provisioned') ? rows : null;
    }, 'master child records for every accepted application', 120000);
    const childIds = new Set(linked.map(r => r.child_id));
    assert.equal(childIds.size, linked.length, 'every accepted child has an independent master record (siblings included)');
    assert.ok(linked.every(r => r.status === 'pending_enrollment' && r.is_test === false));
    for (const r of linked) {
      const enrollmentFolder = (await db.query("select drive_id from website_private.enrollment_drive_items where item_key = $1", ['folder:application:' + r.reference])).rows[0]?.drive_id;
      const cat01 = [...drive.files.values()].find(f => f.metadata.name === '01 - Enrollment Documents' && f.metadata.parents?.includes(r.drive_folder_id));
      const shortcuts = [...drive.files.values()].filter(f => f.metadata.parents?.includes(cat01.metadata.id));
      assert.deepEqual(shortcuts.map(f => f.metadata.shortcutDetails?.targetId), [enrollmentFolder], r.reference + ' shortcut targets its own enrollment folder');
      const staffMail = mock.emails.filter(mail => mail.body.to.includes('director@example.com') && mail.body.subject.includes(r.reference));
      assert.ok(staffMail.some(mail => new RegExp('Master child record: ' + r.child_id).test(mail.body.text)), r.reference + ' Director email names the master record');
    }
    pass(`every website enrollment (${linked.length}, including siblings and twins) got its own master child record in Pending Enrollment, a shortcut to its own original enrollment folder, and a "Master child record" line in the Director email`);
  }
  await checkSupportingArchive({ db, drive, mock, edge, until, pass, supportFixtures, pdfReceipts: archiveReceipts });
}
