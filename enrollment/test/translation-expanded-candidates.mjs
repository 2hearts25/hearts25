import { presetCandidates } from './translation-preset-candidates.mjs';

export const locales = ['en', 'es', 'fr', 'ar', 'sw'];

// Proposed only. This file is imported by the synthetic benchmark.
const additions = [
  ['f.household', 'No one else.', 'Nadie más.', 'Personne d’autre.', 'لا أحد غيرنا.', 'Hakuna mtu mwingine.'],
  ['f.changes', 'No recent changes.', 'No ha habido cambios recientes.', 'Aucun changement récent.', 'لا توجد تغييرات مؤخرًا.', 'Hakuna mabadiliko ya hivi karibuni.'],
  ['pe.fears', 'Loud noises.', 'Los ruidos fuertes.', 'Les bruits forts.', 'الأصوات العالية.', 'Kelele kubwa.'],
  ['pe.comfort', 'Hugs.', 'Los abrazos.', 'Les câlins.', 'العناق.', 'Kukumbatiwa.'],
  ['pe.excited', 'Making new friends.', 'Hacer nuevos amigos.', 'Se faire de nouveaux amis.', 'تكوين صداقات جديدة.', 'Kupata marafiki wapya.'],
  ['sl.trouble', 'No trouble sleeping.', 'No tiene problemas para dormir.', 'Aucun problème de sommeil.', 'لا توجد صعوبة في النوم.', 'Hakuna shida ya kulala.'],
  ['sl.comfort', 'A favorite blanket.', 'Su manta favorita.', 'Sa couverture préférée.', 'بطانيته المفضلة.', 'Blanketi analolipenda zaidi.'],
  ['sl.mood', 'Usually cheerful.', 'Normalmente está de buen humor.', 'Généralement de bonne humeur.', 'عادةً ما يكون في مزاج جيد.', 'Kwa kawaida huwa na furaha.'],
];

export const expandedCandidates = [
  ...presetCandidates,
  ...additions.flatMap(([field, english, ...translations]) =>
    [english, ...translations].map((text, index) => [locales[index], field, text, english])),
];
