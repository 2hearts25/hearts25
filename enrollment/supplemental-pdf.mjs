// Completed-record PDF for Parent Portal supplemental submissions. Portable (Node 22 / Deno): pdf-lib, fontkit and font
// bytes are injected. English is the administrative language; the parent's own words are printed exactly as entered (any
// script), followed by a clearly marked English machine translation when one is available. Sections that belong to a
// clinician, a certified trainer or program staff are printed open, with blank signature lines, and never pre-filled.
import { visualRuns, baseDirection } from './bidi.mjs';
import { SUPPLEMENTAL_FORMS, SUPP_UI, MEDICATION_CLARIFICATION, outstandingItems, text } from './supplemental-forms.mjs';

const PW = 612, PH = 792, MX = 46, TOP = 92, BOT = 56;
const NAVY = [0.07, 0.13, 0.31], MAG = [0.75, 0, 0.33], GRAY = [0.36, 0.4, 0.52], INK = [0.1, 0.1, 0.14], LIGHT = [0.94, 0.95, 0.98];
const ROLE = { clinician: 'Licensed physician, PA, APRN or licensed dentist', trainer: 'Certified professional trainer', staff: 'Program staff / administrator' };
const easternStamp = iso => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)) + ' ET';
const easternDay = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(iso));
const fmtDate = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? `${m[2]}/${m[3]}/${m[1]}` : v; };
export function supplementalFilename({ form, reference, childLast, childFirst, submittedAt, reconcile }) {
  const stem = `${reconcile ? 'RECONCILE - ' : ''}${form.code} ${text(form.title, 'en')} - ${childLast}, ${childFirst}`
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*‪-‮⁦-⁩]+/g, ' ').replace(/\s+/g, ' ');
  const suffix = ` - ${easternDay(submittedAt)} - ${reference}.pdf`;
  const shortenedStem = stem.slice(0, 200 - suffix.length).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
  return shortenedStem + suffix;
}

