// Parent Portal supplemental forms (release 2026-12-06): complete online or upload a completed form, sign, and submit.
// Shares the enrollment upload endpoints, file checks, signature rules and styles. Answers stay in memory only.
import { SUPPLEMENTAL_FORMS, SUPPLEMENTAL_VERSION, SUPP_UI, MEDICATION_CLARIFICATION, text, validateSupplemental } from './supplemental-forms.js';
import { sniff, extOf, TYPES, ACCEPT, MAX_FILE_BYTES } from './file-check.js';

const PUBLIC_KEY = '__H2H_PUBLIC_ANON_KEY__';
const root = document.getElementById('supp-app');
const ENDPOINT = root.dataset.endpoint.replace(/\/+$/, '');
const lang = root.dataset.lang || 'en';
const portal = root.dataset.portal || '/parent-portal/';
const params = new URLSearchParams(location.search);
const form = SUPPLEMENTAL_FORMS[params.get('form') || ''];
const SIG_W = 600, SIG_H = 200, MIN_INK = 160;
const u = k => text(SUPP_UI[k], lang);
const tx = v => text(v, lang);
const h = (tag, attrs = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'value') el.value = v; else if (k === 'checked') el.checked = Boolean(v); else el.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c))); return el; };
// Absent optional elements (null/undefined/false) must never reach the DOM as text; 0 and '' are kept.
const present = kids => kids.flat().filter(c => c != null && c !== false);
const auth = () => ({ apikey: PUBLIC_KEY, Authorization: 'Bearer ' + PUBLIC_KEY });
const ERR = { required: 'errRequired', date: 'errDate', email: 'errEmail', reference: 'errReference', long: 'errLong', choose: 'errChoose' };

const S = { mode: params.get('mode') === 'upload' ? 'upload' : 'online', identity: {}, answers: {}, errors: {}, summary: false, uploads: [], removals: new Set(),
  uploadToken: null, uploadSession: null, uploadsOff: false, sig: { method: 'typed', name: '', typedAck: false, png: '', strokes: [], ink: 0 },
  authority: false, accuracy: false, key: crypto.randomUUID(), busy: false, message: '', done: null };

function showErr(path) { const c = S.errors[path]; return c ? h('p', { class: 'err', id: 'err-' + path.replace(/\./g, '-'), role: 'alert' }, u(ERR[c] || 'errRequired')) : null; }
const req = need => need ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : h('span', { class: 'muted' }, ' — ' + u('optional'));
const idOf = path => 'f-' + path.replace(/\./g, '-');
function input(path, type, value, onInput, { area = false, max = 200, dir = 'auto', autocomplete } = {}) {
  const attrs = { id: idOf(path), name: path, dir, autocomplete: autocomplete || 'off', 'aria-invalid': S.errors[path] ? 'true' : null, 'aria-describedby': S.errors[path] ? 'err-' + path.replace(/\./g, '-') : null, maxlength: max };
  return area ? h('textarea', { ...attrs, oninput: e => onInput(e.target.value) }, value || '') : h('input', { ...attrs, type, value: value || '', oninput: e => onInput(e.target.value) });
}
function fieldView(f, src, path, need, onChange) {
  const value = src[f.id];
  const set = v => { onChange(f.id, v); delete S.errors[path]; };
  if (f.t === 'check') return h('div', { class: 'field' }, h('label', { class: 'opt' }, h('input', { type: 'checkbox', id: idOf(path), checked: value === true, onchange: e => { set(e.target.checked || undefined); render(); } }), h('span', {}, tx(f.label))), showErr(path));
  if (f.t === 'yesno') return h('fieldset', { class: 'field', id: idOf(path) }, h('legend', {}, tx(f.label), req(need)), h('div', { class: 'modes' },
    ...[['yes', 'yes'], ['no', 'no']].map(([v, k]) => h('label', { class: 'opt' }, h('input', { type: 'radio', name: path, value: v, checked: value === v, onchange: () => { set(v); render(); } }), h('span', {}, u(k))))), showErr(path));
  if (f.t === 'checks') return h('fieldset', { class: 'field', id: idOf(path) }, h('legend', {}, tx(f.label), req(need)), f.note ? h('p', { class: 'muted' }, tx(f.note)) : null,
    ...f.o.map(([v, l]) => h('label', { class: 'opt' }, h('input', { type: 'checkbox', value: v, checked: (value ?? []).includes(v), onchange: e => { const cur = new Set(value ?? []); e.target.checked ? cur.add(v) : cur.delete(v); set(cur.size ? [...cur] : undefined); render(); } }), h('span', {}, tx(l)))), showErr(path));
  return h('div', { class: 'field' }, h('label', { for: idOf(path) }, tx(f.label), req(need)),
    input(path, f.t === 'date' ? 'date' : 'text', value, v => set(v || undefined), { area: f.t === 'area', max: f.max, dir: f.t === 'date' ? 'ltr' : 'auto' }), showErr(path));
}
const shown = (f, a, r) => typeof f.s === 'function' ? f.s(a, r ?? a) : true;
const needed = (f, a, r) => typeof f.r === 'function' ? f.r(a, r ?? a) : Boolean(f.r);

