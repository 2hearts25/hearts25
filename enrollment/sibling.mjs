import { pickupIdentityFields } from './core.mjs';

const adultDetails = ['name', 'home', 'cell', 'contactPath', 'email', 'workNA', 'workName', 'workAddr', 'workCity', 'workPhone', 'reach'];
const adultReview = ['rel', 'sameAddr', 'addr', 'city', 'state', 'zip', 'sameHome'];
const bothAdults = keys => ['p1', 'p2'].flatMap(adult => keys.map(key => adult + '.' + key));

const automatic = ['c.commLang', 'c.commLangOther'];
export const reviewFields = {
  child: ['c.addr', 'c.city', 'c.state', 'c.zip', 'c.phone', 'c.payment'],
  parents: ['p2.has', ...bothAdults([...adultDetails, ...adultReview])],
  contacts: ['ec'],
  pickup: ['pu'],
  family: ['f.immediate', 'f.household', 'f.homeLang', 'f.cultural', 'f.pets'],
};
const rowFields = {
  ec: ['name', 'rel', 'city', 'state', 'phone', 'other', 'adult'],
  pu: pickupIdentityFields,
};

const filled = value => value !== undefined && value !== null && value !== '';
const pick = (source, keys) => Object.fromEntries(keys.filter(key => filled(source[key])).map(key => [key, source[key]]));

// The caller supplies canonical, settled answers. Copy only listed scalars and explicitly listed repeater columns.
export function reusableFamily(answers) {
  const family = pick(answers, [...automatic, ...Object.values(reviewFields).flat().filter(key => !Object.hasOwn(rowFields, key))]);
  if (family['c.payment'] === 'private') delete family['c.payment'];
  if (family['p2.has'] !== 'yes') {
    for (const key of Object.keys(family)) if (key.startsWith('p2.') && key !== 'p2.has') delete family[key];
  }
  for (const [key, columns] of Object.entries(rowFields)) {
    if (answers[key]?.length) family[key] = answers[key].map(row => pick(row, columns));
  }
  return family;
}

export function acceptedReference(status, result) {
  const reference = result?.reference;
  return status === 201 && result?.ok === true && typeof reference === 'string'
    && /^H2H-\d{8}-[0-9A-F]{8}$/.test(reference) && reference !== 'H2H-00000000-00000000' ? reference : null;
}

export const IDLE_MS = 20 * 60 * 1000;
export const WARNING_MS = 2 * 60 * 1000;
