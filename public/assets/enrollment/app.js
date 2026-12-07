// Child enrollment application (form 1.3.0-E3). Multi-step, five languages, finger or typed signature, optional document uploads.
// Privacy: answers live ONLY in memory (this tab). Nothing is written to localStorage, sessionStorage, cookies or the URL.
import { validate, settle, stepShown, fieldShown, fieldRequired, visibleAcks, adultPhone, pickupAuthorizationScope, pickupChildFields, pickupIdentityFields, contactMatchesPickup, contactPickupPrefill, unmatchedReleasedContacts, personNameKey, phoneKey } from './core.js';
import { ACK_WORDING_R4 } from './ack-wording.js';
import { CONTRACT, DOCUMENT_RECEIPT_VERSION, MULTILINGUAL_DOCUMENT_RECEIPT_VERSION, MEDIA_CONSENT_VERSION, documentReceipts, withdrawalEdition } from './agreements.js';
import { contractView } from './evidence.js';
import { validateCard, normalizePan, brandOf, maskPan } from './financial.js';
import { sniff, extOf, TYPES, ACCEPT, MAX_FILE_BYTES } from './file-check.js';
import { acceptedReference, reusableFamily, reviewFields, IDLE_MS, WARNING_MS } from './sibling.js';
import { siblingCopy } from './sibling-copy.js';

const PUBLIC_KEY = '__H2H_PUBLIC_ANON_KEY__';
const root = document.getElementById('enroll-app');
const ENDPOINT = root.dataset.endpoint;
const FORM_VERSION = root.dataset.version;
const LANGS = ['en', 'es', 'fr', 'ar', 'sw'];
const NATIVE = { en: 'English', es: 'Español', fr: 'Français', ar: 'العربية', sw: 'Kiswahili' };
const STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
const SIG_W = 600, SIG_H = 200, MIN_INK = 160;

let schema = null;
let documentLibrary = {};
const trCache = {};
let lang = LANGS.includes(root.dataset.lang) ? root.dataset.lang : 'en';
let tr = null;
const fresh = () => ({
  card: {}, cardErrors: {}, cardEnabled: null, uploads: [], removals: new Set(), uploadToken: null, uploadsOff: false,
  uploadAbort: new AbortController(), uploadSession: null, data: {}, acks: {},
  sig: { parent1: blankSig(), parent2: blankSig() }, parent2Mode: null, stepId: 'intro',
  errors: {}, summary: null, returnToReview: false, key: crypto.randomUUID(), submitting: false,
  carried: new Set(), confirmed: {}, retry: null, notice: '',
});
const blankSig = () => ({ mode: matchMedia('(pointer: coarse)').matches ? 'draw' : 'type', name: '', relation: '', strokes: [], ink: 0, png: '', typedAck: false });
let S = fresh();
let screen = 'form';
let received = [];
let family = {};
let flowDialog = null;

// ---------- helpers ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const t = (k, vars = {}) => String(siblingCopy[lang][k] ?? tr.ui[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => vars[n] ?? '');
const lk = id => (id.startsWith('p2.') && id !== 'p2.has' ? 'p1.' + id.slice(3) : id);
const labelOf = (id, sub) => tr.f[sub ? id + '.' + sub : lk(id)] ?? id;
const stepTitle = id => id === 'pickup' ? t('pickupTitle') : tr.steps[id];
const pickupControlLabel = (id, sub) => id === 'pu' && sub === 'authorized' ? t('pickupAuthorization') :
  id === 'ec' && sub === 'release' ? t('pickupEmergencyRelease') : labelOf(id, sub);
const optLabel = (id, v) => tr.o[lk(id)]?.[v] ?? tr.o._?.[v] ?? v;
const route = slug => '/' + (lang === 'en' ? '' : lang + '/') + slug + '/';
const library = () => documentLibrary[lang];
// D-02: every language receives the R3 catalog (Parent Handbook v2.7 in the family's language). Without the catalog the page
// cannot show the edition, so it falls back to the original R1 receipt, exactly as before.
const receiptVersion = () => library() ? MULTILINGUAL_DOCUMENT_RECEIPT_VERSION : DOCUMENT_RECEIPT_VERSION;
const easternToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const addYears = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y + n, m - 1, d)).toISOString().slice(0, 10); };
const visibleSteps = () => schema.steps.filter(s => stepShown(s, S.data, schema));
const stepDef = id => schema.steps.find(s => s.id === id);
const isSibling = () => received.length > 0 && screen === 'form';
const quoted = x => lang === 'fr' ? `« ${x} »` : lang === 'ar' ? `«${x}»` : `“${x}”`;
const fillVars = (text, vars) => String(text).replace(/\{(\w+)\}/g, (_, n) => vars[n] ?? '');
// LIVE-001: name the specific emergency contacts a pickup message is about (released in the contacts step, not matched here).
function releasedContactsText(indexes) {
  const contacts = Array.isArray(S.data.ec) ? S.data.ec : [];
  return indexes.map(i => fillVars(tr.ui.pickupContactRef, { n: i + 1, name: String(contacts[i]?.name ?? '').trim() || '—' })).join(', ');
}
const releasedIndexes = () => (Array.isArray(S.data.ec) ? S.data.ec : []).flatMap((c, i) => c?.release === 'yes' ? [i] : []);
const msg = k => {
  if (k === 'pickupEmergencyMatchNamed') return fillVars(tr.err[k], { step: quoted(tr.steps.contacts), contacts: releasedContactsText(unmatchedReleasedContacts(S.data)) });
  if (k === 'pickupNoneReleased') return fillVars(tr.err[k], { step: quoted(tr.steps.contacts), contacts: releasedContactsText(releasedIndexes()) });
  return tr.err[k] ?? tr.err.type;
};
const fmtDate = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); if (!m) return v; try { return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : lang, { timeZone: 'UTC', dateStyle: 'medium' }).format(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))); } catch { return v; } };
const fmtTime = v => { const m = /^(\d\d):(\d\d)$/.exec(v || ''); if (!m) return v; try { return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : lang, { timeZone: 'UTC', timeStyle: 'short' }).format(new Date(Date.UTC(2000, 0, 1, +m[1], +m[2]))); } catch { return v; } };

function showValue(f, v, id = f.id) {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return null;
  switch (f.t) {
    case 'check': return v ? t('yes') : t('no');
    case 'radio': case 'select': return optLabel(id, v);
    case 'checks': return v.map(x => optLabel(id, x)).join(', ');
    case 'state': return v;
    case 'date': return fmtDate(v);
    case 'time': return fmtTime(v);
    case 'textna': return v === 'N/A' ? t('na') : v;
    case 'upload': return v.length + ' × ' + t('upDone');
    default: return String(v);
  }
}

// ---------- i18n / loading ----------
async function loadLang(code) {
  if (!trCache[code]) {
    const r = await fetch(`/assets/enrollment/i18n/${code}.json`);
    if (!r.ok) throw new Error('i18n');
    trCache[code] = await r.json();
  }
  tr = trCache[code];
  lang = code;
  root.setAttribute('lang', code);
  root.setAttribute('dir', tr.dir || 'ltr');
}
async function boot() {
  try {
    try {
      const response = await fetch(`/assets/enrollment/document-links-${MULTILINGUAL_DOCUMENT_RECEIPT_VERSION}.json`);
      if (response.ok) documentLibrary = (await response.json()) ?? {};
    } catch { /* Document references are optional for the application to load. */ }
    const r = await fetch('/assets/enrollment/schema.json'); if (!r.ok) throw new Error('schema');
    schema = await r.json();
    await loadLang(lang);
    render();
  } catch {
    root.replaceChildren(h('p', { class: 'loading', role: 'alert' }, 'We could not load the application. Please reload this page or call (216) 938-6771 and we will help you register.'));
  }
}

// ---------- state changes ----------
function refresh(focusId) {
  render();
  if (focusId) { const el = document.getElementById(focusId); if (el) el.focus({ preventScroll: true }); }
}
function goto(stepId, { focus = true } = {}) {
  if (stepId === 'pickup' || stepId === 'review' || stepId === 'sign') syncPickupFromContacts();
  S.stepId = stepId; S.errors = {}; S.summary = null; S.notice = '';
  render({ focusHeading: focus });
}
function discardDraft() {
  flowDialog?.remove();
  flowDialog = null;
  S.uploadAbort.abort();
  for (const item of S.uploads) item.file = null;
  // Async handlers may still hold the old draft as an identity guard.
  for (const key of Object.keys(S)) delete S[key];
  S = fresh();
}
function clearAll(noticeKey, nextScreen = 'form', repaint = true) {
  stopIdle();
  discardDraft();
  received = [];
  family = {};
  screen = nextScreen;
  S.notice = noticeKey;
  if (!repaint) { root.replaceChildren(); return; }
  render({ focusHeading: true });
}

function invalidateReview(group) {
  delete S.confirmed[group];
  const checkbox = document.getElementById('confirm-' + group);
  if (checkbox) checkbox.checked = false;
}

function setAnswer(key, value) {
  if (S.data[key] === value) return;
  S.data[key] = value;
  if (pickupChildFields.includes(key)) for (const row of S.data.pu ?? []) clearPickupAuthorization(row);
  if (pickupChildFields.includes(key) || key.startsWith('pu.')) clearSignatures();
  if (key === 'p2.has' && value !== 'yes') {
    for (const id of Object.keys(S.data)) {
      if (id.startsWith('p2.') && id !== key) { delete S.data[id]; S.carried.delete(id); }
    }
    S.parent2Mode = null;
    S.sig.parent2 = blankSig();
  }
  S.carried.delete(key);
  document.getElementById('carried-' + key)?.remove();
  for (const [group, keys] of Object.entries(reviewFields)) {
    if (keys.includes(key)) invalidateReview(group);
  }
  if (['c.addr', 'c.city', 'c.state', 'c.zip', 'c.phone'].includes(key)) invalidateReview('parents');
}

function needsReview(step) {
  if (!isSibling() || step === 'pickup') return [];
  const groups = [];
  if (reviewFields[step]?.some(key => Object.hasOwn(family, key))) groups.push(step);
  return groups;
}

function reviewIssues(step) {
  return needsReview(step).filter(group => !S.confirmed[group]).map(group => ({
    id: 'confirm-' + group, key: 'confirm-' + group, text: t('siblingConfirmError'),
  }));
}

