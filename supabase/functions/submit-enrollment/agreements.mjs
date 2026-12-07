// Single source of truth for the agreements presented in the enrollment form: versions, effective dates and the status of every
// Parent/Provider Contract section. Wording lives in enrollment/i18n/*.mjs (key `ct`); this file decides what is final,
// what is pending and what is switched on. Changing a status or a term here is a management decision: record it in
// docs/MANAGEMENT_DECISIONS.md and bump CONTRACT.version, so the signed evidence of earlier applications never changes meaning.
//
// Section status:
//   'final'   — in effect for families who sign this version. Only used where the content is (a) a management-approved policy,
//               (b) a requirement of current Ohio rules restated without discretion, or (c) the already approved e-signature method.
//   'pending' — NOT in effect. The family sees the section title and a clear "not in effect, will be provided for review and
//               signature" notice; no draft wording, amount or deadline is shown or agreed.

export const PRIOR_FORM_VERSION = '1.3.0-E2';
export const FORM_VERSION = '1.3.0-E3';
export const PICKUP_AUTHORIZATION_VERSION = 'PICKUP-R1';
export const MEDIA_CONSENT_VERSION = 'MEDIA-R2';
// Every media-consent revision whose stored evidence the PDF may print. The English wording is the same in R1 and R2.
export const MEDIA_CONSENT_VERSIONS = ['MEDIA-R1', MEDIA_CONSENT_VERSION];
// December 1, 2026: translated (es/fr/ar/sw) consent and agreement wording changed, so each affected identifier moved on.
// Stored evidence keeps the identifier, hash and exact text it was signed under and is never rewritten.
export const ACKNOWLEDGMENT_WORDING = 'R2';
// Wording R4 (management decision 2026-12-06): handbook "received and reviewed" + e-signature certification/authorization. See ack-wording.mjs.
// The server records R4 only for submissions that declare it; the published R3 site keeps working unchanged.
export const CONSENT_WORDING = { comms: 'COMMS-1.1', emergency: 'EM-1.1', newsletter: 'NL-1.1' };
// Applications stored before consent identifiers were saved with the application were signed under these.
export const PRIOR_CONSENT_WORDING = { comms: 'COMMS-1.0', emergency: 'EM-1.0', newsletter: 'NL-1.0' };

export const LIVE_R4_CONTRACT = 'PPC-2026.12-R4';
const withdrawal = { id: 'withdrawal-and-termination', title: 'Withdrawal and Termination Policy', revision: 'v1.1', effectiveDate: '2026-12-01' };
const withdrawalFiles = {
  'en': ['Withdrawal and Termination.pdf', 'dfa3317b117ddbf9956382375258345876ba466f32f57e20030bdd3123c8b5c0'],
  'es': ['Withdrawal and Termination Spanish.pdf', '2ea7a549c51dc8d0b390f31533354a38883d44bc3c36fa95599f548705bb6fb0'],
  'fr': ['Withdrawal and Termination French.pdf', '31ae21d8e733fb1f5b36b567b2da4867a42bc617a8d146d3460f802d0ab9dfc1'],
  'ar': ['Withdrawal and Termination Arabic.pdf', '3958dfd9d959e34ee95c30fd1e807f349823998d00151ef7b063332b78f72f0e'],
  'sw': ['Withdrawal and Termination swahili.pdf', 'a566c8ab44ed6a52fd23f833a174b7d10a4d8a3cbc325f847b9912ca0a0e409d'],
};

export function withdrawalEdition(lang, contractVersion = CONTRACT.version) {
  if (contractVersion !== CONTRACT.version) return withdrawal;
  const [object, sha256] = withdrawalFiles[lang];
  return { ...withdrawal, documentId: 'H2H-07', revision: 'v1.2', language: lang === 'en' ? 'en-US' : lang, object, sha256 };
}

export const POLICIES = {
  attendance: { id: 'attendance', title: 'Absent Days and Attendance Policy', revision: 'approved 2026-11-24 (wording R2)', effectiveDate: '2026-11-24', approvedBy: 'Management, 11/24/2026' },
  handbook: { id: 'parent-handbook', title: 'Parent Handbook', revision: 'v2.6', effectiveDate: null, status: 'upon-approval-and-delivery' },
};

