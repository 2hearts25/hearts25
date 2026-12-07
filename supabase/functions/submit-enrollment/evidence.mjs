// Builds the exact agreement text presented to a family (in their language AND in English) for the versioned enrollment form.
// The SAME function renders the contract on screen (app.js) and builds the signed evidence on the server, so the stored text
// is the text the parent saw. The server stores it encrypted with a SHA-256 hash; it is never regenerated for an old application.
import { ACK_WORDING_R4 } from './ack-wording.mjs';
import { ACKNOWLEDGMENT_WORDING, CONSENT_WORDING, CONTRACT, documentReceipts, DOCUMENT_RECEIPT_VERSION, LIVE_R4_CONTRACT, MEDIA_CONSENT_VERSION, PICKUP_AUTHORIZATION_VERSION, POLICIES, withdrawalEdition } from './agreements.mjs';

// Structured view of the contract for one language: used by the browser to render and by the server to record.
export function contractView(L, data, version = CONTRACT.version) {
  const pfcc = data['c.payment'] === 'pfcc';
  const priorHandbook = version !== CONTRACT.version && version !== LIVE_R4_CONTRACT;
  return {
    title: L.ct.title,
    version,
    sections: CONTRACT.sections.map(s => ({
      id: s.id, status: s.status,
      title: L.ct[s.id].title,
      label: s.status === 'final' ? L.ui.ctFinal : L.ui.ctPending,
      paragraphs: s.status !== 'final' ? [L.ui.ctPendingNote]
        : s.id === 'responsibilities' && priorHandbook && L.ct[s.id].legacyHandbook
          ? [...L.ct[s.id].p.slice(0, -1), L.ct[s.id].legacyHandbook]
          : s.id === 'withdrawal' && version === CONTRACT.version
            ? L.ct.withdrawal.p.map(text => text.replace('v1.1', withdrawalEdition('en', version).revision))
            : [...L.ct[s.id].p],
      note: (s.id === 'pfcc' || s.id === 'copayDelinquency') && !pfcc ? L.ui.ctNotPfcc : null,
    })),
  };
}

const lines = v => [`${v.title} — ${v.version}`, ...v.sections.flatMap(s => [`## ${s.title} [${s.label}]`, ...(s.note ? [s.note] : []), ...s.paragraphs])].join('\n');
const choice = (L, id, v) => (v === undefined ? '' : `${L.f[id]}: ${typeof v === 'boolean' ? (v ? L.ui.yes : L.ui.no) : (L.o[id]?.[v] ?? L.o._?.[v] ?? v)}`);

export function documentReceiptEvidence({ L, EN, data, acks, lang, acknowledgedAt, version = DOCUMENT_RECEIPT_VERSION, ackWording }) {
  const receipts = documentReceipts(version, lang).map(({ field, documentId, revision, effectiveDate, sha256, documentLanguage = 'en-US' }) => {
    const received = data[field] === 'received' && acks.includes('receipts');
    return {
      field, documentId, revision, effectiveDate, sha256, documentLanguage,
      status: received ? 'parent_reported_received' : 'pending',
      deliveredAt: null,
      acknowledgedAt: received ? acknowledgedAt : null,
    };
  });
  const row = (X, r) => `${choice(X, r.field, r.status === 'pending' ? 'pending' : 'received')} — ${r.documentId} · ${r.revision} · ${r.documentLanguage} · SHA-256 ${r.sha256}`;
  // R3 (published wording): one edition note, then every row. R4: the Parent Handbook shows its own approved helper instead of the
  // edition note ("Choose Received..." no longer fits its answers); the edition note still precedes the other documents.
  const render = X => ackWording === ACK_WORDING_R4
    ? [...receipts.filter(r => r.field === 'ag.handbook').flatMap(r => [X.ui.handbookHelp, row(X, r)]),
       X.ui.receiptEdition, ...receipts.filter(r => r.field !== 'ag.handbook').map(r => row(X, r))].join('\n')
    : [X.ui.receiptEdition, ...receipts.map(r => row(X, r))].join('\n');
  return { kind: 'document-receipts', version, language: lang, ...(ackWording === ACK_WORDING_R4 ? { ackWording } : {}),
    status: receipts.some(r => r.status === 'pending') ? 'follow_up_required' : 'parent_reported_received',
    text: render(L), textEn: render(EN), receipts };
}

