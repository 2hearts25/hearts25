import { buildSpanishDcyPdf } from './pdf-dcy-01234-spa.mjs';
import { printDcySupplement } from './pdf-dcy-supplement.mjs';
import { createKit } from './pdf-kit.mjs';
import { stepShown, fieldShown } from './core.mjs';
import { FORM_VERSION } from './agreements.mjs';
import { ackDocs, inDoc } from './doc-map.mjs';

const keys = ['ohio', 'h2h', 'confidential', 'reference', 'page', 'signer', 'relationship', 'method',
  'drawn', 'typed', 'date', 'secondPending', 'uploadPending', 'glyphs', 'admin', 'annual',
  'stateNote', 'centerNote', 'agreement', 'revision'];
const translations = {
  es: ['Registros de inscripción y salud de Ohio', 'Registros de inscripción de Heart to Heart', 'Confidencial',
    'Referencia', 'Página', 'Firmante', 'Parentesco', 'Método de firma', 'Firma dibujada', 'Nombre escrito', 'Fecha',
    'Segunda firma pendiente', 'Archivo cargado, pendiente de revisión', 'Los caracteres no disponibles se muestran como ?. El registro cifrado conserva el texto.',
    'Firma de la administración', 'Revisión anual', 'Registro de inscripción DCY 01234. Si corresponde, conserve por separado el plan de salud DCY 01236 y la documentación clínica requerida.',
    'Expediente interno. Los archivos adjuntos se conservan por separado. La inscripción queda pendiente de revisión administrativa.',
    'Acuerdos y autorizaciones registrados', 'Versión'],
  fr: ['Dossier d’inscription et de santé de l’Ohio', 'Dossier d’inscription de Heart to Heart', 'Confidentiel',
    'Référence', 'Page', 'Signataire', 'Lien avec l’enfant', 'Mode de signature', 'Signature dessinée', 'Nom saisi', 'Date',
    'Deuxième signature en attente', 'Fichier téléversé, contrôle en attente', 'Les caractères indisponibles sont affichés sous la forme ?. Le dossier chiffré conserve le texte.',
    'Signature de l’administration', 'Examen annuel', 'Dossier d’inscription DCY 01234. Le cas échéant, conservez séparément le plan de soins DCY 01236 et les documents cliniques requis.',
    'Dossier interne. Les pièces jointes sont conservées séparément. L’inscription reste soumise à un examen administratif.',
    'Accords et autorisations enregistrés', 'Version'],
  ar: ['سجلات التسجيل والصحة في أوهايو', 'سجلات التسجيل في هارت تو هارت', 'سري',
    'المرجع', 'الصفحة', 'الموقّع', 'صلة القرابة', 'طريقة التوقيع', 'توقيع مرسوم', 'اسم مكتوب', 'التاريخ',
    'التوقيع الثاني قيد الانتظار', 'ملف مرفوع بانتظار المراجعة', 'تظهر الأحرف غير المتاحة بعلامة استفهام. يحتفظ السجل المشفر بالنص.',
    'توقيع الإدارة', 'المراجعة السنوية', 'سجل التسجيل DCY 01234. تُحفظ خطة الرعاية الصحية DCY 01236 والوثائق الطبية المطلوبة بشكل منفصل عند الاقتضاء.',
    'سجل داخلي. تُحفظ المرفقات بشكل منفصل. يبقى التسجيل قيد المراجعة الإدارية.',
    'الاتفاقيات والأذونات المسجلة', 'الإصدار'],
  sw: ['Rekodi za uandikishaji na afya za Ohio', 'Rekodi za uandikishaji za Heart to Heart', 'Siri',
    'Rejeleo', 'Ukurasa', 'Mtia saini', 'Uhusiano na mtoto', 'Njia ya kutia saini', 'Saini iliyochorwa', 'Jina lililoandikwa', 'Tarehe',
    'Saini ya pili inasubiriwa', 'Faili imepakiwa na inasubiri ukaguzi', 'Herufi zisizopatikana zinaonyeshwa kwa alama ?. Rekodi iliyosimbwa inahifadhi maandishi.',
    'Saini ya msimamizi', 'Ukaguzi wa kila mwaka', 'Rekodi ya uandikishaji DCY 01234. Inapohitajika, hifadhi mpango wa huduma ya afya DCY 01236 na nyaraka za matibabu kando.',
    'Rekodi ya ndani. Viambatisho vinahifadhiwa kando. Uandikishaji unasubiri ukaguzi wa msimamizi.',
    'Makubaliano na ruhusa zilizorekodiwa', 'Toleo'],
};

export function enrollmentDocumentName(reference, kind, language) {
  return `${reference}-${kind === 'ohio' ? 'Ohio-Enrollment-Health' : 'Center-Enrollment'}-${language}.pdf`;
}