function reviewControls(step) {
  return needsReview(step).map(group => {
    const id = 'confirm-' + group;
    const err = S.summary?.some(item => item.id === id);
    const label = 'siblingConfirm';
    return h('div', { class: 'notice' },
      group === 'child' && Object.hasOwn(family, 'c.payment') ? h('p', {}, t('siblingFunding')) : null,
      h('label', { class: 'opt' },
        h('input', { type: 'checkbox', id, checked: S.confirmed[group], 'aria-required': 'true',
          'aria-invalid': err ? 'true' : undefined, 'aria-describedby': err ? 'err-' + id : undefined,
          onchange: e => { S.confirmed[group] = e.target.checked; if (err) {
            S.summary = S.summary.filter(item => item.id !== id);
            if (!S.summary.length) S.summary = null;
            refresh(id);
          } } }),
        h('span', {}, t(label), reqMark(true))),
      err ? h('p', { class: 'err', id: 'err-' + id }, t('siblingConfirmError')) : null);
  });
}

function carriedLabel(key) {
  return S.carried.has(key) ? h('p', { class: 'carried', id: 'carried-' + key }, t('siblingCarried')) : null;
}

// ---------- field rendering ----------
let uid = 0;
function reqMark(on) { return on ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null; }
function errNode(key, id) { const code = S.errors[key]; return code ? h('p', { class: 'err', id: 'err-' + id }, msg(code)) : null; }

// get/set operate on the container (top-level data or one repeater row)
function control(f, { get, set, ctx, path, cond }) {
  const id = 'f-' + path.replace(/[^\w]/g, '-');
  const key = path;
  const err = errNode(key, id);
  const invalid = !!err;
  const required = f.r !== undefined && (cond ? cond(f.r) : fieldRequired(f, S.data, schema));
  const label = ctx.label;
  const help = tr.fh?.[f.id] ? h('p', { class: 'help', id: 'help-' + id }, tr.fh[f.id]) : null; // optional per-field guidance (fe.infant, tp.instructions)
  const describedBy = invalid ? 'err-' + id : undefined;
  const text = (type, extra = {}) => h('div', { class: 'field' },
    h('label', { for: id }, label, reqMark(required)),
    help,
    (type === 'textarea' ? h('textarea', { id, maxlength: f.x, rows: 4, dir: 'auto' }, get() ?? '') : h('input', { id, type, maxlength: f.x, autocomplete: f.ac && f.ac !== 'off' ? f.ac : (f.ac === 'off' ? 'off' : undefined), dir: ['email', 'tel', 'date', 'time'].includes(type) || (lang === 'ar' && ['zip', 'money'].includes(f.v)) ? 'ltr' : 'auto', value: get() ?? '', ...extra })),
    err);
  const wire = el => {
    el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', e => { set(e.target.value); if (S.errors[key]) { delete S.errors[key]; e.target.removeAttribute('aria-invalid'); document.getElementById('err-' + id)?.remove(); } });
    if (invalid) { el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', describedBy); }
    if (required) el.setAttribute('aria-required', 'true');
    return el;
  };
  switch (f.t) {
    case 'text': case 'textarea': case 'email': case 'tel': {
      const type = f.t === 'tel' ? 'tel' : f.t === 'email' ? 'email' : f.t;
      const wrap = text(type === 'text' ? 'text' : type, f.t === 'tel' ? { inputmode: 'tel' } : f.t === 'email' ? { inputmode: 'email', autocapitalize: 'off', spellcheck: 'false' } : {});
      wire(wrap.querySelector('input,textarea')); return wrap;
    }
    case 'date': {
      const today = easternToday();
      const extra = f.v === 'dob' ? { min: addYears(today, -19), max: today } : f.v === 'future' ? { min: today, max: addYears(today, 2) } : {};
      const wrap = text('date', extra); wire(wrap.querySelector('input')); return wrap;
    }
    case 'time': { const wrap = text('time'); wire(wrap.querySelector('input')); return wrap; }
    case 'textna': {
      const isNA = get() === 'N/A';
      const input = h('input', { id, type: 'text', maxlength: f.x, dir: 'auto', value: isNA ? '' : (get() ?? ''), disabled: isNA });
      wire(input);
      const na = h('label', { class: 'opt' }, h('input', { type: 'checkbox', id: id + '-na', checked: isNA, onchange: e => { set(e.target.checked ? 'N/A' : ''); refresh(id + '-na'); } }), h('span', {}, t('na')));
      return h('div', { class: 'field' }, h('label', { for: id }, label, reqMark(required)), input, na, err);
    }
    case 'select': case 'state': {
      const opts = f.t === 'state' ? STATES.map(s => [s, s]) : f.o.map(v => [v, optLabel(ctx.optId, v)]);
      const sel = h('select', { id }, h('option', { value: '' }, t('choose')), opts.map(([v, l]) => h('option', { value: v, selected: get() === v }, l)));
      wire(sel);
      sel.addEventListener('change', () => refresh(id));
      return h('div', { class: 'field' }, h('label', { for: id }, label, reqMark(required)), sel, err);
    }
    case 'radio': {
      const name = 'r-' + (++uid);
      return h('fieldset', { class: 'field', 'aria-describedby': describedBy, 'aria-required': required ? 'true' : undefined },
        h('legend', {}, label, reqMark(required)),
        f.o.map(v => h('label', { class: 'opt' }, h('input', { type: 'radio', name, id: id + '-' + v, value: v, checked: get() === v, onchange: () => { set(v); delete S.errors[key]; refresh(id + '-' + v); } }), h('span', {}, optLabel(ctx.optId, v)))),
        err);
    }
    case 'checks': {
      const cur = Array.isArray(get()) ? get() : [];
      return h('fieldset', { class: 'field', 'aria-describedby': describedBy },
        h('legend', {}, label, reqMark(required), ' ', h('span', { class: 'muted' }, t('bothAbove'))),
        f.o.map(v => h('label', { class: 'opt' }, h('input', { type: 'checkbox', id: id + '-' + v, value: v, checked: cur.includes(v), onchange: e => { const now = new Set(Array.isArray(get()) ? get() : []); e.target.checked ? now.add(v) : now.delete(v); set(f.o.filter(x => now.has(x))); delete S.errors[key]; refresh(id + '-' + v); } }), h('span', {}, optLabel(ctx.optId, v)))),
        err);
    }
    case 'check': {
      return h('div', { class: 'field' }, h('label', { class: 'opt' }, h('input', { type: 'checkbox', id, checked: get() === true, 'aria-required': required ? 'true' : undefined, 'aria-invalid': invalid ? 'true' : undefined, 'aria-describedby': describedBy, onchange: e => { set(e.target.checked); delete S.errors[key]; refresh(id); } }), h('span', {}, label, reqMark(required))), err);
    }
    case 'upload': return uploadControl(f, { label, err, required, id });
    default: return h('div');
  }
}

// ---------- optional document uploads (1.3.0) ----------
// Files go straight from this tab to the enrollment function, which validates the real bytes, encrypts them and stores them
// privately. Nothing is kept in browser storage. Only server-issued ids are part of the answers.
const fmtSize = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const upEndpoint = p => ENDPOINT.replace(/\/+$/, '') + '/upload/' + p;
const authHeaders = () => ({ apikey: PUBLIC_KEY, Authorization: 'Bearer ' + PUBLIC_KEY });
// One upload session per application: concurrent uploads (e.g. both insurance card photos at once) share one in-flight request.
function uploadToken(owner) {
  if (owner.uploadToken) return Promise.resolve(owner.uploadToken);
  return (owner.uploadSession ??= (async () => {
    const r = await fetch(upEndpoint('session'), { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.any([owner.uploadAbort.signal, AbortSignal.timeout(20000)]) });
    if (S !== owner) return;
    if (r.status === 503) { owner.uploadsOff = true; throw new Error('off'); }
    if (!r.ok) throw new Error('session');
    const { token } = await r.json();
    if (S === owner) owner.uploadToken = token;
    return token;
  })().finally(() => { if (S === owner) owner.uploadSession = null; }));
}
function sendFile(item, token, signal) {
  return new Promise(resolve => {
    const x = new XMLHttpRequest();
    x.open('POST', upEndpoint('file'));
    for (const [k, v] of Object.entries({ ...authHeaders(), 'Content-Type': 'application/octet-stream', 'x-upload-token': token, 'x-upload-category': item.cat, 'x-upload-name': encodeURIComponent(item.name) })) x.setRequestHeader(k, v);
    if (item.replaces) x.setRequestHeader('x-upload-replaces', item.replaces);
    x.upload.onprogress = e => { if (e.lengthComputable) { item.progress = Math.round(e.loaded / e.total * 100); const el = document.getElementById('upp-' + item.key); if (el) { el.value = item.progress; el.nextSibling.textContent = t('upUploading', { p: item.progress }); } } };
    const abort = () => x.abort();
    signal.addEventListener('abort', abort, { once: true });
    x.onloadend = () => {
      signal.removeEventListener('abort', abort);
      let body = {};
      try { body = JSON.parse(x.responseText); } catch { /* empty on error or abort */ }
      resolve({ status: x.status, body });
    };
    x.timeout = 120000; x.send(item.file);
  });
}
const failText = (status, code) => status === 413 || code === 'size' ? 'upTooBig' : code === 'type' || code === 'ext' ? 'upBadType' : status === 422 ? 'upRejected' : status === 409 && /limit/.test(code || '') ? 'upTooMany' : status === 503 ? 'upUnavailable' : 'upFailed';
async function startUpload(item) {
  const owner = S;
  item.status = 'uploading'; item.progress = 0; item.error = ''; refresh();
  await Promise.all([...S.removals]); // a removal still in flight must finish first, or the server could match the removed copy
  if (S !== owner) return;
  let tries = 0;
  while (tries++ < 2) {
    let token;
    try { token = await uploadToken(owner); }
    catch { if (S === owner) { item.status = 'failed'; item.error = S.uploadsOff ? 'upUnavailable' : 'upFailed'; refresh(); } return; }
    if (S !== owner) return;
    const r = await sendFile(item, token, owner.uploadAbort.signal);
    if (S !== owner) return;
    if (r.status === 401 || r.status === 410) { S.uploadToken = null; continue; } // session expired: get a fresh one once
    if ((r.status === 200 || r.status === 201) && r.body.id) {
      // The server recognizes an identical file in the same category and returns the existing id. Show it once: drop this
      // row, keep the existing entry and its state untouched, and tell the parent the document is already uploaded.
      const twin = S.uploads.find(u => u !== item && u.id === r.body.id);
      if (twin) {
        S.uploads = S.uploads.filter(u => u !== item);
        for (const u of S.uploads) if (u.field === twin.field) u.notice = '';
        twin.notice = 'upDuplicate'; delete S.errors[item.field]; refresh(); return;
      }
      item.status = 'done'; item.id = r.body.id; item.file = null; item.notice = r.body.duplicate === true ? 'upDuplicate' : '';
      const cur = new Set(Array.isArray(S.data[item.field]) ? S.data[item.field] : []); if (item.replaces) cur.delete(item.replaces); cur.add(item.id);
      S.data[item.field] = [...cur]; if (item.replaces) S.uploads = S.uploads.filter(u => u.id !== item.replaces || u === item);
      delete S.errors[item.field]; refresh(); return;
    }
    item.status = 'failed'; item.error = failText(r.status, r.body.error); if (r.status === 503) S.uploadsOff = true; refresh(); return;
  }
  item.status = 'failed'; item.error = 'upFailed'; refresh();
}
async function addFiles(f, files, replaces) {
  const owner = S;
  for (const file of files) {
    const item = { key: crypto.randomUUID(), field: f.id, cat: f.cat, name: file.name || 'photo.jpg', size: file.size, file, status: 'checking', progress: 0, replaces: replaces || null };
    const live = S.uploads.filter(u => u.field === f.id && u.status !== 'failed' && u.id !== replaces).length;
    if (live >= f.max) { item.status = 'failed'; item.error = 'upTooMany'; item.file = null; S.uploads.push(item); continue; }
    S.uploads.push(item);
    if (file.size > MAX_FILE_BYTES) { item.status = 'failed'; item.error = 'upTooBig'; item.file = null; continue; }
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    if (S !== owner) return;
    const mime = sniff(head), ext = extOf(item.name);
    if (!mime || (ext && !TYPES[mime].includes(ext))) { item.status = 'failed'; item.error = 'upBadType'; item.file = null; continue; }
    startUpload(item);
  }
  refresh();
}
async function removeUpload(item) {
  S.uploads = S.uploads.filter(u => u !== item);
  for (const u of S.uploads) if (u.field === item.field) u.notice = '';
  // Only release the stored file when no other visible entry still refers to it.
  if (item.id && !S.uploads.some(u => u.id === item.id)) {
    S.data[item.field] = (S.data[item.field] || []).filter(x => x !== item.id); if (!S.data[item.field].length) delete S.data[item.field];
    const owner = S;
    const removal = fetch(upEndpoint('remove'), { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ token: S.uploadToken, id: item.id }) })
      .catch(() => {}).finally(() => owner.removals.delete(removal));
    owner.removals.add(removal);
  }
  refresh();
}
function uploadControl(f, { label, err, required, id }) {
  const items = S.uploads.filter(u => u.field === f.id);
  const live = items.filter(u => u.status !== 'failed').length;
  const pickers = [];
  const picker = (capture, replaces) => {
    const input = h('input', { type: 'file', accept: capture ? 'image/jpeg,image/png' : ACCEPT, capture: capture ? 'environment' : undefined, multiple: !capture && !replaces && f.max > 1 ? true : undefined, hidden: true, tabindex: '-1', 'aria-hidden': 'true',
      onchange: e => { const files = [...e.target.files].slice(0, replaces ? 1 : f.max - live); e.target.value = ''; if (files.length) addFiles(f, files, replaces); } });
    pickers.push(input); return input;
  };
  const off = S.uploadsOff;
  const list = h('ul', { class: 'uploads', 'aria-live': 'polite' }, items.map(u => h('li', { class: 'upload ' + u.status },
    h('span', { class: 'upname', dir: 'auto' }, u.name), h('span', { class: 'muted' }, ' · ' + fmtSize(u.size)),
    u.status === 'uploading' ? h('div', { class: 'upprog' }, h('progress', { id: 'upp-' + u.key, max: 100, value: u.progress }), h('span', { class: 'muted' }, t('upUploading', { p: u.progress }))) : null,
    u.status === 'done' ? h('span', { class: 'upok' }, ' ✓ ' + t('upDone')) : null,
    u.status === 'failed' ? h('p', { class: 'err', role: 'alert' }, t(u.error || 'upFailed')) : null,
    u.status === 'done' && u.notice ? h('p', { class: 'notice', role: 'status' }, t(u.notice)) : null,
    h('span', { class: 'upactions' },
      u.status === 'failed' && u.file ? h('button', { type: 'button', class: 'linkish', onclick: () => startUpload(u) }, t('upRetry')) : null,
      u.status === 'done' ? (() => { const r = picker(false, u.id); return h('button', { type: 'button', class: 'linkish', onclick: () => r.click() }, t('upReplace')); })() : null,
      u.status !== 'uploading' ? h('button', { type: 'button', class: 'linkish', onclick: () => removeUpload(u) }, t('upRemove')) : null))));
  const cam = picker(true), choose = picker(false);
  const canAdd = !off && live < f.max;
  return h('div', { class: 'field upload-field', id },
    h('p', { class: 'uplabel' }, label, required ? reqMark(true) : h('span', { class: 'muted' }, ' — ' + t('optional'))),
    list,
    canAdd ? h('div', { class: 'upbuttons' },
      h('button', { type: 'button', class: 'button secondary', onclick: () => cam.click() }, '📷 ' + t('upTake')),
      h('button', { type: 'button', class: 'button secondary', onclick: () => choose.click() }, t('upChoose'))) : null,
    off ? h('p', { class: 'notice' }, t('upUnavailable')) : live >= f.max ? h('p', { class: 'muted' }, t('upTooMany')) : h('p', { class: 'muted' }, t('upHint')),
    pickers, err);
}
const uploadsBusy = () => S.uploads.some(u => u.status === 'uploading' || u.status === 'checking');