export const DOCUMENT_RECEIPT_VERSION = 'FAMILY-DOCS-2026.12-R1';
export const DOCUMENT_RECEIPTS = [
  {"field":"ag.handbook","id":"parent-handbook","documentId":"H2H-01","revision":"v2.6","effectiveDate":null,"asset":"heart-to-heart-parent-handbook-v2.6.pdf","sha256":"914707a33c1eb6c23999b86420ef6ddf28165c4ac73b82642dc079210b281157"},
  {"field":"ag.appendixC","id":"ohio-licensing-appendix-c","documentId":"5180:2-12-07 Appendix C","revision":"2026-07-01","effectiveDate":"2026-07-01","asset":"ohio-licensing-appendix-c.pdf","sha256":"7348ee495f09b33cd850aac8685c599eec9d54139c09c554342e2b4e91ad3df4"},
  {"field":"ag.resCommunity","id":"community-resources","documentId":"H2H-02","revision":"v1.1","effectiveDate":"2026-12-01","asset":"community-resources-v1.1.pdf","sha256":"04bf7ac6dab691d8778c4583a2829d17b5d2cca816d14fb1420bad526c850b02"},
  {"field":"ag.transIn","id":"transition-into-center","documentId":"H2H-03","revision":"v1.1","effectiveDate":"2026-12-01","asset":"transition-into-center-v1.1.pdf","sha256":"54034e283a74de5edc61e73731d81e6b264f508f1e3401aa1e166d8dea92e4e9"},
  {"field":"ag.transWithin","id":"transition-within-center","documentId":"H2H-04","revision":"v1.2","effectiveDate":"2026-12-01","asset":"transition-within-center-v1.2.pdf","sha256":"da3b19b21cda56263ad3c0bc8d720dc5729ed49e1365ee52a1a315d37e13fcbb"},
  {"field":"ag.transOut","id":"transition-out-of-center","documentId":"H2H-05","revision":"v1.1","effectiveDate":"2026-12-01","asset":"transition-out-of-center-v1.1.pdf","sha256":"065a9abd19db456884963ebca3a9402ec76a09557afd437c447984c93e2d0901"},
];

export const ENGLISH_DOCUMENT_RECEIPT_VERSION = 'FAMILY-DOCS-2026.12-R2';
export const ENGLISH_HANDBOOK_RECEIPT = {
  ...DOCUMENT_RECEIPTS[0],
  revision: 'v2.7',
  asset: 'heart-to-heart-parent-handbook-v2.7.pdf',
  sha256: 'dd1600d9a45d5825dd5d5ebb71a8e3c5bbf9da34c67f975354eb8c356e47c1da',
};

// D-02 (2026-12-06): R3 records the Parent Handbook v2.7 edition in the applicant's own language. R1 and R2 are never changed,
// so applications already submitted keep exactly the receipt they were given. The translated editions are the published
// Supabase objects (public "Family docs" bucket); their checksums were read from the live objects on 2026-12-06.
export const MULTILINGUAL_DOCUMENT_RECEIPT_VERSION = 'FAMILY-DOCS-2026.12-R3';
export const HANDBOOK_V27_EDITIONS = {
  en: { documentLanguage: 'en-US', asset: ENGLISH_HANDBOOK_RECEIPT.asset, sha256: ENGLISH_HANDBOOK_RECEIPT.sha256 },
  es: { documentLanguage: 'es', object: 'Parent Handbook Spanish.pdf', sha256: 'a8f4a7dd5d61ef163692e6db26b00034a5077a26d12a625b8702ec38883c9897' },
  fr: { documentLanguage: 'fr', object: 'Parent Handbook French.pdf', sha256: 'efc31ad290fce14441dfa7aa8642a56cc7ae9421f919bc68e53d1df7a7941dcf' },
  ar: { documentLanguage: 'ar', object: 'Parent Handbook Arabic.pdf', sha256: '363c7fc1919f2628a12782582b4ed764a79be331bf3fe9f9f379ed50a683cbea' },
  sw: { documentLanguage: 'sw', object: 'Parent Handbook Swahili.pdf', sha256: '229618f00f262b7ce04f826d5b538e5069dd66c93737715f4e7844c962354637' },
};
export const DOCUMENT_RECEIPT_VERSIONS = [DOCUMENT_RECEIPT_VERSION, ENGLISH_DOCUMENT_RECEIPT_VERSION, MULTILINGUAL_DOCUMENT_RECEIPT_VERSION];
export function handbookReceipt(lang) {
  const { asset, object, ...edition } = HANDBOOK_V27_EDITIONS[lang] ?? HANDBOOK_V27_EDITIONS.en;
  const { asset: _englishAsset, ...base } = ENGLISH_HANDBOOK_RECEIPT;
  return { ...base, ...edition, ...(asset ? { asset } : { object }) };
}
export function documentReceipts(version, lang = 'en') {
  if (version === MULTILINGUAL_DOCUMENT_RECEIPT_VERSION) return [handbookReceipt(lang), ...DOCUMENT_RECEIPTS.slice(1)];
  return version === ENGLISH_DOCUMENT_RECEIPT_VERSION
    ? [ENGLISH_HANDBOOK_RECEIPT, ...DOCUMENT_RECEIPTS.slice(1)]
    : DOCUMENT_RECEIPTS;
}

