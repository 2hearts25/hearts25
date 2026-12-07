// PDF 2 — Heart to Heart Enrichment Center internal enrollment records: center-specific questionnaire, authorizations and agreements.
// The Parent/Provider Contract is the final agreement section. Some of these records may also be requested during licensing or
// Step Up To Quality reviews, so they are retained and available to authorized staff.
import { printDcySupplement } from './pdf-dcy-supplement.mjs';
import { createKit } from './pdf-kit.mjs';
import { visibleAcks, adultPhone } from './core.mjs';
import { ackDocs, H2H } from './doc-map.mjs';
import { POLICIES, LATE_PICKUP, FORM_VERSION, LIVE_R4_CONTRACT, pendingSections, MEDIA_CONSENT_VERSIONS, CONSENT_WORDING, PRIOR_CONSENT_WORDING, ENGLISH_DOCUMENT_RECEIPT_VERSION, MULTILINGUAL_DOCUMENT_RECEIPT_VERSION, ENGLISH_HANDBOOK_RECEIPT, withdrawalEdition } from './agreements.mjs';
import { contractView, copayStatus } from './evidence.mjs';

export const H2H_TITLE = 'Heart to Heart Enrichment Center — Internal Enrollment Records';
export const h2hFilename = id => `H2H_${id}_Heart_to_Heart.pdf`;
export const CONTRACT_STATUS = 'IN EFFECT — approved by management 11/25/2026 and applies once signed and approved by the Director/Administrator. EXCEPT private-pay tuition: the “Payment of tuition” section (and any private-pay rates or private-pay late-payment fees) is NOT YET IN EFFECT and will be provided to the family for review and signature before it applies. No fee other than the late pickup charge and the PFCC copayment set by the county is in effect.';
export const ABSENCE_STATUS = 'APPROVED by management on 11/24/2026 — Absent Days and Attendance Policy as shown below (shown to the parent in full on the form, above the acknowledgment).';

const CAT = { 'insurance-front': 'Insurance card (front)', 'insurance-back': 'Insurance card (back)', immunization: 'Immunization record', 'physical-exam': 'Physical examination / medical statement', 'health-care-plan': 'Health care plan / doctor’s instructions', 'medication-authorization': 'Medication authorization', 'dietary-statement': 'Special-diet statement', custody: 'Custody / guardianship / court documents', pfcc: 'PFCC authorization or copayment notice', other: 'Other enrollment documents' };