// ---------- Parent/Provider Contract (1.3.0): the last step before Review and Sign ----------
function contractBlock() {
  const v = contractView(tr, S.data);
  cardAvailability();
  return h('section', { class: 'contract', 'aria-labelledby': 'ct-h' },
    h('h3', { id: 'ct-h' }, v.title), h('p', { class: 'muted' }, t('ctVersion', { v: v.version })),
    S.cardEnabled === false ? h('p', { class: 'notice' }, t('finOff')) : null,
    v.sections.map(sec => h('section', { class: 'policy ct-' + sec.status, 'aria-label': sec.title },
      h('h4', {}, sec.title, ' ', h('span', { class: 'badge ' + sec.status }, sec.label)),
      sec.note ? h('p', { class: 'muted' }, sec.note) : null,
      sec.paragraphs.map(p => h('p', {}, p)))));
}
function withdrawalBlock() {
  const edition = withdrawalEdition(lang);
  const doc = library()?.documents.find(d => d.id === edition.id);
  return h('section', { class: 'policy', 'aria-labelledby': 'wt-h' }, h('h3', { id: 'wt-h' }, t('wtHeading')),
    doc?.view ? documentReference(doc) : h('p', { class: 'muted' }, t('wtMeta', { r: edition.revision, d: fmtDate(edition.effectiveDate) })),
    h('p', {}, t('wtLead')), h('p', { class: 'muted' }, t('wtHelp')));
}

function clearSignatures() {
  S.sig = { parent1: blankSig(), parent2: blankSig() };
}

function clearPickupAuthorization(row) {
  delete row.authorized;
  delete row.authorizationFor;
}

// ---------- LIVE-001: emergency contacts released in the contacts step become pickup entries for review ----------
// The entry is prefilled (never authorized): the parent reviews it, corrects it and ticks the individual authorization.
// Links (_k on a contact, _ec on its entry) and review flags live only in this tab and are never submitted (settle() keeps
// schema fields only). Idempotent: running it again (Back/Next, review, sibling application) never duplicates an entry.
const pickupRepeater = () => schema.steps.find(step => step.id === 'pickup')?.fields.find(field => field.pickupConsent);
const contactSignature = c => JSON.stringify([personNameKey(c.name), phoneKey(c.phone), String(c.rel ?? '').trim()]);
function applyPrefill(row, prefill) {
  row.first = prefill.first; row.last = prefill.last; row.phone = prefill.phone;
  if (prefill.relationship) { row.relationship = prefill.relationship; delete row.relationshipOther; }
  if (prefill.nameReview) row._nameReview = true; else delete row._nameReview;
}
function syncPickupFromContacts() {
  const field = pickupRepeater();
  if (!field) return;
  const contacts = Array.isArray(S.data.ec) ? S.data.ec : [];
  const rows = Array.isArray(S.data.pu) ? S.data.pu : (S.data.pu = []);
  const linked = new Set();
  let changed = false;
  contacts.forEach(contact => {
    if (!contact || contact.release !== 'yes' || !(String(contact.name ?? '').trim() || String(contact.phone ?? '').trim())) return;
    contact._k ??= crypto.randomUUID();
    const signature = contactSignature(contact);
    let row = rows.find(r => r._ec === contact._k);
    if (!row) {
      row = rows.find(r => !r._ec && contactMatchesPickup(contact, r));
      if (row) Object.assign(row, { _ec: contact._k, _src: signature });
    }
    if (!row) {
      if (rows.length >= field.max) return; // the step then names this contact as still missing
      row = { _ec: contact._k, _src: signature, _auto: true, _notice: 'added' };
      applyPrefill(row, contactPickupPrefill(contact));
      rows.push(row); changed = true;
    } else if (row._src !== signature) {
      row._src = signature;
      if (!contactMatchesPickup(contact, row)) {
        // The contact now names a different person or number: refill from the contact and require a new authorization.
        applyPrefill(row, contactPickupPrefill(contact));
        clearPickupAuthorization(row); row._notice = 'updated'; delete row._edited; changed = true;
      }
    }
    linked.add(row);
  });
  // Entries whose contact was removed or is no longer released: an untouched automatic entry is withdrawn; any other entry
  // stays for the parent to decide, but loses its authorization.
  for (const row of [...rows]) {
    if (!row._ec || linked.has(row)) continue;
    if (row._auto && !row._edited && row.authorized !== true) { rows.splice(rows.indexOf(row), 1); changed = true; continue; }
    for (const key of ['_ec', '_src', '_auto', '_nameReview']) delete row[key];
    if (row.authorized === true || row.authorizationFor) { clearPickupAuthorization(row); row._notice = 'unreleased'; changed = true; } else delete row._notice;
  }
  if (changed) { invalidateReview('pickup'); clearSignatures(); }
}
function pickupRowNotes(row, i) {
  const notes = [];
  const contacts = Array.isArray(S.data.ec) ? S.data.ec : [];
  const at = row._ec ? contacts.findIndex(c => c?._k === row._ec) : -1;
  if (at >= 0) notes.push(h('p', { class: 'notice', id: 'pu-note-' + i }, fillVars(tr.ui.pickupFromContact, { n: at + 1, name: String(contacts[at].name ?? '').trim(), step: quoted(tr.steps.contacts) })));
  if (row._notice === 'updated' && at >= 0) notes.push(h('p', { class: 'notice', role: 'status' }, fillVars(tr.ui.pickupContactChanged, { n: at + 1 })));
  if (row._notice === 'unreleased') notes.push(h('p', { class: 'notice', role: 'status' }, tr.ui.pickupNoLongerReleased));
  if (row._nameReview && at >= 0) {
    const err = S.errors[`pu[${i}].first`] === 'pickupNameReview';
    notes.push(h('div', { class: 'notice', id: 'f-pu-' + i + '--namecheck', tabindex: '-1' },
      h('p', {}, fillVars(tr.ui.pickupNameReview, { name: String(contacts[at].name ?? '').trim() })),
      err ? h('p', { class: 'err', role: 'alert' }, msg('pickupNameReview')) : null,
      h('button', { type: 'button', class: 'button secondary', id: 'pu-namecheck-' + i, onclick: () => { delete row._nameReview; delete S.errors[`pu[${i}].first`]; refresh('f-pu-' + i + '--first'); } }, tr.ui.pickupNameConfirm)));
  }
  return notes;
}