function sectionView(section) {
  const a = S.answers;
  if (section.who !== 'parent') {
    return h('section', { class: 'card', 'aria-labelledby': 'h-' + section.id }, h('h3', { id: 'h-' + section.id }, tx(section.title)),
      h('p', { class: 'notice' }, u('outstanding') + ': ' + tx(section.title)), h('p', { class: 'muted' }, u('outstandingNote')), section.note ? h('p', { class: 'muted' }, tx(section.note)) : null);
  }
  const kids = [h('h3', { id: 'h-' + section.id }, tx(section.title)), section.note ? h('p', { class: 'muted' }, tx(section.note)) : null];
  for (const f of section.fields) {
    if (!shown(f, a)) continue;
    if (f.t !== 'rep') { kids.push(fieldView(f, a, f.id, needed(f, a), (k, v) => { if (v === undefined) delete a[k]; else a[k] = v; })); continue; }
    const rows = a[f.id] ??= [{}];
    kids.push(f.note ? h('p', { class: 'muted' }, tx(f.note)) : null);
    rows.forEach((row, i) => {
      const card = h('div', { class: 'card' }, h('h3', {}, `${tx(f.label)} ${i + 1}`, rows.length > 1 ? h('button', { type: 'button', class: 'linkish', onclick: () => { rows.splice(i, 1); render(); } }, u('remove')) : null));
      for (const g of f.f) if (shown(g, a, row)) card.append(...present([fieldView(g, row, `${f.id}.${i}.${g.id}`, needed(g, a, row), (k, v) => { if (v === undefined) delete row[k]; else row[k] = v; })]));
      kids.push(card);
    });
    if (rows.length < f.maxRows) kids.push(h('p', {}, h('button', { type: 'button', class: 'button secondary', onclick: () => { rows.push({}); render(); } }, u('add'))));
    kids.push(showErr(f.id));
  }
  return h('section', { 'aria-labelledby': 'h-' + section.id }, ...kids);
}

