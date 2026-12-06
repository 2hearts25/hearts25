import { settle } from './core.mjs';
import { createKit, fmtDate } from './pdf-kit.mjs';
import { SPANISH_LIVE_ALWAYS, SPANISH_PARENT_FALLBACK, SPANISH_REMOVED, flattenExcept } from './pdf-dcy-fillable.mjs';
import { dcySignatureCoverage, placeParentSignature, SPANISH_CELL } from './pdf-dcy-01234.mjs';
import { DCY_01234_SPA } from './dcy-01234-spa-template.mjs';

const supplemental = 'Ver el informe de Heart to Heart';
const supplied = value => typeof value === 'string' && value.trim() && value !== 'N/A';
const either = (a, b) => a === 'yes' || b === 'yes' ? 'yes' : a === 'no' && b === 'no' ? 'no' : undefined;

// These are the field names in the SHA-256-verified, state-issued July 2025 AcroForm.
const parents = [
  {
    name: 'Nombre de padremadretutor 1', rel: 'Relación con ella niñoa',
    addr: 'Dirección de residencia Igual que del niñoa', sameAddr: 'undefined',
    home: 'Número de teléfono del hogar Igual que del niñoa', sameHome: 'undefined_2',
    city: 'Ciudad_2', state: 'Estado_2', zip: 'Código postal_2',
    email: 'Correo electrónico si corresponde', cell: 'Teléfono celular si corresponde',
    workName: 'Nombre de trabajoescuela de padre', workPhone: 'Número de teléfono de trabajoescuela de padre',
    workAddr: 'Dirección de trabajoescuela de padre', workCity: 'Ciudad_3',
    shareYes: 'Sí', shareNo: 'No',
    shareFields: ['Núm trabajo', 'Núm celular', 'Núm hogar', 'Correo electrónico'],
    reach: 'Dónde podemos contactarlo mientras su hijoa está en este programahogar',
  },
  {
    name: 'Nombre de padretutor 2', rel: 'Relación con ella niñoa_2',
    addr: 'Dirección de residencia Igual que del niñoa_2', sameAddr: 'undefined_3',
    home: 'Número de teléfono del hogar Igual que del niñoa_2', sameHome: 'undefined_4',
    city: 'Ciudad_4', state: 'Estado_3', zip: 'Código postal_3',
    email: 'Correo electrónico si corresponde_2', cell: 'Teléfono celular',
    workName: 'Nombre de trabajoescuela de padre_2', workPhone: 'Número de teléfono de trabajoescuela de padre_2',
    workAddr: 'Dirección de trabajoescuela de padre_2', workCity: 'Ciudad_5',
    shareYes: 'Sí_2', shareNo: 'No_2',
    shareFields: ['Núm trabajo_2', 'Núm celular_2', 'Núm hogar_2', 'Correo electrónico_2'],
    reach: 'Dónde podemos contactarlo mientras su hijoa está en este programahogar_2',
  },
];
const contacts = [
  ['Nombre', 'Ciudad_6', 'Estado_4', 'Número de teléfono', 'Relación con ella niñoa_3', 'Text8'],
  ['Nombre_2', 'Ciudad_7', 'Estado_5', 'Número de teléfono_2', 'Relación con ella niñoa_4', 'Text9'],
];

