import { docsOf } from './doc-map.mjs';

// Explicit allowlist. Any new text field must be classified before translation can process it.
const translatable = new Set([
  'c.commLangOther', 'p1.reach', 'p2.reach', 'pu.restrictText', 'pu.relationshipOther',
  'h.allergyDesc', 'h.chronicDesc', 'h.procedureDesc', 'h.devDesc', 'h.medsDesc',
  'h.dietDesc', 'h.avoid', 'h.history', 'h.other', 'h.accom', 'tp.instructions',
  'd.conscienceVaccines', 'd.conscienceText', 'f.immediate', 'f.household', 'f.homeLang',
  'f.arrangements', 'f.changes', 'f.cultural', 'f.pets', 'f.prevCareDesc', 'pe.traitsOther',
  'pe.more', 'pe.fearReaction', 'pe.angerTriggers', 'pe.fears', 'pe.comfort', 'pe.frustration',
  'pe.negBehavior', 'pe.devInfo', 'pe.routines', 'pe.anxious', 'pe.excited', 'pe.expect',
  'pe.helpful', 'fe.infant', 'fe.amount', 'fe.fav', 'fe.dislike', 'fe.noFeed', 'sl.nap',
  'sl.trouble', 'sl.mood', 'sl.comfort', 'po.method', 'po.assist', 'po.signs', 'po.care',
  'et.denyAction', 'st.exit', 'ag.staffReviewed',
]);

// These may contain dose, custody, care or emergency instructions, regardless of site locale.
const reviewRequired = /^(?:pu\.restrictText$|h\.|tp\.|d\.conscience|f\.(?:arrangements|cultural)$|fe\.|po\.care$|et\.|st\.exit$)/;
const contact = /^(?:c\.(?:addr|city|state|zip)$|p[12]\.(?:addr|city|state|zip|workAddr|workCity)$|ec\.(?:city|state|other)$|h\.prov(?:Addr|City|State)$|st\.addr$)/;
const identity = /^(?:c\.(?:first|last|nick|school|grade)$|p[12]\.(?:name|rel|workName)$|(?:ec|pu)\.(?:name|rel)$|pu\.(?:first|last)$|h\.provName$|h\.serviceProv$|ins\.(?:plan|member|group|holder|holderRel)$|st\.(?:school|teacher|room|parentName)$)/;

function classification(id, type) {
  if (['checks', 'radio', 'select'].includes(type)) return 'structured-enumeration';
  if (type === 'check') return 'boolean-or-acknowledgment';
  if (type === 'upload') return 'supporting-document-reference';
  if (type === 'rep') return 'repeated-record';
  if (['date', 'time'].includes(type) || ['sl.bed', 'sl.wake'].includes(id)) return 'date-or-time';
  if (['email', 'tel'].includes(type) || contact.test(id)) return 'contact-information';
  if (identity.test(id)) return 'protected-identity-information';
  if (id === 'pf.copayAmt') return 'numeric-value';
  if (translatable.has(id)) return 'translatable-free-text';
  throw new Error(`Unclassified enrollment field: ${id} (${type})`);
}

function fieldEntry(field, step, parent) {
  const id = parent ? `${parent.id}.${field.id}` : field.id;
  const category = classification(id, field.t);
  return {
    id, step: step.id, type: field.t, classification: category, documents: docsOf(parent?.id ?? id),
    repeatedRecord: parent?.id ?? null, optionCodes: field.o ?? [],
    condition: field.s ?? null, parentCondition: parent?.s ?? null, stepCondition: step.s ?? null,
    requiresReview: category === 'translatable-free-text' && reviewRequired.test(id),
  };
}

export function fieldInventory(schema) {
  return schema.steps.flatMap(step => step.fields.flatMap(field => [
    fieldEntry(field, step),
    ...(field.t === 'rep' ? field.f.map(child => fieldEntry(child, step, field)) : []),
  ]));
}

export function verifyDictionaryMappings(inventory, dictionaries) {
  for (const [locale, dictionary] of Object.entries(dictionaries)) {
    for (const field of inventory) {
      if (field.type === 'rep') continue;
      const key = field.id === 'p2.has' ? field.id : field.id.replace(/^p2\./, 'p1.');
      if (!dictionary.f[key]) throw new Error(`Missing ${locale} field dictionary entry: ${key}`);
      for (const code of field.optionCodes) {
        if (!(dictionary.o[key]?.[code] ?? dictionary.o._?.[code])) {
          throw new Error(`Missing ${locale} option dictionary entry: ${key}=${code}`);
        }
      }
    }
  }
}