function repeater(f) {
  const rows = Array.isArray(S.data[f.id]) ? S.data[f.id] : (S.data[f.id] = f.min ? [{}] : []);
  if (!rows.length && f.min) rows.push({});
  const box = h('div', { class: 'repeater', id: 'f-' + f.id, tabindex: '-1' });
  const topErr = S.errors[f.id] ? h('p', { class: 'err', role: 'alert' }, msg(S.errors[f.id])) : null;
  rows.forEach((row, i) => {
    const title = t(f.id === 'ec' ? 'contact' : 'person', { n: i + 1 });
    const group = f.id === 'ec' ? 'contacts' : 'pickup';
    const card = h('section', { class: 'card', 'aria-label': title },
      h('h3', {}, title, rows.length > f.min ? h('button', { type: 'button', class: 'linkish', onclick: () => { rows.splice(i, 1); invalidateReview(group); if (f.pickupConsent) clearSignatures(); refresh(f.pickupConsent ? 'add-pickup' : undefined); } }, t('remove')) : null),
      ...(f.pickupConsent ? pickupRowNotes(row, i) : []));
    for (const g of f.f) {
      const cond = c => evalRow(c, row);
      if (g.s !== undefined && !evalRow(g.s, row)) continue;
      card.append(control(g, { get: () => row[g.id], set: v => {
        if (row[g.id] === v) return;
        invalidateReview(group);
        if (f.id === 'ec' && g.id === 'release') clearSignatures();
        if (f.pickupConsent) {
          clearSignatures();
          if (g.id === 'authorized' && v === true) row.authorizationFor = pickupAuthorizationScope(row, S.data);
          else {
            clearPickupAuthorization(row);
            const authorization = card.querySelector('input[type=checkbox]');
            if (authorization) authorization.checked = false;
          }
          if (g.id === 'relationship' && v !== 'other') delete row.relationshipOther;
          if (pickupIdentityFields.includes(g.id)) { row._edited = true; if (row._notice !== 'unreleased') delete row._notice; }
          if (g.id === 'first' || g.id === 'last') { delete row._nameReview; card.querySelector('[id$=--namecheck]')?.remove(); }
        }
        row[g.id] = v;
      }, ctx: { label: pickupControlLabel(f.id, g.id), optId: f.id + '.' + g.id }, path: `${f.id}[${i}].${g.id}`, cond }));
    }
    box.append(card);
  });
  const addBtn = rows.length < f.max ? h('button', { type: 'button', class: 'button secondary', id: f.pickupConsent ? 'add-pickup' : undefined, onclick: () => {
    rows.push({});
    invalidateReview(f.id === 'ec' ? 'contacts' : 'pickup');
    if (f.pickupConsent) clearSignatures();
    refresh(f.pickupConsent ? 'f-pu-' + (rows.length - 1) + '--last' : undefined);
  } }, t(f.id === 'ec' ? 'addContact' : 'pickupAdd')) : null;
  return h('div', {}, topErr, box, addBtn);
}
// repeater rows only use eq/all/any/not on their own row fields
function evalRow(c, row) {
  if (c === 1 || c === true) return true; if (!c) return false;
  const [op, a, b] = c;
  if (op === 'eq') return row[a] === b;
  if (op === 'all') return c.slice(1).every(x => evalRow(x, row));
  if (op === 'any') return c.slice(1).some(x => evalRow(x, row));
  if (op === 'not') return !evalRow(a, row);
  return false;
}

// Management-approved Absent Days and Attendance Policy (1.2.1). Shown in full above its acknowledgment.
function absencePolicy() {
  return h('section', { class: 'policy', 'aria-labelledby': 'abs-h' }, h('h3', { id: 'abs-h' }, t('absenceTitle')), h('p', {}, t('absP1')), h('p', {}, t('absP2')),
    h('h4', {}, t('absH1')), h('p', {}, t('absP3')), h('p', {}, t('absP4')), h('p', {}, t('absP5')), h('h4', {}, t('absH2')), h('p', {}, t('absP6')), h('p', {}, t('absP7')));
}
// The media authorization the family answers on this step. The server records this same wording, with its version, as signed evidence.
function mediaAuthorization() {
  return h('section', { class: 'policy', 'aria-labelledby': 'media-h' }, h('h3', { id: 'media-h' }, tr.mediaConsent.title), tr.mediaConsent.paragraphs.map(text => h('p', {}, text)));
}
function diaperingText() {
  return h('section', { class: 'policy', 'aria-labelledby': 'dp-h' }, h('h3', { id: 'dp-h' }, t('dpH')), h('p', {}, t('dpP1')), h('p', {}, t('dpP2')), h('p', {}, t('dpP3')), h('p', {}, t('dpP4')));
}
function portalLink() {
  const ui = library()?.ui;
  return ui ? h('a', { href: route('parent-portal'), target: '_blank', rel: 'noopener noreferrer',
    'aria-label': `${ui.title} (${ui.newTab})` }, ui.title) : null;
}
function documentReference(document, showTitle = false) {
  const { ui } = library();
  const actions = ['view', 'download'].map(action => h('a', { href: document[action], target: '_blank', rel: 'noopener noreferrer',
    download: action === 'download' ? document.downloadFilename : undefined,
    'aria-label': `${ui[action]} — ${document.title}${action === 'view' ? ' (' + ui.newTab + ')' : ''}` }, ui[action]));
  return h('div', { class: 'enrollment-document', 'data-document': document.id }, showTitle ? h('strong', {}, document.title) : null,
    document.view ? [h('p', { class: 'portal-metadata' }, document.metadata), h('div', { class: 'portal-actions' }, actions)]
      : h('p', { class: 'portal-pending' }, ui.pending));
}

