// Final release check for Resend contact synchronization (commit 503d8d2): REAL Deno function + REAL local PostgreSQL migrations + a Resend double that
// enforces the documented request shapes (topics PATCH body is a bare array; segment add/remove by path). Synthetic data only.
// FN_FILE=<path> runs the same checks against another copy of the function (used to show the pre-fix production code fails).
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { startPg } from './pg-local.mjs';
const DENO = process.env.DENO || 'deno', ORIGIN = 'https://hearts25.com', MP = 9621, FP = 8921;
const pg = await startPg(55650); const q = async (s, a = []) => (await pg.db.query(s, a)).rows;
const read = req => new Promise(r => { const c = []; req.on('data', d => c.push(d)); req.on('end', () => r(Buffer.concat(c).toString())); });
// ---- mocks
const R = { contacts: new Map(), emails: [], batches: [], broadcasts: [], sends: [], failBatch: false, calls: [] };
const users = { 'tok-ebony': { id: '00000000-0000-4000-8000-000000000001' }, 'tok-limited': { id: '00000000-0000-4000-8000-000000000002' }, 'tok-nobody': { id: '00000000-0000-4000-8000-000000000003' } };
const mock = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), body = await read(req), send = (c, b) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
  try {
    if (u.pathname.startsWith('/rest/v1/rpc/')) { if (req.headers.apikey !== 'svc') return send(401, {}); return send(200, (await pg.rpc(u.pathname.split('/').pop(), body ? JSON.parse(body) : {})) ?? null); }
    if (u.pathname === '/auth/v1/user') { const t = (req.headers.authorization || '').slice(7); return users[t] ? send(200, users[t]) : send(401, {}); }
    if (u.pathname.startsWith('/resend/')) {
      const p = u.pathname.slice(7); R.calls.push(req.method + ' ' + p); const b = body ? JSON.parse(body) : {};
      if (p === '/contacts' && req.method === 'POST') { if ([...R.contacts.values()].some(c => c.email === b.email)) return send(409, { message: 'exists' }); const id = 'rc_' + (R.contacts.size + 1); R.contacts.set(id, { id, unsubscribed: false, ...b }); return send(200, { id }); }
      if (p === '/contacts' && req.method === 'GET') return send(200, { data: [...R.contacts.values()], has_more: false });
      // Topic and segment routes shaped like the official SDK: the topics PATCH body is a bare array.
      let m = /^\/contacts\/([^/]+)\/(topics|segments)(?:\/([^/]+))?$/.exec(p);
      if (m) {
        const c = R.contacts.get(m[1]) ?? [...R.contacts.values()].find(c => c.email === decodeURIComponent(m[1])); if (!c) return send(404, {});
        c.topics ??= []; c.segments ??= [];
        if (m[2] === 'topics' && req.method === 'GET') return send(200, { data: c.topics, has_more: false });
        if (m[2] === 'topics' && req.method === 'PATCH') { if (!Array.isArray(b)) return send(422, { name: 'validation_error' }); for (const x of b) c.topics = [...c.topics.filter(y => y.id !== x.id), x]; return send(200, { id: c.id }); }
        if (m[2] === 'segments' && req.method === 'GET') return send(200, { data: c.segments, has_more: false });
        if (m[2] === 'segments' && req.method === 'POST') { c.segments = [...c.segments.filter(y => y.id !== m[3]), { id: m[3] }]; return send(200, { id: m[3] }); }
        if (m[2] === 'segments' && req.method === 'DELETE') { c.segments = c.segments.filter(y => y.id !== m[3]); return send(200, { id: m[3] }); }
      }
      m = /^\/contacts\/(.+)$/.exec(p);
      if (m && req.method === 'GET') { const c = R.contacts.get(m[1]) ?? [...R.contacts.values()].find(c => c.email === decodeURIComponent(m[1])); return c ? send(200, c) : send(404, {}); }
      if (m && req.method === 'PATCH') { const c = R.contacts.get(m[1]); if (!c) return send(404, {}); Object.assign(c, b); return send(200, { id: c.id }); }
      if (p === '/emails' && req.method === 'POST') { const id = 'em_' + crypto.randomUUID(); R.emails.push({ id, ...b }); return send(200, { id }); }
      if (p === '/emails/batch') { if (R.failBatch) return send(429, { message: 'daily quota exceeded' }); R.batches.push(b); return send(200, { data: b.map(() => ({ id: 'em_' + crypto.randomUUID() })) }); }
      if (p === '/broadcasts' && req.method === 'POST') { const id = 'bc_' + (R.broadcasts.length + 1); R.broadcasts.push({ id, ...b }); return send(200, { id }); }
      m = /^\/broadcasts\/(.+)\/send$/.exec(p); if (m) { R.sends.push(m[1]); return send(200, { id: m[1] }); }
    }
    send(404, { error: 'no route ' + u.pathname });
  } catch (e) { send(500, { error: String(e.message || e) }); }
});
await new Promise(r => mock.listen(MP, '127.0.0.1', r));
const whsec = 'whsec_' + randomBytes(24).toString('base64');
const env = { ...process.env, SUPABASE_URL: `http://127.0.0.1:${MP}`, SUPABASE_SERVICE_ROLE_KEY: 'svc', COMMS_RESEND_KEY: 're_test_key_123456', COMMS_RESEND_URL: `http://127.0.0.1:${MP}/resend`, COMMS_TOKEN_SECRET: randomBytes(32).toString('hex'),
  COMMS_WEBHOOK_SECRET: whsec, COMMS_CRON_SECRET: randomBytes(24).toString('hex'), COMMS_RESEND_SEGMENT_ID: 'aaaaaaaa-1111-4111-8111-111111111111', COMMS_RESEND_TOPIC_ID: 'bbbbbbbb-2222-4222-8222-222222222222', COMMS_PUBLIC_URL: `http://127.0.0.1:${FP}/`, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${FP}` };
const fn = spawn(DENO, ['run', '-A', '--no-lock', process.env.FN_FILE || new URL('../../supabase/functions/communications/index.ts', import.meta.url).pathname].filter(Boolean), { env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; fn.stdout.on('data', d => log += d); fn.stderr.on('data', d => log += d);
const base = `http://127.0.0.1:${FP}/`;
for (let i = 0; i < 240; i++) { try { await fetch(base, { method: 'OPTIONS' }); break; } catch { await new Promise(r => setTimeout(r, 250)); } }
let ip = 1; const call = (b, o = {}) => fetch(base + (o.qs ?? ''), { method: 'POST', headers: { 'Content-Type': 'application/json', ...(o.origin ? { Origin: o.origin } : {}), ...(o.token ? { Authorization: 'Bearer ' + o.token } : {}), 'x-forwarded-for': o.ip ?? '198.51.100.' + (ip++), ...(o.headers ?? {}) }, body: JSON.stringify(b) }).then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));
const adm = (action, b = {}, token = 'tok-ebony') => call({ action, ...b }, { token });
const C = async e => (await q('select * from website_private.marketing_contacts where email=$1', [e]))[0];
const flag = (k, v) => q('update website_private.feature_flags set enabled=$2 where key=$1', [k, v]);
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };
const svix = (obj, secret = whsec, id = 'msg_' + randomBytes(6).toString('hex'), ts = String(Math.floor(Date.now() / 1000))) => { const raw = JSON.stringify(obj); const mac = createHmac('sha256', Buffer.from(secret.replace('whsec_', ''), 'base64')).update(`${id}.${ts}.${raw}`).digest('base64'); return { raw, headers: { 'svix-id': id, 'svix-timestamp': ts, 'svix-signature': 'v1,' + mac } }; };
const hook = (obj, o) => { const s = svix(obj, o?.secret, o?.id, o?.ts); return fetch(base + '?a=webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', ...s.headers }, body: s.raw }).then(async r => ({ status: r.status, body: await r.json().catch(() => null) })); };

