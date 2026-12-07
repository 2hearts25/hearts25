// Isolated approval acceptance. Requests, PDF storage, email and Drive are local-only fixtures.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes, randomUUID, webcrypto } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { startPg } from './pg-local.mjs';
import { startDriveMock } from './mock-drive.mjs';
import { startMockV130 } from './mock-v130.mjs';
import { chromium } from 'playwright-core';
import { PDFDocument } from '@cantoo/pdf-lib';
import { FORM_VERSION, LIVE_R4_CONTRACT } from '../agreements.mjs';

const edge = 'http://127.0.0.1:8896', gateway = 'http://127.0.0.1:9494', site = 'http://127.0.0.1:8899';
const out = process.env.H2H_EVIDENCE_DIR || 'artifacts/approval-acceptance';
const director = 'director@example.invalid', archive = 'archive@example.invalid', family = 'family@example.invalid';
const fixtureAdmin = 'fixture-admin-approval';
const key = randomBytes(32);
const aes = await webcrypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
const enc = new TextEncoder();
async function seal(bytes, aad) {
  const iv = randomBytes(12);
  return Buffer.concat([iv, Buffer.from(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, aes, bytes))]);
}
const sha = value => createHash('sha256').update(value).digest('hex');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const results = [];
const pass = msg => { results.push(msg); console.log('PASS ' + msg); };
let pg, mock, drive, backend, server, browser, logs = '';
function launch(command, args, overrides) {
  const child = spawn(command, args, { env: { ...process.env, ...overrides }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', data => logs += data);
  child.stderr.on('data', data => logs += data);
  child.on('error', error => logs += error.message);
  return child;
}
async function until(check, label, timeout = 25000) {
  const end = Date.now() + timeout;
  do {
    const result = await check();
    if (result) return result;
    await pause(125);
  } while (Date.now() < end);
  throw new Error('Timeout: ' + label);
}
const post = async (path, body, extra = {}) => {
  const r = await fetch(edge + '/' + path, {
    method: 'POST', headers: { origin: site, 'content-type': 'application/json', 'x-forwarded-for': '192.0.2.15', ...extra },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: await r.json(), headers: r.headers };
};
const operator = (body, authorized = true) => post('admin', body, authorized ? { 'x-admin-secret': fixtureAdmin } : {});
const sweep = () => operator({ action: 'sweep', minAge: 0 });
const preview = token => post('approval/preview', { token });
const confirm = (token, date = '2040-03-13', extra = {}) => post('approval/confirm', { token, date, confirmed: true, ...extra });
const reissue = (record, requestId = randomUUID(), authorized = true) =>
  operator({ action: 'reissue-enrollment-approval', reference: record.ref, childId: record.child.child_id, requestId }, authorized);
const q = async (sql, args = []) => (await pg.db.query(sql, args)).rows;
const child = async r => (await q('select * from website_private.child_records where id=$1', [r.child.id]))[0];
const approvals = r => q('select * from website_private.enrollment_approvals where child_record=$1 order by issued_at', [r.child.id]);
const folder = (id, name, parent) => ({ id, name, mimeType: 'application/vnd.google-apps.folder', ownedByMe: true, shared: false, trashed: false, ...(parent ? { parents: [parent] } : {}) });
const descendants = parent => [...drive.files.values()].map(f => f.metadata).filter(f => f.parents?.[0] === parent);
const mailWith = key => mock.emails.filter(email => email.key.includes(key));
const link = message => message.text.match(/https?:\/\/[^\s]+\/staff\/approve-enrollment\/#([a-f0-9]{64})/)?.[1];
async function seed(n, lang, name, { status = 'pending_enrollment', historical = false, reused, familyEmail = false } = {}) {
  const ref = 'H2H-20261206-' + n.toString(16).toUpperCase().padStart(8, '0');
  const original = 'original-' + n, pdf = await PDFDocument.create();
  pdf.addPage().drawText('LOCAL DEMO ENROLLMENT ' + n);
  const bytes = await pdf.save();
  const answers = { 'c.first': name, 'c.last': 'Demo', 'c.dob': '2020-01-01', 'p1.name': 'Demo Parent', 'p1.email': family };
  const data = { answers, lang, submittedAt: '2026-12-06T20:00:00Z', signatures: [], documents: [],
    contractVersion: LIVE_R4_CONTRACT, dcy01234: true };
  const payload = (await seal(enc.encode(JSON.stringify(data)), 'h2h-enrollment-payload-v1')).toString('base64');
  const paths = ['ohio', 'h2h'].map(kind => ref + '/' + kind);
  for (const [i, kind] of ['ohio','h2h'].entries()) {
    mock.storage.set('enrollment-pdfs/' + paths[i], await seal(bytes, 'h2h-enrollment-pdf-v2:' + ref + ':' + kind));
  }
  const [app] = await q(`insert into website_private.enrollment_applications
    (reference,idempotency_key,created_at,form_version,language,program,contact_email_hash,child_hash,payload_enc,start_date,
    pdf_status,pdf_path,h2h_pdf_path,pdf_sha256,h2h_pdf_sha256,staff_email_status,family_email_status,finalize_status,status)
    values ($1,$1,case when $2 then now()-interval '40 days' else now()-interval '1 minute' end,
    $10,$3,'preschool','a','b',$4,date '2026-12-20','generated',$5,$6,$7,$7,$8,$9,'done','complete')
    returning id`, [ref, historical, lang, payload, ...paths, sha(bytes), historical ? 'sent' : 'pending', familyEmail ? 'pending' : 'skipped', FORM_VERSION]);
  const record = reused
    ? await pg.rpc('child_record_link_p1', { p_application: app.id, p_match_key: reused, p_test: false, p_approved_by: 'fixture' })
    : await pg.rpc('child_record_register_p1', { p_application_reference: ref, p_status: status, p_test: false, p_approved_by: 'fixture' });
  drive.files.set(original, { metadata: folder(original, name + ' Demo', 'mock-root') });
  await q("insert into website_private.enrollment_drive_items (archive,item_key,drive_id) values ('mock-root',$1,$2)",
    ['folder:application:' + ref, original]);
  return { ref, app, child: record, original };
}
async function initial(record) {
  await sweep();
  return until(() => mailWith(record.ref).find(m => m.body.to[0] === director && link(m.body)), 'Director notification');
}
async function activeDrive(record) {
  return until(async () => {
    const row = await child(record);
    return row.provision_status === 'provisioned' && row;
  }, 'Drive provisioning');
}
function emailPreview(message, label) {
  return '<!doctype html><html lang="en"><meta charset="utf-8"><title>' + label +
    '</title><body><p style="font:14px Arial;color:#404f75;text-align:center">Synthetic local preview · ' + label +
    '</p>' + message.html.replace(/http:\/\/127\.0\.0\.1:8899\/staff\/approve-enrollment\/#(?:[a-f0-9]{64})/g, '#preview') + '</body></html>';
}
try {
  await mkdir(out, { recursive: true });
  process.env.H2H_TEST_PGLITE = '1';
  pg = await startPg();
  assert.equal((await q("select enabled from website_private.feature_flags where key='enrollment_approval'"))[0].enabled, false);
  await q("update website_private.feature_flags set enabled=true,updated_at=now()-interval '3 minutes' where key in ('child_records','enrollment_approval')");
  mock = await startMockV130(9494, pg);
  drive = await startDriveMock();
  for (const [id, name] of [['mock-root','Enrollment Records - Confidential'], ['mock-child-root','Child Records - Confidential']]) {
    drive.files.set(id, { metadata: folder(id, name) });
  }
  backend = launch(process.env.DENO || 'deno', ['run', '--no-lock', '--allow-env', '--allow-net=127.0.0.1', '--allow-read',
    '--preload', 'enrollment/test/drive-test-preload.mjs', 'supabase/functions/submit-enrollment/index.ts'], {
    SUPABASE_URL: gateway, SUPABASE_SERVICE_ROLE_KEY: 'test-service', DENO_SERVE_ADDRESS: 'tcp:127.0.0.1:8896',
    H2H_ALLOWED_ORIGIN: site, H2H_SITE_URL: site, H2H_APP_DATA_KEY: key.toString('base64'), H2H_RESEND_API_KEY: 'fixture',
    H2H_RESEND_URL: gateway + '/resend/emails', H2H_DIRECTOR_EMAIL: director, H2H_STAFF_BCC: archive, H2H_ADMIN_SECRET: fixtureAdmin,
    H2H_FLAG_TTL_MS: '0', H2H_DRIVE_TEST_MODE: 'mock', H2H_DRIVE_ARCHIVE_ENABLED: 'true', H2H_DRIVE_ARCHIVE_ROOT_ID: 'mock-root',
    H2H_DRIVE_ARCHIVE_SINCE: '2100-01-01T00:00:00Z', H2H_CHILD_RECORDS_ROOT_ID: 'mock-child-root',
    H2H_DRIVE_OAUTH_JSON: '{"client_id":"mock","client_secret":"mock","refresh_token":"mock"}',
    H2H_APPROVAL_RESEND_CLICK_TRACKING_DISABLED: 'true',
  });
  server = launch(process.execPath, ['enrollment/test/serve.mjs','8899'], { H2H_TEST_ENDPOINT: edge });
  await until(async () => {
    try { return (await fetch(edge)).status === 405 && (await fetch(site + '/staff/approve-enrollment/')).ok; }
    catch { return false; }
  }, 'local build and Edge Function');
  const records = [];
  for (const [i, lang] of ['en','es','fr','ar','sw'].entries()) {
    const record = await seed(i + 1, lang, i === 0 ? 'Avery' : ['','Jordan','Quinn','Morgan','Taylor'][i], { familyEmail: i === 0 });
    record.notice = await initial(record);
    record.token = link(record.notice.body);
    records.push(record);
    assert.match(record.notice.body.text, /This approval link expires on .*Eastern Time\./);
    assert.match(record.notice.body.html, />Approve Enrollment<\/a>/);
    assert.match(record.notice.body.text, /After reviewing the enrollment application and completing the required administrative procedures/);
    assert.match(record.notice.body.text, new RegExp('Master child record: ' + record.child.child_id));
    assert.match(record.notice.body.text, /Official English DCY 01234/);
    assert.equal(record.notice.body.attachments.length, 2);
    assert.equal(record.notice.body.bcc, undefined);
    const copy = mailWith(record.ref).find(m => m.body.to[0] === archive);
    assert.equal(copy.body.attachments.length, 2);
    assert.equal(link(copy.body), record.token, 'both management mailboxes share one approval token');
    assert.equal((await approvals(record))[0].token_hash, sha(record.token));
    assert.equal((await child(record)).status, 'pending_enrollment');
  }
  const [avery, jordan, quinn, morgan, taylor] = records;
  const familyMail = mock.emails.find(m => m.body.to[0] === family);
  assert.ok(familyMail && !link(familyMail.body));
  const [expiry] = await q(`select ((expires_at at time zone 'America/New_York')::date -
    (issued_at at time zone 'America/New_York')::date) as days
    from website_private.enrollment_approvals where child_record=$1`, [avery.child.id]);
  assert.equal(expiry.days, 30);
  pass('Five-language intake emails retain both PDFs and share one approval token with both management mailboxes; family email carries no token; default expiry is 30 Eastern calendar days');

  const initialFolders = await activeDrive(avery);
  const [category] = descendants(initialFolders.drive_folder_id);
  const [shortcut] = descendants(category.id);
  const beforeFiles = drive.files.size;
  assert.equal(shortcut.shortcutDetails.targetId, avery.original);
  assert.equal((await fetch(edge + '/approval/confirm?token=invalid')).status, 405);
  assert.equal((await preview(avery.token)).body.state, 'eligible');
  assert.deepEqual(Object.keys((await preview(avery.token)).body).sort(), ['childId','name','reference','state','status']);
  assert.equal((await preview('0'.repeat(64))).body.state, 'invalid');
  assert.equal((await confirm(avery.token, '2040-02-30')).status, 422);
  assert.equal((await confirm(avery.token, '', { confirmed: false })).status, 422);
  assert.equal((await confirm(avery.token, '2040-03-13', { childId: jordan.child.child_id })).status, 400);
  assert.equal((await confirm(avery.token, '2040-03-13', { reference: jordan.ref })).status, 400);
  assert.equal((await post('approval/preview', { token: avery.token }, { origin: 'https://untrusted.example' })).status, 403);
  assert.equal((await approvals(avery))[0].approved_at, null);
  const hits = await Promise.all(Array.from({ length: 31 }, () => post('approval/preview', { token: 'a'.repeat(64) }, { 'x-forwarded-for': '192.0.2.99' })));
  assert.equal(hits.filter(r => r.status === 429).length, 1);
  for (const role of ['anon','authenticated']) {
    await assert.rejects(pg.db.transaction(async tx => {
      await tx.exec('set local role ' + role);
      await tx.query("select public.enrollment_approval_authorize_p1('x','x',false,null)");
    }), /permission denied/);
  }
  pass('GET and repeated preview are non-consuming; malformed dates, missing confirmation, manipulated identifiers and foreign origins fail; throttling and RPC grants apply');

  browser = await chromium.launch({ executablePath: process.env.H2H_CHROMIUM_PATH || undefined });
  for (const [label, viewport] of [['desktop',{ width: 1366, height: 940 }], ['mobile',{ width: 390, height: 844 }]]) {
    const page = await browser.newPage({ viewport });
    const failures = [];
    const requests = [];
    page.on('request', request => requests.push(request));
    page.on('pageerror', error => failures.push(error.message));
    const response = await page.goto(site + '/staff/approve-enrollment/#' + avery.token);
    await page.getByRole('button', { name: 'Approve Enrollment', exact: true }).waitFor();
    assert.equal(new URL(page.url()).hash, '');
    assert.ok((await response.allHeaders())['cache-control']?.includes('no-store'));
    assert.equal(await page.getByRole('button', { name: 'Approve Enrollment', exact: true }).isDisabled(), true);
    await page.screenshot({ path: out + '/approval-' + label + '.png', fullPage: true });
    await page.locator('#start').fill('2040-03-13');
    assert.equal(await page.locator('#approve').isDisabled(), true);
    await page.locator('#confirm').check();
    assert.equal(await page.locator('#approve').isDisabled(), false);
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByText('Approval canceled.', { exact: false }).waitFor();
    assert.deepEqual(failures, []);
    assert.ok(requests.every(request => !request.url().includes(avery.token) &&
      !String(request.headers().referer ?? '').includes(avery.token) &&
      [site,edge].includes(new URL(request.url()).origin)));
    await page.close();
  }
  assert.equal((await child(avery)).status, 'pending_enrollment');
  pass('Desktop and mobile confirmation page clears the URL token, requires date and checkbox, and Cancel leaves the link usable');

  const race = await Promise.all([confirm(avery.token), confirm(avery.token, '2041-04-20')]);
  assert.equal(race.filter(r => r.body.state === 'approved').length, 1);
  assert.equal(race.filter(r => r.body.state === 'used').length, 1);
  const successful = race.find(r => r.body.state === 'approved');
  const [recorded] = await approvals(avery);
  const moved = await activeDrive(avery);
  assert.equal(recorded.start_date.toISOString().slice(0,10), successful.body.startDate);
  assert.equal(recorded.authorization_method, 'secure_director_email_approval');
  assert.equal(recorded.recipient, director);
  assert.equal(recorded.previous_status, 'pending_enrollment');
  assert.equal(recorded.new_status, 'active');
  assert.equal(moved.drive_folder_id, initialFolders.drive_folder_id);
  const active = descendants('mock-child-root').find(f => f.name === 'Active Children');
  assert.equal(drive.files.get(moved.drive_folder_id).metadata.parents[0], active.id);
  assert.deepEqual(descendants(moved.drive_folder_id).map(f => f.id), [category.id]);
  assert.deepEqual(descendants(category.id).map(f => [f.id,f.shortcutDetails.targetId]), [[shortcut.id,avery.original]]);
  assert.equal(drive.files.size, beforeFiles + 1, 'only Active Children was added');
  assert.equal((await child(jordan)).status, 'pending_enrollment');
  assert.equal((await preview(avery.token)).body.state, 'used');
  assert.equal((await confirm(avery.token)).body.state, 'used');
  await sweep();
  assert.equal(mailWith('enrollment-approved/' + recorded.reference).length, 1);
  pass('Concurrent requests produce one approval with a future calendar date; replay is rejected; independent sibling stays pending and the existing folder, category and shortcut move intact');
  const notice = mailWith('enrollment-approved/' + recorded.reference)[0].body;
  assert.match(notice.subject, /^Enrollment Approved — Avery Demo$/);
  assert.deepEqual(notice.to, [director]);
  assert.deepEqual(notice.bcc, [archive]);
  assert.equal(link(notice), undefined, 'archive confirmation must not contain an approval token');
  assert.match(notice.text, /Moved to Active Children/);
  await writeFile(out + '/director-notification.html', emailPreview(avery.notice.body, 'Director enrollment notification'));
  await writeFile(out + '/approval-confirmation-email.html', emailPreview(notice, 'Director approval confirmation'));
  await writeFile(out + '/director-notification.txt', avery.notice.body.text.replace(avery.token, '[REDACTED DEMO TOKEN]'));
  await writeFile(out + '/approval-confirmation-email.txt', notice.text);
  const emailPage = await browser.newPage({ viewport: { width: 760, height: 900 } });
  for (const [filename, message, label] of [
    ['director-notification', avery.notice.body, 'Director enrollment notification'],
    ['approval-confirmation-email', notice, 'Director approval confirmation'],
  ]) {
    await emailPage.setContent(emailPreview(message, label));
    await emailPage.screenshot({ path: out + '/' + filename + '.png', fullPage: true });
  }
  await emailPage.close();

  const hist = await seed(20,'en','Existing',{ historical: true });
  const request = randomUUID();
  assert.equal((await reissue(hist, request, false)).status, 401);
  assert.equal((await reissue({ ...hist, child: jordan.child })).status, 409);
  assert.equal((await reissue(hist, request)).status, 200);
  assert.equal((await reissue(hist, request)).status, 200);
  const first = mailWith(request)[0];
  assert.ok(first);
  assert.deepEqual(first.body.to, [director]);
  assert.deepEqual(first.body.bcc, [archive]);
  assert.equal(mailWith(request).length, 1);
  assert.equal((await reissue(hist)).status, 200);
  assert.equal((await preview(link(first.body))).body.state, 'revoked');
  assert.equal((await child(hist)).status, 'pending_enrollment');
  await q("update website_private.enrollment_approvals set issued_at=now()-interval '40 days',expires_at=now()-interval '1 day' where child_record=$1 and revoked_at is null", [hist.child.id]);
  const expired = mock.emails.filter(m => m.body.subject.startsWith('Replacement') && m.body.subject.endsWith(hist.ref)).at(-1);
  assert.equal((await preview(link(expired.body))).body.state, 'expired');
  assert.equal((await child(hist)).status, 'pending_enrollment');
  assert.equal((await reissue(hist)).status, 200);
  assert.equal((await preview(link(mock.emails.at(-1).body))).body.state, 'eligible');
  const stale = await seed(21,'en','Former');
  stale.token = link((await initial(stale)).body);
  for (const status of ['former','pending_enrollment']) {
    await pg.rpc('child_record_set_status_p1', { p_child_id: stale.child.child_id, p_status: status, p_actor: 'fixture' });
    assert.equal((await confirm(stale.token)).body.state, 'revoked');
  }
  const [{ match_key }] = await q('select match_key from website_private.child_record_applications where application_id=$1', [avery.app.id]);
  const returning = await seed(22,'en','Avery',{ reused: match_key });
  assert.equal(returning.child.id, avery.child.id);
  await sweep();
  assert.ok(mailWith(returning.ref).some(m => !link(m.body)));
  assert.ok(!mailWith(returning.ref).some(m => link(m.body)));
  assert.equal((await child(avery)).status, 'active');
  assert.equal((await reissue(returning)).status, 409);
  pass('Restricted reissue supports an existing pending child; replacement revokes old links; expiry leaves the record pending; former and already-active records reject stale approvals and returning intake has no approval link');

  const browserPage = await browser.newPage();
  await browserPage.goto(site + '/staff/approve-enrollment/#' + jordan.token);
  await browserPage.locator('#start').fill('2040-05-04');
  await browserPage.locator('#confirm').check();
  drive.control.failPatch = true;
  await browserPage.locator('#approve').click();
  await browserPage.getByRole('heading', { name: 'Enrollment Approved' }).waitFor();
  await browserPage.getByText('The child\'s confidential Google Drive record is being updated automatically.', { exact: false }).waitFor();
  await browserPage.screenshot({ path: out + '/approval-completed-pending.png', fullPage: true });
  await browserPage.close();
  const [pending] = await approvals(jordan);
  assert.equal((await child(jordan)).status, 'active');
  assert.match(mailWith('enrollment-approved/' + pending.reference)[0].body.text, /Pending —/);
  await q("update website_private.child_records set provision_status='provisioned' where id=$1", [jordan.child.id]);
  await sweep();
  assert.equal((await approvals(jordan))[0].drive_status, 'pending', 'a stale DB receipt cannot claim verified relocation');
  assert.equal((await child(jordan)).provision_status, 'pending');
  await sweep();
  await activeDrive(jordan);
  assert.equal((await approvals(jordan))[0].drive_status, 'verified');
  assert.equal(mailWith('enrollment-approved/' + pending.reference).length, 1);
  await q('update website_private.child_records set attempts=11 where id=$1', [quinn.child.id]);
  drive.control.failPatch = true;
  assert.equal((await confirm(quinn.token)).body.state, 'approved');
  await q("update website_private.child_records set attempts=11,retry_at=now() where id=$1 and provision_status='pending'", [quinn.child.id]);
  drive.control.failPatch = true;
  await sweep();
  assert.equal((await child(quinn)).status, 'active');
  assert.equal((await approvals(quinn))[0].drive_status, 'failed');
  assert.ok(mock.emails.some(m => m.body.subject.includes('Child record needs manual reconciliation') && m.body.text.includes(quinn.child.child_id)));
  const failed = (await approvals(quinn))[0];
  await q("update website_private.child_records set attempts=0,retry_at=now(),provision_status='pending' where id=$1", [quinn.child.id]);
  await sweep();
  assert.equal((await approvals(quinn))[0].drive_status, 'verified');
  assert.equal(mailWith('enrollment-approved/' + failed.reference).length, 1);
  const worklist = await readFile(new URL('../../docs/deploy/enrollment-approval-recovery.sql', import.meta.url), 'utf8');
  const deferred = await seed(41, 'en', 'Deferred', { familyEmail: true });
  const testChild = await seed(42, 'en', 'Marked Test');
  await q('update website_private.child_records set is_test=true where id=$1', [testChild.child.id]);
  mock.ctl.failRpc = 'enrollment_approval_issue_p1';
  assert.equal((await sweep()).status, 200);
  mock.ctl.failRpc = null;
  const deferredWork = (await q(worklist)).find(item => item.reference === deferred.ref);
  assert.equal(deferredWork.child_id, deferred.child.child_id);
  assert.ok(!(await q(worklist)).some(item => [testChild.ref, hist.ref, morgan.ref].includes(item.reference)));
  await until(() => logs.includes(JSON.stringify({
    event: 'enrollment_approval_intake_link_omitted', reference: deferred.ref, reason: 'issuance_error',
  })), 'sanitized issuance failure log');
  assert.ok(mailWith(deferred.ref).some(m => m.body.to[0] === director && !link(m.body) && m.body.attachments.length === 2));
  assert.ok(mailWith(deferred.ref).some(m => m.body.to[0] === family && !link(m.body)));
  assert.equal((await approvals(deferred)).length, 0);
  assert.equal((await reissue(testChild)).status, 409);
  const recoveryId = randomUUID();
  assert.equal((await reissue(deferred, recoveryId, false)).status, 401);
  assert.equal((await reissue(deferred, recoveryId)).status, 200);
  assert.equal((await reissue(deferred, recoveryId)).status, 200);
  const [recoveredMail] = mailWith('enrollment-approval-reissue/' + recoveryId);
  assert.deepEqual(recoveredMail.body.to, [director]);
  assert.ok(link(recoveredMail.body));
  assert.equal(mailWith('enrollment-approval-reissue/' + recoveryId).length, 1);
  assert.ok(!(await q(worklist)).some(item => item.reference === deferred.ref));
  pass('An issuance RPC outage preserves normal staff intake and family email, logs the reference, and leaves a restricted worklist entry recoverable through one Director-only reissue');
  for (const item of [...records, hist, stale]) assert.ok(!logs.includes(item.token ?? 'zzTEST_UNSET'));
  await q("update website_private.feature_flags set enabled=false where key='enrollment_approval'");
  assert.equal((await preview(morgan.token)).status, 503);
  assert.equal((await preview(taylor.token)).status, 503);
  assert.equal((await post('supplemental/submit', {})).status, 503);
  pass('Approval survives a temporary Drive outage, the sweep recovers without duplicate email, permanent failure raises the established staff notice, and both feature gates stay independent');
  await writeFile(out + '/results.json', JSON.stringify({ checks: results }, null, 2));
} catch (error) {
  console.error(error);
  // These local logs contain only synthetic fixture metadata; no raw request bodies are captured.
  console.error(logs.slice(-3500));
  process.exitCode = 1;
} finally {
  await browser?.close();
  backend?.kill();
  server?.kill();
  drive?.close();
  mock?.close();
  await pg?.stop();
}