// ---------- optional card information (1.3.0-E2, management 11/25/2026) ----------
// The card is NEVER part of S.data (the application answers). It lives only in S.card (memory), travels once in the submit body over HTTPS
// into the restricted financial store, and is dropped from memory after submit, reset or idle. No CVV, PIN or stripe data is ever requested.
// Nothing is processed, verified with a card network, or charged. If online collection is switched off, only the "continue without" path exists.
async function cardAvailability() {
  if (S.cardEnabled !== null) return;
  const owner = S;
  if (owner.checkingCard) return;
  owner.checkingCard = true;
  try {
    const r = await fetch(ENDPOINT.replace(/\/+$/, '') + '/financial/status', { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(10000) });
    owner.cardEnabled = r.ok ? Boolean((await r.json()).enabled) : false;
  } catch { owner.cardEnabled = false; }
  if (S === owner && ['contract', 'financial'].includes(S.stepId)) render();
}
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
function cardInput(key, label, extra = {}) {
  const id = 'fin-' + key, code = S.cardErrors[key];
  const el = h('input', { id, type: 'text', maxlength: extra.max ?? 100, value: S.card[key] ?? '', dir: extra.dir ?? 'auto', autocomplete: extra.ac ?? 'off', inputmode: extra.inputmode, autocapitalize: 'off', spellcheck: 'false',
    'aria-required': 'true', 'aria-invalid': code ? 'true' : undefined, 'aria-describedby': code ? 'err-' + id : undefined });
  el.addEventListener('input', e => { S.card[key] = e.target.value; if (S.cardErrors[key]) { delete S.cardErrors[key]; e.target.removeAttribute('aria-invalid'); document.getElementById('err-' + id)?.remove(); } });
  return h('div', { class: 'field' }, h('label', { for: id }, label, reqMark(true)), el, code ? h('p', { class: 'err', id: 'err-' + id }, msg(code)) : null);
}
function cardSelect(key, label, options, errKey = key) {
  const id = 'fin-' + key, code = S.cardErrors[errKey];
  const sel = h('select', { id, 'aria-required': 'true', 'aria-invalid': code ? 'true' : undefined }, h('option', { value: '' }, label), options.map(([v, l]) => h('option', { value: v, selected: S.card[key] === v }, l)));
  sel.addEventListener('change', e => { S.card[key] = e.target.value; delete S.cardErrors[errKey]; });
  return h('div', { class: 'field' }, h('label', { for: id }, label, reqMark(true)), sel);
}
function financialFields() {
  cardAvailability();
  if (S.cardEnabled !== true) {
    return [S.cardEnabled === false ? h('p', { class: 'notice' }, t('finOff')) : null,
      h('p', {}, t('finNoticeP1')), h('p', {}, t('finNoticeP2'))];
  }
  const out = [h('p', { class: 'notice' }, t('finLead'))];
  const f = k => schema.steps.flatMap(s => s.fields).find(x => x.id === k);
  out.push(control(f('fin.choice'), { get: () => S.data['fin.choice'], set: v => { S.data['fin.choice'] = v; if (v !== 'provide') { S.card = {}; S.cardErrors = {}; delete S.data['fin.consent']; } }, ctx: { label: labelOf('fin.choice'), optId: 'fin.choice' }, path: 'fin.choice' }));
  if (S.data['fin.choice'] === 'provide') {
    const y = new Date().getFullYear();
    out.push(h('fieldset', { class: 'field card-fields' }, h('legend', {}, t('finNoticeTitle')),
      h('p', { class: 'muted' }, t('finNoCvv')),
      cardInput('name', t('finName'), { ac: 'cc-name' }),
      cardInput('number', t('finNumber'), { ac: 'cc-number', inputmode: 'numeric', max: 23, dir: 'ltr' }),
      cardSelect('expM', t('finExpM'), MONTHS.map(m => [m, m]), 'exp'),
      cardSelect('expY', t('finExpY'), Array.from({ length: 16 }, (_, i) => [String(y + i), String(y + i)]), 'exp'),
      S.cardErrors.exp ? h('p', { class: 'err' }, msg(S.cardErrors.exp)) : null,
      cardInput('addr', t('finAddr'), { ac: 'billing street-address' }), cardInput('city', t('finCity'), { ac: 'billing address-level2', max: 60 }),
      cardSelect('state', t('finState'), STATES.map(s => [s, s])), cardInput('zip', t('finZip'), { ac: 'billing postal-code', max: 10, inputmode: 'numeric', dir: 'ltr' })));
    out.push(control(f('fin.consent'), { get: () => S.data['fin.consent'], set: v => { S.data['fin.consent'] = v; }, ctx: { label: labelOf('fin.consent'), optId: 'fin.consent' }, path: 'fin.consent' }));
  }
  return out;
}
// Accessible confirmation dialog for the "no card information" path. Never blocks: "Continue" always proceeds.
function askContinueWithoutCard(proceed) {
  const owner = S;
  const prev = document.activeElement;
  const dlg = h('dialog', { class: 'fin-dialog', 'aria-labelledby': 'fin-dlg-h', 'aria-describedby': 'fin-dlg-p' },
    h('h3', { id: 'fin-dlg-h' }, t('finNoticeTitle')),
    h('p', { id: 'fin-dlg-p' }, t('finNoticeP1')), h('p', {}, h('strong', {}, t('finNoticeP2'))),
    h('div', { class: 'nav' },
      h('button', { type: 'button', class: 'button secondary', id: 'fin-return', onclick: () => { dlg.close(); } }, t('finReturn')),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'button', id: 'fin-continue', onclick: () => { dlg.dataset.go = '1'; dlg.close(); } }, t('finContinue'))));
  flowDialog = dlg;
  dlg.addEventListener('close', () => {
    dlg.remove();
    if (flowDialog === dlg) flowDialog = null;
    if (S !== owner) return;
    if (dlg.dataset.go === '1') proceed();
    else if (prev?.isConnected) prev.focus();
    else document.getElementById('step-h')?.focus();
  });
  document.body.appendChild(dlg);
  if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  document.getElementById('fin-return')?.focus();
}
function financialNext(step) {
  const choice = S.data['fin.choice'];
  const advance = () => { const target = S.returnToReview ? 'review' : nextStepId(step.id); S.returnToReview = false; goto(target); };
  if (choice === 'provide' && S.cardEnabled === true) {
    const errs = validateCard(S.card), schemaErrs = errorsForStep(step);
    S.cardErrors = errs; S.errors = schemaErrs;
    if (Object.keys(errs).length || Object.keys(schemaErrs).length) {
      S.summary = [...Object.keys(errs).map(k => ({ id: 'fin-' + (k === 'exp' ? 'expM' : k), text: t({ name: 'finName', number: 'finNumber', exp: 'finExpM', addr: 'finAddr', city: 'finCity', state: 'finState', zip: 'finZip' }[k]) + ': ' + msg(errs[k]) })), ...summaryOf(schemaErrs, step)];
      render({ focusSummary: true }); return;
    }
    S.cardErrors = {}; advance(); return;
  }
  S.data['fin.choice'] = 'skip'; S.card = {}; delete S.data['fin.consent'];
  if (S.cardEnabled !== true) {
    S.data['fin.notice'] = 'continued';
    advance();
    return;
  }
  if (S.data['fin.notice'] === 'continued') { advance(); return; }
  askContinueWithoutCard(() => { S.data['fin.choice'] = 'skip'; S.data['fin.notice'] = 'continued'; advance(); });
}
function fieldsFor(step) {
  if (step.id === 'financial') return financialFields(step);
  const out = [];
  for (const f of step.fields) {
    if (!fieldShown(f, S.data, schema)) continue;
    if (step.id === 'contract' && f.id === 'pf.auth') out.push(h('h3', {}, t('pfHeading')), h('p', { class: 'help' }, t('pfLead')));
    if (step.id === 'agreements' && f.id === 'ag.wt') out.push(withdrawalBlock());
    if (step.id === 'health' && f.id === 'ins.status') out.push(h('h3', {}, t('insHeading')), h('p', { class: 'help' }, t('insLead')));
    if (step.id === 'docs' && f.id === 'up.immun') out.push(h('p', { class: 'notice' }, t('upPrivacy')), h('p', { class: 'muted' }, t('upInsNote')));
    if (step.id === 'agreements' && f.id === 'ag.absenceAck') out.push(absencePolicy());
    if (step.id === 'daily' && f.id === 'po.trained') out.push(diaperingText());
    if (f.t === 'rep') { out.push(h('div', { class: 'field' }, carriedLabel(f.id), repeater(f))); continue; }
    const offered = f.id === 'c.payment' && !schema.cfg.privatePay ? { ...f, o: f.o.filter(option => option !== 'private') } : f;
    const field = control(offered, { get: () => S.data[f.id], set: v => setAnswer(f.id, v), ctx: { label: labelOf(f.id), optId: f.id }, path: f.id });
    const marker = carriedLabel(f.id);
    if (marker) {
      field.append(marker);
      const input = field.querySelector('input,select,textarea');
      const target = field.tagName === 'FIELDSET' ? field : input;
      if (target) target.setAttribute('aria-describedby', [target.getAttribute('aria-describedby'), marker.id].filter(Boolean).join(' '));
    }
    out.push(field);
    if (step.id === 'agreements') {
      const receipt = documentReceipts(receiptVersion(), lang).find(item => item.field === f.id);
      const document = library()?.documents.find(item => item.id === receipt?.id);
      if (document) {
        // The link is always the exact file the receipt records: a site asset, or (translated handbook) the published object.
        if (receipt.asset) { const url = '/assets/documents/' + receipt.asset; out.push(documentReference({ ...document, view: url, download: url, downloadFilename: receipt.asset })); }
        else out.push(documentReference(document));
      }
      // R4: the Parent Handbook shows its approved helper; the edition note ("Choose Received...") remains for the other documents.
      if (receipt) out.push(h('p', { class: 'muted' }, t(f.id === 'ag.handbook' ? 'handbookHelp' : 'receiptEdition')));
    }
  }
  return out;
}

// ---------- validation ----------
function allErrors() { return validate(S.data, schema, { today: easternToday() }).errors; }
function errorsForStep(step, all = allErrors()) {
  const ids = new Set(step.fields.map(f => f.id)), out = {};
  for (const [k, v] of Object.entries(all)) if (ids.has(k.split('[')[0])) out[k] = v;
  if (ids.has('pu') && pickupRepeater()) pickupStepErrors(out);
  return out;
}
// Browser-only refinements of the shared pickup rules (the server applies the same rules with the same codes):
// name the contact(s) concerned, and hold the step until a prefilled name split has been confirmed or corrected.
function pickupStepErrors(out) {
  if (out.pu === 'pickupEmergencyMatch' && unmatchedReleasedContacts(S.data).length) out.pu = 'pickupEmergencyMatchNamed';
  if ((out['pu.none'] === 'pickupConflict' || out.pu === 'pickupEmergencyMatchNamed') && S.data['pu.none'] === true && releasedIndexes().length) {
    out['pu.none'] = 'pickupNoneReleased';
    if (out.pu === 'pickupEmergencyMatchNamed' && !(S.data.pu ?? []).length) delete out.pu;
  }
  (Array.isArray(S.data.pu) ? S.data.pu : []).forEach((row, i) => { if (row?._nameReview && row._ec && !out[`pu[${i}].first`]) out[`pu[${i}].first`] = 'pickupNameReview'; });
}
function summaryOf(errs, step) {
  const items = [];
  for (const k of Object.keys(errs)) {
    const base = k.split('[')[0]; const f = step.fields.find(x => x.id === base); if (!f) continue;
    let lbl = k === 'pu' ? t('pickupTitle') : f.t === 'rep' ? t(f.id === 'ec' ? 'contact' : 'person', { n: (Number((/\[(\d+)\]/.exec(k) || [0, 0])[1]) + 1) }) : labelOf(f.id);
    if (/\.([^.]+)$/.test(k) && f.t === 'rep') lbl += ' — ' + labelOf(f.id, k.split('.').pop());
    items.push({ key: k, id: 'f-' + k.replace(/[^\w]/g, '-'), text: lbl + ': ' + msg(errs[k]) });
  }
  return items;
}

// ---------- steps ----------
function renderIntro() {
  const langSel = h('label', {}, t('language') + ' ', h('select', { id: 'lang-sel', onchange: async e => { await loadLang(e.target.value); render(); document.getElementById('lang-sel')?.focus({ preventScroll: true }); } }, LANGS.map(c => h('option', { value: c, selected: c === lang, lang: c }, NATIVE[c]))));
  return [
    h('h2', { tabindex: '-1', id: 'step-h' }, t('title')),
    h('p', { class: 'help' }, t('lead')),
    [t('intro1'), t('intro2'), t('intro3')].map(x => h('p', {}, x)),
    h('div', { class: 'notice' }, t('intro4'), h('div', { class: 'links' }, h('a', { class: 'button secondary', href: route('tour') }, t('tourLink')), h('a', { class: 'button secondary', href: route('request-information') }, t('infoLink')))),
    h('p', {}, portalLink()),
    h('div', { class: 'field' }, langSel),
    h('div', { class: 'nav' }, h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'button', onclick: () => goto(nextStepId('intro')) }, t('start'))),
  ];
}

function nextStepId(id) { const v = visibleSteps().map(s => s.id); return v[Math.min(v.indexOf(id) + 1, v.length - 1)]; }
function prevStepId(id) { const v = visibleSteps().map(s => s.id); return v[Math.max(v.indexOf(id) - 1, 0)]; }

