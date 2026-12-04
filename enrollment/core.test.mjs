import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { validate, normalise, visibleAcks, pickupAuthorizationScope } from './core.mjs';
import { priorSchema as schema, schema as pickupSchema } from './build-schema.mjs';
const today = '2026-11-24';
const good = () => ({
  'c.first':'Test','c.last':'Child','c.dob':'2024-03-02','c.addr':'1 Test St','c.city':'Cleveland','c.state':'OH','c.zip':'44113','c.start':'2027-01-05','c.program':'infant-toddler','c.days':['mon','tue'],'c.from':'07:00','c.to':'16:00','c.schedule':'full','c.payment':'pfcc','c.commLang':'es',
  'p1.name':'Pat Parent','p1.rel':'Mother','p1.sameAddr':true,'p1.cell':'(216) 555-0100','p1.contactPath':'email','p1.email':'pat@example.com','p1.workNA':true,'p1.reach':'cell','p1.share':'no','p2.has':'no',
  ec:[{name:'Sam Aunt',rel:'Aunt',city:'Cleveland',state:'OH',phone:'216-555-0101',adult:'yes',canResp:'yes',release:'yes'}],
  'pu.has':'yes', pu:[{name:'Sam Aunt',rel:'Aunt',phone:'216-555-0101'}],'pu.idAck':true,'pu.restrict':'none',
  'h.provNone':true,'h.allergy':'no','h.chronic':'no','h.devDelay':'no','h.meds':'no','h.diet':'no','h.avoid':'N/A','h.history':'N/A','h.other':'N/A','h.accom':'N/A','h.services':'no',
  'd.immun':'pending','pe.devInfo':'N/A','pe.routines':'N/A','po.trained':'no','po.diaperAck':true,'et.choice':'give',
  'ag.contractAck':true,'ag.absenceAck':true,'ag.handbook':'pending', 'ag.appendixC': 'pending','ag.resCommunity':'pending','ag.transIn':'pending','ag.transWithin':'pending','ag.transOut':'pending','m.internal':'yes','m.marketing':'no',
  'ag.wt':'ack','pf.auth':'pending','pf.copay':'unknown','pf.ack':true,'lp.ack':true,'fin.choice':'skip','fin.notice':'continued','tp.choice':'deny',
});
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
t('baseline valid', () => assert.deepEqual(validate(good(), schema, { today }).errors, {}));
t('missing child name', () => { const d = good(); delete d['c.first']; assert.equal(validate(d, schema, { today }).errors['c.first'], 'required'); });
t('p2 yes requires parent 2 fields', () => { const d = good(); d['p2.has'] = 'yes'; const e = validate(d, schema, { today }).errors; assert.equal(e['p2.name'], 'required'); assert.equal(e['p2.contactPath'], 'required'); });
t('p2 no ignores parent 2 stale values', () => { const d = good(); d['p2.name'] = 'stale'; assert.equal(normalise(d, schema)['p2.name'], undefined); });
t('email path requires email, phone path does not', () => { const d = good(); delete d['p1.email']; assert.equal(validate(d, schema, { today }).errors['p1.email'], 'required'); d['p1.contactPath'] = 'phone'; assert.deepEqual(validate(d, schema, { today }).errors, {}); });
t('bad email/phone/zip/dob', () => { const d = good(); d['p1.email'] = 'nope'; d['p1.cell'] = '123'; d['c.zip'] = '4411'; d['c.dob'] = '2030-01-01'; const e = validate(d, schema, { today }).errors; assert.equal(e['p1.email'], 'email'); assert.equal(e['p1.cell'], 'phoneNeeded'); assert.equal(e['c.zip'], 'zip'); assert.equal(e['c.dob'], 'dobFuture'); });
t('allergy yes requires detail', () => { const d = good(); d['h.allergy'] = 'yes'; const e = validate(d, schema, { today }).errors; assert.equal(e['h.allergyTypes'], 'required'); assert.equal(e['h.allergyDesc'], 'required'); assert.equal(e['h.allergyAction'], 'required'); assert.equal(e['d.hcp'], undefined); d['h.allergyAction']='yes'; assert.equal(validate(d, schema, { today }).errors['d.hcp'], 'required'); });
t('school transport needs school-age or preschool and reveals school step', () => { const d = good(); d['c.program'] = 'preschool'; assert.equal(validate(d, schema, { today }).errors['c.schoolTransport'], 'required'); d['c.schoolTransport'] = 'yes'; const e = validate(d, schema, { today }).errors; assert.equal(e['st.school'], 'required'); assert.equal(e['c.school'], 'required'); assert.equal(e['st.exit'], 'required'); });
t('infant never sees school transport', () => { const d = good(); d['c.schoolTransport'] = 'yes'; assert.equal(normalise(d, schema)['c.schoolTransport'], undefined); assert.equal(validate(d, schema, { today }).errors['st.school'], undefined); });
t('emergency transport: nothing preselected; deny requires action', () => { const d = good(); delete d['et.choice']; assert.equal(validate(d, schema, { today }).errors['et.choice'], 'required'); d['et.choice'] = 'deny'; assert.equal(validate(d, schema, { today }).errors['et.denyAction'], 'required'); });
t('media independently required', () => { const d = good(); delete d['m.marketing']; assert.equal(validate(d, schema, { today }).errors['m.marketing'], 'required'); });
t('emergency contact rep rules', () => { const d = good(); d.ec = []; assert.equal(validate(d, schema, { today }).errors.ec, 'min'); d.ec = [{ name: 'X', rel: 'Mother', city: 'c', state: 'OH', phone: '216-555-0101', adult: 'yes', canResp: 'yes', release: 'yes' }]; assert.equal(validate(d, schema, { today }).errors.ec, 'nonParent'); });
t('diaper acknowledgment only when not trained; no interval fields exist', () => { const d = good(); d['po.trained'] = 'yes'; delete d['po.diaperAck']; assert.deepEqual(validate(d, schema, { today }).errors, {}); d['po.trained'] = 'learning'; assert.equal(validate(d, schema, { today }).errors['po.diaperAck'], 'required'); const ids = JSON.stringify(schema); assert.ok(!ids.includes('po.diaperHours') && !ids.includes('"po.diaper"')); });
t('phone contact method requires a valid phone; email allowed regardless', () => { const d = good(); d['p1.contactPath'] = 'phone'; delete d['p1.cell']; delete d['p1.home']; assert.equal(validate(d, schema, { today }).errors['p1.cell'], 'phoneNeeded'); d['p1.cell'] = '12'; assert.ok(validate(d, schema, { today }).errors['p1.cell']); d['p1.cell'] = '(216) 555-0100'; assert.equal(validate(d, schema, { today }).errors['p1.cell'], undefined); d['p1.email'] = 'also@example.com'; assert.deepEqual(validate(d, schema, { today }).errors, {}); const d2 = good(); d2['p1.contactPath'] = 'phone'; delete d2['p1.email']; assert.deepEqual(validate(d2, schema, { today }).errors, {}); const d3 = good(); d3['p1.contactPath'] = 'phone'; d3['p1.email'] = 'bad'; assert.equal(validate(d3, schema, { today }).errors['p1.email'], 'email'); });
t('email field is shown (and kept) whatever the contact method', () => { const d = good(); d['p1.contactPath'] = 'phone'; d['p1.email'] = 'keep@example.com'; assert.equal(normalise(d, schema)['p1.email'], 'keep@example.com'); });
t('emergency contact must be a qualifying adult non-parent', () => { const base = () => { const d = good(); return d; };
  let d = base(); d.ec[0].adult = 'no'; assert.equal(validate(d, schema, { today }).errors.ec, 'nonParent');
  d = base(); d.ec[0].canResp = 'no'; assert.equal(validate(d, schema, { today }).errors.ec, 'nonParent');
  d = base(); d.ec[0].rel = 'Father'; assert.equal(validate(d, schema, { today }).errors.ec, 'nonParent');
  d = base(); d.ec[0].name = 'pat  parent'; assert.equal(validate(d, schema, { today }).errors.ec, 'nonParent', 'the applicant listed as their own emergency contact');
  d = base(); d.ec[0].adult = 'no'; d.ec.push({ name: 'Lee Neighbor', rel: 'Neighbor', city: 'Cleveland', state: 'OH', phone: '216-555-0103', adult: 'yes', canResp: 'yes', release: 'no' }); assert.deepEqual(validate(d, schema, { today }).errors, {}, 'a second qualifying contact satisfies the rule'); });
