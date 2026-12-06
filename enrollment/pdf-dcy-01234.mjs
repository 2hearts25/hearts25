import { createKit, fmtDate } from './pdf-kit.mjs';
import { DCY_01234 } from './dcy-01234-template.mjs';
import { ohioFilename } from './pdf-ohio.mjs';

const companion = 'See Heart to Heart supplemental record';

// ---- Parent Signature and Date --------------------------------------------------------------------------------------
// The State attestation reads: "I attest that the information is accurate AND that I have reviewed and received a copy
// of the program's policies and procedures (parent handbook)." The parent's captured electronic signature may be placed
// there only when the signed evidence stored with THAT application covers all of it:
//   1. accuracy          - signed acknowledgment `accuracy`
//   2. handbook received - the Parent Handbook answer `ag.handbook` = received, with signed acknowledgment `receipts`
//   3. handbook reviewed - ack wording R4 (management decision 2026-12-06): the Parent Handbook answer the parent selected states
//                          "received and reviewed", and the electronic-signature acknowledgment authorizes use of the signature on
//                          the application and the Ohio DCY 01234 form. Stored as `ackWording: 'R4'` on the application and on its
//                          `acknowledgments` and `document-receipts` evidence, and only when the submitting site declared R4.
// Applications recorded under the earlier wording (R3) said "I received it" only. They are never treated as review evidence,
// however they are re-rendered. Fail closed: any missing piece withholds the signature and says why.
// HANDBOOK_REVIEW_ACK is an acknowledgment-id override that exists only for tests; the server never passes signatureOptions.
export const HANDBOOK_REVIEW_ACK = null;
export const SIGNATURE_STATEMENT = 'Electronically signed via Heart to Heart';
const R4 = 'R4';

function r4Evidence(meta, acks) {
  const rows = meta.v130?.agreements ?? [];
  const row = kind => rows.find(item => item.kind === kind);
  return meta.ackWording === R4 && acks.includes('esign')
    && row('acknowledgments')?.ackWording === R4 && /\(wording R4\)$/u.test(row('acknowledgments')?.version ?? '')
    && row('document-receipts')?.ackWording === R4;
}

export function dcySignatureCoverage(meta, data, { reviewAck = HANDBOOK_REVIEW_ACK } = {}) {
  const acks = meta.acks ?? [];
  const missing = [];
  if (!acks.includes('accuracy')) missing.push('accuracy');
  if (!(data['ag.handbook'] === 'received' && acks.includes('receipts'))) missing.push('handbook-received');
  if (!(reviewAck ? acks.includes(reviewAck) : r4Evidence(meta, acks))) missing.push('handbook-reviewed');
  return { covered: missing.length === 0, missing };
}

// Original execution date in Eastern time, MM/DD/YYYY. Never the PDF generation date.
export function signatureDate(iso) {
  const time = typeof iso === 'string' ? Date.parse(iso) : NaN;
  if (!Number.isFinite(time)) return null;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York',
    year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(time)).map(part => [part.type, part.value]));
  return `${parts.month}/${parts.day}/${parts.year}`;
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
function pngBytes(value) {
  let bytes = null;
  if (typeof value === 'string') {
    try { bytes = Uint8Array.from(atob(value.replace(/^data:image\/png;base64,/u, '')), ch => ch.charCodeAt(0)); } catch { return null; }
  } else if (value instanceof Uint8Array) bytes = value;
  else if (value instanceof ArrayBuffer) bytes = new Uint8Array(value);
  return bytes && bytes.length > 8 && PNG_MAGIC.every((byte, index) => bytes[index] === byte) ? bytes : null;
}
const sha256 = async bytes => Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes)),
  byte => byte.toString(16).padStart(2, '0')).join('');
const textNA = value => value === 'N/A';
const response = value => typeof value === 'string' ? value : value?.text;
const blankOrNA = value => value == null || textNA(value) || value === '';

export function programHealthAnswer(data) {
  const a = data['h.allergy'];
  const c = data['h.chronic'];
  const m = data['h.meds'];
  if (c === 'yes' || (a === 'yes' && data['h.allergyAction'] === 'yes')
    || (m === 'yes' && data['h.medsAtCare'] === 'yes')) return 'yes';
  if (c === 'no' && (a === 'no' || (a === 'yes' && data['h.allergyAction'] === 'no'))
    && (m === 'no' || (m === 'yes' && data['h.medsAtCare'] === 'no'))
    && data['h.diet'] === 'no' && textNA(data['h.avoid']) && textNA(data['h.other'])) return 'no';
  return undefined;
}

import { ENGLISH_ADMIN_FIELDS, ENGLISH_PARENT_FALLBACK_FIELDS, addTextFields } from './pdf-dcy-fillable.mjs';