export function pickupAuthorizationEvidence({ L, EN, data, lang, listSha256 }) {
  const text = dictionary => [dictionary.ui.pickupTitle, ...dictionary.pickup.introduction, dictionary.ui.pickupAuthorization,
    ...(data['pu.none'] === true ? [dictionary.f['pu.none']] : []), 'SHA-256 ' + listSha256].join('\n');
  return { kind: 'pickup-authorization', version: PICKUP_AUTHORIZATION_VERSION, language: lang, status: 'accepted', text: text(L), textEn: text(EN) };
}

// Returns one record per agreement. `text` = family language, `textEn` = English source of the same agreement.
export function agreementTexts({ L, EN, data, acks = [], lang, ackWording, mediaVersion, contractVersion = CONTRACT.version, captureCommunications = false, cardProvided = false }) {
  const both = fn => ({ text: fn(L), textEn: fn(EN) });
  const pfcc = data['c.payment'] === 'pfcc';
  const contract = both(X => [lines(contractView(X, data, contractVersion)),
    ...(pfcc ? [`## ${X.ui.pfHeading}`, ...['pf.auth', 'pf.copay', 'pf.copayAmt', 'pf.dueDay', 'pf.ack'].map(id => choice(X, id, data[id])).filter(Boolean)] : []),
    ...(data['lp.ack'] !== undefined ? [choice(X, 'lp.ack', data['lp.ack'])] : []),
    choice(X, 'ag.contractAck', data['ag.contractAck'])].join('\n'));
  const policy = withdrawalEdition(lang, contractVersion);
  const identity = 'documentId' in policy
    ? `${policy.documentId} · ${policy.revision} · ${policy.language} · ${policy.object} · SHA-256 ${policy.sha256}`
    : null;
  const wt = both(X => [
    X.ui.wtHeading, X.ui.wtMeta.replace('{r}', policy.revision).replace('{d}', policy.effectiveDate),
    ...(identity ? [identity, X.ui.wtLead, X.ui.wtHelp] : []),
    `${X.f['ag.wt']}: ${X.o['ag.wt'][data['ag.wt']] ?? ''}`,
  ].join('\n'));
  const att = both(X => [X.ui.absenceTitle, X.ui.absP1, X.ui.absP2, X.ui.absH1, X.ui.absP3, X.ui.absP4, X.ui.absP5, X.ui.absH2, X.ui.absP6, X.ui.absP7, choice(X, 'ag.absenceAck', data['ag.absenceAck'])].join('\n'));
  // Keep signed consent evidence apart from the restricted card details.
  const provided = data['fin.choice'] === 'provide' && cardProvided;
  const fin = both(X => provided
    ? [X.steps.financial, `${X.f['fin.choice']}: ${X.o['fin.choice'].provide}`, choice(X, 'fin.consent', data['fin.consent'])].join('\n')
    : [X.steps.financial, X.ui.finNoticeP1, X.ui.finNoticeP2, `${X.f['fin.choice']}: ${X.o['fin.choice'].skip}`, `${X.f['fin.notice']}: ${X.o['fin.notice'].continued}`].join('\n'));
  const media = both(X => [X.mediaConsent.title, ...X.mediaConsent.paragraphs,
    ...['m.internal', 'm.marketing'].map(id => choice(X, id, data[id])), X.acks.media].join('\n'));
  const ack = both(X => acks.map(a => '[x] ' + X.acks[a]).join('\n'));
  const communications = () => both(X => [
    ...['cmHeading', 'cmLead', 'cmLead2', 'cmTelHeading', 'cmTelNote', 'cmMailHeading', 'cmEmergencyHeading', 'cmEmergencyLead'].map(key => X.ui[key]),
    ...['p1', ...(data['p2.has'] === 'yes' ? ['p2'] : [])].flatMap((parent, index) =>
      ['authTel', 'authEmail', 'emergencyOptOut'].map(field => {
        const value = data[`${parent}.${field}`];
        return typeof value === 'boolean' ? `${index + 1} · ${choice(X, 'p1.' + field, value)}` : '';
      })),
    X.nl.heading, X.nl.lead, X.nl.note, choice(X, 'nl.choice', data['nl.choice']),
    ...['cmPrefHeading', 'cmPref1', 'cmPref2', 'cmPref3'].map(key => X.ui[key]),
  ].filter(Boolean).join('\n'));
  return [
    { kind: 'contract', version: contractVersion, language: lang, status: CONTRACT.sections.every(s => s.status === 'final') ? 'final' : 'partial', ...contract },
    { kind: 'withdrawal-termination', version: policy.revision, language: lang, status: data['ag.wt'] === 'ack' ? 'acknowledged' : 'not_received', ...wt, ...(identity ? { document: policy } : {}) },
    { kind: 'financial-information', version: contractVersion, language: lang, status: provided ? 'card_provided_consented' : data['fin.notice'] === 'continued' ? 'no_card_acknowledged' : 'not_received', ...fin },
    { kind: 'attendance', version: POLICIES.attendance.revision, language: lang, status: data['ag.absenceAck'] === true ? 'acknowledged' : 'not_acknowledged', ...att },
    ...(mediaVersion === MEDIA_CONSENT_VERSION && acks.includes('media')
      ? [{ kind: 'media-consent', version: MEDIA_CONSENT_VERSION, language: lang, status: 'choices_recorded', ...media }] : []),
    ...(captureCommunications ? [{ kind: 'communications', version: Object.values(CONSENT_WORDING).join('/'),
      language: lang, status: 'choices_recorded', ...communications() }] : []),
    { kind: 'acknowledgments', version: 'form ' + (data.__formVersion || '') + ' (wording ' + (ackWording === ACK_WORDING_R4 ? ACK_WORDING_R4 : acks.includes('authority') ? 'R3' : ACKNOWLEDGMENT_WORDING) + ')', language: lang, status: 'accepted', ...ack },
  ];
}

