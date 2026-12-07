// LIVE-001 (2026-12-06 corrective release): emergency contact → authorized pickup person.
// Part A: the shared rules in core.mjs (the identical module the Edge Function validates with) — normalization, prefill and the
//         server-side validate() outcome. Part B: the built registration page in Chrome (static dist/, production CSP, no backend):
//         prefill, no preselected authorization, Back/Next and language switching without duplicates, reconciliation when a
//         contact changes or is no longer released, the name-split review gate, and the named conflict messages.
// Synthetic data only. Run after `node build.mjs`:  node enrollment/test/pickup-live-001.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import {
  contactMatchesPickup, contactPickupPrefill, unmatchedReleasedContacts, pickupRelationshipOf, phoneKey, personNameKey,
  pickupAuthorizationScope, validate,
} from '../core.mjs';
import { sample130 } from './sample-data.mjs';

const require = createRequire(import.meta.url);
const schema = JSON.parse(await readFile(new URL('../schema.json', import.meta.url), 'utf8'));
const pass = name => console.log('PASS', name);

// ---------------------------------------------------------------- Part A: shared rules ----------------------------------------
const c = (name, phone = '(216) 555-0101') => ({ name, phone, release: 'yes' });
const r = (first, last, phone = '216-555-0101') => ({ first, last, phone });
// Equivalent forms that must match.
for (const [contact, row] of [
  [c('Smith, Jane'), r('Jane', 'Smith')],
  [c('  JANE   smith '), r('jane', 'SMITH')],
  [c('Jane Smith', '+1 (216) 555-0101'), r('Jane', 'Smith', '216.555.0101')],
  [c('Jane Smith', '2165550101'), r('Jane', 'Smith', '1-216-555-0101')],
  [c('Smith Jane'), r('Jane', 'Smith')], // surname first without a comma (existing behavior kept)
  [c('José García'), r('José', 'García')], // canonical (NFD vs NFC) forms of the same name
  [c('Mary Ann Smith-Jones'), r('Mary Ann', 'Smith-Jones')],
  [c('van der Berg, Anna'), r('Anna', 'van der Berg')],
  [c('John Smith, Jr.'), r('John', 'Smith, Jr.')],
  [c('نورا العلي'), r('نورا', 'العلي')],
]) assert.equal(contactMatchesPickup(contact, row), true, JSON.stringify([contact, row]));
// Different people or numbers that must NOT match (no fuzzy, no telephone-only, no compatibility folding, no partial names).
for (const [contact, row] of [
  [c('Jane Smith'), r('Jane', 'Smyth')],
  [c('Jane Smith'), r('Janet', 'Smith')],
  [c('Jane Smith', '2165550101'), r('Jane', 'Smith', '2165550102')],
  [c('Jane Smith'), r('Someone', 'Else')], // telephone alone never identifies a person
  [c('Ｊane Smith'), r('Jane', 'Smith')], // full-width letter: a different string, not silently folded
  [c('Mary Ann Smith'), r('Mary', 'Smith')], // a dropped middle name is a different identity string
  [c('John Smith, Jr.'), r('John', 'Smith')], // a dropped suffix is not the same person record
  [c('Jane Smith', '44 20 7946 0101'), r('Jane', 'Smith', '+1 44 20 7946 0101')], // +1 only strips a 10-digit US number
  [c('Jane Smith', ''), r('Jane', 'Smith', '')],
]) assert.equal(contactMatchesPickup(contact, row), false, JSON.stringify([contact, row]));
assert.equal(phoneKey('+1 (216) 555-0101'), '2165550101');
assert.equal(personNameKey(' Smith ,  Jane '), 'smith, jane');
pass('normalization: case, whitespace, NFC, surname-first comma, telephone punctuation and +1; no fuzzy or telephone-only matching');

// Prefill: reliable splits fill first/last; anything else is prefilled for review, never invented; it always matches its contact.
const prefill = name => contactPickupPrefill({ name, phone: ' (216) 555-0101 ', rel: 'Grandmother' });
assert.deepEqual(prefill('Smith, Jane'), { first: 'Jane', last: 'Smith', phone: '(216) 555-0101', relationship: 'grandparent', nameReview: false });
assert.deepEqual(prefill('Jane Smith'), { first: 'Jane', last: 'Smith', phone: '(216) 555-0101', relationship: 'grandparent', nameReview: false });
for (const name of ['Mary Ann Smith', 'Anna van der Berg', 'John Smith Jr.', 'John Smith, Jr.', 'Fatuma binti Ali', 'Cher']) {
  const p = prefill(name);
  assert.equal(p.nameReview, true, name + ' needs parent review');
  assert.equal(contactMatchesPickup({ name, phone: '2165550101' }, p), true, name + ' prefill matches its own contact');
}
assert.equal(prefill('Cher').last, '', 'a missing last name is left blank, not invented');
assert.deepEqual(['Abuela', 'tía', 'Uncle.', 'friend', 'جدة', 'Bibi', 'Godmother', 'Mom’s coworker', ''].map(pickupRelationshipOf),
  ['grandparent', 'aunt-uncle', 'aunt-uncle', 'family-friend', 'grandparent', '', '', '', '']);