export async function buildOfficialDcyPdf(args) {
  const { meta, lib } = args;
  const doc = await lib.PDFDocument.load(Uint8Array.from(atob(DCY_01234), ch => ch.charCodeAt(0)));
  const k = await createKit({ ...args, doc: 'ohio', template: doc,
    title: 'DCY 01234 Child Enrollment Form for Early Care and Education Programs',
    subtitle: meta.rendering ? 'DCY 01234 (Rev. 7/2026) — translation verification required' : 'DCY 01234 (Rev. 7/2026)' });
  const d = k.data;
  const translation = meta.rendering?.translatedFields;
  const value = (id, record = null, original = d[id]) => {
    const key = JSON.stringify([id, record]);
    const warning = meta.rendering?.fieldWarnings?.get(key);
    if (warning && !warning.original) return 'Translation pending';
    return translation?.get(key) ?? response(original);
  };
  const [one, two] = doc.getPages();
  let page = one;
  function write(value, x, y, width, maxLines = 1) {
    if (!value?.trim() || textNA(value)) return;
    for (const size of [10, 9, 8, 7]) {
      if (!k.canRenderOverlay(value)) break;
      const lines = k.wrap(value, size, width, false);
      if (lines.length > maxLines || !lines.every(line => k.fitsOverlay(line, size, width))) continue;
      lines.forEach((line, index) => k.drawOverlay(page, line, x, y - index * 9, size, width));
      return;
    }
    const size = 7;
    if (k.fitsOverlay(companion, size, width)) k.drawOverlay(page, companion, x, y, size, width);
  }
  function mark(x, y, selected) {
    if (!selected) return;
    for (const direction of [-1, 1]) {
      page.drawLine({ start: { x: x - 1.65, y: y - direction * 1.65 },
        end: { x: x + 1.65, y: y + direction * 1.65 }, thickness: 0.85 });
    }
  }
  const decision = (x, yes, no, answer) => {
    mark(x, yes, answer === 'yes');
    mark(x, no, answer === 'no');
  };
  const dob = fmtDate(d['c.dob']);
  write(k.childName, 28, 660, 275, 2);
  write(dob, 316, 660, 120);
  write(value('c.addr'), 28, 625, 550, 2);
  write(value('c.city'), 28, 591, 275);
  write(value('c.state'), 316, 591, 125);
  write(value('c.zip'), 451, 591, 125);

  mark(33, 411, d['p2.has'] === 'no');
  for (const n of [1, 2]) {
    if (n === 2 && d['p2.has'] !== 'yes') continue;
    const p = 'p' + n;
    const shift = n === 1 ? 0 : 142.3;
    const sameAddress = d[p + '.sameAddr'] === true;
    const cell = value(p + '.cell');
    const home = d[p + '.sameHome'] === true ? value('c.phone') : value(p + '.home');
    write(value(p + '.name'), n === 1 ? 28 : 91, 553 - shift, n === 1 ? 275 : 211, 2);
    write(home || cell, 316, 553 - shift, 260);
    mark(n === 1 ? 109 : 106, 538 - shift, sameAddress);
    const prefix = sameAddress ? 'c' : p;
    write(value(prefix + '.addr'), 28, 518 - shift, 275, 2);
    write(value(prefix + '.city'), 316, 518 - shift, 140);
    write(value(prefix + '.state'), 465, 518 - shift, 53);
    write(value(prefix + '.zip'), 527, 518 - shift, 53);
    write(value(p + '.email'), 28, 483 - shift, 275, 2);
    write(cell, 316, 483 - shift, 260);
    if (d[p + '.workNA'] !== true) {
      write(value(p + '.workName'), 28, 448 - shift, 275, 2);
      write(value(p + '.workPhone'), 316, 448 - shift, 260);
    }
  }

  const contacts = d.ec ?? [];
  mark(322, 263, contacts.length === 1);
  for (const [index, contact] of contacts.slice(0, 2).entries()) {
    const x = index === 0 ? 28 : 316;
    write(value('ec.name', index, contact.name), index === 0 ? x : 388, 263, index === 0 ? 275 : 192);
    write(response(contact.phone), x, 236, 260);
    write(response(contact.other), x, 201, 260);
    decision(x + 5, 176, 165, contact.release);
  }
  decision(33, 100, 88, programHealthAnswer(d));

  page = two;
  write(k.childName, 28, 726, 390, 2);
  write(dob, 433, 726, 145);
  const developmental = ['h.devDesc', 'pe.devInfo', 'pe.more', 'pe.fears', 'pe.fearReaction', 'pe.comfort',
    'pe.angerTriggers', 'pe.frustration', 'pe.negBehavior', 'pe.routines'];
  write(developmental.map(id => value(id)).filter(item => item && !textNA(item)).join(' / '), 28, 693, 550, 2);
  write(value('h.accom'), 28, 643, 550, 2);
  mark(33, 623, textNA(d['h.accom']));
  const provider = value('h.serviceProv');
  const serviceAnswer = d['h.services'] === 'no' ? 'no' : undefined;
  decision(33, 585, 573, serviceAnswer);
  mark(33, 523, serviceAnswer === 'no');
  // Existing therapy can be off-site. Keep the program determination available for confirmation.
  if (provider && !blankOrNA(d['h.serviceProv'])) write(companion, 28, 531, 550);
  decision(33, 492, 442, { give: 'yes', deny: 'no' }[d['et.choice']]);
  if (d['et.choice'] === 'deny') write(value('et.denyAction'), 28, 416, 550, 2);

  // Parent Signature and Date (placed only with R4 evidence). The administrator/designee and annual-review areas are left for electronic completion below.
  const signature = await placeParentSignature({ k, doc, page: two, meta, data: d, reviewAck: args.signatureOptions?.reviewAck });
  // Electronic completion (see pdf-dcy-fillable.mjs): administrator/designee signature and date and the annual-review rows are fillable;
  // the Parent Signature and Date are fillable only when the captured signature was not placed. Everything else is fixed content.
  addTextFields({ lib, doc, form: doc.getForm(), pages: two, font: await doc.embedFont('Helvetica'),
    fields: [...ENGLISH_ADMIN_FIELDS, ...(signature.status === 'signed' ? [] : ENGLISH_PARENT_FALLBACK_FIELDS)] });
  return { bytes: await doc.save(), pageCount: 2, filename: ohioFilename(meta.applicationId), signature };
}