// ---------- uploads (existing upload sessions; identical files are listed once) ----------
const upEndpoint = p => ENDPOINT + '/upload/' + p;
function uploadToken() {
  if (S.uploadToken) return Promise.resolve(S.uploadToken);
  return (S.uploadSession ??= (async () => {
    const r = await fetch(upEndpoint('session'), { method: 'POST', headers: { ...auth(), 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(20000) });
    if (r.status === 503) { S.uploadsOff = true; throw new Error('off'); }
    const j = await r.json(); if (!r.ok || !j.token) throw new Error('session');
    return (S.uploadToken = j.token);
  })().finally(() => { S.uploadSession = null; }));
}
const category = () => S.mode === 'upload' ? form.category : form.attachments?.category;
function send(item, token) {
  return new Promise(resolve => {
    const x = new XMLHttpRequest(); x.open('POST', upEndpoint('file'));
    for (const [k, v] of Object.entries({ ...auth(), 'Content-Type': 'application/octet-stream', 'x-upload-token': token, 'x-upload-category': item.cat, 'x-upload-name': encodeURIComponent(item.name) })) x.setRequestHeader(k, v);
    x.upload.onprogress = e => { if (e.lengthComputable) { item.progress = Math.round(e.loaded / e.total * 100); const el = document.getElementById('upp-' + item.key); if (el) el.value = item.progress; } };
    x.onloadend = () => { let body = {}; try { body = JSON.parse(x.responseText); } catch { /* empty */ } resolve({ status: x.status, body }); };
    x.timeout = 120000; x.send(item.file);
  });
}
async function startUpload(item) {
  item.status = 'uploading'; item.error = ''; render();
  await Promise.all([...S.removals]);
  for (let tries = 0; tries < 2; tries++) {
    let token; try { token = await uploadToken(); } catch { item.status = 'failed'; item.error = 'upFailed'; render(); return; }
    const r = await send(item, token);
    if (r.status === 401 || r.status === 410) { S.uploadToken = null; continue; }
    if ((r.status === 200 || r.status === 201) && r.body.id) {
      const twin = S.uploads.find(x => x !== item && x.id === r.body.id);
      if (twin) { S.uploads = S.uploads.filter(x => x !== item); twin.notice = true; render(); return; }
      Object.assign(item, { status: 'done', id: r.body.id, file: null, notice: r.body.duplicate === true }); delete S.errors.documents; render(); return;
    }
    item.status = 'failed'; item.error = r.status === 413 ? 'upTooBig' : r.status === 422 ? 'upRejected' : r.status === 409 ? 'upTooMany' : 'upFailed'; render(); return;
  }
  item.status = 'failed'; item.error = 'upFailed'; render();
}
async function addFiles(files) {
  for (const file of files) {
    const item = { key: crypto.randomUUID(), cat: category(), name: file.name || 'photo.jpg', size: file.size, file, status: 'checking', progress: 0 };
    S.uploads.push(item);
    if (file.size > MAX_FILE_BYTES) { item.status = 'failed'; item.error = 'upTooBig'; item.file = null; continue; }
    const mime = sniff(new Uint8Array(await file.slice(0, 16).arrayBuffer())), ext = extOf(item.name);
    if (!mime || (ext && !TYPES[mime].includes(ext))) { item.status = 'failed'; item.error = 'upBadType'; item.file = null; continue; }
    startUpload(item);
  }
  render();
}
function removeUpload(item) {
  S.uploads = S.uploads.filter(x => x !== item); for (const x of S.uploads) x.notice = false;
  if (item.id && !S.uploads.some(x => x.id === item.id)) {
    const p = fetch(upEndpoint('remove'), { method: 'POST', headers: { ...auth(), 'Content-Type': 'application/json' }, body: JSON.stringify({ token: S.uploadToken, id: item.id }) }).catch(() => {}).finally(() => S.removals.delete(p));
    S.removals.add(p);
  }
  render();
}
const UPT = { upTooBig: 'The file is larger than 10 MB.', upBadType: 'Only PDF, JPG and PNG files can be uploaded.', upRejected: 'This file could not be accepted.', upTooMany: 'You have reached the limit for this document type.', upFailed: 'Upload failed. Check your connection and try again.', upDuplicate: 'This document has already been uploaded. It is listed only once.', upUnavailable: 'File upload is not available right now.' };
let I18N = null; const ut = k => I18N?.ui?.[k] ?? UPT[k];
function uploadsView(label, lead, need) {
  const live = S.uploads.filter(x => x.status !== 'failed').length;
  const pick = h('input', { type: 'file', accept: ACCEPT, multiple: true, hidden: true, onchange: e => { const fs = [...e.target.files].slice(0, 5 - live); e.target.value = ''; if (fs.length) addFiles(fs); } });
  const cam = h('input', { type: 'file', accept: 'image/jpeg,image/png', capture: 'environment', hidden: true, onchange: e => { const fs = [...e.target.files].slice(0, 1); e.target.value = ''; if (fs.length) addFiles(fs); } });
  return h('div', { class: 'field upload-field', id: 'f-documents' }, h('p', { class: 'uplabel' }, label, req(need)), h('p', { class: 'muted' }, lead),
    h('ul', { class: 'uploads', 'aria-live': 'polite' }, S.uploads.map(x => h('li', { class: 'upload ' + x.status }, h('span', { class: 'upname', dir: 'auto' }, x.name),
      x.status === 'uploading' ? h('progress', { id: 'upp-' + x.key, max: 100, value: x.progress }) : null,
      x.status === 'done' ? h('span', { class: 'upok' }, ' ✓') : null,
      x.status === 'failed' ? h('p', { class: 'err', role: 'alert' }, ut(x.error)) : null,
      x.status === 'done' && x.notice ? h('p', { class: 'notice', role: 'status' }, ut('upDuplicate')) : null,
      x.status === 'failed' && x.file ? h('button', { type: 'button', class: 'linkish', onclick: () => startUpload(x) }, ut('upRetry') ?? 'Try again') : null,
      x.status !== 'uploading' ? h('button', { type: 'button', class: 'linkish', onclick: () => removeUpload(x) }, u('remove')) : null))),
    S.uploadsOff ? h('p', { class: 'notice' }, ut('upUnavailable')) : live < 5 ? h('div', { class: 'upbuttons' },
      h('button', { type: 'button', class: 'button secondary', onclick: () => cam.click() }, '📷 ' + (I18N?.ui?.upTake ?? 'Take a photo')),
      h('button', { type: 'button', class: 'button secondary', onclick: () => pick.click() }, I18N?.ui?.upChoose ?? 'Choose a file')) : null,
    pick, cam, showErr('documents'));
}

// ---------- signature (same rules as the enrollment application: drawn PNG or typed name with consent) ----------
function sigView() {
  const sig = S.sig;
  const modes = h('div', { class: 'modes', role: 'radiogroup' }, ...[['typed', 'typeMode'], ['drawn', 'drawMode']].map(([m, k]) =>
    h('label', { class: 'opt' }, h('input', { type: 'radio', name: 'sigmode', checked: sig.method === m, onchange: () => { sig.method = m; render(); } }), h('span', {}, u(k)))));
  let body;
  if (sig.method === 'typed') {
    body = h('div', {}, h('label', { class: 'opt' }, h('input', { type: 'checkbox', checked: sig.typedAck, onchange: e => { sig.typedAck = e.target.checked; delete S.errors.signature; } }), h('span', {}, u('typedAck'))),
      h('div', { class: 'field' }, h('label', { for: 'f-signame' }, u('signerName'), req(true)), h('input', { id: 'f-signame', class: 'typedsig', dir: 'auto', autocomplete: 'off', value: sig.name, oninput: e => { sig.name = e.target.value; delete S.errors.signature; } })));
  } else {
    const canvas = h('canvas', { class: 'pad', width: SIG_W, height: SIG_H, role: 'img', 'aria-label': u('drawHere') });
    const ctx = canvas.getContext('2d'); const hint = h('div', { class: 'padhint' }, u('drawHere'));
    const prep = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, SIG_W, SIG_H); ctx.strokeStyle = '#12204f'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; };
    prep(); for (const pts of sig.strokes) { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); } hint.hidden = sig.ink > 0;
    let cur = null;
    const pos = e => { const r = canvas.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * SIG_W / r.width), Math.round((e.clientY - r.top) * SIG_H / r.height)]; };
    canvas.addEventListener('pointerdown', e => { e.preventDefault(); canvas.setPointerCapture(e.pointerId); cur = [pos(e)]; sig.strokes.push(cur); hint.hidden = true; });
    canvas.addEventListener('pointermove', e => { if (!cur) return; const p = pos(e), last = cur.at(-1); sig.ink += Math.hypot(p[0] - last[0], p[1] - last[1]); cur.push(p); ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke(); });
    const end = () => { if (!cur) return; cur = null; sig.png = sig.ink >= MIN_INK ? canvas.toDataURL('image/png') : ''; delete S.errors.signature; };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    body = h('div', {}, h('div', { class: 'padwrap' }, canvas, h('div', { class: 'padline' }), hint),
      h('p', {}, h('button', { type: 'button', class: 'linkish', onclick: () => { Object.assign(sig, { strokes: [], ink: 0, png: '' }); render(); } }, u('clearSig'))));
  }
  return h('section', { class: 'card', 'aria-labelledby': 'h-sign' }, h('h3', { id: 'h-sign' }, u('signHeading')), h('p', { class: 'muted' }, u('pendingNotice')),
    h('label', { class: 'opt' }, h('input', { type: 'checkbox', id: 'f-authority', checked: S.authority, onchange: e => { S.authority = e.target.checked; delete S.errors.authority; } }), h('span', {}, u('authority'))), showErr('authority'),
    h('label', { class: 'opt' }, h('input', { type: 'checkbox', id: 'f-accuracy', checked: S.accuracy, onchange: e => { S.accuracy = e.target.checked; delete S.errors.accuracy; } }), h('span', {}, u('accuracy'))), showErr('accuracy'),
    modes, body, S.errors.signature ? h('p', { class: 'err', id: 'err-signature', role: 'alert' }, u('sigRequired')) : null);
}