pass('prefill: reliable first/last split only, review flag otherwise, relationship only when unambiguous');

// validate() — the same function the server runs on submission.
const base = () => {
  const data = structuredClone(sample130);
  data.ec = [{ ...data.ec[0], name: 'Aunt-Test, Grace', phone: '+1 216 555 0147' }, data.ec[1]];
  data.pu = [{ last: 'Aunt-Test', first: 'Grace', phone: '(216) 555-0147', relationship: 'aunt-uncle' }];
  delete data['pu.none'];
  data.pu[0].authorized = true; data.pu[0].authorizationFor = pickupAuthorizationScope(data.pu[0], data);
  return data;
};
const pickupErrs = data => Object.fromEntries(Object.entries(validate(data, schema, { today: '2026-12-06' }).errors).filter(([k]) => /^pu/.test(k)));
assert.deepEqual(pickupErrs(base()), {}, 'comma name and +1 telephone are accepted');
{ const d = base(); d.pu[0].last = 'Aunt-Tst'; d.pu[0].authorizationFor = pickupAuthorizationScope(d.pu[0], d); assert.equal(pickupErrs(d).pu, 'pickupEmergencyMatch'); }
{ const d = base(); d.pu[0].phone = '(216) 555-0148'; d.pu[0].authorizationFor = pickupAuthorizationScope(d.pu[0], d); assert.equal(pickupErrs(d).pu, 'pickupEmergencyMatch'); }
{ const d = base(); d.pu[0].authorized = false; assert.equal(pickupErrs(d)['pu[0].authorized'], 'pickupAuthorize'); }
{ const d = base(); d.pu[0].first = 'Gracie'; assert.equal(pickupErrs(d)['pu[0].authorized'], 'pickupAuthorize', 'changed identity invalidates the authorization'); }
{ const d = base(); d['pu.none'] = true; assert.equal(pickupErrs(d)['pu.none'], 'pickupConflict'); }
{ const d = base(); d.pu = []; d['pu.none'] = true; assert.equal(pickupErrs(d).pu, 'pickupEmergencyMatch'); }
{ const d = base(); d.ec[0].release = 'no'; d.pu = []; d['pu.none'] = true; assert.deepEqual(pickupErrs(d), {}); }
{ const d = base(); assert.deepEqual(unmatchedReleasedContacts(d), []); d.pu[0].phone = '0'; assert.deepEqual(unmatchedReleasedContacts(d), [0]); }
pass('server validation (shared core): tolerant equivalents accepted; changed person, number or authorization still refused');

