import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { startPg } from './pg-local.mjs';

const { db, rpc, stop } = await startPg(55661);
try {
  const request = child => ({
    p_idempotency_key: randomUUID(), p_form_version: '1.3.0-E2', p_language: 'en', p_program: 'preschool',
    p_payment_type: 'private', p_start_date: '2027-01-11', p_parent2_status: 'na', p_email_hash: 'synthetic-contact',
    p_child_hash: child, p_source_fingerprint: null, p_payload_enc: 'synthetic-placeholder', p_key_version: 1,
  });
  const submit = req => rpc('enrollment_submit_p1', req);
  const first = await submit(request('child-0'));
  assert.equal(first.ok, true);
  const collision = await submit(request('child-0'));
  assert.equal(collision.duplicate, true);
  assert.equal(collision.reference, first.reference);
  for (let n = 1; n < 5; n++) assert.equal((await submit(request('child-' + n))).ok, true);
  const sixth = request('child-5');
  assert.deepEqual(await submit(sixth), { ok: false, reason: 'rate' });
  await db.query("update website_private.enrollment_applications set created_at=now()-interval '61 minutes'");
  const recovered = await submit(sixth);
  assert.equal(recovered.ok, true);
  assert.equal(recovered.duplicate, false);
  assert.equal((await submit(sixth)).reference, recovered.reference);
  await db.query("update website_private.enrollment_applications set created_at=now()-interval '25 hours'");
  const distinct = await submit(request('child-0'));
  assert.equal(distinct.duplicate, false);
  assert.notEqual(distinct.reference, first.reference);
  console.log('PASS inherited duplicate detection, rate limit, same-key retry after cooldown and duplicate-window expiry');
} finally { await stop(); }