// ---------- Communication Preferences and Authorization (COMMS-1.0) ----------
// Two independent checkboxes per listed adult (never preselected, never required), then the optional newsletter choice (NL-1.0, unchanged meaning).
// Leaving this step records an explicit "reviewed, not authorized" (false) for every unchecked box; an unchecked box is never consent.
function commsStep(step) {
  const out = [h('h2', { tabindex: '-1', id: 'step-h' }, t('cmHeading')), h('p', { class: 'help' }, t('cmLead')), h('p', { class: 'help' }, t('cmLead2'))];
  if (S.summary) out.push(summaryNode(S.summary));
  const adults = ['p1'].concat(S.data['p2.has'] === 'yes' ? ['p2'] : []);
  const who = (p, i) => (S.data[p + '.name'] || '').trim() || t('cmAdult', { n: i + 1 });
  const typeName = k => t(k === 'mobile' ? 'cmMobile' : k === 'home' ? 'cmHome' : 'cmWork');
  const block = (kind) => adults.map((p, i) => {
    const f = step.fields.find(x => x.id === p + { tel: '.authTel', mail: '.authEmail', emergency: '.emergencyOptOut' }[kind]);
    const wrap = h('div', { class: 'card' });
    if (adults.length > 1) wrap.append(h('h4', {}, who(p, i)));
    wrap.append(control(f, { get: () => S.data[f.id], set: v => { S.data[f.id] = v; }, ctx: { label: labelOf(f.id), optId: f.id }, path: f.id }));
    if (kind === 'tel') { const ap = adultPhone(S.data, p); wrap.append(h('p', { class: 'help' }, ap ? t('cmAppTel', { v: ap.number, k: typeName(ap.type) }) : t('cmAppTelNo'))); }
    else if (kind === 'mail') { const em = (S.data[p + '.email'] || '').trim(); wrap.append(h('p', { class: 'help' }, em ? t('cmAppMail', { v: em }) : t('cmAppMailNo'))); }
    return wrap;
  });
  out.push(h('h3', {}, t('cmTelHeading')), ...block('tel'), h('p', { class: 'help' }, t('cmTelNote')));
  out.push(h('h3', {}, t('cmMailHeading')), ...block('mail'));
  // EM-1.0: emergency email notices are on unless this adult ticks the opt-out. The server records the lead and label exactly as shown here.
  out.push(h('h3', {}, t('cmEmergencyHeading')), h('p', { class: 'help' }, t('cmEmergencyLead')), ...block('emergency'));
  out.push(newsletterBlock());
  out.push(h('h3', {}, t('cmPrefHeading')), h('p', {}, t('cmPref1')), h('p', {}, t('cmPref2')), h('p', {}, t('cmPref3')));
  out.push(navRow(step, () => {
    for (const p of adults) for (const k of ['.authTel', '.authEmail', '.emergencyOptOut']) S.data[p + k] = S.data[p + k] === true;   // reviewed: unchecked = not authorized (EM-1.0: no new opt-out)
    const errs = errorsForStep(step);
    if (Object.keys(errs).length) { S.errors = errs; S.summary = summaryOf(errs, step); render({ focusSummary: true }); return; }
    const target = S.returnToReview ? 'review' : nextStepId(step.id); S.returnToReview = false; goto(target);
  }));
  return out;
}

function renderStep(step) {
  const nodes = [h('h2', { tabindex: '-1', id: 'step-h' }, stepTitle(step.id))];
  if (step.id === 'pickup') {
    nodes.push(...tr.pickup.introduction.map(line => h('p', {}, line)));
    if (S.data['pu.restrict'] === 'yes') nodes.push(h('p', { class: 'notice' }, t('pickupCustodyReview')));
  } else if (tr.stepHelp[step.id]) nodes.push(h('p', { class: 'help' }, tr.stepHelp[step.id]));
  if (step.id === 'docs') nodes.push(h('p', { class: 'help' }, t('docsLead')));
  if (step.id === 'emtrans') nodes.push(h('p', { class: 'help' }, t('emLead')), h('p', { class: 'notice' }, t('emNote')));
  if (step.id === 'agreements') {
    nodes.push(h('p', { class: 'notice' }, t('pendingBanner')));
    const documents = library()?.documents.filter(document => document.registrationReview && document.view) ?? [];
    if (documents.length) nodes.push(h('section', { class: 'policy', 'aria-labelledby': 'reference-documents' },
      h('h3', { id: 'reference-documents' }, library().ui.review), documents.map(document => documentReference(document, true)), h('p', {}, portalLink())));
  }
  if (step.id === 'media') nodes.push(mediaAuthorization());
  if (step.id === 'contract') nodes.push(contractBlock());
  if (S.summary) nodes.push(summaryNode(S.summary));
  if (step.id === 'comms') { nodes.splice(0, nodes.length, ...commsStep(step)); return nodes; }
  nodes.push(...fieldsFor(step));
  nodes.push(...reviewControls(step.id));
  nodes.push(navRow(step, () => {
    if (step.id === 'financial') { financialNext(step); return; }
    if (uploadsBusy()) { S.summary = [{ id: 'step-h', text: t('upWait') }]; render({ focusSummary: true }); return; }
    const errs = errorsForStep(step);
    const issues = [...summaryOf(errs, step), ...reviewIssues(step.id)];
    if (issues.length) { S.errors = errs; S.summary = issues; render({ focusSummary: true }); return; }
    const target = S.returnToReview ? 'review' : nextStepId(step.id); S.returnToReview = false; goto(target);
  }));
  return nodes;
}
function summaryNode(items) {
  return h('div', { class: 'errsum', role: 'alert', tabindex: '-1', id: 'errsum' }, h('strong', {}, t('errorSummary', { n: items.length })), h('ul', {}, items.map(i => h('li', {}, h('a', { href: '#' + i.id, onclick: e => { e.preventDefault(); const el = document.getElementById(i.id) || document.querySelector('[aria-invalid=true]'); el?.focus(); el?.scrollIntoView({ block: 'center' }); } }, i.text)))));
}
function navRow(step, onNext, nextLabel = t('next')) {
  return h('div', { class: 'nav' },
    step.id !== 'child' ? h('button', { type: 'button', class: 'button secondary', onclick: () => { S.returnToReview = false; goto(prevStepId(step.id)); } }, t('back')) : h('button', { type: 'button', class: 'button secondary', onclick: () => goto('intro') }, t('back')),
    h('span', { class: 'spacer' }),
    h('button', { type: 'button', class: 'button', onclick: onNext }, nextLabel));
}

function renderReview(step) {
  const out = [h('h2', { tabindex: '-1', id: 'step-h' }, tr.steps.review), h('p', { class: 'help' }, t('reviewLead')), S.summary ? summaryNode(S.summary) : null];
  const sec = h('div', { class: 'review' });
  for (const st of visibleSteps()) {
    if (!st.fields.length) continue;
    const dl = h('dl');
    for (const f of st.fields) {
      if (!fieldShown(f, S.data, schema)) continue;
      if (f.t === 'rep') {
        (S.data[f.id] || []).forEach((row, i) => {
          dl.append(h('dt', {}, t(f.id === 'ec' ? 'contact' : 'person', { n: i + 1 })));
          const parts = f.f.map(g => { const v = showValue(g, row[g.id], f.id + '.' + g.id); return v === null ? null : labelOf(f.id, g.id) + ': ' + v; }).filter(Boolean);
          dl.append(h('dd', {}, parts.join('\n') || t('notAnswered')));
        });
        continue;
      }
      const v = showValue(f, S.data[f.id]);
      if (v === null && f.r === undefined) continue;
      const cm = /^(p[12])\.(authTel|authEmail|emergencyOptOut)$/.exec(f.id), dtl = cm ? ((S.data[cm[1] + '.name'] || '').trim() || t('cmAdult', { n: cm[1] === 'p1' ? 1 : 2 })) + ' — ' + (cm[2] === 'emergencyOptOut' ? labelOf(f.id) : t(cm[2] === 'authTel' ? 'cmShortTel' : 'cmShortMail')) : labelOf(f.id);
      dl.append(h('dt', {}, dtl), h('dd', { class: v === null ? 'muted' : '' }, v ?? t('notAnswered')));
    }
    sec.append(h('div', { class: 'head' }, h('h3', {}, stepTitle(st.id)), h('button', { type: 'button', class: 'linkish', onclick: () => { S.returnToReview = true; goto(st.id); } }, t('edit'))), dl);
  }
  out.push(sec, navRow(step, () => { if (!showFirstInvalidStep()) goto('sign'); }));
  return out;
}
function showFirstInvalidStep() {
  const all = allErrors();
  for (const step of visibleSteps()) {
    const errs = errorsForStep(step, all);
    const issues = [...summaryOf(errs, step), ...reviewIssues(step.id)];
    if (!issues.length) continue;
    S.errors = errs; S.summary = issues; S.returnToReview = true;
    render({ focusSummary: true, stepId: step.id });
    return true;
  }
  return false;
}

