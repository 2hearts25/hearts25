// Newly recorded administrative communication consents carry the current wording identifiers; historical records are untouched.
// Real SQL migrations on a throwaway local PostgreSQL 16: history is written by the EARLIER functions, then the new migration is applied.
// Synthetic data only. Nothing is sent.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPg } from './pg-local.mjs';
import { CONSENT_WORDING } from '../agreements.mjs';

const MIGRATION = '20261201000000_consent_wording_identifiers.sql';
const OVERLAP = '20261201090000_admin_consent_wording_versions.sql';
const FORWARD = '20261201225044_reconcile_consent_wording_forward.sql';
const hostedOrder = process.env.H2H_TEST_HOSTED_CONSENT_ORDER === '1';
const pg = await startPg(55660, { skip: [MIGRATION, OVERLAP, FORWARD] }); const { rpc, db } = pg;
const apply = file => (process.env.H2H_TEST_PGLITE === '1' ? db.exec : db.query).call(db,
  readFileSync(new URL('../../supabase/migrations/' + file, import.meta.url), 'utf8'));
const q = async (s, a = []) => (await db.query(s, a)).rows;
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };
const TABLES = ['marketing_contacts', 'marketing_consent_events', 'contact_channel_consents', 'contact_channel_consent_events', 'comms_audit_log'];
const snapshot = async () => Object.fromEntries(await Promise.all(TABLES.map(async x => [x, (await q(`select to_jsonb(t)::text j from website_private.${x} t order by id::text`)).map(r => r.j)])));
const add = async email => (await rpc('contact_add_p4', { p: { email, relationship: { kind: 'enrollment', status: 'active', ref: 'app:' + email } }, p_actor: 'test' })).id;
const subscribe = async (email, key) => rpc('marketing_record_p3', { p_email: email, p_choice: 'yes', p_language: 'fr', p_source: 'enrollment-application', p_version: 'NL-1.0', p_sha: 'a'.repeat(64), p_event_key: key });
const contact = async id => (await q('select * from website_private.marketing_contacts where id = $1', [id]))[0];
const lastMarketing = async id => (await q('select event, consent_version from website_private.marketing_consent_events where contact_id = $1 order by id desc limit 1', [id]))[0];
const channel = async (id, ch) => (await q('select * from website_private.contact_channel_consents where contact_id = $1 and channel = $2', [id, ch]))[0];
const lastChannel = async id => (await q('select event, consent_version from website_private.contact_channel_consent_events where contact_id = $1 order by id desc limit 1', [id]))[0];
const setChannel = (id, ch, action, phone = null) => rpc('channel_consent_set_p5', { p_contact: id, p_channel: ch, p_action: action, p_destination: phone, p_type: phone ? 'mobile' : null, p_actor: 'director', p_evidence: 'signed paper form (synthetic)' });

