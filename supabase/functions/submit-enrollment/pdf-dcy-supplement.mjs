import { fieldShown, stepShown, visibleAcks } from './core.mjs';
import { OHIO, H2H, ackDocs, inDoc } from './doc-map.mjs';

const headings = {
  en: 'Supplemental enrollment record for DCY 01234',
  es: 'Registro complementario de inscripción para DCY 01234',
  fr: 'Dossier complémentaire d’inscription pour DCY 01234',
  ar: 'سجل التسجيل التكميلي لنموذج DCY 01234',
  sw: 'Rekodi ya nyongeza ya uandikishaji kwa DCY 01234',
};

export function printDcySupplement(k, { schema, en, meta, signedLines }) {
  const language = signedLines ? meta.language : 'en';
  k.newPage();
  k.section(null, headings[language]);
  k.kv(en.f['c.first'], k.data['c.first']);
  k.kv(en.f['c.last'], k.data['c.last']);
  for (const step of schema.steps) {
    if (!stepShown(step, k.data, schema)) continue;
    const ids = step.fields
      .filter(field => inDoc(field.id, OHIO) && !k.printed.has(field.id)
        && fieldShown(field, k.data, schema) && k.answered(field.id))
      .map(field => field.id);
    if (!ids.length) continue;
    k.section(null, en.steps[step.id]);
    // Keep the existing labels and row handling for emergency contacts and both parents.
    for (const parent of ['p1.', 'p2.']) {
      const adult = ids.filter(id => id.startsWith(parent) && id !== 'p2.has');
      if (adult.length) {
        k.sub(en.steps[step.id] + ' · ' + parent[1]);
        k.printFields({ ids: adult, sourceDoc: OHIO, fullWidth: true });
      }
    }
    k.printFields({ ids: ids.filter(id => !/^p[12]\./.test(id) || id === 'p2.has'), sourceDoc: OHIO, fullWidth: true });
  }
  const stateAcks = visibleAcks(k.data, schema)
    .filter(({ id }) => ackDocs[id]?.includes(OHIO) && !ackDocs[id].includes(H2H));
  if (!stateAcks.length) return;
  k.section(null, en.steps.agreements);
  for (const { id } of stateAcks) {
    const index = (meta.acks ?? []).indexOf(id);
    if (signedLines) {
      if (index !== -1) k.para(signedLines[index]);
    } else {
      k.tick(meta.rendering?.signedAcks.get(id) ?? en.acks[id], index !== -1);
    }
  }
}