export async function buildH2hPdf({ lib, fonts, schema, en, data, meta }) {
  const k = await createKit({ lib, fonts, schema, en, data, meta, doc: H2H, title: H2H_TITLE, short: 'Heart to Heart — Internal Enrollment Records', subtitle: 'Internal enrollment records' });
  const d = k.data;
  const pend = (id, v) => v === 'pending';
  k.newPage();
  k.bigTitle(H2H_TITLE, 'Center-specific application information, authorizations and agreements, prepared from the parent’s online application. Companion to the Ohio enrollment records with the same application ID.');
  k.banner('CONFIDENTIAL — internal center record. Retained for internal administration and, where applicable, licensing inspections and Step Up To Quality reviews.');
  const companion = meta.rendering?.classification === 'translation'
    ? `${meta.applicationId}-Ohio-Enrollment-Health-en.pdf` : `H2H_${meta.applicationId}_Ohio_Enrollment.pdf`;
  k.para(`Companion document: ${companion}. Items shown as PENDING are documents or approvals still outstanding.`, { size: 8.5, color: [0.36, 0.4, 0.48] });

  k.section(1, 'Child and parent identification');
  k.printFields({ ids: ['c.first', 'c.last', 'c.nick', 'c.dob', 'c.addr', 'c.city', 'c.state', 'c.zip', 'c.phone'] });
  k.sub('Parent / guardian 1'); k.printFields({ ids: ['p1.name', 'p1.rel', 'p1.cell', 'p1.email', 'p1.contactPath'] });
  k.sub('Parent / guardian 2'); if (d['p2.has'] === 'yes') k.printFields({ ids: ['p2.name', 'p2.rel', 'p2.cell', 'p2.email', 'p2.contactPath'] }); else k.kv('Second parent/guardian', 'None listed');
  k.printed.add('p2.has');
  k.section(2, 'Requested program and attendance schedule');
  k.printFields({ ids: ['c.program', 'c.start', 'c.days', 'c.from', 'c.to', 'c.schedule'] });
  k.section(3, 'PFCC or private-pay arrangement');
  k.printFields({ ids: ['c.payment'] });
  k.para('Payment arrangements are confirmed by management. No fee, tuition rate or deposit is stated or agreed in this application.', { size: 8.5, color: [0.36, 0.4, 0.48] });
  k.section(4, 'Family information questionnaire (JFS 01511)');
  k.printFields({ ids: ['f.immediate', 'f.homeLang', 'f.cultural', 'f.pets', 'f.prevCare', 'f.prevCareDesc'] });
  k.section(5, 'Household and family arrangements');
  k.printFields({ ids: ['f.household', 'f.arrangements', 'f.changes'] });
  k.section(6, 'Primary language and communication preferences');
  k.printFields({ ids: ['c.commLang', 'c.commLangOther'] });
  k.section(7, 'Child personality and behavior');
  k.printFields({ ids: ['pe.traits', 'pe.traitsOther', 'pe.more', 'pe.fears', 'pe.fearReaction', 'pe.angerTriggers', 'pe.comfort', 'pe.frustration', 'pe.negBehavior', 'pe.anxious', 'pe.excited', 'pe.expect', 'pe.helpful'] });
  k.section(8, 'Developmental information');
  k.printFields({ ids: ['pe.devInfo', 'pe.routines', 'h.devDelay', 'h.devDesc'] });
  k.section(9, 'Individual care requirements');
  k.printFields({ ids: ['h.allergy', 'h.allergyTypes', 'h.allergyDesc', 'h.allergyAction', 'h.chronic', 'h.chronicNeeds', 'h.chronicDesc', 'h.procedureDesc', 'h.meds', 'h.medsDesc', 'h.medsAtCare', 'h.diet', 'h.dietDesc', 'h.dietModified', 'h.avoid', 'h.accom', 'h.services', 'h.serviceProv'] });
  k.para('The state-required health record, health care plan status and immunization status are in the Ohio enrollment records.', { size: 8.5, color: [0.36, 0.4, 0.48] });
  k.section(10, 'Feeding preferences');
  k.printFields({ ids: ['fe.infant', 'fe.drinks', 'fe.amount', 'fe.fav', 'fe.dislike', 'fe.noFeed', 'fe.seat'] });
  k.section(11, 'Sleeping routines');
  k.printFields({ prefix: 'sl.' });
  k.section(12, 'Potty training and diapering');
  k.printFields({ prefix: 'po.' });
  k.para('Heart to Heart provides individualized diapering and toilet training support based on each child’s developmental needs. Diapers are checked regularly and changed immediately when wet or soiled (diapering and toilet training requirements: OAC 5180:2-12-23). No fixed changing interval is selected in this application.', { size: 8.5, color: [0.36, 0.4, 0.48] });
  if (meta.formVersion === FORM_VERSION) {
    const evidence = (meta.rendering?.agreementEvidence ?? meta.v130?.pickupEvidence)?.['pickup-authorization'];
    if (!evidence) throw new Error('Missing signed pickup authorization');
    k.section(13, en.ui.pickupTitle);
    k.kv('Pickup authorization version', evidence.version);
    for (const line of evidence.textEn.split('\n').slice(1)) k.para(line);
    k.printFields({ ids: ['pu', 'pu.restrict', 'pu.restrictText'] });
    if (d['pu.restrict'] === 'yes' || d['up.custody']?.length) k.banner(en.ui.pickupCustodyReview);
  } else {
    k.section(13, 'Authorized pickup list');
    k.printFields({ ids: ['pu.has', 'pu', 'pu.idAck', 'pu.restrict', 'pu.restrictText'] });
  }
  k.section(14, 'Routine school transportation authorization');
  k.printFields({ ids: ['c.schoolTransport', 'c.school', 'c.grade'] }); k.printFields({ prefix: 'st.' });
  if (d['c.schoolTransport'] !== 'yes') k.para('Routine school transportation was not requested.', { size: 9 });
  else k.kv('Authorization period', 'Valid for one academic school year from the date signed; must be renewed each school year (management decision 11/25/2026).');
  k.para('This is a REQUEST for transportation between the child’s school and the center only. The Director confirms whether it is available for the school and route; the application does not guarantee it. Routine transportation and field trip safety: OAC 5180:2-12-14.', { size: 8.5, color: [0.36, 0.4, 0.48] });
  k.para('Field trips are not covered by this application. Trip-specific permission is completed separately when a trip is scheduled.', { size: 8.5, color: [0.36, 0.4, 0.48] });
  k.section(15, 'Parent handbook acknowledgment');
  k.printFields({ ids: ['ag.handbook', 'ag.appendixC'], pendingIf: pend });
  k.section(16, 'Resources and community services acknowledgment');
  k.printFields({ ids: ['ag.resCommunity'], pendingIf: pend });
  k.section(17, 'Transitioning into the center');
  k.printFields({ ids: ['ag.transIn'], pendingIf: pend });
  k.section(18, 'Transitioning within the center');
  k.printFields({ ids: ['ag.transWithin'], pendingIf: pend });
  k.section(19, 'Transitioning out of the center');
  k.printFields({ ids: ['ag.transOut'], pendingIf: pend });
  if (!k.printFields({ ids: ['ag.staffReviewed'] })) k.kv('Administration review reported by parent', 'Pending / not reported', { pending: true });
  k.para('Administrator or designee: record which materials were reviewed and note remaining items. The parent signature records the answers provided.');
  k.signLine('Administrator or designee acknowledgment', 'Date');
  const captured = meta.rendering?.agreementEvidence;
  const printEvidence = (kind, text = captured?.[kind]?.textEn) => {
    for (const line of text.split('\n')) {
      if (line.startsWith('## ')) k.sub(line.slice(3));
      else k.para(line);
    }
  };
  const media = meta.v130?.agreements?.find(a => a.kind === 'media-consent' && (captured || MEDIA_CONSENT_VERSIONS.includes(a.version)));
  k.section(20, 'Internal photography consent');
  if (media) {
    if (captured) printEvidence('media-consent');
    else if (meta.v130.mediaTextEn) {
      for (const line of meta.v130.mediaTextEn.split('\n')) k.para(line);
    } else {
      k.sub(en.mediaConsent.title);
      for (const text of en.mediaConsent.paragraphs) k.para(text);
    }
    k.kv('Media authorization revision', media.version);
  }
  k.printFields({ ids: ['m.internal'] });
  k.kv('Consent wording', `English record. Signed with online form ${meta.formVersion}; the parent viewed it in ${meta.languageName || meta.language}.`);
  k.section(21, 'External marketing and photography consent');
  k.printFields({ ids: ['m.marketing'] });
  k.para('Marketing consent is optional and is never a condition of enrollment.', { size: 8.5, color: [0.36, 0.4, 0.48] });

  const v = meta.v130 || { documents: [], agreements: [] };
  const agr = kind => (v.agreements || []).find(a => a.kind === kind);
  // A regenerated record shows the identifiers the family signed under, never merely the current ones.
  const contractVersion = v.contractVersion || LIVE_R4_CONTRACT;
  const policy = withdrawalEdition(meta.language, contractVersion);
  const wording = v.consentVersions || (meta.v130 ? PRIOR_CONSENT_WORDING : CONSENT_WORDING);
  const docs = v.documents || [];
  const muted = { size: 8.5, color: [0.36, 0.4, 0.48] };

  k.section(22, 'Health insurance information (optional)');
  if (!k.printFields({ ids: ['ins.status', 'ins.plan', 'ins.member', 'ins.group', 'ins.holder', 'ins.holderRel', 'up.insFront', 'up.insBack'] })) k.kv('Health insurance', 'Not provided (optional — never a condition of enrollment)');
  k.para('Insurance identifiers are kept in this center record only (not in the Ohio enrollment record). No Social Security number is collected. Insurance card images are not embedded.', muted);

  k.section(23, 'Supporting documents uploaded with the application');
  if (!k.printFields({ ids: ['up.immun', 'up.physical', 'up.hcp', 'up.med', 'up.diet', 'up.custody', 'up.pfcc', 'up.other', 'd.separate'] })) k.kv('Uploaded files', 'None uploaded with the online application');
  if (docs.length) k.kv('Files received by the server', `${docs.length} (each stored encrypted; quarantined until staff review)`);
  k.para('Uploaded files are separate confidential records stored encrypted under this application ID; they are not embedded in this document and are not emailed. Authorized staff open them through the staff document page, where every access is logged. An upload is not a verified record until staff review it.', muted);

  k.section(24, 'Outstanding internal documentation');
  const receiptVersion = v.agreements?.find(a => a.kind === 'document-receipts')?.version;
  const newHandbook = receiptVersion === ENGLISH_DOCUMENT_RECEIPT_VERSION || receiptVersion === MULTILINGUAL_DOCUMENT_RECEIPT_VERSION;
  // D-02: name the edition actually recorded (R3 records the family's language); R1/R2 records read exactly as before.
  const handbookLanguage = receiptVersion === MULTILINGUAL_DOCUMENT_RECEIPT_VERSION
    ? v.agreements.find(a => a.kind === 'document-receipts')?.receipts?.find(r => r.documentId === 'H2H-01')?.documentLanguage : null;
  const handbookRevision = (newHandbook ? ENGLISH_HANDBOOK_RECEIPT.revision : 'v2.6') + (handbookLanguage ? ` (${handbookLanguage} edition)` : '');
  const items = [['ag.handbook', receiptVersion ? `Parent Handbook ${handbookRevision}` : 'Parent Handbook (coming soon — not yet issued)'], ['ag.appendixC', 'Ohio Licensing Appendix C'], ['ag.resCommunity', 'Community resources list'], ['ag.transIn', 'Transition into care information'], ['ag.transWithin', 'Transition within the center information'], ['ag.transOut', 'Transition out of care information']];
  for (const [id, name] of items) if (d[id] === 'pending') k.tick(`${name} — PENDING (parent asked that it be provided)`, false);
  if (d['ag.wt'] === 'noaccess') k.tick('Withdrawal and Termination Policy — PENDING: parent could not open it and asked for a copy; receipt NOT recorded', false);
  if (d['c.payment'] === 'pfcc') k.tick('PFCC copayment amount and due date — confirm in writing and obtain the parent’s acknowledgment (new revision)', false);
  if (!captured) for (const id of pendingSections()) k.tick(`Parent/Provider Contract — “${en.ct[id].title}” is NOT YET IN EFFECT; provide for review and signature once approved`, false);
  if (v.fin?.status === 'follow_up_needed') k.tick(`Payment source — FOLLOW-UP NEEDED by ${v.fin.followUpDue || '30 days after enrollment'}: no card information on file; ask the family for a payment source or alternative arrangement. No advance payment is required.`, false);
  if (d['d.separate'] === true) k.tick('Parent will provide some documents separately', false);

  k.section(25, 'Absent Days and Attendance Policy');
  if (captured) printEvidence('attendance');
  else {
    k.kv('Policy status', ABSENCE_STATUS);
    for (const key of ['absP1', 'absP2']) k.para(en.ui[key], { size: 9.5 });
    k.sub(en.ui.absH1); for (const key of ['absP3', 'absP4', 'absP5']) k.para(en.ui[key], { size: 9.5 });
    k.sub(en.ui.absH2); for (const key of ['absP6', 'absP7']) k.para(en.ui[key], { size: 9.5 });
    k.printFields({ ids: ['ag.absenceAck'] });
  }

  k.section(26, 'Withdrawal and Termination Policy acknowledgment');
  const withdrawalText = captured?.['withdrawal-termination']?.textEn || v.withdrawalTextEn;
  if (withdrawalText) printEvidence('withdrawal-termination', withdrawalText);
  else {
    k.kv('Policy', `${policy.title} — revision ${policy.revision}, effective ${policy.effectiveDate} (approved; published in the Parent Portal)`);
    if (policy.documentId) k.kv('Policy edition', `${policy.documentId} · ${policy.language} · ${policy.object} · SHA-256 ${policy.sha256}`);
    k.printFields({ ids: ['ag.wt'], pendingIf: (id, val) => val === 'noaccess' });
    k.kv('Acknowledgment status', d['ag.wt'] === 'ack' ? `Acknowledged at signing (${meta.submittedAtEastern || meta.submittedAt})` : 'NOT RECEIVED — receipt is not recorded; provide a copy', { pending: d['ag.wt'] !== 'ack' });
  }

  k.section(27, 'Policy revisions and agreement versions presented');
  k.kv('Online form version', meta.formVersion);
  k.kv('Parent/Provider Contract', captured ? contractVersion : `${contractVersion} — ${pendingSections().length ? 'partially in effect' : 'in effect'}`);
  k.kv('Absent Days and Attendance Policy', captured ? captured.attendance.version : `${agr('attendance')?.version || POLICIES.attendance.revision} (effective ${POLICIES.attendance.effectiveDate})`);
  k.kv('Withdrawal and Termination Policy', captured ? captured['withdrawal-termination'].version : `${policy.revision} (effective ${policy.effectiveDate})`);
  k.kv('Parent Handbook', receiptVersion ? `H2H-01 ${handbookRevision} — ${newHandbook ? 'effective prospectively upon delivery' : 'effective upon approval and delivery'}` : 'Coming soon — no revision issued');
  if (captured?.['document-receipts']) printEvidence('document-receipts');
  else if (v.receiptTextEn) for (const line of v.receiptTextEn.split('\n')) k.para(line);
  k.kv('Language of the agreements accepted', `${meta.languageName || meta.language}. This record prints the English source; the exact ${meta.languageName || meta.language} text the family accepted is retained, encrypted and unalterable, under this application ID.`);
  for (const a of v.agreements || []) k.kv(`Evidence — ${a.kind}`, `${a.version} · ${a.status} · SHA-256 ${String(a.sha256).slice(0, 16)}…`);

  // ---- the Parent/Provider Contract is the FINAL agreement section, immediately before the signatures ----
  k.section(28, 'Parent/Provider Contract');
  k.kv('Contract version', contractVersion);
  if (captured) printEvidence('contract');
  else {
    k.kv('Contract status', meta.contractStatus || CONTRACT_STATUS, { pending: pendingSections().length > 0 });
    const view = contractView(en, d, contractVersion);
    for (const sec of view.sections) {
      k.sub(`${sec.title} — ${sec.status === 'final' ? 'IN EFFECT' : 'NOT YET IN EFFECT'}`);
      if (sec.note) k.para(sec.note, muted);
      for (const para of sec.paragraphs) k.para(para, { size: 9.5, color: sec.status === 'final' ? undefined : [0.55, 0.2, 0.25] });
      if (sec.id === 'latePickup' && !LATE_PICKUP.active) k.para('No late pickup charge is in effect or enforceable under this contract version.', muted);
    }
    if (d['c.payment'] === 'pfcc') {
      k.sub('PFCC copayment agreement — information reported by the parent');
      k.printFields({ ids: ['pf.auth', 'pf.copay', 'pf.copayAmt', 'pf.dueDay', 'pf.ack'] });
      const cs = copayStatus(d);
      k.kv('Financial terms status', cs === 'parent_reported' ? 'PARENT-REPORTED amount — NOT confirmed by Heart to Heart; not an executed financial agreement' : cs === 'zero_reported' ? 'Parent reports a $0 copayment — NOT confirmed by Heart to Heart' : 'Copayment not yet determined — awaiting the county notice and confirmation', { pending: true });
      k.para('Heart to Heart does not calculate PFCC eligibility or copayments. When the amount and the mutually agreed due date are confirmed in writing, the family acknowledges them as a new, separately recorded revision; this signed application is never altered.', muted);
    }
    k.sub('Late pickup schedule and acknowledgment');
    k.kv('Schedule', 'After center closing at 6:00 PM: $10.00 for up to the first 10 minutes late, then $2.00 for each additional minute (examples: 10 min = $10.00, 15 min = $20.00, 30 min = $50.00). Applies to every family, including PFCC families. The only center-imposed charge for PFCC families.');
    k.printFields({ ids: ['lp.ack'] });
    k.kv('Late pickup acceptance', d['lp.ack'] === true ? `ACCEPTED ${meta.submittedAtEastern || meta.submittedAt} — agreement version ${contractVersion}; accepted with the electronic signature(s) shown below.` : 'NOT ACCEPTED — no late pickup charge may be applied.', { pending: d['lp.ack'] !== true });
    k.printFields({ ids: ['ag.contractAck'] });
  }
  const fin = v.fin || {};
  k.section(29, 'Financial information (optional) — payment source');
  if (captured && d['fin.choice'] !== 'provide') printEvidence('financial-information');
  k.kv('Collection status', ({ card_on_file: 'CARD INFORMATION ON FILE — stored separately in the restricted, encrypted financial record', follow_up_needed: 'NO CARD INFORMATION PROVIDED — follow-up needed', purged: 'Card information was provided and has since been purged under the retention policy', not_received: 'NOT RECEIVED' })[fin.status] || 'Not applicable', { pending: fin.status === 'follow_up_needed' || fin.status === 'not_received' });
  if (fin.status === 'card_on_file') {
    k.printFields({ ids: ['fin.choice', 'fin.consent'] });
    k.kv('Signed acknowledgment', `Consent to retain this card information recorded ${meta.submittedAtEastern || meta.submittedAt}, signed electronically below; agreement version ${contractVersion}.`);
  } else {
    k.printFields({ ids: ['fin.choice', 'fin.notice'] });
    if (fin.status === 'follow_up_needed') {
      if (!captured && d['fin.notice'] === 'continued') k.kv('Notice shown to the parent', 'You have not provided credit or debit card information. You may continue with your application. Please provide a payment source or establish an alternative payment arrangement within 30 days of enrollment. No advance payment is required. Do you wish to continue?');
      k.kv('Follow-up deadline', `${fin.followUpDue || '30 days after the confirmed enrollment date'} (30 days after the requested enrollment date; recalculate from the date the Director confirms)`, { pending: true });
      if (fin.intended) k.kv('Note', 'The parent entered card information but it could not be saved. Contact the parent.', { pending: true });
    }
  }
  k.para('This record never contains a security code (CVV), PIN or magnetic-stripe data, and never the full card number. This application did NOT process a payment, verify the card with a card network, or charge anything, and sets up no recurring billing. No advance payment is required. Heart to Heart will ask for the family’s separate written permission before any charge. Acceptance of the contract, permission to keep card information, and authorization of future charges are three separate things; only the first two are recorded here.', { size: 8.5, color: [0.36, 0.4, 0.48] });
  // ---- Communication Preferences and Authorization (COMMS) + optional monthly newsletter (NL). Printed in this document ONLY (the Ohio record is unchanged).
  // Consent contact data is kept in a separate private register; this is the record tied to the signed application. An unchecked box is NOT consent.
  const when = meta.submittedAtEastern || meta.submittedAt;
  k.section(30, 'Communication Preferences and Authorization');
  const adults = ['p1'].concat(d['p2.has'] === 'yes' ? ['p2'] : []);
  adults.forEach((p, i) => {
    k.sub(adults.length > 1 ? `Parent / guardian ${i + 1}: ${d[p + '.name'] || ''}` : `Parent / guardian: ${d[p + '.name'] || ''}`);
    const st = v => v === true ? 'AUTHORIZED' : v === false ? 'NOT AUTHORIZED (box not checked — not consent)' : 'NOT RECORDED (this question was not presented or not answered)';
    const ap = adultPhone(d, p);
    k.kv('Telephone and text message authorization', st(d[p + '.authTel']), { pending: d[p + '.authTel'] !== true });
    k.kv('Applies to telephone number', ap ? `${ap.number} (entered as ${ap.type === 'mobile' ? 'a cell/mobile number — the only kind usable for future automated texts' : ap.type === 'home' ? 'a home number' : 'a work number'})` : 'No valid telephone number entered');
    k.kv('Operational email authorization', st(d[p + '.authEmail']), { pending: d[p + '.authEmail'] !== true });
    k.kv('Applies to email address', d[p + '.email'] || 'No email address entered');
    k.kv(`Emergency email notifications (${wording.emergency})`, d[p + '.emergencyOptOut'] === true ? 'EXPLICIT OPT-OUT — use alternative contact method for emergency notices' : d[p + '.emergencyOptOut'] === false ? 'NO NEW OPT-OUT — default eligible; previous opt-outs remain in effect' : 'NOT RECORDED — default eligible; previous opt-outs remain in effect');
    if (typeof d[p + '.emergencyOptOut'] === 'boolean') k.printed.add(p + '.emergencyOptOut');
    if (typeof d[p + '.authTel'] === 'boolean') k.printed.add(p + '.authTel'); if (typeof d[p + '.authEmail'] === 'boolean') k.printed.add(p + '.authEmail');
  });
  const nlc = d['nl.choice'];
  k.printFields({ ids: ['nl.choice'] });
  k.kv(`Monthly newsletter preference (${wording.newsletter}, optional, separate from the above)`, nlc === 'yes' ? 'SUBSCRIBED to the monthly newsletter' : nlc === 'no' ? 'DECLINED — not subscribed' : 'NO SELECTION — treated as no newsletter consent');
  k.kv('Recorded (authorization date and time)', when);
  k.kv('Source', 'Online enrollment application (form ' + meta.formVersion + '), recorded with the electronic signature(s) below');
  k.kv('Application language', meta.languageName || meta.language);
  k.kv('Consent wording versions', `${wording.comms} (telephone/text, email) · ${wording.newsletter} (newsletter)`);
  if (captured?.communications) printEvidence('communications');
  else {
  k.para(en.comms.tel + ' ' + en.comms.telNote, { size: 8.5, color: [0.36, 0.4, 0.48] });
  k.para(en.comms.mail, { size: 8.5, color: [0.36, 0.4, 0.48] });
  k.para(en.ui.cmEmergencyLead + ' ' + en.comms.emergency, { size: 8.5, color: [0.36, 0.4, 0.48] });
  k.para(en.nl.heading + ' — ' + en.nl.lead + ' ' + en.nl.note, { size: 8.5, color: [0.36, 0.4, 0.48] });
  }
  k.para('Authorization may be changed or withdrawn by contacting the Director; every change is kept in a private consent history. Declining optional communications does not affect enrollment, eligibility or care, and essential care and safety communications are separate from newsletter preferences. No automated text messaging is active.', { size: 8.5, color: [0.36, 0.4, 0.48] });
  const acked = new Set(meta.acks || []);
  k.section(null, 'Signing acknowledgments, electronic signatures and administrator fields');
  for (const a of visibleAcks(d, schema)) if (ackDocs[a.id].includes(H2H) && (a.id !== 'authority' || acked.has(a.id))) {
    k.tick(meta.rendering?.signedAcks.get(a.id) ?? en.acks[a.id], acked.has(a.id));
  }
  await k.signatures();
  k.kv('Administrator approval', 'PENDING — the contract and enrollment are not final until the Director/Administrator reviews this application and signs below.', { pending: true });
  k.signLine('Administrator / designee signature (Heart to Heart)', 'Date');
  k.para('Electronic signature agreement: each signer agreed that a typed name or a drawn signature is their legal electronic signature with the same effect as a handwritten signature. Application data was transmitted over HTTPS and is stored encrypted.', { size: 8.5, color: [0.36, 0.4, 0.48] });
  if (meta.dcy01234 === true) printDcySupplement(k, { schema, en, meta });
  return k.finish();
}