function wrap(text, font, size, width) {
  const lines = [];
  for (const paragraph of text.split(/\r?\n/u)) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/u)) {
      const next = line ? line + ' ' + word : word;
      if (font.widthOfTextAtSize(next, size) <= width) {
        line = next;
      } else {
        if (font.widthOfTextAtSize(word, size) > width) return null;
        if (line) lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

export async function buildSpanishDcyPdf({ lib, fonts, schema, en: es, data, meta, signatureOptions }) {
  // Ohio distributes a public AcroForm that opens using its empty document password.
  const doc = await lib.PDFDocument.load(Uint8Array.from(atob(DCY_01234_SPA), c => c.charCodeAt(0)), { password: '' });
  const form = doc.getForm();
  const font = await doc.embedFont('Helvetica');
  const d = settle(data, schema);
  const child = [d['c.first'], d['c.last']].filter(supplied).join(' ');
  doc.setTitle('DCY 01234-SPA (Rev. 7/2025) — ' + meta.applicationId);
  doc.setSubject('Registro complementario en español. Formulario principal: DCY 01234 (Rev. 7/2026) en inglés.');
  doc.setLanguage('es');
  doc.setCreationDate(new Date(meta.submittedAt));
  doc.setModificationDate(new Date(meta.submittedAt));

  function put(name, value, multiline = false) {
    if (!supplied(value)) return;
    const field = form.getTextField(name);
    const { width, height } = field.acroField.getWidgets()[0].getRectangle();
    const fit = text => {
      for (const size of [9, 8, 7]) {
        let lines;
        try {
          lines = wrap(text, font, size, width - 10);
        } catch {
          // Helvetica covers Spanish accents. The Spanish companion preserves other scripts.
          return null;
        }
        const maxLines = multiline ? Math.max(1, Math.floor((height - 6) / (size * 1.25))) : 1;
        if (lines && lines.length <= maxLines) return { text: lines.join('\n'), size };
      }
      return null;
    };
    const choice = fit(value) ?? fit(supplemental) ?? fit('Ver informe');
    if (!choice) return;
    if (multiline) field.enableMultiline();
    field.setText(choice.text);
    field.setFontSize(choice.size);
    field.enableReadOnly();
    field.updateAppearances(font);
  }
  const tick = (field, selected) => {
    if (!selected) return;
    const checkbox = form.getCheckBox(field);
    checkbox.check();
    checkbox.enableReadOnly();
  };
  const pair = (answer, yes, no) => {
    tick(yes, answer === 'yes');
    tick(no, answer === 'no');
  };
  const label = (id, value) => es.o[id]?.[value] ?? es.o._[value] ?? value;
  const details = ids => ids.flatMap(id => {
    const value = d[id];
    const values = Array.isArray(value) ? value.filter(supplied) : supplied(value) ? [value] : [];
    return values.length ? [es.f[id] + ': ' + values.map(item => label(id, item)).join(', ')] : [];
  }).join('\n');

  // Page 1: identity, contact and sharing. Requested start never substitutes for actual attendance.
  put('Nombre delde la niñoa', child);
  put('Fecha de nacimiento', fmtDate(d['c.dob']));
  for (const [key, field] of Object.entries({ addr: 'Dirección de residencia', city: 'Ciudad', state: 'Estado',
    zip: 'Código postal', phone: 'Número de teléfono del hogar' })) put(field, d['c.' + key]);
  for (const [i, fields] of parents.entries()) {
    if (i === 1 && d['p2.has'] !== 'yes') continue;
    const prefix = 'p' + (i + 1) + '.';
    const value = key => d[prefix + key];
    for (const key of ['name', 'rel', 'email', 'cell', 'workName', 'workPhone', 'workAddr', 'workCity', 'reach']) put(fields[key], value(key));
    for (const key of ['addr', 'city', 'state', 'zip']) put(fields[key], value('sameAddr') === true ? d['c.' + key] : value(key));
    put(fields.home, value('sameHome') === true ? d['c.phone'] : value('home'));
    tick(fields.sameAddr, value('sameAddr') === true);
    tick(fields.sameHome, value('sameHome') === true);
    pair(value('share'), fields.shareYes, fields.shareNo);
    if (value('share') === 'yes') for (const [j, key] of ['work', 'cell', 'home', 'email'].entries()) {
      tick(fields.shareFields[j], value('shareWhat')?.includes(key));
    }
  }
  for (const [i, contact] of (d.ec ?? []).slice(0, 2).entries()) {
    for (const [j, key] of ['name', 'city', 'state', 'phone', 'rel', 'other'].entries()) put(contacts[i][j], contact[key]);
  }
  // The 2025 PDF has no per-contact release fields. All release decisions stay in the companion.

  // Page 2: practitioner, allergies, developmental/medical needs, medication and diet.
  for (const [key, field] of Object.entries({ provName: 'Nombre del médico o clínicahospital', provAddr: 'Dirección',
    provCity: 'Ciudad_8', provState: 'Estado_6', provPhone: 'Número de teléfono_3' })) put(field, d['h.' + key]);
  put('Nombre del menor', child);
  pair(d['h.allergy'], 'Sí marque todas las que correspondan', 'No_3');
  if (d['h.allergy'] === 'yes') {
    for (const [code, field] of Object.entries({ food: 'Alimentos', medication: 'Medicamentos', environmental: 'Ambiental' })) {
      tick(field, d['h.allergyTypes']?.includes(code));
    }
    put('Text1', d['h.allergyDesc'], true);
    pair(d['h.allergyAction'], 'Sí se debe completar un Plan de atención médicafísica infantil para el cuidado infantil DCY 01236', 'No_4');
  }
  pair(either(d['h.devDelay'], d['h.chronic']), 'Sí explique', 'No_5');
  put('Text3', details(['h.devDesc', 'h.chronicDesc', 'h.procedureDesc']), true);
  tick('Sí se debe completar un Plan de atención médicafísica infantil para el cuidado infantil DCY 01236_2',
    d['h.chronic'] === 'yes' && d['h.chronicNeeds']?.length > 0);
  pair(d['h.meds'], 'Sí explique_2', 'No_7');
  if (d['h.meds'] === 'yes') {
    put('Text4', d['h.medsDesc'], true);
    pair(d['h.medsAtCare'],
      'Sí se debe completar y mantener en el expediente una Solicitud para la administración de medicamentos DCY 01217 para cada',
      'No_8');
  }
  pair(d['h.diet'], 'Sí explique_3', 'No_9');
  put('Tiene su hijoa alguna restricción dietética incluidas aquellas por razones médicas religiosas o culturales marque uno No Sí explique', d['h.dietDesc'], true);

  // Page 3: modified diet, history, fears/comfort and feeding/sleep.
  if (d['h.diet'] === 'yes') {
    pair(d['h.dietModified'], 'Sí las instrucciones escritas del proveedor de atención médica delde la niñoa deben estar en el expediente', 'No_10');
    tick('NC el programa no proporciona comidas ni meriendas ala la niñoa', d['h.dietModified'] === 'na');
  }
  put('Nombre delde la niñoa_2', child);
  put('Text2', d['h.history'], true);
  tick('No corresponde', d['h.history'] === 'N/A');
  put('Text5', details(['pe.fears', 'pe.fearReaction', 'pe.comfort']), true);
  put('Text6', details(['fe.infant', 'fe.drinks', 'fe.amount', 'fe.fav', 'fe.dislike', 'fe.noFeed', 'fe.seat',
    'sl.bed', 'sl.wake', 'sl.nap', 'sl.trouble', 'sl.mood', 'sl.comfort']), true);

  // Page 4: the source has no widgets for toilet-training status or the two transport choices.
  put('Nombre delde la niñoa_3', child);
  put('Text7', details(['pe.devInfo', 'pe.more', 'pe.routines', 'pe.angerTriggers', 'pe.frustration',
    'pe.negBehavior', 'h.other', 'h.accom', 'h.serviceProv', 'po.method', 'po.assist', 'po.signs', 'po.care']), true);
  const page = doc.getPage(3);
  const mark = (x, y) => {
    page.drawLine({ start: { x, y }, end: { x: x + 2, y: y - 2 }, thickness: 1 });
    page.drawLine({ start: { x: x + 2, y: y - 2 }, end: { x: x + 6, y: y + 3 }, thickness: 1 });
  };
  if (d['po.trained'] === 'yes') mark(218, 532);
  if (d['po.trained'] === 'no') mark(218, 518);
  if (d['et.choice'] === 'give') {
    mark(80, 434);
    put('Nombre del programa u hogar', 'Heart to Heart Enrichment Center');
  }
  if (d['et.choice'] === 'deny') {
    mark(361, 434);
    put('Nombre del programa u hogar_2', 'Heart to Heart Enrichment Center');
    put('no tiene permiso para obtener transporte de emergencia para mi hijoa en caso de una enfermedad o lesión que requiera tratamiento de emergencia  Deseo que se tome la siguiente medida', d['et.denyAction'], true);
  }

  // Page 5 parent acknowledgment ("He revisado y recibido una copia de las políticas y procedimientos/manual"), signature and date.
  // Same rules as the English form (see dcySignatureCoverage): only when this application's signed evidence is ack wording R4 and the
  // parent answered that the handbook was received and reviewed. The Sí box, the signature and the date are filled together or not at all.
  // Still blank by design: the No box, the page 4 emergency-transportation signature/date blocks (a separate execution block the
  // recorded signature does not cover), the administrator signature/date, and every annual review row.
  const reviewAck = signatureOptions?.reviewAck;
  let signature = { status: 'withheld', reasons: dcySignatureCoverage(meta, d, reviewAck === undefined ? undefined : { reviewAck }).missing.map(item => 'evidence-' + item) };
  if (!signature.reasons.length) {
    // Fonts are embedded only when something is drawn, so unsigned output is unchanged.
    const k = await createKit({ lib, fonts, schema, en: es, data, meta, doc: 'ohio', template: doc,
      title: 'DCY 01234-SPA (Rev. 7/2025)', subtitle: 'DCY 01234-SPA (Rev. 7/2025)' });
    signature = await placeParentSignature({ k, doc, page: doc.getPage(4), meta, data: d, reviewAck, cell: SPANISH_CELL });
    doc.setTitle('DCY 01234-SPA (Rev. 7/2025) — ' + meta.applicationId);
    doc.setSubject('Registro complementario en español. Formulario principal: DCY 01234 (Rev. 7/2026) en inglés.');
    doc.setLanguage('es');
    if (signature.status === 'signed') tick('Sí_3', true);
  }
  form.updateFieldAppearances(font);
  // Electronic completion: the family's answers (every filled field, every checkmark, the placed signature and date) become fixed page content.
  // Only the administrator/designee signature and date, the annual-review fields, the emergency-transportation signature/date blocks and,
  // when the parent's signature was NOT placed, the page 5 Sí/No boxes, parent signature and date stay fillable.
  flattenExcept(form, [...SPANISH_LIVE_ALWAYS, ...(signature.status === 'signed' ? [] : SPANISH_PARENT_FALLBACK)], SPANISH_REMOVED);
  return { bytes: await doc.save({ updateFieldAppearances: false }), pageCount: doc.getPageCount(), signature };
}