t('emergency-contact release and pickup list are separate answers', () => { const d = good(); d.ec[0].release = 'no'; d['pu.has'] = 'no'; assert.deepEqual(validate(d, schema, { today }).errors, {}); assert.equal(normalise(d, schema).ec[0].release, 'no'); assert.equal(normalise(d, schema)['pu.has'], 'no'); });
t('immunization options distinguish record status, school-age, medical and conscience exemptions', () => { const d = good(); for (const v of ['available', 'pending', 'school', 'provider', 'medical', 'conscience']) { d['d.immun'] = v; const e = validate(d, schema, { today }).errors; assert.equal(e['d.immun'], undefined, v); } d['d.immun'] = 'religious'; assert.equal(validate(d, schema, { today }).errors['d.immun'], 'choice'); d['d.immun'] = 'medical'; assert.ok(!('d.conscienceText' in normalise({ ...d, 'd.conscienceText': 'x' }, schema))); });
t('no residential pickup fields for school transport', () => { const ids = JSON.stringify(schema); assert.ok(!ids.includes('st.homeAddr') && !ids.includes('st.homeSame')); const d = good(); d['c.program'] = 'preschool'; d['c.schoolTransport'] = 'yes'; d['st.homeAddr'] = '1 Home St'; assert.equal(normalise(d, schema)['st.homeAddr'], undefined); });
t('medical food is captured with medicine (medicine/medical food + at-center + care instructions)', () => { const d = good(); d['h.meds'] = 'yes'; let e = validate(d, schema, { today }).errors; assert.equal(e['h.medsDesc'], 'required'); assert.equal(e['h.medsAtCare'], 'required'); d['h.medsDesc'] = 'Medical food: example formula, 4 oz three times daily, warm'; d['h.medsAtCare'] = 'yes'; e = validate(d, schema, { today }).errors; assert.equal(e['d.med'], 'required'); });
t('time order', () => { const d = good(); d['c.to'] = '06:00'; assert.equal(validate(d, schema, { today }).errors['c.to'], 'timeOrder'); });
t('invalid enum rejected', () => { const d = good(); d['c.program'] = 'x'; assert.equal(validate(d, schema, { today }).errors['c.program'], 'choice'); });
t('acks reflect conditions', () => { const d = good(); assert.ok(!visibleAcks(d, schema).some(a => a.id === 'school')); d['pu.has'] = 'no'; assert.ok(!visibleAcks(d, schema).some(a => a.id === 'pickup')); });
t('days needed accepts any of the seven days: weekday-only, weekend-only, combined; rejects others', () => { for (const days of [['mon','tue','wed','thu','fri'], ['sat','sun'], ['sat'], ['sun'], ['mon','sat'], ['mon','tue','wed','thu','fri','sat','sun']]) { const d = good(); d['c.days'] = days; assert.equal(validate(d, schema, { today }).errors['c.days'], undefined, days.join()); } let d = good(); d['c.days'] = []; assert.ok(validate(d, schema, { today }).errors['c.days']); d = good(); d['c.days'] = ['sat','funday']; assert.ok(validate(d, schema, { today }).errors['c.days']); d = good(); d['st.days'] = ['sat']; d['st.has'] = 'yes'; });