try {
  // ---------- history written before this release ----------
  const ids = {};
  for (const k of ['unsub', 'link', 'provider', 'adminunsub', 'regrant', 'keep', 'fresh', 'nothing', 'documented', 'emergency']) ids[k] = await add(`${k}@example.com`);
  for (const k of ['unsub', 'provider', 'adminunsub']) await subscribe(`${k}@example.com`, 'hist-' + k);
  await setChannel(ids.regrant, 'operational_email', 'grant'); await setChannel(ids.regrant, 'operational_email', 'withdraw');
  await setChannel(ids.keep, 'operational_email', 'grant');
  await t('before the migration the earlier functions write the earlier identifiers (the defect being corrected)', async () => {
    assert.equal((await channel(ids.keep, 'operational_email')).consent_version, 'COMMS-1.0');
    assert.equal((await lastChannel(ids.keep)).consent_version, null);
  });
  if (hostedOrder) {
    // The production ledger already contains the overlapping administrator migration.
    await apply(OVERLAP);
    await setChannel(ids.fresh, 'operational_email', 'grant');
    assert.equal((await lastChannel(ids.fresh)).consent_version, CONSENT_WORDING.comms);
  }
  const before = await snapshot();
  for (const file of hostedOrder ? [MIGRATION, FORWARD] : [MIGRATION, OVERLAP, FORWARD]) await apply(file);

  await t('applying the migration changes no existing consent, event or audit row', async () => assert.deepEqual(await snapshot(), before));
  await t('the identifiers inside the database equal the website and server identifiers', async () => {
    for (const k of ['comms', 'emergency', 'newsletter']) assert.equal((await q('select website_private.consent_wording($1) v', [k]))[0].v, CONSENT_WORDING[k], k);
  });
  await t('function privileges are unchanged: service role only', async () => {
    const rows = await q(`select p.proname, has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') auth, has_function_privilege('service_role', p.oid, 'execute') service
      from pg_proc p where p.proname = any($1)`, [['consent_wording', 'marketing_unsubscribe_p3', 'contact_marketing_p4', 'contact_verified_p4', 'contact_delivery_event_p4', 'channel_consent_set_p5', 'emergency_preference_set_p6']]);
    assert.equal(rows.length, 7); for (const r of rows) assert.deepEqual([r.anon, r.auth, r.service], [false, false, true], r.proname);
  });

  // ---------- new records ----------
  await t('administrator channel authorization: row and history carry the current identifier', async () => {
    assert.equal((await setChannel(ids.fresh, 'operational_email', 'grant')).ok, true); assert.equal((await setChannel(ids.fresh, 'telephone_text', 'grant', '216-555-0142')).ok, true);
    for (const ch of ['operational_email', 'telephone_text']) assert.equal((await channel(ids.fresh, ch)).consent_version, CONSENT_WORDING.comms, ch);
    assert.deepEqual(await lastChannel(ids.fresh), { event: 'admin_granted', consent_version: CONSENT_WORDING.comms });
  });
  await t('documented re-authorization over an earlier record uses the current identifier; the earlier history stays as written', async () => {
    const old = await q('select to_jsonb(e)::text j from website_private.contact_channel_consent_events e where contact_id = $1 order by id', [ids.regrant]);
    await setChannel(ids.regrant, 'operational_email', 'grant');
    const row = await channel(ids.regrant, 'operational_email'); assert.deepEqual([row.status, row.consent_version, row.source, row.consent_sha256, row.application_ref], ['granted', CONSENT_WORDING.comms, 'administrator', null, null]);
    const now = await q('select to_jsonb(e)::text j from website_private.contact_channel_consent_events e where contact_id = $1 order by id', [ids.regrant]);
    assert.deepEqual(now.slice(0, old.length), old); assert.equal(now.length, old.length + 1);
  });
  await t('withdrawing an earlier authorization keeps the identifier it was given under', async () => {
    await setChannel(ids.keep, 'operational_email', 'withdraw');
    const row = await channel(ids.keep, 'operational_email'); assert.deepEqual([row.status, row.consent_version], ['withdrawn', 'COMMS-1.0']);
  });
  await t('a withdrawal recorded where nothing existed creates a record with the current identifier', async () => {
    await setChannel(ids.nothing, 'operational_email', 'withdraw');
    assert.equal((await channel(ids.nothing, 'operational_email')).consent_version, CONSENT_WORDING.comms);
    assert.deepEqual(await lastChannel(ids.nothing), { event: 'admin_withdrawn', consent_version: CONSENT_WORDING.comms });
  });
  await t('newsletter: administrator unsubscribe, written request and provider opt-out record the current identifier', async () => {
    assert.equal((await rpc('contact_marketing_p4', { p_id: ids.adminunsub, p_action: 'unsubscribe', p_evidence: null, p_actor: 'director' })).ok, true);
    assert.deepEqual(await lastMarketing(ids.adminunsub), { event: 'admin_unsubscribe', consent_version: CONSENT_WORDING.newsletter });
    await rpc('marketing_unsubscribe_p3', { p_email: 'unsub@example.com', p_source: 'written-request' });
    assert.deepEqual(await lastMarketing(ids.unsub), { event: 'unsubscribe', consent_version: CONSENT_WORDING.newsletter });
    await rpc('contact_delivery_event_p4', { p_event_id: 'evt-1', p_type: 'provider_unsubscribed', p_email: 'provider@example.com', p_detail: 'synthetic' });
    assert.deepEqual(await lastMarketing(ids.provider), { event: 'provider_unsubscribe', consent_version: CONSENT_WORDING.newsletter });
  });
  await t('newsletter: confirmation from the emailed link records the current identifier on the contact and its history', async () => {
    await rpc('contact_verified_p4', { p_id: ids.link, p_action: 'confirm', p_lang: 'sw', p_event_key: 'link-1' });
    const c = await contact(ids.link); assert.deepEqual([c.status, c.consent_version], ['subscribed', CONSENT_WORDING.newsletter]);
    assert.deepEqual(await lastMarketing(ids.link), { event: 'confirmed', consent_version: CONSENT_WORDING.newsletter });
  });
  await t('newsletter consent staff record from their own evidence stays marked "documented" (no website wording was shown)', async () => {
    await rpc('contact_marketing_p4', { p_id: ids.documented, p_action: 'documented_consent', p_evidence: 'signed paper form 12/1/2026 (synthetic)', p_actor: 'director' });
    assert.equal((await contact(ids.documented)).consent_version, 'documented');
  });
  await t('emergency email preference changes made by staff record the current identifier', async () => {
    for (const out of [true, false]) {
      await rpc('emergency_preference_set_p6', { p_contact: ids.emergency, p_opt_out: out, p_evidence: 'parent request (synthetic)', p_actor: 'director' });
      const [a] = await q('select action, detail from website_private.comms_audit_log where contact_id = $1 order by id desc limit 1', [ids.emergency]);
      assert.deepEqual([a.action, a.detail.version, a.detail.evidence], [out ? 'emergency_email_opt_out' : 'emergency_email_reauthorized', CONSENT_WORDING.emergency, 'parent request (synthetic)']);
    }
  });
  await t('no pre-existing history row was altered by any of the new actions', async () => {
    const after = await snapshot();
    for (const x of ['marketing_consent_events', 'contact_channel_consent_events', 'comms_audit_log']) assert.deepEqual(before[x].filter(j => !after[x].includes(j)), [], x);
  });
  await t('the forward migration can be applied twice', async () => { await apply(FORWARD); });
  console.log(`CONSENT LABELS: ${n} passed`);
} finally { await pg.stop(); }
