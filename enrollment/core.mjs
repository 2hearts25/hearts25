// Portable (browser + Deno + Node) schema engine: conditions, shown/required evaluation, validation, normalisation.
// The SAME file validates in the browser and on the server, so client and server can never disagree.
export const PHONE_RE = /^\+?[0-9 ().\-]{7,32}$/;
export const EMAIL_RE = /^[^\s@<>()[\],;:"\\]+@[^\s@<>()[\],;:"\\]+\.[^\s@<>()[\],;:"\\]{2,}$/;
export const digits = s => String(s ?? '').replace(/\D/g, '');
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const MONEY_RE = /^\$?\s?(\d{1,3})(\.\d{1,2})?$/; // weekly copayment as reported by the parent: 0–999.99

export function evalCond(c, d, schema) {
  if (c === undefined || c === null || c === 0 || c === false) return false;
  if (c === 1 || c === true) return true;
  const [op, a, b, n] = c;
  switch (op) {
    case 'eq': return d[a] === b;
    case 'has': return Array.isArray(d[a]) && d[a].includes(b);
    case 'all': return c.slice(1).every(x => evalCond(x, d, schema));
    case 'any': return c.slice(1).some(x => evalCond(x, d, schema));
    case 'not': return !evalCond(a, d, schema);
    case 'fn': return evalCond(schema.fns[a], d, schema);
    case 'ageUnder': { // child (date of birth a) is younger than n months on the reference date b — Ohio "infant" = under 18 months (OAC 5180:2-12-01)
      const dob = parseDate(d[a]), ref = parseDate(d[b]); if (!dob || !ref) return false;
      const lim = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - n, ref.getUTCDate())); return dob > lim;
    }
    case 'cfg': return Boolean(schema.cfg && schema.cfg[a]); // server-side switch shipped inside the schema (agreements.mjs)
    default: throw new Error('bad condition ' + op);
  }
}

export const stepShown = (st, d, schema) => st.s === undefined || evalCond(st.s, d, schema);
export const fieldShown = (f, d, schema) => f.s === undefined || evalCond(f.s, d, schema);
export const fieldRequired = (f, d, schema) => f.r !== undefined && evalCond(f.r, d, schema);

const parseDate = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); if (!m) return null; const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return dt.getUTCMonth() === +m[2] - 1 && dt.getUTCDate() === +m[3] ? dt : null; };
const todayUTC = t => parseDate(t) || new Date();
const empty = v => v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);

export function checkValue(f, v, d, today) {
  if (empty(v)) return null;
  if (f.t === 'text' || f.t === 'textarea' || f.t === 'textna') { if (typeof v !== 'string') return 'type'; if (f.x && v.length > f.x) return 'long'; }
  if (f.t === 'radio' || f.t === 'select') { if (!f.o.includes(v)) return 'choice'; }
  if (f.t === 'checks') { if (!Array.isArray(v) || v.some(x => !f.o.includes(x))) return 'choice'; }
  if (f.t === 'check') { if (typeof v !== 'boolean') return 'type'; }
  if (f.t === 'upload') { if (!Array.isArray(v) || v.some(x => typeof x !== 'string' || !UUID_RE.test(x))) return 'type'; if (new Set(v).size !== v.length) return 'type'; if (v.length > (f.max || 1)) return 'tooMany'; }
  if (f.v === 'money') { if (typeof v !== 'string' || !MONEY_RE.test(v.trim())) return 'money'; }
  if (f.t === 'state') { if (!/^[A-Z]{2}$/.test(v)) return 'choice'; }
  if (f.t === 'email' || f.v === 'email') { if (typeof v !== 'string' || v.length > 254 || !EMAIL_RE.test(v.trim())) return 'email'; }
  if (f.t === 'tel' || f.v === 'phone') { if (typeof v !== 'string' || !PHONE_RE.test(v) || digits(v).length < 10 || digits(v).length > 15) return 'phone'; }
  if (f.v === 'zip') { if (!/^\d{5}(-\d{4})?$/.test(v)) return 'zip'; }
  if (f.t === 'date') {
    const dt = parseDate(v); if (!dt) return 'date';
    const t = todayUTC(today);
    if (f.v === 'dob') { const y = new Date(Date.UTC(t.getUTCFullYear() - 19, t.getUTCMonth(), t.getUTCDate())); if (dt > t) return 'dobFuture'; if (dt < y) return 'dobOld'; }
    if (f.v === 'future') { const max = new Date(Date.UTC(t.getUTCFullYear() + 2, t.getUTCMonth(), t.getUTCDate())); if (dt < t) return 'startPast'; if (dt > max) return 'startFar'; }
  }
  if (f.t === 'time') { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return 'time'; if (f.v?.startsWith('after:')) { const o = d[f.v.slice(6)]; if (o && /^\d\d:\d\d$/.test(o) && v <= o) return 'timeOrder'; } }
  return null;
}