// ---------- signatures ----------
function sigPad(sig, role) {
  const canvas = h('canvas', { class: 'pad', width: SIG_W, height: SIG_H, role: 'img', 'aria-label': t('drawHere') });
  const ctx = canvas.getContext('2d');
  const hint = h('div', { class: 'padhint' }, t('drawHere'));
  const stroke = pts => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (pts.length === 1) ctx.lineTo(pts[0][0] + .1, pts[0][1] + .1); ctx.stroke(); };
  const prep = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, SIG_W, SIG_H); ctx.strokeStyle = '#12204f'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; };
  prep(); sig.strokes.forEach(stroke); hint.hidden = sig.ink > 0;
  let cur = null;
  const pos = e => { const r = canvas.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * SIG_W / r.width), Math.round((e.clientY - r.top) * SIG_H / r.height)]; };
  canvas.addEventListener('pointerdown', e => { e.preventDefault(); canvas.setPointerCapture(e.pointerId); cur = [pos(e)]; sig.strokes.push(cur); hint.hidden = true; });
  canvas.addEventListener('pointermove', e => { if (!cur) return; const p = pos(e), last = cur[cur.length - 1]; if (p[0] === last[0] && p[1] === last[1]) return; sig.ink += Math.hypot(p[0] - last[0], p[1] - last[1]); cur.push(p); ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); });
  const end = () => { if (!cur) return; cur = null; sig.png = sig.ink >= MIN_INK ? canvas.toDataURL('image/png') : ''; delete S.errors['sig.' + role]; document.getElementById('err-sig-' + role)?.remove(); };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  const clear = h('button', { type: 'button', class: 'button secondary', onclick: () => { sig.strokes = []; sig.ink = 0; sig.png = ''; prep(); hint.hidden = false; } }, t('clearSig'));
  return h('div', {}, h('div', { class: 'padwrap' }, canvas, h('div', { class: 'padline' }), hint), h('p', {}, clear));
}
function signerBlock(role, heading) {
  const sig = S.sig[role];
  const p = role === 'parent1' ? 'p1' : 'p2';
  if (!isSibling() && !sig.name) sig.name = S.data[p + '.name'] || '';
  if (!isSibling() && !sig.relation) sig.relation = S.data[p + '.rel'] || '';
  const modeName = 'mode-' + role;
  const err = S.errors['sig.' + role] ? h('p', { class: 'err', id: 'err-sig-' + role, role: 'alert' }, S.errors['sig.' + role]) : null;
  const typed = sig.mode === 'type';
  return h('section', { class: 'card' },
    h('h3', {}, heading),
    h('div', { class: 'field' }, h('label', { for: 'sn-' + role }, typed ? t('typedName') : t('signerName'), reqMark(true)), h('input', { id: 'sn-' + role, type: 'text', maxlength: 100, dir: 'auto', autocomplete: 'name', value: sig.name, oninput: e => { sig.name = e.target.value; } })),
    h('div', { class: 'field' }, h('label', { for: 'sr-' + role }, t('signerRole'), reqMark(true)), h('input', { id: 'sr-' + role, type: 'text', maxlength: 60, dir: 'auto', value: sig.relation, oninput: e => { sig.relation = e.target.value; } })),
    h('div', { class: 'modes', role: 'radiogroup' },
      ['draw', 'type'].map(m => h('label', { class: 'opt' }, h('input', { type: 'radio', name: modeName, value: m, checked: sig.mode === m, onchange: () => { sig.mode = m; refresh(); } }), h('span', {}, t(m === 'draw' ? 'signModeDraw' : 'signModeType'))))),
    typed
      ? h('div', {}, h('p', { class: 'typedsig', dir: 'auto', 'aria-live': 'polite' }, sig.name || ' '), h('label', { class: 'opt' }, h('input', { type: 'checkbox', id: 'ta-' + role, checked: sig.typedAck, onchange: e => { sig.typedAck = e.target.checked; delete S.errors['sig.' + role]; refresh('ta-' + role); } }), h('span', {}, t('typedAck'), reqMark(true))))
      : sigPad(sig, role),
    h('p', { class: 'muted' }, t('signDate') + ': ' + fmtDate(easternToday())),
    err);
}
function signatureProblem(role) {
  const s = S.sig[role];
  if (!s.name.trim() || s.name.trim().length < 2) return t('sigRequired');
  if (s.mode === 'type') return s.typedAck ? '' : t('sigRequired');
  if (!s.strokes.length) return t('sigRequired');
  return s.png ? '' : t('sigTooSmall');
}

// Optional monthly newsletter (NL-1.0): two mutually exclusive choices, neither preselected; no selection means no newsletter consent.
function newsletterBlock() {
  const n = tr.nl, cur = S.data['nl.choice'];
  const err = S.errors['nl.choice'];
  return h('fieldset', { class: 'field card', id: 'f-nl-choice', tabindex: '-1', 'aria-describedby': 'nl-lead nl-note', 'aria-invalid': err ? 'true' : undefined },
    h('legend', {}, n.heading),
    h('p', { class: 'help', id: 'nl-lead' }, n.lead),
    ['yes', 'no'].map(v => h('label', { class: 'opt' }, h('input', { type: 'radio', name: 'nl-choice', id: 'nl-' + v, value: v, checked: cur === v, onchange: () => { S.data['nl.choice'] = v; refresh('nl-' + v); } }), h('span', {}, tr.o['nl.choice'][v]))),
    h('p', { class: 'help', id: 'nl-note' }, t('cmNlUnsub')),
    err ? h('p', { class: 'err', role: 'alert' }, msg(err)) : null);
}
function renderSign(step) {
  const hasP2 = S.data['p2.has'] === 'yes';
  const nodes = [h('h2', { tabindex: '-1', id: 'step-h' }, t('signHeading')), h('p', { class: 'help' }, t('signLead')), S.summary ? summaryNode(S.summary) : null];
  if (S.retry) return [
    nodes[0],
    h('p', { id: 'errsum', tabindex: '-1', role: S.submitting ? 'status' : 'alert' }, t(S.submitting ? 'submitting' : S.submitMessage || 'siblingRetry')),
    h('div', { class: 'nav' }, h('button', { type: 'button', class: 'button', id: 'submit-btn', disabled: S.submitting, onclick: submit }, t(S.submitting ? 'submitting' : 'upRetry'))),
  ];
  const acks = visibleAcks(S.data, schema);
  for (const a of acks) {
    const id = 'ack-' + a.id;
    nodes.push(h('div', { class: 'field' }, h('label', { class: 'opt' }, h('input', { type: 'checkbox', id, checked: !!S.acks[a.id], 'aria-invalid': S.errors['ack.' + a.id] ? 'true' : undefined, onchange: e => { S.acks[a.id] = e.target.checked; delete S.errors['ack.' + a.id]; refresh(id); } }), h('span', {}, tr.acks[a.id], reqMark(true))), S.errors['ack.' + a.id] ? h('p', { class: 'err' }, msg('required')) : null));
  }
  nodes.push(signerBlock('parent1', hasP2 ? tr.f['p1.name'] ?? 'Parent 1' : t('signHeading')));
  if (hasP2) {
    nodes.push(h('h3', {}, t('parent2Heading')), h('p', { class: 'help' }, t('parent2Lead')));
    nodes.push(h('fieldset', { class: 'field' }, h('legend', {}, t('parent2Heading'), reqMark(true)),
      [['now', 'parent2Now'], ['later', 'parent2Later']].map(([v, k]) => h('label', { class: 'opt' }, h('input', { type: 'radio', name: 'p2mode', id: 'p2m-' + v, value: v, checked: S.parent2Mode === v, onchange: () => { S.parent2Mode = v; delete S.errors.parent2Mode; refresh('p2m-' + v); } }), h('span', {}, t(k)))),
      S.errors.parent2Mode ? h('p', { class: 'err' }, msg('required')) : null));
    if (S.parent2Mode === 'now') nodes.push(signerBlock('parent2', t('parent2Heading')));
  }
  if (S.submitMessage) nodes.push(h('p', { class: 'errsum', id: 'errsum', tabindex: '-1', role: 'alert' }, t(S.submitMessage)));
  nodes.push(h('div', { class: 'hp', 'aria-hidden': 'true' }, h('label', {}, 'Website', h('input', { type: 'text', name: 'hp', id: 'hp', tabindex: '-1', autocomplete: 'off' }))));
  nodes.push(h('div', { class: 'nav' }, h('button', { type: 'button', class: 'button secondary', onclick: () => goto('review') }, t('back')), h('span', { class: 'spacer' }),
    h('button', { type: 'button', class: 'button', id: 'submit-btn', disabled: S.submitting, onclick: submit }, S.submitting ? t('submitting') : t('submit'))));
  return nodes;
}

// ---------- submit ----------
async function submit() {
  if (S.submitting || screen !== 'form' || S.stepId !== 'sign') return;
  if (S.retry) return sendSubmission();
  S.submitMessage = '';
  if (uploadsBusy()) { S.submitMessage = 'upWait'; render({ focusSummary: true }); return; }
  if (showFirstInvalidStep()) return;
  const errors = {}, items = [];
  const acks = visibleAcks(S.data, schema);
  for (const a of acks) if (!S.acks[a.id]) { errors['ack.' + a.id] = 'required'; items.push({ id: 'ack-' + a.id, text: tr.acks[a.id].slice(0, 60) + '…' }); }
  const hasP2 = S.data['p2.has'] === 'yes';
  const p1 = signatureProblem('parent1'); if (p1) { errors['sig.parent1'] = p1; items.push({ id: 'sn-parent1', text: t('signHeading') + ': ' + p1 }); }
  if (hasP2 && !S.parent2Mode) { errors.parent2Mode = 'required'; items.push({ id: 'p2m-now', text: t('parent2Heading') }); }
  if (hasP2 && S.parent2Mode === 'now') { const p2 = signatureProblem('parent2'); if (p2) { errors['sig.parent2'] = p2; items.push({ id: 'sn-parent2', text: t('parent2Heading') + ': ' + p2 }); } }
  if (Object.keys(errors).length) { S.errors = errors; S.summary = items; render({ focusSummary: true }); return; }

  const body = {
    v: FORM_VERSION, key: S.key, lang, data: settle(S.data, schema), acks: acks.map(a => a.id).filter(id => S.acks[id]), parent2Mode: hasP2 ? S.parent2Mode : 'na',
    signatures: ['parent1', ...(hasP2 && S.parent2Mode === 'now' ? ['parent2'] : [])].map(role => { const s = S.sig[role]; return s.mode === 'draw' ? { role, name: s.name.trim(), relation: s.relation.trim(), method: 'drawn', png: s.png } : { role, name: s.name.trim(), relation: s.relation.trim(), method: 'typed', typedAck: true }; }),
    hp: document.getElementById('hp')?.value || '',
    contractVersion: CONTRACT.version, ackWording: ACK_WORDING_R4, documentReceiptVersion: receiptVersion(), mediaVersion: MEDIA_CONSENT_VERSION, uploadToken: S.uploadToken || undefined,
    ...(S.data['fin.choice'] === 'provide' && S.cardEnabled === true ? { card: { name: S.card.name.trim(), number: normalizePan(S.card.number), expM: S.card.expM, expY: S.card.expY, addr: S.card.addr.trim(), city: S.card.city.trim(), state: S.card.state, zip: S.card.zip.trim() } } : {}),
  };
  S.retry = {
    payload: JSON.stringify(body),
    family: reusableFamily(body.data),
    child: [body.data['c.first'], body.data['c.last']].join(' '),
    attempted: false,
  };
  return sendSubmission();
}