function identityView() {
  const id = S.identity;
  const one = (k, type = 'text', need = true, autocomplete) => h('div', { class: 'field' }, h('label', { for: idOf(k) }, u(k), req(need)),
    k === 'reference' ? h('p', { class: 'muted' }, u('referenceHelp')) : null,
    input(k, type, id[k], v => { id[k] = v; delete S.errors[k]; }, { dir: ['childDob', 'parentEmail', 'parentPhone', 'reference'].includes(k) ? 'ltr' : 'auto', autocomplete }), showErr(k));
  return [h('section', { 'aria-labelledby': 'h-child' }, h('h3', { id: 'h-child' }, u('childHeading')), one('childFirst'), one('childLast'), one('childDob', 'date'), one('reference', 'text', false)),
    h('section', { 'aria-labelledby': 'h-parent' }, h('h3', { id: 'h-parent' }, u('parentHeading')), one('parentName', 'text', true, 'name'), one('parentRel'), one('parentEmail', 'email', true, 'email'), one('parentPhone', 'tel', false, 'tel'))];
}

function render() {
  if (!form) { root.replaceChildren(h('p', { class: 'errsum', role: 'alert' }, u('notFound')), h('p', {}, h('a', { href: portal }, u('back')))); return; }
  if (S.done) return renderDone();
  const kids = [h('h1', { tabindex: '-1', id: 'supp-h' }, tx(form.title)),
    h('p', { class: 'muted' }, `${u('formReference')}: ${form.code}${form.revision ? ' · ' + form.revision : ''}`),
    form.description ? h('p', { class: 'intro' }, tx(form.description)) : null,
    form.official && lang !== 'en' ? h('p', { class: 'notice' }, u('unofficial')) : null,
    form.clarification ? h('div', { class: 'policy' }, ...MEDICATION_CLARIFICATION[lang].map(p => h('p', {}, p))) : null,
    h('p', { class: 'muted' }, u('privacy')),
    S.message ? h('p', { class: 'errsum', role: 'alert', id: 'supp-msg', tabindex: '-1' }, S.message) : null,
    h('fieldset', { class: 'field' }, h('legend', {}, u('completeOnline') + ' / ' + u('uploadCompleted')), h('div', { class: 'modes' },
      ...[['online', 'modeOnline'], ['upload', 'modeUpload']].map(([m, k]) => h('label', { class: 'opt' }, h('input', { type: 'radio', name: 'mode', checked: S.mode === m,
        onchange: () => { if (S.mode !== m) { for (const x of [...S.uploads]) removeUpload(x); } S.mode = m; S.errors = {}; render(); } }), h('span', {}, u(k)))))),
    ...identityView()];
  if (S.mode === 'online') {
    for (const section of form.sections) kids.push(sectionView(section));
    if (form.attachments) kids.push(uploadsView(tx(form.attachments.label), u('attachmentsLead'), typeof form.attachments.r === 'function' && form.attachments.r(S.answers, S.answers)));
  } else kids.push(uploadsView(u('uploadCompleted'), u('uploadLead'), true));
  kids.push(sigView(), h('div', { class: 'nav' }, h('a', { class: 'button secondary', href: portal }, u('back')),
    h('button', { type: 'button', class: 'button', disabled: S.busy, onclick: submit }, S.busy ? u('submitting') : u('submit'))));
  const focus = document.activeElement?.id;
  root.replaceChildren(...present(kids));
  if (focus) document.getElementById(focus)?.focus();
}