export const pickupIdentityFields = ['last', 'first', 'phone', 'relationship', 'relationshipOther', 'email'];
export const pickupChildFields = ['c.first', 'c.last', 'c.dob'];

// Bind the checked box to this child's identifying answers and this exact set of pickup details.
export function pickupAuthorizationScope(row, answers) {
  return JSON.stringify([
    ...pickupChildFields.map(key => typeof answers[key] === 'string' ? answers[key].trim() : ''),
    ...pickupIdentityFields.map(key => key === 'relationshipOther' && row.relationship !== 'other' ? '' : row[key] ?? ''),
  ]);
}

// ---------- LIVE-001: emergency contact ↔ authorized pickup person (shared by the browser and the server) ----------
// Identity comparison is deliberately narrow: Unicode canonical composition (NFC — never compatibility folding), case,
// surrounding and repeated whitespace, the common "Last, First" form, and telephone punctuation including an optional US +1.
// No fuzzy matching, no telephone-only matching: the name AND the number must both agree.
export const personNameKey = value => String(value ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').replace(/ ?, ?/g, ', ').trim();
export const phoneKey = value => { const d = digits(value); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; };
const NAME_SUFFIXES = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv', 'v', 'md', 'm.d.', 'phd', 'ph.d.', 'esq', 'esq.']);
// Full-name forms an emergency contact can be written in: "First … Last" as typed, or "Last, First …" turned round.
function contactNameForms(name) {
  const key = personNameKey(name);
  const parts = key.split(',').map(part => part.trim());
  if (parts.length === 2 && parts[0] && parts[1] && !NAME_SUFFIXES.has(parts[1])) return new Set([key, parts[1] + ' ' + parts[0], parts[0] + ' ' + parts[1]]);
  return new Set([key]);
}
const rowNameForms = row => {
  const first = personNameKey(row?.first), last = personNameKey(row?.last);
  return [first + ' ' + last, last + ' ' + first].map(value => value.trim());
};
// True only when the pickup entry names the same person (name in either order) with the same telephone number.
export function contactMatchesPickup(contact, row) {
  const phone = phoneKey(contact?.phone);
  if (phone.length < 7 || phone !== phoneKey(row?.phone)) return false;
  const forms = contactNameForms(contact?.name);
  return rowNameForms(row).some(form => form && forms.has(form));
}
// Indexes of emergency contacts released in Step 3 that no pickup entry names with the same name and number.
export function unmatchedReleasedContacts(data) {
  const rows = Array.isArray(data?.pu) ? data.pu : [];
  return (Array.isArray(data?.ec) ? data.ec : []).flatMap((contact, index) => contact?.release === 'yes' && !rows.some(row => contactMatchesPickup(contact, row)) ? [index] : []);
}
// Relationship words that identify one pickup relationship unambiguously (whole answer, any of the five languages).
// Anything else (including words that are also titles or general terms) is left for the parent to choose.
const RELATIONSHIPS = {
  grandparent: ['grandparent', 'grandmother', 'grandfather', 'grandma', 'grandpa', 'granny', 'abuela', 'abuelo', 'abuelita', 'abuelito', 'grand-mère', 'grand-père', 'grand-mere', 'grand-pere', 'grand-parent', 'babu', 'جدة', 'جد'],
  'aunt-uncle': ['aunt', 'auntie', 'uncle', 'tía', 'tia', 'tío', 'tio', 'tante', 'oncle', 'shangazi', 'mjomba', 'عمة', 'عم', 'خالة', 'خال'],
  sibling: ['sister', 'brother', 'sibling', 'hermana', 'hermano', 'sœur', 'soeur', 'frère', 'frere', 'أخت', 'أخ'],
  'other-relative': ['cousin', 'prima', 'primo', 'cousine', 'binamu'],
  'family-friend': ['family friend', 'friend', 'amiga', 'amigo', 'amie', 'ami', 'rafiki', 'صديق', 'صديقة'],
  neighbor: ['neighbor', 'neighbour', 'vecina', 'vecino', 'voisine', 'voisin', 'jirani', 'جار', 'جارة'],
  caregiver: ['caregiver', 'babysitter', 'nanny'],
};
const RELATIONSHIP_OF = new Map(Object.entries(RELATIONSHIPS).flatMap(([value, words]) => words.map(word => [word.normalize('NFC'), value])));
export const pickupRelationshipOf = rel => RELATIONSHIP_OF.get(personNameKey(rel).replace(/[.!]+$/, '')) ?? '';
// Prefill for the pickup entry of a released emergency contact. nameReview is true whenever the full name could not be split
// into first and last name with certainty; the parent must then confirm or correct the split. Nothing is invented: a part that
// cannot be determined is left blank.
export function contactPickupPrefill(contact) {
  const name = String(contact?.name ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const out = { first: '', last: '', phone: String(contact?.phone ?? '').trim(), relationship: pickupRelationshipOf(contact?.rel), nameReview: true };
  if (!name) return out;
  const comma = name.split(',').map(part => part.trim());
  if (comma.length === 2 && comma[0] && comma[1] && !NAME_SUFFIXES.has(comma[1].toLowerCase())) {
    return { ...out, last: comma[0], first: comma[1], nameReview: false };
  }
  const words = name.replace(/ ?, ?/g, ', ').split(' ').filter(Boolean); // a suffix keeps its comma ("Smith, Jr.")
  if (words.length === 2 && !name.includes(',') && !NAME_SUFFIXES.has(words[1].toLowerCase())) return { ...out, first: words[0], last: words[1], nameReview: false };
  if (words.length === 1) return { ...out, first: words[0] };
  return { ...out, first: words[0], last: words.slice(1).join(' ') };
}

function pickupErrors(raw, data, field, errors) {
  const rows = data.pu;
  if (raw.pu !== undefined && (!Array.isArray(raw.pu) || raw.pu.some(row => !row || typeof row !== 'object' || Array.isArray(row)))) errors.pu = 'type';
  else if (raw.pu?.length > field.max) errors.pu = 'max';
  else if (data['pu.none'] === true && rows.length) errors['pu.none'] = 'pickupConflict';
  else if (data['pu.none'] !== true && !rows.length) errors['pu.none'] = 'pickupChoice';
  if (Object.keys(errors).some(key => /^pu(?:\[|\.|$)/.test(key))) return;

  // Preserve the DCY emergency-release answer. A Yes also needs the same person to be affirmatively authorized in the pickup list.
  if (unmatchedReleasedContacts(data).length) errors.pu = 'pickupEmergencyMatch';
}

// returns { errors: {path: code}, shownIds:Set } ; path for repeaters = "ec[0].name"
export function settle(data, schema) {
  // Drop answers to hidden fields until stable, so stale answers can never drive visible logic.
  let cur = data;
  for (let i = 0; i < 6; i++) { const nx = normalise(cur, schema); if (JSON.stringify(nx) === JSON.stringify(cur)) return nx; cur = nx; }
  return cur;
}

// The telephone number a COMMS-1.0 text/telephone authorization applies to for adult p: the cell number (type "mobile") when valid, otherwise the home number,
// otherwise the work number. Only a "mobile" number can ever be used for future automated text messages. Returns null when the adult has no valid number.
export function adultPhone(data, p) {
  const ok = v => typeof v === 'string' && v.trim() !== '' && PHONE_RE.test(v.trim()) && digits(v).length >= 10 && digits(v).length <= 15;
  if (ok(data[p + '.cell'])) return { number: data[p + '.cell'].trim(), type: 'mobile' };
  const home = data[p + '.sameHome'] === true ? data['c.phone'] : data[p + '.home'];
  if (ok(home)) return { number: home.trim(), type: 'home' };
  const work = data[p + '.workNA'] === true ? undefined : data[p + '.workPhone'];
  if (ok(work)) return { number: work.trim(), type: 'work' };
  return null;
}

export function validate(raw, schema, { today } = {}) {
  const data = settle(raw, schema);
  const errors = {};
  for (const st of schema.steps) {
    if (!stepShown(st, data, schema)) continue;
    for (const f of st.fields) {
      if (!fieldShown(f, data, schema)) continue;
      if (f.t === 'rep') {
        const rows = Array.isArray(data[f.id]) ? data[f.id] : [];
        if (rows.length < (f.min || 0)) errors[f.id] = 'min';
        if (rows.length > f.max) errors[f.id] = 'max';
        rows.slice(0, f.max).forEach((row, i) => {
          for (const g of f.f) {
            if (!fieldShown(g, row, schema)) continue;
            const p = f.id + '[' + i + '].' + g.id;
            const v = row?.[g.id];
            if (f.pickupConsent && g.id === 'authorized' && (v !== true || row.authorizationFor !== pickupAuthorizationScope(row, data))) errors[p] = 'pickupAuthorize';
            else if (fieldRequired(g, row, schema) && (g.t === 'check' ? v !== true : empty(v))) errors[p] = 'required';
            else { const e = checkValue(g, v, row || {}, today); if (e) errors[p] = e; }
          }
        });
        continue;
      }
      const v = data[f.id];
      if (fieldRequired(f, data, schema) && (f.t === 'check' ? v !== true : empty(v))) { errors[f.id] = 'required'; continue; }
      const e = checkValue(f, v, data, today); if (e) errors[f.id] = e;
    }
  }
  const pickup = schema.steps.find(step => step.id === 'pickup')?.fields.find(field => field.pickupConsent);
  if (pickup) pickupErrors(raw, data, pickup, errors);
  // cross-field rules
  const shown = id => { for (const st of schema.steps) for (const f of st.fields) if (f.id === id) return stepShown(st, data, schema) && fieldShown(f, data, schema); return false; };
  if (shown('ec')) {
    // At least one QUALIFYING emergency contact: an adult (18+), able to take responsibility, who is not a parent/guardian on this application.
    const rows = Array.isArray(data.ec) ? data.ec : [];
    const norm = x => String(x ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    const parentNames = [data['p1.name'], data['p2.has'] === 'yes' ? data['p2.name'] : ''].map(norm).filter(Boolean);
    const parentRel = /^(mother|father|parent|guardian|mom|dad|stepmother|stepfather|madre|padre|mère|père|mere|pere|أم|أب|الأم|الأب|mama|baba|mzazi|mlezi)$/i;
    const qualifies = r => r && r.adult === 'yes' && r.canResp === 'yes' && !parentRel.test(norm(r.rel)) && !parentNames.includes(norm(r.name));
    if (rows.length && !rows.some(qualifies)) errors.ec = 'nonParent';
  }
  // M-1: every listed parent/guardian needs at least one valid telephone number — home, cell or work — whatever the preferred contact method.
  // (The child's home phone counts when "same as child's" is ticked; a work number counts only while it is shown.)
  for (const p of ['p1', 'p2']) {
    if (p === 'p2' && data['p2.has'] !== 'yes') continue;
    const ok = v => typeof v === 'string' && !empty(v) && !checkValue({ t: 'tel', v: 'phone' }, v, data);
    const home = data[p + '.sameHome'] === true ? data['c.phone'] : data[p + '.home'];
    const work = data[p + '.workNA'] === true ? undefined : data[p + '.workPhone'];
    if (!ok(data[p + '.cell']) && !ok(home) && !ok(work)) errors[p + '.cell'] = 'phoneNeeded';
  }
  // COMMS-1.0: an authorization applies to ONE adult's own contact detail. A checked box without a valid number / email for that same adult is rejected.
  // Unchecked is never consent and never an error. (Nothing here is required.)
  for (const p of ['p1', 'p2']) {
    if (p === 'p2' && data['p2.has'] !== 'yes') continue;
    if (data[p + '.authTel'] === true && !adultPhone(data, p)) errors[p + '.authTel'] = 'authTelNeeded';
    if (data[p + '.authEmail'] === true && !(typeof data[p + '.email'] === 'string' && !empty(data[p + '.email']) && EMAIL_RE.test(data[p + '.email'].trim()))) errors[p + '.authEmail'] = 'authEmailNeeded';
  }
  // NL-1.0: a "Yes" to the monthly newsletter reuses the parent email already entered; it cannot be honored without one. "No"/no selection never needs one.
  if (data['nl.choice'] === 'yes') {
    const em = [data['p1.email'], data['p2.has'] === 'yes' ? data['p2.email'] : undefined].find(v => typeof v === 'string' && !empty(v) && EMAIL_RE.test(v.trim()));
    if (!em) errors['nl.choice'] = 'nlEmail';
  }
  if (shown('p2.has') && data['p2.has'] === 'yes') { /* parent 2 block validated through shown() above */ }
  return { errors };
}

// Drop values for fields that are not shown (stale conditional answers) and anything not in the schema.
export function normalise(data, schema) {
  const out = {};
  for (const st of schema.steps) {
    if (!stepShown(st, data, schema)) continue;
    for (const f of st.fields) {
      if (!fieldShown(f, data, schema)) continue;
      const v = data[f.id];
      if (f.t === 'rep') {
        out[f.id] = (Array.isArray(v) ? v : []).slice(0, f.max).map(row => {
          const record = Object.fromEntries(f.f.filter(g => row?.[g.id] !== undefined && row[g.id] !== '' && fieldShown(g, row, schema))
            .map(g => [g.id, !f.pickupConsent && typeof row[g.id] === 'string' ? row[g.id].trim() : row[g.id]]));
          if (f.pickupConsent && typeof row?.authorizationFor === 'string' && row.authorizationFor.length <= 4096) record.authorizationFor = row.authorizationFor;
          return record;
        });
        continue;
      }
      if (empty(v) && f.t !== 'check') continue;
      out[f.id] = typeof v === 'string' ? v.trim() : v;
    }
  }
  return out;
}

export const visibleAcks = (data, schema) => schema.acks.filter(a => a.s === undefined || evalCond(a.s, data, schema));
