// Electronic completion of the official Ohio State forms (management authorization 2026-12-06).
//
// What the Director or an authorized designee can complete in Adobe Acrobat Reader (or any PDF reader that supports form fields):
//   - Program Administrator/Designee Signature and Date
//   - the three annual-review rows (parent/guardian initials, date of review, administrator/designee initials, date of review)
//   - the Parent Signature and Date (and, on the Spanish form, the Sí/No acknowledgment) ONLY when the parent's captured signature was
//     not placed automatically (historical application or insufficient acknowledgment evidence). Never populated automatically.
//   - the Spanish form's two emergency-transportation signature/date blocks (existing State-form fields, blank by design)
// Everything the family submitted (answers, checkmarks, the parent's captured signature and original signing date) is fixed page content.
//
// This is a fillable PDF, not a signature service. Typed entries are plain text fields. A drawn signature is added with Acrobat
// Reader's Fill & Sign tool. Neither provides cryptographic tamper protection or authenticated signature evidence by itself.

export const ENGLISH_FIELD_PREFIX = 'h2h_';

// Cells measured from the official DCY 01234 (Rev. 7/2026) page 2 (points, origin bottom-left). A field sits in the free band of each cell
// below the printed label (labels occupy the top 13 pt), inset from the box lines.
const X = { left: 22.4, mid1: 154.9, mid2: 274.1, split: 420.1, right: 576.1 };
const rect = (x1, x2, bottom, top, labelBand = 14.5) => [x1 + 1.6, bottom + 1.6, x2 - 1.6, top - labelBand];
export const ENGLISH_ADMIN_FIELDS = [
  { name: 'h2h_admin_signature', tip: 'Program Administrator/Designee Signature (type your name, or use Fill & Sign to draw it)', rect: rect(X.left, X.split, 216.6, 254.9) },
  { name: 'h2h_admin_signature_date', tip: 'Date signed by the Program Administrator/Designee (MM/DD/YYYY)', rect: rect(X.split, X.right, 216.6, 254.9) },
  ...[[1, 216.6, 178.4], [2, 178.4, 140.1], [3, 140.1, 102.0]].flatMap(([row, top, bottom]) => [
    { name: `h2h_review_${row}_parent_initials`, tip: `Annual review ${row}: Parent/Guardian initials`, rect: rect(X.left, X.mid1, bottom, top) },
    { name: `h2h_review_${row}_parent_date`, tip: `Annual review ${row}: date of review (parent/guardian)`, rect: rect(X.mid1, X.mid2, bottom, top) },
    { name: `h2h_review_${row}_admin_initials`, tip: `Annual review ${row}: Administrator/Designee initials`, rect: rect(X.mid2, X.split, bottom, top) },
    { name: `h2h_review_${row}_admin_date`, tip: `Annual review ${row}: date of review (administrator/designee)`, rect: rect(X.split, X.right, bottom, top) },
  ]),
];
export const ENGLISH_PARENT_FALLBACK_FIELDS = [
  { name: 'h2h_parent_signature', tip: 'Parent Signature (the parent has not signed electronically on this form; obtain it here)', rect: rect(X.left, X.split, 293.5, 332.4) },
  { name: 'h2h_parent_signature_date', tip: 'Date the parent signed (MM/DD/YYYY)', rect: rect(X.split, X.right, 293.5, 332.4) },
];

// Spanish DCY 01234-SPA (Rev. 7/2025): the State form already carries these AcroForm fields.
export const SPANISH_LIVE_ALWAYS = [
  'Firma de administradordesignadoa', 'Fecha_4',
  'Iniciales padremadretutor', 'Fecha de revisión', 'Iniciales de administradordesignadoa', 'Fecha de revisión_2',
  'Iniciales padremadretutor_2', 'Fecha de revisión_3', 'Iniciales de administradordesignadoa_2', 'Fecha de revisión_4',
  'Iniciales padremadretutor_3', 'Fecha de revisión_5', 'Iniciales de administradordesignadoa_3', 'Fecha de revisión_6',
  'Firma de padremadre', 'Fecha', 'Firma de padremadre_2', 'Fecha_2',
];
export const SPANISH_PARENT_FALLBACK = ['Sí_3', 'No  marque uno', 'Firmas de padremadretutor', 'Fecha_3'];
// UI-only control of the State template; a stray click would wipe the fields staff just completed.
export const SPANISH_REMOVED = ['Reset'];

export function addTextFields({ lib, doc, form, pages, font, fields }) {
  for (const spec of fields) {
    const field = form.createTextField(spec.name);
    const [x1, y1, x2, y2] = spec.rect;
    field.addToPage(pages, { x: x1, y: y1, width: x2 - x1, height: y2 - y1, font, borderWidth: 0 });
    field.setFontSize(10);
    field.acroField.dict.set(lib.PDFName.of('TU'), lib.PDFHexString.fromText(spec.tip));
  }
}

// Flattens every field except the live ones onto its page (the parent's answers become fixed content) and removes the ones to drop.
// Uses the form's own flatten steps for each remaining field, so appearances are identical to the unflattened form. (The library's
// flattenOrphanWidgets is deliberately not used: it flattens every widget that carries its own field type, including the live ones.)
export function flattenExcept(form, live, drop = []) {
  const keep = new Set(live);
  for (const field of form.getFields()) {
    const name = field.getName();
    if (keep.has(name)) continue;
    if (!drop.includes(name)) {
      for (const widget of field.acroField.getWidgets()) {
        try { form.flattenWidgetOntoPage(form.findWidgetPage(widget), widget, form.findWidgetAppearanceRef(field, widget)); }
        catch { /* a widget without an appearance (an empty field) has nothing to draw */ }
      }
    }
    form.removeField(field);
  }
}

export const liveFieldNames = form => form.getFields().map(field => field.getName());