async function sendSubmission() {
  const owner = S;
  const retry = owner.retry.attempted;
  owner.retry.attempted = true;
  owner.submitting = true;
  owner.submitMessage = '';
  render({ focusHeading: true });
  try {
    const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: owner.retry.payload, signal: AbortSignal.timeout(30000) });
    const j = await r.json().catch(() => null);
    if (S !== owner || expireIfDue()) return;
    owner.submitting = false;
    const reference = acceptedReference(r.status, j);
    if (reference) {
      if (received.some(entry => entry.reference === reference) || (isSibling() && !retry && j.duplicate === true)) {
        owner.retry = null;
        owner.submitMessage = 'siblingRepeat';
        render({ focusSummary: true });
        return;
      }
      received.push({ reference, child: owner.retry.child });
      family = owner.retry.family;
      discardDraft();
      screen = 'received';
      if (warnEl) focusAfterWarning = null;
      render({ focusHeading: !warnEl });
      return;
    }
    // A confirmed rejection can return to editing. An ambiguous response keeps the exact submission for manual retry.
    if (j?.ok === false && (r.status === 422 || r.status === 409 || r.status === 429)) owner.retry = null;
    if (r.status === 422) {
      for (const step of visibleSteps()) {
        const errs = errorsForStep(step, j?.errors || {});
        if (owner.retry || !Object.keys(errs).length) continue;
        owner.errors = errs; owner.summary = summaryOf(errs, step); owner.returnToReview = true;
        render({ focusSummary: true, stepId: step.id }); return;
      }
    }
    owner.submitMessage = owner.retry ? 'siblingRetry'
      : r.status === 429 ? 'submitWait' : r.status === 409 ? 'siblingReload' : 'submitFail';
    render({ focusSummary: true });
  } catch {
    if (S !== owner || expireIfDue()) return;
    owner.submitting = false; owner.submitMessage = 'siblingRetry'; render({ focusSummary: true });
  }
}

// ---------- chrome: language bar, progress, reset, idle ----------
function chrome(step) {
  const steps = visibleSteps().filter(s => s.id !== 'intro');
  const idx = steps.findIndex(s => s.id === step?.id);
  const bar = h('div', { class: 'bar' },
    idx !== -1 ? h('div', {}, h('div', { class: 'meter-label', id: 'meter-l' }, t('progress', { n: idx + 1, m: steps.length })), h('progress', { class: 'meter', max: steps.length, value: idx + 1, 'aria-labelledby': 'meter-l' })) : null,
    step?.id !== 'intro' ? h('label', {}, t('language') + ' ', h('select', { id: 'lang-top', onchange: async e => { await loadLang(e.target.value); if (!expireIfDue()) refresh('lang-top'); } }, LANGS.map(c => h('option', { value: c, selected: c === lang, lang: c }, NATIVE[c])))) : null);
  return bar;
}

function actionDialog(title, message, keep, action, onAction) {
  const owner = S;
  const prev = document.activeElement;
  const dlg = h('dialog', { class: 'fin-dialog', lang, dir: tr.dir, 'aria-labelledby': 'action-h', 'aria-describedby': 'action-p' },
    h('h3', { id: 'action-h' }, t(title)), h('p', { id: 'action-p' }, t(message)),
    h('div', { class: 'nav' },
      h('button', { type: 'button', class: 'button secondary', autofocus: true, onclick: () => dlg.close() }, t(keep)),
      h('button', { type: 'button', class: 'button', onclick: () => { if (S === owner && !expireIfDue()) onAction(); } }, t(action))));
  dlg.addEventListener('close', () => {
    dlg.remove();
    if (flowDialog === dlg) flowDialog = null;
    if (S === owner && prev?.isConnected) prev.focus();
  });
  flowDialog = dlg;
  document.body.append(dlg);
  dlg.showModal();
}

function sessionActions() {
  if ((!activeSession() && lastActive === null) || screen !== 'form') return null;
  return h('div', { class: 'links' },
    isSibling() && !S.submitting ? h('button', { type: 'button', class: 'linkish', id: 'cancel-sibling',
      onclick: () => actionDialog('siblingCancel', 'siblingCancelBody', 'siblingKeep', 'siblingCancel', () => {
        discardDraft();
        screen = 'received';
        render({ focusHeading: true });
      }) }, t('siblingCancel')) : null,
    h('button', { type: 'button', class: 'linkish', id: 'end-session',
      onclick: () => actionDialog('siblingEnd', 'resetConfirm', 'siblingKeep', 'siblingEnd', () => clearAll()) }, t('siblingEnd')));
}

function startSibling() {
  if (screen !== 'received' || expireIfDue()) return;
  discardDraft();
  S.data = structuredClone(family);
  S.carried = new Set(Object.keys(S.data));
  screen = 'form';
  goto('child');
}

function renderReceived() {
  const rows = received.map(({ child, reference }) => h('li', {},
    h('strong', { dir: 'auto' }, child),
    h('p', {}, t('siblingReceived')),
    h('p', {}, t('doneRef'), ' ', h('bdi', { class: 'ref', dir: 'ltr', 'data-enroll-ref': true }, reference))));
  return [
    h('h2', { tabindex: '-1', id: 'step-h' }, t('doneTitle')),
    h('p', { role: 'status' }, t('doneBody')),
    h('section', { class: 'done', 'aria-labelledby': 'application-summary' },
      h('h3', { id: 'application-summary' }, t('siblingSummary')),
      h('ul', { class: 'received-list' }, rows)),
    h('p', {}, t('siblingRecord')),
    h('p', {}, t('siblingReuse')),
    h('p', {}, t('siblingCorrection')),
    h('div', { class: 'nav' },
      h('button', { type: 'button', class: 'button', id: 'enroll-another', onclick: startSibling }, t('siblingAnother')),
      h('button', { type: 'button', class: 'button secondary', id: 'finish-enrollment',
        onclick: () => { if (screen === 'received') clearAll(null, 'finished'); } }, t('siblingFinish'))),
  ];
}

function render(opts = {}) {
  if (!schema || !tr) return;
  if (opts.stepId) S.stepId = opts.stepId;
  const vis = visibleSteps().map(s => s.id);
  if (!vis.includes(S.stepId)) S.stepId = 'child';
  const step = screen === 'form' ? stepDef(S.stepId) : null;
  const body = screen === 'received' ? renderReceived() : screen === 'finished' ? [
    h('h2', { tabindex: '-1', id: 'step-h' }, t('siblingFinished')),
    h('div', { class: 'nav' },
      h('a', { class: 'button secondary', href: '/' + (lang === 'en' ? '' : lang + '/') }, t('home')),
      h('button', { type: 'button', class: 'button', onclick: () => clearAll() }, t('start'))),
  ] : step.id === 'intro' ? renderIntro() : step.id === 'review' ? renderReview(step) : step.id === 'sign' ? renderSign(step) : renderStep(step);
  const scrollY = window.scrollY;
  const form = h('form', { autocomplete: 'off', novalidate: true, onsubmit: e => e.preventDefault() },
    S.notice ? h('p', { class: 'notice', role: 'status' }, t(S.notice)) : null, chrome(step), ...body.flat(), sessionActions());
  for (const el of form.querySelectorAll('input,textarea,select')) el.setAttribute('autocomplete', 'off');
  root.replaceChildren(form);
  if (opts.focusHeading) { document.getElementById('step-h')?.focus(); window.scrollTo({ top: Math.max(0, root.getBoundingClientRect().top + window.scrollY - 16) }); }
  else if (opts.focusSummary) { document.getElementById('errsum')?.focus(); window.scrollTo({ top: Math.max(0, root.getBoundingClientRect().top + window.scrollY - 16) }); }
  else window.scrollTo({ top: scrollY });
  if (activeSession() && lastActive === null) recordActivity();
}

// Check a wall-clock deadline on waking and before accepting activity. Rendering and network callbacks never reset it.
let lastActive = null, idleTimer = null, warnEl = null, countdown = null, focusAfterWarning = null;
let pageHidden = false;
const activeSession = () => screen === 'received' || isSibling() || (screen === 'form' && S.stepId !== 'intro');
function stopIdle() {
  clearTimeout(idleTimer);
  warnEl?.remove();
  warnEl = countdown = focusAfterWarning = lastActive = null;
}
function expireIfDue() {
  if (lastActive === null || Date.now() - lastActive < IDLE_MS) return false;
  clearAll('siblingExpired');
  return true;
}
function recordActivity() {
  lastActive = Date.now();
  checkIdle();
}
function checkIdle() {
  clearTimeout(idleTimer);
  if (lastActive === null || expireIfDue()) return;
  const remaining = IDLE_MS - (Date.now() - lastActive);
  if (remaining > WARNING_MS) {
    idleTimer = setTimeout(checkIdle, remaining - WARNING_MS);
    return;
  }
  if (!warnEl) {
    focusAfterWarning = document.activeElement;
    countdown = h('p', { id: 'idle-countdown', role: 'timer' });
    warnEl = h('dialog', { class: 'fin-dialog', id: 'idle-dialog', lang, dir: tr.dir,
      'aria-labelledby': 'idle-h', 'aria-describedby': 'idle-p idle-countdown' },
      h('h3', { id: 'idle-h' }, t('siblingIdleTitle')), h('p', { id: 'idle-p' }, t('siblingIdleBody')), countdown,
      h('div', { class: 'nav' },
        h('button', { type: 'button', class: 'button', id: 'idle-continue', autofocus: true, onclick: () => {
          if (expireIfDue()) return;
          warnEl.remove();
          warnEl = countdown = null;
          const focus = focusAfterWarning?.isConnected ? focusAfterWarning : flowDialog?.querySelector('button') || document.getElementById('step-h');
          focusAfterWarning = null;
          recordActivity();
          focus?.focus();
        } }, t('siblingContinue')),
        h('button', { type: 'button', class: 'button secondary', id: 'idle-end', onclick: () => clearAll() }, t('siblingEnd'))));
    warnEl.addEventListener('cancel', e => e.preventDefault());
    document.body.append(warnEl);
  }
  countdown.textContent = t('siblingIdleCountdown', { s: new Intl.NumberFormat(lang).format(Math.ceil(remaining / 1000)) });
  if (!warnEl.open) warnEl.showModal();
  idleTimer = setTimeout(checkIdle, Math.min(remaining, 1000));
}

for (const type of ['pointerdown', 'keydown', 'input', 'change', 'click', 'wheel']) {
  document.addEventListener(type, event => {
    if (!event.isTrusted || lastActive === null) return;
    if (expireIfDue() || (warnEl && !warnEl.contains(event.target))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (warnEl) return;
    if (Date.now() - lastActive >= IDLE_MS - WARNING_MS) {
      checkIdle();
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    recordActivity();
  }, { capture: true });
}
document.addEventListener('visibilitychange', checkIdle);
document.addEventListener('resume', checkIdle);
window.addEventListener('focus', checkIdle);
window.addEventListener('pagehide', () => { pageHidden = true; clearAll(null, 'form', false); });
window.addEventListener('pageshow', event => {
  if (pageHidden || event.persisted) { pageHidden = false; clearAll(); }
  else checkIdle();
});

boot();