// ---------- 1.3.0-E2 ----------
const U = n => `0b1c2d3e-4f50-4617-8899-aabbccddee${String(n).padStart(2, '0')}`;
t('insurance is entirely optional, and identifiers appear only for coverage types', () => { const d = good(); assert.deepEqual(validate(d, schema, { today }).errors, {}); d['ins.status'] = 'none'; d['ins.member'] = 'X1'; d['up.insFront'] = [U(1)]; const n2 = normalise(d, schema); assert.equal(n2['ins.member'], undefined); assert.equal(n2['up.insFront'], undefined); d['ins.status'] = 'medicaid'; assert.equal(normalise(d, schema)['ins.member'], 'X1'); assert.deepEqual(validate(d, schema, { today }).errors, {}); });
t('no Social Security number field exists', () => assert.ok(!/ssn|social/i.test(JSON.stringify(schema.steps.flatMap(s => s.fields.map(f => f.id)))))); 
t('uploads are optional, typed and capped', () => { const d = good(); d['up.immun'] = [U(1), U(2)]; assert.deepEqual(validate(d, schema, { today }).errors, {}); d['up.immun'] = ['not-an-id']; assert.equal(validate(d, schema, { today }).errors['up.immun'], 'type'); d['up.immun'] = [U(1), U(1)]; assert.equal(validate(d, schema, { today }).errors['up.immun'], 'type'); d['up.immun'] = [1, 2, 3, 4, 5, 6].map(U); assert.equal(validate(d, schema, { today }).errors['up.immun'], 'tooMany'); d['up.immun'] = []; assert.deepEqual(validate(d, schema, { today }).errors, {}); });
t('conditional upload slots are discarded when their trigger is off', () => { const d = good(); d['up.hcp'] = [U(3)]; d['up.med'] = [U(4)]; assert.equal(normalise(d, schema)['up.hcp'], undefined); assert.equal(normalise(d, schema)['up.med'], undefined); d['c.payment'] = 'private'; d['up.pfcc'] = [U(5)]; assert.equal(normalise(d, schema)['up.pfcc'], undefined); });
t('PFCC agreement only for PFCC families; unknown copay never blocks submission', () => { const d = good(); assert.deepEqual(validate(d, schema, { today }).errors, {}); d['pf.copay'] = 'amount'; assert.equal(validate(d, schema, { today }).errors['pf.copayAmt'], 'required'); d['pf.copayAmt'] = 'twelve'; assert.equal(validate(d, schema, { today }).errors['pf.copayAmt'], 'money'); d['pf.copayAmt'] = '12.50'; assert.deepEqual(validate(d, schema, { today }).errors, {}); d['pf.copay'] = 'zero'; assert.equal(normalise(d, schema)['pf.copayAmt'], undefined); const p = good(); p['c.payment'] = 'private'; for (const k of ['pf.auth', 'pf.copay', 'pf.ack']) delete p[k]; assert.deepEqual(validate(p, schema, { today }).errors, {}); });
t('late pickup is in effect: schedule acknowledgment is required and never pre-ticked', () => { assert.equal(schema.cfg.latePickup, true); const d = good(); delete d['lp.ack']; assert.equal(validate(d, schema, { today }).errors['lp.ack'], 'required'); d['lp.ack'] = false; assert.equal(validate(d, schema, { today }).errors['lp.ack'], 'required'); });
t('card step: skipping needs the notice acknowledgment; providing needs consent; the card itself is never a schema field', () => { const d = good(); delete d['fin.choice']; assert.equal(validate(d, schema, { today }).errors['fin.choice'], 'required'); d['fin.choice'] = 'skip'; delete d['fin.notice']; assert.equal(validate(d, schema, { today }).errors['fin.notice'], 'required'); d['fin.choice'] = 'provide'; assert.equal(validate(d, schema, { today }).errors['fin.consent'], 'required'); d['fin.consent'] = true; assert.deepEqual(validate(d, schema, { today }).errors, {}); assert.equal(normalise(d, schema)['fin.notice'], undefined); const ids = schema.steps.flatMap(s => s.fields.map(f => f.id)); assert.ok(!ids.some(i => /card|pan|cvv|cvc|expir/i.test(i))); });
t('withdrawal/termination acknowledgment required, never preselected, and "no access" is accepted', () => { const d = good(); delete d['ag.wt']; assert.equal(validate(d, schema, { today }).errors['ag.wt'], 'required'); d['ag.wt'] = 'noaccess'; assert.deepEqual(validate(d, schema, { today }).errors, {}); });
t('contract is followed only by the optional financial step, then review and sign', () => { const ids = schema.steps.map(s => s.id); assert.deepEqual(ids.slice(-4), ['contract', 'financial', 'review', 'sign']); assert.equal(schema.steps.find(s => s.id === 'contract').fields.at(-1).id, 'ag.contractAck'); });
t('every 1.2.0-E1 field is preserved in 1.3.0-E2', () => { const old = JSON.parse(readFileSync(new URL('./schema-1.2.0-E1.json', import.meta.url))); const ids = s => new Set(s.steps.flatMap(st => st.fields.map(f => f.id))); const now = ids(schema); for (const id of ids(old)) assert.ok(now.has(id), 'removed field ' + id); const oldAcks = old.acks.map(a => a.id); assert.deepEqual(oldAcks, schema.acks.map(a => a.id).filter(id => oldAcks.includes(id)), 'every 1.2.0-E1 acknowledgment is preserved in order (M-3 deliberately ADDS the conditional topical-products acknowledgment)'); });
t('a 1.2.0-E1 application still validates against the frozen 1.2.0 schema', () => { const old = JSON.parse(readFileSync(new URL('./schema-1.2.0-E1.json', import.meta.url))); const d = good(); for (const k of ['ag.wt', 'pf.auth', 'pf.copay', 'pf.ack', 'lp.ack', 'fin.choice', 'fin.notice']) delete d[k]; assert.deepEqual(validate(d, old, { today }).errors, {}); });
t('current pickup list requires explicit selection, valid details and a child-specific authorization', () => {
  const data = good();
  const row = { first: 'نور', last: "O’Connor-Smith García", phone: '(216) 555-0101', relationship: 'other', relationshipOther: 'Family friend' };
  data.ec[0].release = 'no';
  data.pu = [];
  const errors = () => validate(data, pickupSchema, { today }).errors;
  assert.equal(errors()['pu.none'], 'pickupChoice');
  data['pu.none'] = true;
  assert.deepEqual(errors(), {});
  data.pu = [row];
  assert.equal(errors()['pu.none'], 'pickupConflict');
  data['pu.none'] = false;
  assert.equal(errors()['pu[0].authorized'], 'pickupAuthorize');
  row.authorized = true;
  row.authorizationFor = pickupAuthorizationScope(row, data);
  assert.deepEqual(errors(), {});
  assert.equal(normalise(data, pickupSchema).pu[0].last, row.last);
  row.relationshipOther = '';
  assert.equal(errors()['pu[0].relationshipOther'], 'required');
  row.email = 'invalid';
  assert.equal(errors()['pu[0].email'], 'email');
  row.phone = 2165550101;
  assert.equal(errors()['pu[0].phone'], 'phone');
  assert.equal(errors()['pu[0].authorized'], 'pickupAuthorize');
});
console.log(n, 'tests passed');