export async function buildSupplementalPdf({ lib, fonts, submission, translations = {} }) {
  const { PDFDocument, rgb, fontkit } = lib;
  const form = SUPPLEMENTAL_FORMS[submission.formId];
  if (!form) throw new Error('Unknown supplemental form');
  const { identity: id, answers: a = {}, mode, language, reference, submittedAt, signature, attachments = [], route } = submission;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const embed = (b, latin) => doc.embedFont(b, latin ? { subset: false, features: { liga: false, clig: false, dlig: false } } : { subset: false });
  const F = { noto: await embed(fonts.notoRegular, true), notoB: await embed(fonts.notoBold, true), ar: await embed(fonts.cairoRegular), arB: await embed(fonts.cairoBold) };
  const cov = { noto: fontkit.create(fonts.notoRegular), ar: fontkit.create(fonts.cairoRegular) };
  const extra = await Promise.all((fonts.fallback ?? []).map(async b => ({ font: await doc.embedFont(b, { subset: true }), cov: fontkit.create(b) })));
  let missing = 0;
  const col = c => rgb(c[0], c[1], c[2]);
  doc.setTitle(`${form.code} — ${text(form.title, 'en')} — ${reference}`);
  doc.setSubject('Parent Portal supplemental submission — confidential');
  doc.setAuthor('Heart to Heart Enrichment Center'); doc.setCreator('hearts25.com'); doc.setProducer('Heart to Heart Parent Portal');
  doc.setLanguage('en-US'); doc.setCreationDate(new Date(submittedAt)); doc.setModificationDate(new Date(submittedAt));

  // Each logical run gets the face that has its glyphs; Arabic runs use Cairo (shaped right to left).
  const pieces = (str, bold) => {
    const out = [];
    for (const run of visualRuns(str)) {
      const primary = run.rtl ? (bold ? F.arB : F.ar) : (bold ? F.notoB : F.noto);
      const pc = run.rtl ? cov.ar : cov.noto;
      const seg = [];
      for (const ch of run.text) {
        const cp = ch.codePointAt(0);
        let font = primary, glyph = ch;
        if (!pc.hasGlyphForCodePoint(cp)) {
          if (cov.noto.hasGlyphForCodePoint(cp)) font = bold ? F.notoB : F.noto;
          else if (cov.ar.hasGlyphForCodePoint(cp)) font = bold ? F.arB : F.ar;
          else { const x = extra.find(e => e.cov.hasGlyphForCodePoint(cp)); if (x) font = x.font; else { glyph = '?'; missing++; } }
        }
        const last = seg.at(-1);
        if (last && last.font === font) last.text += glyph; else seg.push({ font, text: glyph });
      }
      out.push(...(run.rtl ? seg.reverse() : seg));
    }
    return out;
  };
  const clean = v => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f‪-‮⁦-⁩]/g, '');
  const width = (s, size, bold) => pieces(s, bold).reduce((n, p) => n + p.font.widthOfTextAtSize(p.text, size), 0);
  function wrap(s, size, max, bold) {
    const lines = [];
    for (const para of clean(s).split('\n')) {
      let line = '';
      for (const word of para.split(/(?<= )/u)) {
        const cand = line + word;
        if (width(cand.trimEnd(), size, bold) <= max) { line = cand; continue; }
        if (line) lines.push(line.trimEnd());
        line = word;
        while (width(line.trimEnd(), size, bold) > max && [...line].length > 1) {
          const ch = [...line]; let k = ch.length - 1;
          while (k > 1 && width(ch.slice(0, k).join(''), size, bold) > max) k--;
          lines.push(ch.slice(0, k).join('')); line = ch.slice(k).join('');
        }
      }
      lines.push(line.trimEnd());
    }
    return lines;
  }
  let page, y, pageNo = 0;
  function draw(s, x, yy, size, { bold = false, color = INK, right = 0 } = {}) {
    const ps = pieces(clean(s), bold);
    const w = ps.reduce((n, p) => n + p.font.widthOfTextAtSize(p.text, size), 0);
    let cx = right && baseDirection(s) === 'rtl' ? x + right - w : x;
    for (const p of ps) { if (p.text) page.drawText(p.text, { x: cx, y: yy, size, font: p.font, color: col(color) }); cx += p.font.widthOfTextAtSize(p.text, size); }
  }
  function newPage() {
    page = doc.addPage([PW, PH]); pageNo++;
    page.drawRectangle({ x: 0, y: PH - 50, width: PW, height: 50, color: col(NAVY) });
    page.drawRectangle({ x: 0, y: PH - 53, width: PW, height: 3, color: rgb(1, 0.84, 0.13) });
    page.drawText('Heart to Heart Enrichment Center', { x: MX, y: PH - 31, size: 13, font: F.notoB, color: rgb(1, 1, 1) });
    const right = `${form.code} · ${reference}`;
    page.drawText(right, { x: PW - MX - F.noto.widthOfTextAtSize(right, 9), y: PH - 30, size: 9, font: F.noto, color: rgb(1, 1, 1) });
    draw(`Child: ${id.childLast}, ${id.childFirst} · DOB ${fmtDate(id.childDob)} · Submitted ${easternStamp(submittedAt)}`, MX, PH - 68, 8, { color: GRAY });
    y = PH - TOP;
  }
  const ensure = h => { if (y - h < BOT) newPage(); };
  const para = (s, { size = 9.5, bold = false, color = INK } = {}) => { for (const l of wrap(s, size, PW - 2 * MX, bold)) { ensure(13); draw(l, MX, y, size, { bold, color, right: PW - 2 * MX }); y -= size + 3.5; } y -= 3; };
  function heading(s, sub, keep = 48) {
    const ls = wrap(s, 11.5, PW - 2 * MX - 20, true);
    ensure(keep + 15 * ls.length); y -= 6;
    const h = 7 + 15 * ls.length;
    page.drawRectangle({ x: MX, y: y - h + 15, width: PW - 2 * MX, height: h, color: col(LIGHT) });
    page.drawRectangle({ x: MX, y: y - h + 15, width: 4, height: h, color: col(MAG) });
    for (const l of ls) { draw(l, MX + 11, y, 11.5, { bold: true, color: NAVY }); y -= 15; }
    y -= 9;
    if (sub) para(sub, { size: 8.5, color: GRAY });
  }
  const LW = 190, VX = MX + LW + 10, VW = PW - MX - VX;
  function kv(label, value, { pending = false, note } = {}) {
    const v = value === undefined || value === null || value === '' ? '—' : String(value);
    const ll = wrap(label, 8.5, LW, false), vl = wrap(v, 10, VW, pending);
    for (let i = 0; i < Math.max(ll.length, vl.length); i++) {
      ensure(13);
      if (ll[i] !== undefined) draw(ll[i], MX, y, 8.5, { color: GRAY });
      if (vl[i] !== undefined) draw(vl[i], VX, y, 10, { bold: pending, color: pending ? MAG : INK, right: VW });
      y -= 12.5;
    }
    if (note) for (const l of wrap(note, 8, VW, false)) { ensure(11); draw(l, VX, y, 8, { color: GRAY, right: VW }); y -= 10.5; }
    y -= 4; page.drawLine({ start: { x: MX, y: y + 7 }, end: { x: PW - MX, y: y + 7 }, thickness: 0.3, color: rgb(0.86, 0.87, 0.9) });
  }
  const box = (on, x, yy) => { page.drawRectangle({ x, y: yy - 1.5, width: 8.5, height: 8.5, borderColor: col(INK), borderWidth: 0.8 }); if (on) { page.drawLine({ start: { x: x + 1.6, y: yy + 2.8 }, end: { x: x + 3.6, y: yy + 0.4 }, thickness: 1.2 }); page.drawLine({ start: { x: x + 3.6, y: yy + 0.4 }, end: { x: x + 7.4, y: yy + 6.4 }, thickness: 1.2 }); } };
  function check(on, label) { const ls = wrap(label, 9.5, PW - 2 * MX - 16, false); ensure(13 * ls.length); box(on, MX, y); ls.forEach((l, i) => { draw(l, MX + 15, y, 9.5); y -= 12.5; }); y -= 2; }
  function signLine(label) { ensure(34); y -= 14; page.drawLine({ start: { x: MX, y }, end: { x: MX + 300, y }, thickness: 0.7, color: col(INK) }); page.drawLine({ start: { x: MX + 330, y }, end: { x: PW - MX, y }, thickness: 0.7, color: col(INK) }); y -= 10; draw(label, MX, y, 8, { color: GRAY }); draw('Date', MX + 330, y, 8, { color: GRAY }); y -= 18; }
  const en = (path, value) => {
    if (language === 'en' || typeof value !== 'string' || !value.trim()) return undefined;
    const t = translations[path];
    return t ? `English (machine translation — verify against the parent’s original): ${t}` : 'English translation unavailable — read the parent’s original above.';
  };
  const show = (f, row) => typeof f.s === 'function' ? f.s(a, row ?? a) : true;
  function field(f, value, path, row) {
    if (!show(f, row)) return;
    const label = text(f.label, 'en');
    if (f.t === 'check') return check(value === true, label);
    if (f.t === 'yesno') return kv(label, value === 'yes' ? 'Yes' : value === 'no' ? 'No' : '—');
    if (f.t === 'checks') { ensure(14); para(label, { size: 9, bold: true }); for (const [v, l] of f.o) check((value ?? []).includes(v), text(l, 'en')); return; }
    if (f.t === 'date') return kv(label, value ? fmtDate(value) : '—');
    kv(label, value, { note: en(path, value) });
  }

  newPage();
  ensure(60);
  for (const l of wrap(form.official ? form.officialTitle.toUpperCase() : text(form.title, 'en'), 16, PW - 2 * MX, true)) { draw(l, MX, y, 16, { bold: true, color: NAVY }); y -= 20; }
  para(`${form.code}${form.revision ? ' (' + form.revision + ')' : ''} — ${form.official ? 'electronic equivalent of the parent-completable portions of the Ohio Department of Children and Youth form. The official blank form is attached to the center’s records separately.' : 'Heart to Heart Enrichment Center form completed through the Parent Portal.'}`, { size: 8.5, color: GRAY });
  kv('Submission number', reference);
  kv('Submitted', easternStamp(submittedAt));
  kv('Status', 'RECEIVED — PENDING CENTER REVIEW', { pending: true });
  kv('Method', mode === 'upload' ? 'Completed form uploaded by parent/guardian' : 'Completed online by parent/guardian');
  kv('Language used by the parent', new Intl.DisplayNames(['en'], { type: 'language' }).of(language));
  if (route) kv('Filing', route);
  if (form.clarification) para(MEDICATION_CLARIFICATION.en[2], { size: 9, bold: true, color: MAG });

  heading('Child and parent/guardian');
  kv('Child’s legal name', `${id.childFirst} ${id.childLast}`);
  kv('Date of birth', fmtDate(id.childDob));
  kv('Enrollment reference given by parent', id.reference || 'Not provided');
  kv('Parent/guardian', id.parentName);
  kv('Relationship to child', id.parentRel);
  kv('Email', id.parentEmail);
  kv('Phone', id.parentPhone || '—');

  if (mode === 'online') {
    for (const section of form.sections) {
      if (section.who !== 'parent') {
        heading(text(section.title, 'en') + ' — OUTSTANDING', `To be completed by: ${ROLE[section.who]}. This section was not available to the parent on the website and has not been completed.${section.note ? ' ' + text(section.note, 'en') : ''}`, 120);
        if (form.id === 'dcy-01236' && section.who === 'clinician') { signLine('Physician / PA / APRN / dentist signature'); }
        else if (form.id === 'dcy-01236' && section.who === 'trainer') {
          check(false, 'I have provided instructions for care and/or training for the medical procedure.');
          check(false, 'I have provided instructions for administering medication.');
          kv('Certified professional’s name (print) / phone', '', {}); signLine('Certified professional’s signature');
        } else if (form.id === 'dcy-01236' && section.who === 'staff') {
          para('Signatures of all individuals who have received instructions for care, have been trained in performing the procedure for this child and/or administering medication.', { size: 8.5, color: GRAY });
          for (let i = 0; i < 5; i++) signLine('Printed name and signature of trained staff member');
        } else for (const item of section.items ?? []) kv(item, 'PENDING — center', { pending: true });
        continue;
      }
      heading(text(section.title, 'en'), section.note ? text(section.note, 'en') : undefined);
      for (const f of section.fields) {
        if (f.t !== 'rep') { field(f, a[f.id], f.id); continue; }
        if (!show(f)) continue;
        (a[f.id] ?? []).forEach((row, i) => {
          ensure(30); para(`${text(f.label, 'en')} ${i + 1}`, { size: 10, bold: true, color: MAG });
          for (const g of f.f) field(g, row[g.id], `${f.id}.${i}.${g.id}`, row);
        });
      }
    }
  } else {
    heading('Completed form provided as an upload');
    para('The parent/guardian uploaded a completed copy of this form. The uploaded files are filed with this record. Check the uploaded copy for completeness and any signatures it still needs.', { size: 9 });
  }

  heading('Supporting documents');
  if (!attachments.length) kv('Uploaded files', 'None');
  for (const [i, d] of attachments.entries()) kv(`File ${i + 1}`, `${d.name} (${d.mime}, ${Math.max(1, Math.round(d.bytes / 1024))} KB, SHA-256 ${d.sha256.slice(0, 16)}…)`);

  heading('Parent/guardian signature');
  kv('Signed by', signature.name);
  kv('Authority', 'Parent or legal guardian of the child — affirmed by the signer');
  kv('Method', signature.method === 'drawn' ? 'Drawn electronic signature' : 'Typed electronic signature (consent to sign electronically recorded)');
  kv('Date of signature', `${fmtDate(easternDay(submittedAt))} (${easternStamp(submittedAt)})`);
  if (signature.method === 'drawn' && signature.png) {
    const img = await doc.embedPng(signature.png); const s = Math.min(220 / img.width, 70 / img.height);
    ensure(img.height * s + 12); page.drawImage(img, { x: VX, y: y - img.height * s + 8, width: img.width * s, height: img.height * s }); y -= img.height * s + 8;
  }
  kv('Statements affirmed', [text(SUPP_UI.authority, 'en'), text(SUPP_UI.accuracy, 'en')].join('\n'));

  heading('Outstanding requirements');
  for (const item of outstandingItems(form, mode, a, attachments.length)) kv('•', item, { pending: true });

  if (form.id === 'dcy-01236' && mode === 'online') {
    newPage();
    heading('Documentation of administration of medication or medical food — for staff use');
    for (const m of (a.medications ?? [{ name: '' }])) {
      kv('Child’s name / medication or medical food', `${id.childFirst} ${id.childLast} / ${m.name || ''}`);
      ensure(30);
      const cols = [MX, MX + 90, MX + 160, MX + 240]; const heads = ['Date', 'Time', 'Dosage', 'Signature of person administering'];
      heads.forEach((h, i) => draw(h, cols[i] + 2, y, 8.5, { bold: true })); y -= 6;
      for (let r = 0; r < 12; r++) { ensure(18); page.drawRectangle({ x: MX, y: y - 14, width: PW - 2 * MX, height: 16, borderColor: col(GRAY), borderWidth: 0.4 }); for (const c of cols.slice(1)) page.drawLine({ start: { x: c, y: y + 2 }, end: { x: c, y: y - 14 }, thickness: 0.4, color: col(GRAY) }); y -= 16; }
      y -= 10;
    }
  }
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    page = p;
    page.drawLine({ start: { x: MX, y: 40 }, end: { x: PW - MX, y: 40 }, thickness: 0.4, color: col(GRAY) });
    page.drawText(`Confidential child record · ${reference}`, { x: MX, y: 28, size: 7.5, font: F.noto, color: col(GRAY) });
    const n = `Page ${i + 1} of ${pages.length}`; page.drawText(n, { x: PW - MX - F.noto.widthOfTextAtSize(n, 7.5), y: 28, size: 7.5, font: F.noto, color: col(GRAY) });
  });
  const bytes = await doc.save({ useObjectStreams: false });
  return { bytes, pageCount: pages.length, missingGlyphs: missing };
}