export async function buildLocalizedOriginalPdfs(args, agreementEvidence) {
  const { meta, schema, en: dictionary } = args;
  if (!translations[meta.language]) throw new Error('Unsupported original PDF language');
  const copy = { lang: meta.language, ...Object.fromEntries(keys.map((key, i) => [key, translations[meta.language][i]])) };
  const signedLines = agreementEvidence.acknowledgments?.text?.split('\n');
  if (!signedLines || signedLines.length !== meta.acks.length || signedLines.some(line => !line.startsWith('[x] '))) {
    throw new Error('Missing original acknowledgment evidence');
  }
  const originalNote = {
    es: 'Informe complementario de inscripción en el idioma original. El formulario oficial DCY 01234 se prepara por separado en inglés.',
    fr: 'Rapport complémentaire d’inscription dans la langue d’origine. Le formulaire officiel DCY 01234 est préparé séparément en anglais.',
    ar: 'تقرير تسجيل داعم باللغة الأصلية. يُعد نموذج DCY 01234 الرسمي بشكل منفصل باللغة الإنجليزية.',
    sw: 'Ripoti ya nyongeza ya uandikishaji katika lugha ya awali. Fomu rasmi ya DCY 01234 hutayarishwa kando kwa Kiingereza.',
  };
  const render = async kind => {
    const k = await createKit({ ...args, meta: { ...meta, originalCopy: copy }, doc: kind, title: copy[kind],
      short: copy[kind], subtitle: copy.confidential });
    k.newPage();
    k.bigTitle(copy[kind]);
    k.para(kind === 'ohio' ? (meta.dcy01234 === true ? originalNote[meta.language] : copy.stateNote) : copy.centerNote);
    k.kv(copy.reference, meta.applicationId);
    k.kv(copy.date, meta.submittedAt);
    k.kv(copy.revision, meta.formVersion);
    for (const step of schema.steps) {
      if (!stepShown(step, k.data, schema)) continue;
      const ids = step.fields.filter(field => inDoc(field.id, kind) && fieldShown(field, k.data, schema)).map(field => field.id);
      if (!ids.length) continue;
      if (!dictionary.steps[step.id]) throw new Error('Missing localized PDF section');
      const pickup = meta.formVersion === FORM_VERSION && step.id === 'pickup' && kind === 'h2h';
      k.section(null, pickup ? dictionary.ui.pickupTitle : dictionary.steps[step.id]);
      if (pickup) {
        const record = agreementEvidence['pickup-authorization'];
        if (!record) throw new Error('Missing original pickup authorization');
        k.kv(copy.revision, record.version);
        for (const line of record.text.split('\n').slice(1)) k.para(line);
        if (k.data['pu.restrict'] === 'yes' || k.data['up.custody']?.length) k.para(dictionary.ui.pickupCustodyReview, { bold: true });
      }
      k.printFields({ ids: ids.filter(id => (!pickup || id !== 'pu.none') && (!/^p[12]\./.test(id) || id === 'p2.has')) });
      for (const number of [1, 2]) {
        const adult = ids.filter(id => id.startsWith(`p${number}.`) && id !== 'p2.has');
        if (!adult.length) continue;
        k.sub(`${dictionary.steps.parents} · ${number}`);
        k.printFields({ ids: adult });
      }
    }
    k.section(null, copy.agreement);
    for (const [index, id] of meta.acks.entries()) {
      if (ackDocs[id]?.includes(kind)) k.para(signedLines[index]);
    }
    if (kind === 'h2h') {
      for (const [kind, record] of Object.entries(agreementEvidence)) {
        // Earlier signed financial evidence may include card display details.
        if (kind === 'acknowledgments' || kind === 'pickup-authorization' || (kind === 'financial-information' && k.data['fin.choice'] === 'provide')) continue;
        k.kv(copy.revision, record.version);
        for (const line of record.text.split('\n')) {
          if (line.startsWith('## ')) k.sub(line.slice(3));
          else k.para(line);
        }
      }
    }
    await k.signatures();
    k.signLine(copy.admin, copy.date);
    if (kind === 'ohio') {
      k.section(null, copy.annual);
      for (let i = 0; i < 3; i++) {
        k.signLine(copy.signer, copy.date);
        k.signLine(copy.admin, copy.date);
      }
    }
    if (kind === "h2h" && meta.dcy01234 === true) printDcySupplement(k, { schema, en: dictionary, meta, signedLines });
    return k.finish();
  };
  const officialSpanish = meta.language === 'es' && meta.dcy01234Spa === true;
  return { ohio: officialSpanish ? await buildSpanishDcyPdf(args) : await render('ohio'), h2h: await render('h2h') };
}