// Individual financial terms as reported in the application (never "confirmed" at submission).
export function reportedTerms(data) {
  if (data['c.payment'] !== 'pfcc') return { payment_type: data['c.payment'] ?? null, pfcc_status: null, copay_cents: null, copay_source: 'none', due_day: null, status: 'not_applicable' };
  const amt = data['pf.copay'] === 'amount' ? Math.round(Number(String(data['pf.copayAmt']).replace(/[$\s]/g, '')) * 100) : data['pf.copay'] === 'zero' ? 0 : null;
  return { payment_type: 'pfcc', pfcc_status: data['pf.auth'] ?? null, copay_cents: Number.isFinite(amt) ? amt : null, copay_source: amt === null ? 'none' : 'parent_reported', due_day: data['pf.dueDay'] ?? null, status: amt === null ? 'awaiting_confirmation' : 'parent_reported' };
}
export const copayStatus = data => data['c.payment'] !== 'pfcc' ? 'not_pfcc' : data['pf.copay'] === 'amount' ? 'parent_reported' : data['pf.copay'] === 'zero' ? 'zero_reported' : 'unknown';

// Payment-source status used in the PDF, management email and follow-up logic. Never "verified": this release verifies nothing with a card network.
export const paymentStatus = (data, hasCard) => hasCard ? 'card_on_file' : data['fin.notice'] === 'continued' ? 'follow_up_needed' : 'not_received';