// Cells (points, origin bottom-left), measured from the official files. Everything is drawn inside the free band of the cell,
// below the printed label, so no printed wording or box line is touched.
//  - DCY 01234 (Rev. 7/2026) page 2: Parent Signature cell x 22.7-420.1, Date cell x 420.6-576, both y 294.1-331.9, labels in the top 12.7 pt.
//  - DCY 01234-SPA (Rev. 7/2025) page 5: AcroForm fields "Firmas de padremadretutor" (x 37-455) and "Fecha_3" (x 457-575.6), y 646.7-668.6.
export const ENGLISH_CELL = { x: 30, width: 384, date: 428, dateWidth: 142, bottom: 295, height: 23 };
export const SPANISH_CELL = { x: 40, width: 408, date: 461, dateWidth: 110, bottom: 647.5, height: 20.5 };

export async function placeParentSignature({ k, doc, page, meta, data, reviewAck, cell = ENGLISH_CELL }) {
  const result = { status: 'withheld', reasons: [] };
  const coverage = dcySignatureCoverage(meta, data, reviewAck === undefined ? undefined : { reviewAck });
  if (!coverage.covered) return { ...result, reasons: coverage.missing.map(item => 'evidence-' + item) };
  const stored = (meta.signatures ?? []).find(item => item.role === 'parent1');
  const date = signatureDate(stored?.signedAt);
  if (!stored) result.reasons.push('no-parent-signature');
  if (stored && !date) result.reasons.push('no-signing-date');
  let image = null, text = null, evidence = null;
  if (stored?.method === 'drawn') {
    image = pngBytes(stored.png);
    if (!image) result.reasons.push('drawn-signature-image-invalid');
    else evidence = await sha256(image);
  } else if (stored?.method === 'typed' && stored.typedAck === true && typeof stored.name === 'string' && stored.name.trim()) {
    text = '/s/ ' + stored.name.trim().replace(/\s+/gu, ' ');
    if (!k.canRenderOverlay(text)) result.reasons.push('typed-name-not-renderable');
    evidence = await sha256(new TextEncoder().encode(stored.name.trim()));
  } else if (stored) result.reasons.push('signature-method-unsupported');
  if (result.reasons.length) return result;

  const imageWidth = 168, imageHeight = cell.height - 1;
  if (image) {
    const embedded = await doc.embedPng(image);
    const scale = Math.min(imageWidth / embedded.width, imageHeight / embedded.height);
    const width = embedded.width * scale, height = embedded.height * scale;
    page.drawImage(embedded, { x: cell.x, y: cell.bottom + 1 + (imageHeight - height) / 2, width, height });
    k.drawOverlay(page, SIGNATURE_STATEMENT, cell.x + imageWidth + 8, cell.bottom + 8, 7, cell.width - imageWidth - 8);
  } else {
    const size = [10, 9, 8, 7].find(candidate => k.fitsOverlay(text, candidate, cell.width));
    if (!size) return { ...result, reasons: ['typed-name-too-long'] };
    k.drawOverlay(page, text, cell.x, cell.bottom + 11, size, cell.width);
    k.drawOverlay(page, SIGNATURE_STATEMENT, cell.x, cell.bottom + 2.5, 6.5, cell.width);
  }
  k.drawOverlay(page, date, cell.date, cell.bottom + 8, 10, cell.dateWidth);
  // Evidence reference only; the sealed signature record itself is never modified or copied into the PDF metadata.
  doc.setKeywords(['h2h-parent-signature', meta.applicationId, 'parent1', stored.method, stored.signedAt, 'sha256:' + evidence]);
  return { status: 'signed', reasons: [], method: stored.method, signedDate: date, evidenceSha256: evidence };
}