// ---------------------------------------------------------------- Part B: built page in Chrome --------------------------------
const { chromium } = require('playwright');
const port = 8897, site = 'http://127.0.0.1:' + port;
const server = spawn(process.execPath, [new URL('./serve.mjs', import.meta.url).pathname, String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(resolve => server.stdout.once('data', resolve));
const browser = await chromium.launch({ executablePath: process.env.H2H_CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
const errors = [];
try {
  const fieldId = path => '#f-' + path.replace(/[^\w]/g, '-');
  async function fillField(page, field, val, path = field.id) {
    if (val === undefined || val === '' || field.t === 'upload') return;
    const target = fieldId(path);
    const locator = page.locator(target);
    if (field.t === 'radio') { if (await page.locator(target + '-' + val).count()) await page.locator(target + '-' + val).check(); }
    else if (field.t === 'checks') { for (const v of val) if (await page.locator(target + '-' + v).count()) await page.locator(target + '-' + v).check(); }
    else if (await locator.count()) {
      if (field.t === 'select' || field.t === 'state') await locator.selectOption(val);
      else if (field.t === 'check') await locator.setChecked(val);
      else if (field.t === 'textna' && val === 'N/A') await page.locator(target + '-na').check();
      else if (await locator.isEnabled() && await locator.inputValue() !== val) await locator.fill(val);
    }
  }
  async function fillStep(page, stepId, data) {
    const step = schema.steps.find(s => s.id === stepId);
    for (const field of step.fields) {
      if (field.t !== 'rep') { await fillField(page, field, data[field.id]); continue; }
      const rows = data[field.id] || [];
      const cards = page.locator('#f-' + field.id + ' .card');
      while (await cards.count() > rows.length) await cards.last().getByRole('button').first().click();
      for (const [i, row] of rows.entries()) {
        if (await cards.count() === i) await page.locator('#f-' + field.id + ' + button').click();
        for (const column of field.f) await fillField(page, column, row[column.id], field.id + '[' + i + '].' + column.id);
      }
    }
  }
  const next = page => page.locator('#enroll-app .nav button.button:not(.secondary)').first().click();
  const back = page => page.locator('#enroll-app .nav button.secondary').first().click();
  const heading = page => page.locator('#step-h').textContent();
  const L = { en: (await import('../i18n/en.mjs')).default, es: (await import('../i18n/es.mjs')).default };

  const page = await browser.newPage();
  // Nothing leaves the machine: production endpoints (analytics beacon, enrollment function) are never contacted.
  await page.route(url => !url.href.startsWith(site), route => route.abort());
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(site + '/register/');
  await page.locator('#enroll-app .nav button.button').first().click(); // intro → child
  const data = structuredClone(sample130);
  data.ec = [
    { name: 'Smith, Rosa', rel: 'Grandmother', city: 'Parma', state: 'OH', phone: '+1 (216) 555-0161', adult: 'yes', canResp: 'yes', release: 'yes' },
    { name: 'Mary Ann Okafor-Test', rel: 'Godmother', city: 'Cleveland', state: 'OH', phone: '(216) 555-0162', adult: 'yes', canResp: 'yes', release: 'yes' },
    { name: 'Tomás Ruiz-Test', rel: 'Neighbor', city: 'Cleveland', state: 'OH', phone: '(216) 555-0163', adult: 'yes', canResp: 'yes', release: 'no' },
  ];
  for (const stepId of ['child', 'parents', 'contacts']) {
    await fillStep(page, stepId, data);
    await next(page);
    assert.equal(await page.locator('#errsum').count(), 0, stepId + ' had validation errors');
  }
  assert.equal(await heading(page), L.en.ui.pickupTitle);
  const cards = page.locator('#f-pu .card');
  // 1. Only the two released contacts, prefilled, none authorized, relationship only where reliable.
  assert.equal(await cards.count(), 2);
  assert.deepEqual(await Promise.all(['first', 'last', 'phone', 'relationship'].map(k => page.locator('#f-pu-0--' + k).inputValue())), ['Rosa', 'Smith', '+1 (216) 555-0161', 'grandparent']);
  assert.deepEqual(await Promise.all(['first', 'last', 'phone', 'relationship'].map(k => page.locator('#f-pu-1--' + k).inputValue())), ['Mary', 'Ann Okafor-Test', '(216) 555-0162', '']);
  assert.equal(await page.locator('input[id$=--authorized]:checked').count(), 0, 'no authorization is preselected');
  assert.equal(await page.locator('#f-pu-0--namecheck').count(), 0, 'a comma name splits reliably');
  assert.ok((await page.locator('#f-pu-1--namecheck').textContent()).includes('Mary Ann Okafor-Test'), 'an uncertain split asks for review');
  pass('released emergency contacts are prefilled (name, phone, reliable relationship), never pre-authorized; uncertain names flagged');

  // 2. The step holds until the split is confirmed or corrected and each person is explicitly authorized.
  await next(page);
  let summary = await page.locator('#errsum').textContent();
  assert.ok(summary.includes(L.en.err.pickupNameReview) && summary.includes(L.en.err.pickupAuthorize), summary);
  await page.locator('#f-pu-1--first').fill('Mary Ann');
  await page.locator('#f-pu-1--last').fill('Okafor-Test');
  assert.equal(await page.locator('#f-pu-1--namecheck').count(), 0, 'correcting the names settles the review');
  await page.locator('#f-pu-1--relationship').selectOption('other');
  await page.locator('#f-pu-1--relationshipOther').fill('Godmother');
  await page.locator('#f-pu-0--authorized').check();
  await page.locator('#f-pu-1--authorized').check();
  // An extra person who is not an emergency contact can still be added.
  await page.locator('#add-pickup').click();
  for (const [k, v] of [['last', 'Mwangi-Test'], ['first', 'Neema'], ['phone', '(216) 555-0164']]) await page.locator('#f-pu-2--' + k).fill(v);
  await page.locator('#f-pu-2--relationship').selectOption('neighbor');
  await page.locator('#f-pu-2--authorized').check();
  await fillField(page, schema.steps.find(s => s.id === 'pickup').fields.find(f => f.id === 'pu.restrict'), 'none');
  await next(page);
  assert.equal(await page.locator('#errsum').count(), 0, 'complete pickup step advances');
  pass('name review and explicit per-person authorization hold the step; corrected entries and an additional person advance');

  // 3. Back to contacts and forward again, and a language switch: nothing duplicated, authorizations kept.
  await back(page); await back(page);
  assert.equal(await heading(page), L.en.steps.contacts);
  await next(page);
  assert.equal(await cards.count(), 3);
  assert.equal(await page.locator('input[id$=--authorized]:checked').count(), 3);
  await page.locator('#lang-top').selectOption('es');
  await page.locator('#step-h').filter({ hasText: L.es.ui.pickupTitle }).waitFor();
  assert.equal(await cards.count(), 3);
  assert.equal(await page.locator('input[id$=--authorized]:checked').count(), 3);
  assert.ok((await page.locator('#pu-note-0').textContent()).includes('Smith, Rosa'));
  await page.locator('#lang-top').selectOption('en');
  await page.locator('#step-h').filter({ hasText: L.en.ui.pickupTitle }).waitFor();
  pass('Back/Next and language changes never duplicate entries or drop authorizations');

  // 4. A changed contact number refills the linked entry and requires renewed authorization; the others are untouched.
  await back(page);
  await page.locator('#f-ec-0--phone').fill('(216) 555-0170');
  await next(page);
  assert.equal(await cards.count(), 3);
  assert.equal(await page.locator('#f-pu-0--phone').inputValue(), '(216) 555-0170');
  assert.equal(await page.locator('#f-pu-0--authorized').isChecked(), false, 'a changed person is never silently authorized');
  assert.equal(await page.locator('#f-pu-1--authorized').isChecked(), true);
  assert.equal(await page.locator('#f-pu-2--authorized').isChecked(), true);
  assert.ok((await cards.nth(0).textContent()).includes(L.en.ui.pickupContactChanged.replace('{n}', '1')));
  await page.locator('#f-pu-0--authorized').check();
  pass('a changed emergency contact updates its entry and requires authorization again');

  // 5. Release changed to No: the parent-confirmed entry stays but loses its authorization (never retained silently).
  await back(page);
  await page.locator('#f-ec-1--release-no').check();
  await next(page);
  assert.equal(await cards.count(), 3);
  assert.equal(await page.locator('#f-pu-1--authorized').isChecked(), false);
  assert.ok((await cards.nth(1).textContent()).includes(L.en.ui.pickupNoLongerReleased));
  await cards.nth(1).getByRole('button', { name: L.en.ui.remove }).click();
  assert.equal(await cards.count(), 2);
  // An untouched automatic entry disappears when its contact is no longer released, and comes back once if released again.
  await back(page);
  await page.locator('#f-ec-2--release-yes').check();
  await next(page);
  assert.equal(await cards.count(), 3);
  assert.equal(await page.locator('#f-pu-2--last').inputValue(), 'Ruiz-Test');
  await back(page);
  await page.locator('#f-ec-2--release-no').check();
  await next(page);
  assert.equal(await cards.count(), 2, 'the untouched automatic entry was withdrawn with the release');
  pass('release changed to No removes the authorization (edited entry) or the untouched automatic entry');

  // 6. Conflicts name the contact: the no-additional-persons statement, and a released contact whose entry no longer matches.
  await page.locator('#f-pu-none').check();
  await next(page);
  summary = await page.locator('#errsum').textContent();
  assert.ok(summary.includes('emergency contact 1 (Smith, Rosa)') && !summary.includes(L.en.err.pickupConflict), summary);
  await page.locator('#f-pu-none').uncheck();
  await page.locator('#f-pu-0--last').fill('Smyth');
  await page.locator('#f-pu-0--authorized').check();
  await next(page);
  summary = await page.locator('#errsum').textContent();
  assert.ok(summary.includes('emergency contact 1 (Smith, Rosa)') && summary.includes('same name and phone number'), summary);
  await page.locator('#f-pu-0--last').fill('Smith');
  await page.locator('#f-pu-0--authorized').check();
  await next(page);
  assert.equal(await page.locator('#errsum').count(), 0);
  pass('conflicting selections are explained and name the specific emergency contact');

  assert.deepEqual(errors, []);
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length), 0);
  pass('no script errors; nothing written to browser storage');
} finally {
  await browser.close();
  server.kill();
  await delay(50);
}
