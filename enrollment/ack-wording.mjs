// Frozen wording published BEFORE ack wording R4 (management decision 2026-12-06).
// The published website keeps showing this text until the R4 frontend is deployed, so the server must keep recording exactly this text
// for submissions that do not declare R4, and must keep printing it when it re-renders their PDFs. NEVER edit these strings.
// R3 differs from R4 in two places only: the electronic-signature acknowledgment (acks.esign) and the Parent Handbook answers (o['ag.handbook']),
// which in R3 fall back to the shared document options ("I received it" / "Not yet — please provide it").
export const R3_ESIGN = {
  "en": "I agree that my typed name or drawn signature is my legal electronic signature and has the same effect as a handwritten signature.",
  "es": "Acepto que mi nombre escrito o mi firma dibujada es mi firma electrónica legal y tiene el mismo efecto que una firma a mano.",
  "fr": "J’accepte que mon nom saisi ou ma signature dessinée constitue ma signature électronique légale, avec le même effet qu’une signature manuscrite.",
  "ar": "أوافق على أن اسمي المكتوب أو توقيعي المرسوم هو توقيعي الإلكتروني القانوني وله نفس أثر التوقيع بخط اليد.",
  "sw": "Ninakubali kwamba jina langu lililoandikwa au sahihi yangu niliyochora ni sahihi yangu ya kielektroniki ya kisheria na ina athari sawa na sahihi ya mkono."
};

// Revised-acknowledgment wording versions.
//   R3 (absent or declared by the published site): wording above.
//   R4: management decision 2026-12-06 — Parent Handbook answer states "received and reviewed"; the electronic-signature acknowledgment adds
//       the certification and the authorization to use the signature on the application and the Ohio DCY 01234 form.
export const ACK_WORDING_R3 = 'R3';
export const ACK_WORDING_R4 = 'R4';
export const ACK_WORDINGS = [ACK_WORDING_R3, ACK_WORDING_R4];

// Returns the dictionary a family actually saw: the dictionary itself for R4, the frozen R3 wording otherwise.
// Used wherever a stored application is evidenced or re-rendered, so historical records never print wording the family did not see.
export function ackDictionary(dictionary, lang, wording = ACK_WORDING_R3) {
  if (wording === ACK_WORDING_R4) return dictionary;
  const { ['ag.handbook']: _handbook, ...options } = dictionary.o ?? {};
  const { handbookHelp: _help, ...ui } = dictionary.ui ?? {};
  return { ...dictionary, ui, acks: { ...dictionary.acks, esign: R3_ESIGN[lang] ?? dictionary.acks.esign }, o: options };
}
export const wordingOf = value => value === undefined || value === null ? ACK_WORDING_R3 : ACK_WORDINGS.includes(value) ? value : null;
