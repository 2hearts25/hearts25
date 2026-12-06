import { createKit, fmtDate } from './pdf-kit.mjs';
import { DCY_01234 } from './dcy-01234-template.mjs';
import { ohioFilename } from './pdf-ohio.mjs';

const companion = 'See Heart to Heart supplemental record';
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
  // The current signed receipt statement does not attest to handbook review.
  // Leave electronic signatures off this form until the exact acknowledgment can be obtained.
  return { bytes: await doc.save(), pageCount: 2, filename: ohioFilename(meta.applicationId) };
}