export const CONTRACT = {
  id: 'parent-provider-contract',
  version: 'PPC-2026.12-R5',   // H2H-07 v1.2 and localized acknowledgment evidence
  basis: 'Heart to Heart paper Parent/Provider Contract (supplied 11/25/2026), approved policies, and current Ohio PFCC rules',
  // Order = order shown to the family and printed in the Heart to Heart PDF. The contract is the LAST step of the application.
  sections: [
    { id: 'parties', status: 'final' },            // enrollment arrangements (paper: "Registration" and "Signature to Agreement"), no PFCC advance payment/fees
    { id: 'responsibilities', status: 'final' },   // parent and provider responsibilities (paper: "Signature to Agreement")
    { id: 'attendance', status: 'final', policy: 'attendance' },
    { id: 'pfcc', status: 'final', law: ['OAC 5180:6-1-05', 'OAC 5180:6-1-09', 'OAC 5180:6-1-10'] },
    { id: 'copayDelinquency', status: 'final', law: ['OAC 5180:6-1-05(K)', 'OAC 5180:6-1-09(H)'] },
    { id: 'payment', status: 'pending' },          // private-pay tuition: DEFERRED by management (no rate, schedule or deadline is published or agreed)
    { id: 'lateFees', status: 'final' },           // no late-payment fee for PFCC care (management 11/25/2026); private-pay late fees wait for private-pay tuition
    { id: 'latePickup', status: 'final', config: 'latePickup' },
    { id: 'otherFees', status: 'final' },          // only the late pickup charge is authorized; accepted forms of payment from the paper contract
    { id: 'withdrawal', status: 'final', policy: 'withdrawal' },
    { id: 'esign', status: 'final' },
    { id: 'admin', status: 'final' },
  ],
};

// Late pickup: ACTIVE (management 11/25/2026). The schedule is the paper Parent/Provider Contract, item 6: "$10.00 for up to 10 minutes,
// and $2.00 per minute thereafter". Management confirmed that the charge starts after center closing. The paper contract does NOT define a grace period, a payment deadline, a cap
// or exceptions; none is invented here (docs/MANAGEMENT_DECISIONS.md lists them for confirmation). It applies to PFCC families too:
// OAC 5180:6-1-10(M)(1) permits a late fee for a PFCC family only under a signed agreement, which the dedicated acknowledgment is.
export const LATE_PICKUP = {
  active: true,
  source: 'Paper Parent/Provider Contract, item 6; management 11/25/2026',
  paperTerms: { firstBlockMinutes: 10, firstBlockCents: 1000, perMinuteAfterCents: 200 },
  pickupDeadline: "center_closing_time", closingTime: "18:00", graceMinutes: null, capCents: null, paymentDeadline: null, exceptions: null, // not defined on paper: none applied
  appliesToPfcc: true,
};
// Fee for a pickup `minutes` whole minutes late (0 = on time). Used by tests to verify the printed schedule and examples.
export const latePickupFeeCents = (minutes, t = LATE_PICKUP.paperTerms) => minutes <= 0 ? 0 : t.firstBlockCents + Math.max(0, minutes - t.firstBlockMinutes) * t.perMinuteAfterCents;

// Financial information (optional step after the contract; management 11/25/2026): the family MAY enter a credit or debit card
// (name, number, expiry, billing address/ZIP, explicit consent to retain). NEVER a CVV, PIN or magnetic-stripe data. This release does
// NOT process payments, authorize or verify cards, charge anything, or bill repeatedly. Live collection is OFF (feature flag
// `financial_card_collection`) until the payment-card security checklist in docs/RELEASE_1_3_0_ENROLLMENT_COMPLETION.md is verified.
export const PAYMENT_FOLLOW_UP_DAYS = 30; // "within 30 days of enrollment"
export const FINANCIAL = { followUpDays: PAYMENT_FOLLOW_UP_DAYS, collectsCvv: false, processesPayments: false, chargesAuthorized: false, flag: 'financial_card_collection' };

// Private-pay pricing is out of scope for this release: no rate is published or agreed online.
export const PRIVATE_PAY = { active: false };

// Server-side switches mirrored into schema.cfg so the same conditions run in the browser and on the server.
export const CFG = { latePickup: LATE_PICKUP.active, privatePay: PRIVATE_PAY.active };

export const contractStatus = () => (CONTRACT.sections.every(s => s.status === 'final') ? 'final' : 'partial');
export const pendingSections = () => CONTRACT.sections.filter(s => s.status !== 'final').map(s => s.id);