const NL = 'aaaaaaaa-1111-4111-8111-111111111111', EM = 'bee4c6d7-4ff3-4f59-b166-4b4dc973963a', TOPIC = 'bbbbbbbb-2222-4222-8222-222222222222';
const find = e => [...R.contacts.values()].find(c => c.email === e), segs = e => (find(e)?.segments ?? []).map(x => x.id).sort(), topic = e => find(e)?.topics?.find(x => x.id === TOPIC)?.subscription;
const eligible = async (cat, e) => (await q('select 1 from website_private.eligible($1) x join website_private.marketing_contacts c on c.id=x.contact_id where c.email=$2', [cat, e])).length === 1;
const sync = async () => { const r = (await adm('sync')).body; assert.equal(r.failed, 0, 'sync reported failures: ' + JSON.stringify(r)); return r; };
const state = async e => (await C(e)).resend_sync_state;
try {
  await q("insert into website_private.comms_admins (user_id, email, added_by, can_manage, can_send_critical, can_approve_newsletter) values ('00000000-0000-4000-8000-000000000001','ebony@example.com','test',true,true,true)");
  await flag('comms_capture', true); await flag('comms_resend_sync', true);
  await t('production case: register says unsubscribed, provider still has the newsletter topic opted in and the contact globally unsubscribed → topic set to opt_out, no lists, state synced, global unsubscribe untouched', async () => {
    const add = await adm('contact_add', { contact: { email: 'qa.prod@example.com', first_name: 'QA', last_name: 'TEST', source: 'admin-entry' } }); assert.equal(add.body.ok, true);
    await q("update website_private.marketing_contacts set status='unsubscribed', resend_sync_state='failed' where email='qa.prod@example.com'");
    R.contacts.set('rc_prod', { id: 'rc_prod', email: 'qa.prod@example.com', unsubscribed: true, topics: [{ id: TOPIC, subscription: 'opt_in' }], segments: [] });
    await sync();
    assert.equal(topic('qa.prod@example.com'), 'opt_out'); assert.deepEqual(segs('qa.prod@example.com'), []); assert.equal(find('qa.prod@example.com').unsubscribed, true);
    assert.equal(await state('qa.prod@example.com'), 'synced'); assert.equal((await C('qa.prod@example.com')).resend_contact_id, 'rc_prod');
    assert.ok(R.calls.includes('PATCH /contacts/rc_prod/topics'));
  });
  await t('pending enrollment applicant: added to the emergency list only (newsletter topic opt_out) and eligible for emergency notices', async () => {
    await adm('contact_add', { contact: { email: 'applicant.pending@example.com', first_name: 'Ana', source: 'admin-entry', relationship: { kind: 'enrollment', status: 'pending', ref: 'app:pend1' } } });
    await sync(); assert.deepEqual(segs('applicant.pending@example.com'), [EM]); assert.equal(topic('applicant.pending@example.com'), 'opt_out');
    assert.equal(await eligible('critical', 'applicant.pending@example.com'), true); assert.equal(await eligible('newsletter', 'applicant.pending@example.com'), false); assert.equal(await state('applicant.pending@example.com'), 'synced');
  });
  await t('newsletter-only subscriber (double opt-in confirmed): newsletter list + topic opt_in, NOT on the emergency list and not eligible for emergency notices', async () => {
    const s = await call({ action: 'subscribe', email: 'news.only@example.com', language: 'en', source: 'footer' }, { origin: ORIGIN }); assert.equal(s.status, 200);
    const c = await C('news.only@example.com'); assert.equal(c.status, 'pending_confirmation');
    await pg.rpc('contact_verified_p4', { p_id: c.id, p_action: 'confirm', p_lang: 'en', p_event_key: 'news-only-1' }); assert.equal((await C('news.only@example.com')).status, 'subscribed');
    await sync(); assert.deepEqual(segs('news.only@example.com'), [NL]); assert.equal(topic('news.only@example.com'), 'opt_in');
    assert.equal(await eligible('critical', 'news.only@example.com'), false); assert.equal(await eligible('newsletter', 'news.only@example.com'), true);
  });
  await t('unrelated prospect (tour request, open service relationship): never uploaded and not eligible for emergency notices', async () => {
    const r = await pg.rpc('contact_capture_p4', { p: { email: 'tour.prospect@example.com', name: 'Tia Prospect', language: 'es', source: 'website-tour', roles: ['tour_requester'], relationship: { kind: 'service', ref: 'tour:t1', status: 'open' } } });
    assert.equal(r.ok, true); await sync();
    assert.equal(find('tour.prospect@example.com'), undefined, 'not uploaded to Resend'); assert.equal(await eligible('critical', 'tour.prospect@example.com'), false); assert.equal(await eligible('operational', 'tour.prospect@example.com'), true);
  });
  await t('independent preferences: an applicant who also subscribes is on both lists; emergency opt-out (documented) leaves the newsletter; newsletter unsubscribe leaves emergency; re-authorization restores emergency', async () => {
    const e = 'both.prefs@example.com';
    await adm('contact_add', { contact: { email: e, first_name: 'Bo', source: 'admin-entry', relationship: { kind: 'enrollment', status: 'pending', ref: 'app:both1' } } });
    await call({ action: 'subscribe', email: e, language: 'fr', source: 'footer' }, { origin: ORIGIN }); const c = await C(e);
    await pg.rpc('contact_verified_p4', { p_id: c.id, p_action: 'confirm', p_lang: 'fr', p_event_key: 'both-1' }); await sync(); assert.deepEqual(segs(e), [NL, EM].sort());
    assert.equal((await adm('emergency_preference_set', { id: c.id, opt_out: true, evidence: 'Signed parent request (synthetic)' })).body.opted_out, true); await sync();
    assert.deepEqual(segs(e), [NL]); assert.equal(topic(e), 'opt_in'); assert.equal(await eligible('critical', e), false); assert.equal(await eligible('newsletter', e), true);
    assert.equal((await adm('emergency_preference_set', { id: c.id, opt_out: false, evidence: 'Parent re-authorized by phone (synthetic)' })).body.eligible, true); await sync(); assert.deepEqual(segs(e), [NL, EM].sort());
    await adm('marketing', { id: c.id, op: 'unsubscribe' }); await sync(); assert.deepEqual(segs(e), [EM]); assert.equal(topic(e), 'opt_out'); assert.equal(await eligible('critical', e), true);
    assert.equal(find(e).unsubscribed, false, 'global unsubscribe is never set by a newsletter choice');
    const audit = await q("select action from website_private.comms_audit_log where contact_id=$1 and action like 'emergency_email_%' order by id", [c.id]); assert.deepEqual(audit.map(x => x.action), ['emergency_email_opt_out', 'emergency_email_reauthorized']);
  });
  await t('emergency opt-out requires evidence; a withdrawn applicant leaves the emergency list on the next sync', async () => {
    const c = await C('applicant.pending@example.com');
    assert.equal((await adm('emergency_preference_set', { id: c.id, opt_out: true, evidence: '' })).body.error, 'evidence_required');
    const rel = (await q("select ref from website_private.contact_relationships where contact_id=$1", [c.id]))[0];
    await adm('relationship_set', { id: c.id, kind: 'enrollment', ref: rel.ref, status: 'withdrawn' }); await sync();
    assert.deepEqual(segs('applicant.pending@example.com'), []); assert.equal(await eligible('critical', 'applicant.pending@example.com'), false);
  });
  await t('nothing left pending: every register row is synced and a second run makes no provider writes; newsletter sending stays off', async () => {
    const before = R.calls.filter(x => !x.startsWith('GET')).length; await sync(); assert.equal(R.calls.filter(x => !x.startsWith('GET')).length, before);
    const st = await q("select resend_sync_state s, count(*)::int n from website_private.marketing_contacts group by 1"); assert.ok(st.every(x => x.s === 'synced'), JSON.stringify(st));
    assert.equal((await q("select enabled from website_private.feature_flags where key='comms_newsletter_send'"))[0].enabled, false);
  });
  console.log(`\n${n} sync checks passed`);
} catch (e) { console.log('FAIL', e.message); process.exitCode = 1; } finally { fn.kill(); mock.close(); await pg.stop(); }