function renderDone() {
  const { reference, duplicate } = S.done;
  const answers = h('div', { class: 'review print-only' });
  answers.append(h('h3', {}, tx(form.title)), h('dl', {}, ...['childFirst', 'childLast', 'childDob', 'parentName', 'parentRel'].flatMap(k => [h('dt', {}, u(k)), h('dd', { dir: 'auto' }, S.identity[k] || '—')])));
  root.replaceChildren(h('div', { class: 'done' }, h('h1', { tabindex: '-1', id: 'supp-h' }, u('doneTitle')), duplicate ? h('p', { class: 'notice' }, u('doneDupe')) : null,
    h('p', {}, u('doneRef')), h('p', { class: 'ref', dir: 'ltr' }, reference), h('p', {}, u('doneBody')),
    form.clarification ? h('p', { class: 'notice' }, MEDICATION_CLARIFICATION[lang][2]) : null, answers,
    h('div', { class: 'links' }, h('button', { type: 'button', class: 'button secondary', onclick: () => window.print() }, u('print')), h('a', { class: 'button', href: portal }, u('back')))));
  document.getElementById('supp-h')?.focus();
}

async function submit() {
  if (S.busy) return;
  S.message = '';
  const docs = S.uploads.filter(x => x.status === 'done').map(x => ({ id: x.id }));
  if (S.uploads.some(x => x.status === 'uploading' || x.status === 'checking')) { S.message = I18N?.ui?.upWait ?? 'Please wait for your uploads to finish.'; render(); return; }
  const v = validateSupplemental(form, S.mode, S.identity, S.answers);
  const errors = { ...v.errors };
  if (!S.authority) errors.authority = 'required';
  if (!S.accuracy) errors.accuracy = 'required';
  const sig = S.sig;
  const norm = s => String(s ?? '').normalize('NFKC').toLocaleLowerCase('en-US').replace(/[\s\-'’.,]+/g, '');
  if (sig.method === 'typed' ? !(sig.typedAck && norm(sig.name) && norm(sig.name) === norm(S.identity.parentName)) : !sig.png) errors.signature = 'required';
  if (S.mode === 'upload' && !docs.length) errors.documents = 'required';
  if (S.mode === 'online' && typeof form.attachments?.r === 'function' && form.attachments.r(v.clean, v.clean) && !docs.length) errors.documents = 'required';
  S.errors = errors;
  if (Object.keys(errors).length) { S.message = u('fix'); render(); const first = Object.keys(errors)[0]; (document.getElementById(idOf(first)) ?? document.getElementById('err-' + first.replace(/\./g, '-')) ?? document.getElementById('supp-msg'))?.focus(); return; }
  S.busy = true; render();
  const body = { v: SUPPLEMENTAL_VERSION, key: S.key, form: form.id, mode: S.mode, lang, identity: S.identity, answers: S.mode === 'online' ? v.clean : {},
    signature: { name: sig.method === 'typed' ? sig.name : S.identity.parentName, method: sig.method, typedAck: sig.method === 'typed' ? true : undefined, png: sig.method === 'drawn' ? sig.png : undefined },
    authority: true, accuracy: true, uploadToken: docs.length ? S.uploadToken : undefined, documents: docs };
  try {
    const r = await fetch(ENDPOINT + '/supplemental/submit', { method: 'POST', headers: { ...auth(), 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok && j.reference) { S.done = { reference: j.reference, duplicate: j.duplicate === true }; S.busy = false; render(); return; }
    if (r.status === 422 && j.fields) { S.errors = j.fields; S.message = u('fix'); }
    else S.message = r.status === 429 ? u('wait') : u('fail');
  } catch { S.message = u('fail'); }
  S.busy = false; render(); document.getElementById('supp-msg')?.focus();
}

(async () => {
  try { I18N = await (await fetch(`/assets/enrollment/i18n/${lang}.json`)).json(); } catch { I18N = null; }
  render(); document.getElementById('supp-h')?.focus();
})();
