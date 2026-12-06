// Parent Portal supplemental forms (release 2026-12-06). One shared definition drives the browser form, the server
// validation and the completed PDF. Portable: browser, Node 22 and Deno. Synthetic tests only.
//
// Roles: every field belongs to exactly one role. Parents can enter only `parent` fields. Clinician, certified trainer
// and program-staff sections are printed as outstanding and are never accepted from the website, so a parent cannot
// sign or attest on behalf of anyone else.
//
// Labels are [en, es, fr, ar, sw]. English is the administrative language of the completed record. For the center forms
// (H2H-13, H2H-05 transitions) the translated labels follow the approved Parent Portal editions. DCY 01236 labels in
// Spanish, French, Arabic and Swahili are completion guidance only: the official state form is the English PDF.

export const SUPPLEMENTAL_LANGS = ['en', 'es', 'fr', 'ar', 'sw'];
export const SUPPLEMENTAL_VERSION = 'SUPP-2026.12-R1';
const L = (en, es, fr, ar, sw) => ({ en, es, fr, ar, sw });
export const text = (v, lang) => (v && typeof v === 'object' ? v[lang] ?? v.en : v) ?? '';

// ---------------------------------------------------------------- shared interface wording
export const SUPP_UI = {
  completeOnline: L('Complete Online', 'Completar en línea', 'Remplir en ligne', 'إكمال النموذج عبر الإنترنت', 'Jaza Mtandaoni'),
  uploadCompleted: L('Upload Completed Form', 'Subir formulario completado', 'Téléverser le formulaire rempli', 'رفع النموذج المكتمل', 'Pakia Fomu Iliyojazwa'),
  formReference: L('Form reference', 'Referencia del formulario', 'Référence du formulaire', 'مرجع النموذج', 'Rejea ya fomu'),
  childHeading: L('About your child', 'Sobre su hijo/a', 'Votre enfant', 'معلومات عن طفلك', 'Kuhusu mtoto wako'),
  parentHeading: L('Parent or guardian', 'Padre, madre o tutor legal', 'Parent ou tuteur légal', 'الوالد/الوالدة أو الوصي القانوني', 'Mzazi au mlezi wa kisheria'),
  childFirst: L('Child’s legal first name', 'Nombre legal del niño/a', 'Prénom légal de l’enfant', 'الاسم الأول القانوني للطفل', 'Jina la kwanza rasmi la mtoto'),
  childLast: L('Child’s legal last name', 'Apellido legal del niño/a', 'Nom de famille légal de l’enfant', 'اسم العائلة القانوني للطفل', 'Jina la ukoo rasmi la mtoto'),
  childDob: L('Child’s date of birth', 'Fecha de nacimiento del niño/a', 'Date de naissance de l’enfant', 'تاريخ ميلاد الطفل', 'Tarehe ya kuzaliwa ya mtoto'),
  reference: L('Enrollment reference number from your confirmation email (optional)', 'Número de referencia de la inscripción que aparece en su correo de confirmación (opcional)', 'Numéro de référence de l’inscription indiqué dans votre courriel de confirmation (facultatif)', 'رقم مرجع التسجيل الوارد في رسالة التأكيد الإلكترونية (اختياري)', 'Namba ya rejea ya usajili kutoka kwenye barua pepe ya uthibitisho (si lazima)'),
  referenceHelp: L('It looks like H2H-20261201-1A2B3C4D. It helps us file this form with your child’s records. If you do not have it, leave it blank.', 'Tiene este formato: H2H-20261201-1A2B3C4D. Nos ayuda a archivar este formulario en el expediente de su hijo/a. Si no lo tiene, déjelo en blanco.', 'Il ressemble à H2H-20261201-1A2B3C4D. Il nous aide à classer ce formulaire dans le dossier de votre enfant. Si vous ne l’avez pas, laissez ce champ vide.', 'يكون بهذا الشكل: H2H-20261201-1A2B3C4D. يساعدنا على حفظ هذا النموذج في ملف طفلك. إذا لم يكن لديك، اترك الحقل فارغًا.', 'Inaonekana hivi: H2H-20261201-1A2B3C4D. Inatusaidia kuhifadhi fomu hii pamoja na kumbukumbu za mtoto wako. Ikiwa huna, acha wazi.'),
  parentName: L('Your full legal name', 'Su nombre legal completo', 'Votre nom légal complet', 'اسمك القانوني الكامل', 'Jina lako kamili rasmi'),
  parentRel: L('Your relationship to the child', 'Su relación con el niño/a', 'Votre lien avec l’enfant', 'صلتك بالطفل', 'Uhusiano wako na mtoto'),
  parentEmail: L('Email address for your confirmation', 'Correo electrónico para su confirmación', 'Adresse courriel pour votre confirmation', 'البريد الإلكتروني لتلقي التأكيد', 'Barua pepe ya kupokea uthibitisho'),
  parentPhone: L('Phone number', 'Número de teléfono', 'Numéro de téléphone', 'رقم الهاتف', 'Namba ya simu'),
  required: L('Required', 'Obligatorio', 'Obligatoire', 'مطلوب', 'Inahitajika'),
  optional: L('Optional', 'Opcional', 'Facultatif', 'اختياري', 'Si lazima'),
  yes: L('Yes', 'Sí', 'Oui', 'نعم', 'Ndiyo'),
  no: L('No', 'No', 'Non', 'لا', 'Hapana'),
  add: L('Add another', 'Agregar otro', 'Ajouter', 'إضافة أخرى', 'Ongeza nyingine'),
  remove: L('Remove', 'Quitar', 'Supprimer', 'إزالة', 'Ondoa'),
  outstanding: L('To be completed by', 'Debe completarlo', 'À remplir par', 'يُكمله', 'Itajazwa na'),
  outstandingNote: L('You cannot complete or sign this section. It stays open on the printed form for the responsible person.', 'Usted no puede completar ni firmar esta sección. Queda abierta en el formulario impreso para la persona responsable.', 'Vous ne pouvez pas remplir ni signer cette section. Elle reste ouverte sur le formulaire imprimé pour la personne responsable.', 'لا يمكنك إكمال هذا القسم أو توقيعه. يبقى فارغًا في النموذج المطبوع ليكمله الشخص المسؤول.', 'Huwezi kujaza wala kusaini sehemu hii. Inabaki wazi kwenye fomu iliyochapishwa kwa ajili ya mtu anayehusika.'),
  attachments: L('Supporting documents', 'Documentos de respaldo', 'Pièces justificatives', 'المستندات الداعمة', 'Hati za kuunga mkono'),
  attachmentsLead: L('Upload genuine documents only, such as written instructions signed by your child’s health care professional. PDF, JPG or PNG, up to 10 MB each.', 'Suba solo documentos auténticos, como instrucciones escritas firmadas por el profesional de la salud de su hijo/a. PDF, JPG o PNG, hasta 10 MB cada uno.', 'Téléversez uniquement des documents authentiques, comme des instructions écrites signées par le professionnel de santé de votre enfant. PDF, JPG ou PNG, 10 Mo maximum chacun.', 'ارفع مستندات أصلية فقط، مثل التعليمات المكتوبة والموقعة من مقدم الرعاية الصحية لطفلك. PDF أو JPG أو PNG، بحد أقصى 10 ميغابايت لكل ملف.', 'Pakia hati halisi pekee, kama maelekezo yaliyoandikwa na kusainiwa na mtaalamu wa afya wa mtoto wako. PDF, JPG au PNG, hadi MB 10 kila moja.'),
  uploadLead: L('Upload a scan or clear photo of the completed and signed form. PDF, JPG or PNG, up to 10 MB each.', 'Suba un escaneo o una foto clara del formulario completado y firmado. PDF, JPG o PNG, hasta 10 MB cada uno.', 'Téléversez un scan ou une photo nette du formulaire rempli et signé. PDF, JPG ou PNG, 10 Mo maximum chacun.', 'ارفع نسخة ممسوحة ضوئيًا أو صورة واضحة للنموذج المكتمل والموقع. PDF أو JPG أو PNG، بحد أقصى 10 ميغابايت لكل ملف.', 'Pakia nakala iliyoskaniwa au picha iliyo wazi ya fomu iliyojazwa na kusainiwa. PDF, JPG au PNG, hadi MB 10 kila moja.'),
  uploadNeeded: L('Upload at least one file of the completed form.', 'Suba al menos un archivo del formulario completado.', 'Téléversez au moins un fichier du formulaire rempli.', 'ارفع ملفًا واحدًا على الأقل للنموذج المكتمل.', 'Pakia angalau faili moja la fomu iliyojazwa.'),
  signHeading: L('Sign and submit', 'Firmar y enviar', 'Signer et envoyer', 'التوقيع والإرسال', 'Saini na tuma'),
  authority: L('I am this child’s parent or legal guardian and I have the authority to sign this form for the child.', 'Soy el padre, la madre o el tutor legal de este niño/a y tengo autoridad para firmar este formulario en su nombre.', 'Je suis le parent ou le tuteur légal de cet enfant et j’ai le pouvoir de signer ce formulaire pour lui.', 'أنا والد/والدة هذا الطفل أو الوصي القانوني عليه، ولديّ الصلاحية لتوقيع هذا النموذج نيابةً عنه.', 'Mimi ni mzazi au mlezi wa kisheria wa mtoto huyu na nina mamlaka ya kusaini fomu hii kwa niaba yake.'),
  accuracy: L('The information I entered is true and complete to the best of my knowledge.', 'La información que ingresé es verdadera y completa según mi leal saber y entender.', 'Les renseignements que j’ai saisis sont exacts et complets à ma connaissance.', 'المعلومات التي أدخلتها صحيحة وكاملة على حد علمي.', 'Taarifa nilizoweka ni za kweli na kamili kwa kadiri ninavyojua.'),
  pendingNotice: L('After you submit, the center reviews your form. Your submission is recorded as received and pending center review.', 'Después de enviarlo, el centro revisará su formulario. Su envío queda registrado como recibido y pendiente de revisión por el centro.', 'Après l’envoi, le centre examine votre formulaire. Votre envoi est enregistré comme reçu et en attente d’examen par le centre.', 'بعد الإرسال، يراجع المركز النموذج. يُسجَّل إرسالك على أنه مستلم وبانتظار مراجعة المركز.', 'Baada ya kutuma, kituo kitapitia fomu yako. Utumaji wako unarekodiwa kuwa umepokelewa na unasubiri mapitio ya kituo.'),
  submit: L('Submit form', 'Enviar formulario', 'Envoyer le formulaire', 'إرسال النموذج', 'Tuma fomu'),
  submitting: L('Submitting securely…', 'Enviando de forma segura…', 'Envoi sécurisé en cours…', 'جارٍ الإرسال بأمان…', 'Inatuma kwa usalama…'),
  doneTitle: L('Thank you — your form was received', 'Gracias: recibimos su formulario', 'Merci — votre formulaire a été reçu', 'شكرًا لك — تم استلام النموذج', 'Asante — fomu yako imepokelewa'),
  doneBody: L('Status: received and pending center review. The center will contact you if anything else is needed.', 'Estado: recibido y pendiente de revisión por el centro. El centro se comunicará con usted si necesita algo más.', 'Statut : reçu et en attente d’examen par le centre. Le centre vous contactera si d’autres éléments sont nécessaires.', 'الحالة: تم الاستلام وبانتظار مراجعة المركز. سيتواصل معك المركز إذا لزم أي شيء آخر.', 'Hali: imepokelewa na inasubiri mapitio ya kituo. Kituo kitawasiliana nawe ikiwa kitu kingine kinahitajika.'),
  doneRef: L('Your submission number', 'Su número de envío', 'Votre numéro d’envoi', 'رقم الإرسال الخاص بك', 'Namba yako ya utumaji'),
  doneDupe: L('This form was already received. Your submission number is below.', 'Este formulario ya se recibió. Su número de envío aparece abajo.', 'Ce formulaire a déjà été reçu. Votre numéro d’envoi figure ci-dessous.', 'تم استلام هذا النموذج من قبل. رقم الإرسال مذكور أدناه.', 'Fomu hii ilikwisha pokelewa. Namba yako ya utumaji iko hapa chini.'),
  print: L('Print or save a copy of my answers', 'Imprimir o guardar una copia de mis respuestas', 'Imprimer ou enregistrer une copie de mes réponses', 'طباعة نسخة من إجاباتي أو حفظها', 'Chapisha au hifadhi nakala ya majibu yangu'),
  back: L('Back to the Parent Portal', 'Volver al Portal para padres', 'Retour au portail des parents', 'العودة إلى بوابة أولياء الأمور', 'Rudi kwenye Lango la Wazazi'),
  fail: L('We could not submit your form. Nothing on this page was lost. Check your connection and try again, or call (216) 938-6771.', 'No pudimos enviar su formulario. No se perdió nada en esta página. Revise su conexión e inténtelo de nuevo, o llame al (216) 938-6771.', 'Nous n’avons pas pu envoyer votre formulaire. Rien n’a été perdu sur cette page. Vérifiez votre connexion et réessayez, ou appelez le (216) 938-6771.', 'تعذّر إرسال النموذج، ولم يُفقد أي شيء في هذه الصفحة. تحقق من اتصالك وحاول مرة أخرى، أو اتصل على ‎(216) 938-6771.', 'Hatukuweza kutuma fomu yako. Hakuna kilichopotea kwenye ukurasa huu. Angalia muunganisho wako ujaribu tena, au piga (216) 938-6771.'),
  wait: L('Too many attempts. Please wait a few minutes and try again.', 'Demasiados intentos. Espere unos minutos e inténtelo de nuevo.', 'Trop de tentatives. Patientez quelques minutes, puis réessayez.', 'محاولات كثيرة جدًا. يُرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.', 'Majaribio mengi mno. Tafadhali subiri dakika chache kisha ujaribu tena.'),
  fix: L('Please fix the highlighted items.', 'Corrija los elementos señalados.', 'Veuillez corriger les éléments signalés.', 'يُرجى تصحيح العناصر المحددة.', 'Tafadhali rekebisha vipengele vilivyoangaziwa.'),
  errRequired: L('This is required.', 'Este dato es obligatorio.', 'Ce champ est obligatoire.', 'هذا الحقل مطلوب.', 'Hili linahitajika.'),
  errDate: L('Enter a valid date.', 'Ingrese una fecha válida.', 'Saisissez une date valide.', 'أدخل تاريخًا صحيحًا.', 'Weka tarehe sahihi.'),
  errEmail: L('Enter a valid email address.', 'Ingrese un correo electrónico válido.', 'Saisissez une adresse courriel valide.', 'أدخل بريدًا إلكترونيًا صحيحًا.', 'Weka barua pepe sahihi.'),
  errReference: L('Check the reference number format, or leave it blank.', 'Revise el formato del número de referencia o déjelo en blanco.', 'Vérifiez le format du numéro de référence ou laissez le champ vide.', 'تحقق من صيغة الرقم المرجعي أو اترك الحقل فارغًا.', 'Kagua muundo wa namba ya rejea, au iache wazi.'),
  errLong: L('This answer is too long.', 'Esta respuesta es demasiado larga.', 'Cette réponse est trop longue.', 'هذه الإجابة طويلة جدًا.', 'Jibu hili ni refu mno.'),
  errChoose: L('Choose one option.', 'Elija una opción.', 'Choisissez une option.', 'اختر خيارًا واحدًا.', 'Chagua chaguo moja.'),
  signerName: L('Type your full legal name as your signature', 'Escriba su nombre legal completo como firma', 'Saisissez votre nom légal complet comme signature', 'اكتب اسمك القانوني الكامل كتوقيع', 'Andika jina lako kamili rasmi kama sahihi'),
  typedAck: L('I agree that typing my name below is my legal electronic signature, with the same effect as signing by hand.', 'Acepto que escribir mi nombre a continuación constituye mi firma electrónica legal, con el mismo efecto que una firma manuscrita.', 'J’accepte que la saisie de mon nom ci-dessous constitue ma signature électronique légale, avec le même effet qu’une signature manuscrite.', 'أوافق على أن كتابة اسمي أدناه تُعد توقيعي الإلكتروني القانوني، وله الأثر نفسه للتوقيع بخط اليد.', 'Ninakubali kwamba kuandika jina langu hapa chini ni sahihi yangu halali ya kielektroniki, yenye nguvu sawa na kusaini kwa mkono.'),
  drawMode: L('Sign with your finger', 'Firmar con el dedo', 'Signer avec le doigt', 'التوقيع بإصبعك', 'Saini kwa kidole'),
  typeMode: L('Type my name to sign', 'Escribir mi nombre para firmar', 'Saisir mon nom pour signer', 'كتابة اسمي للتوقيع', 'Andika jina langu kusaini'),
  drawHere: L('Sign here with your finger or mouse', 'Firme aquí con el dedo o el ratón', 'Signez ici avec le doigt ou la souris', 'وقّع هنا بإصبعك أو بالفأرة', 'Saini hapa kwa kidole au kipanya'),
  clearSig: L('Clear signature', 'Borrar firma', 'Effacer la signature', 'مسح التوقيع', 'Futa sahihi'),
  sigRequired: L('A signature is required.', 'Se requiere una firma.', 'Une signature est requise.', 'التوقيع مطلوب.', 'Sahihi inahitajika.'),
  privacy: L('Your answers are sent securely and stored privately. They are not saved on this device.', 'Sus respuestas se envían de forma segura y se guardan en privado. No se guardan en este dispositivo.', 'Vos réponses sont envoyées de façon sécurisée et conservées en toute confidentialité. Elles ne sont pas enregistrées sur cet appareil.', 'تُرسل إجاباتك بأمان وتُحفظ بشكل سري، ولا تُحفظ على هذا الجهاز.', 'Majibu yako yanatumwa kwa usalama na kuhifadhiwa kwa faragha. Hayahifadhiwi kwenye kifaa hiki.'),
  unofficial: L('These labels help you complete the form in your language. The official form is the English Ohio form shown in Download PDF.', 'Estas etiquetas le ayudan a completar el formulario en su idioma. El formulario oficial es el formulario de Ohio en inglés que aparece en Descargar PDF.', 'Ces libellés vous aident à remplir le formulaire dans votre langue. Le formulaire officiel est le formulaire de l’Ohio en anglais proposé dans Télécharger le PDF.', 'تساعدك هذه التسميات على إكمال النموذج بلغتك. النموذج الرسمي هو نموذج ولاية أوهايو باللغة الإنجليزية المتاح عبر تنزيل PDF.', 'Maelezo haya yanakusaidia kujaza fomu kwa lugha yako. Fomu rasmi ni fomu ya Ohio ya Kiingereza iliyo kwenye Pakua PDF.'),
  jsRequired: L('This form needs JavaScript. You can download the PDF instead, or call (216) 938-6771.', 'Este formulario necesita JavaScript. Puede descargar el PDF o llamar al (216) 938-6771.', 'Ce formulaire nécessite JavaScript. Vous pouvez télécharger le PDF ou appeler le (216) 938-6771.', 'يحتاج هذا النموذج إلى JavaScript. يمكنك تنزيل ملف PDF بدلًا من ذلك أو الاتصال على ‎(216) 938-6771.', 'Fomu hii inahitaji JavaScript. Unaweza kupakua PDF badala yake, au piga (216) 938-6771.'),
  notFound: L('This form is not available online. Return to the Parent Portal to download it.', 'Este formulario no está disponible en línea. Vuelva al Portal para padres para descargarlo.', 'Ce formulaire n’est pas disponible en ligne. Retournez au portail des parents pour le télécharger.', 'هذا النموذج غير متاح عبر الإنترنت. عُد إلى بوابة أولياء الأمور لتنزيله.', 'Fomu hii haipatikani mtandaoni. Rudi kwenye Lango la Wazazi kuipakua.'),
  modeOnline: L('Complete the form online', 'Completar el formulario en línea', 'Remplir le formulaire en ligne', 'إكمال النموذج عبر الإنترنت', 'Jaza fomu mtandaoni'),
  modeUpload: L('Upload a form I already completed', 'Subir un formulario que ya completé', 'Téléverser un formulaire déjà rempli', 'رفع نموذج أكملته بالفعل', 'Pakia fomu niliyokwisha jaza'),
};

// Approved-for-implementation medication clarification (management, December 6, 2026). en and es are verbatim.
export const MEDICATION_CLARIFICATION = {
  en: ['The former DCY 01217 medication authorization form is no longer in use. Families requesting medication administration or providing information about a child\'s chronic health condition may use the current DCY 01236 form, Health Care Plan Documentation & Permission to Administer Medication, or other appropriate documentation permitted by Ohio regulations.',
    'Parents or guardians may complete and submit the applicable portions of the form online. Additional instructions, documentation or signatures from a qualified health care professional may be required.',
    'Submitting the form does not automatically authorize staff to begin administering medication. The center must review the documentation and complete any applicable requirements.'],
  es: ['El formulario anterior DCY 01217 de autorización para administrar medicamentos ya no está en uso. Las familias que soliciten la administración de medicamentos o proporcionen información sobre una afección de salud crónica de su hijo pueden utilizar el formulario vigente DCY 01236, Documentación del plan de atención médica y autorización para administrar medicamentos, u otra documentación adecuada permitida por la normativa de Ohio.',
    'Los padres o tutores legales pueden completar y enviar en línea las secciones correspondientes del formulario. Es posible que se requieran instrucciones, documentación o firmas adicionales de un profesional de la salud cualificado.',
    'El envío del formulario no autoriza automáticamente al personal a comenzar a administrar medicamentos. El centro debe revisar la documentación y cumplir los requisitos aplicables.'],
  fr: ['L’ancien formulaire DCY 01217 d’autorisation d’administration de médicaments n’est plus utilisé. Les familles qui demandent l’administration d’un médicament ou qui fournissent des renseignements sur une affection chronique de leur enfant peuvent utiliser le formulaire en vigueur DCY 01236, Health Care Plan Documentation & Permission to Administer Medication (documentation du plan de soins et autorisation d’administrer des médicaments), ou toute autre documentation appropriée autorisée par la réglementation de l’Ohio.',
    'Les parents ou tuteurs légaux peuvent remplir et envoyer en ligne les parties du formulaire qui les concernent. Des instructions, documents ou signatures supplémentaires d’un professionnel de santé qualifié peuvent être exigés.',
    'L’envoi du formulaire n’autorise pas automatiquement le personnel à commencer à administrer un médicament. Le centre doit examiner les documents et remplir toutes les exigences applicables.'],
  ar: ['لم يعد نموذج DCY 01217 السابق الخاص بتفويض إعطاء الأدوية مستخدمًا. يمكن للأسر التي تطلب إعطاء دواء أو تقدّم معلومات عن حالة صحية مزمنة لدى طفلها استخدام النموذج الحالي DCY 01236، ‏Health Care Plan Documentation & Permission to Administer Medication (توثيق خطة الرعاية الصحية والإذن بإعطاء الأدوية)، أو أي مستندات مناسبة أخرى تسمح بها لوائح ولاية أوهايو.',
    'يمكن للوالدين أو الأوصياء القانونيين إكمال الأجزاء المعنية من النموذج وإرسالها عبر الإنترنت. وقد يلزم تقديم تعليمات أو مستندات أو توقيعات إضافية من مختص رعاية صحية مؤهل.',
    'إرسال النموذج لا يفوّض الموظفين تلقائيًا ببدء إعطاء الدواء. يجب على المركز مراجعة المستندات واستيفاء أي متطلبات سارية.'],
  sw: ['Fomu ya zamani ya DCY 01217 ya idhini ya kutoa dawa haitumiki tena. Familia zinazoomba mtoto apewe dawa au zinazotoa taarifa kuhusu hali ya afya ya kudumu ya mtoto zinaweza kutumia fomu ya sasa DCY 01236, Health Care Plan Documentation & Permission to Administer Medication (Nyaraka za Mpango wa Huduma ya Afya na Ruhusa ya Kutoa Dawa), au nyaraka nyingine zinazofaa zinazoruhusiwa na kanuni za Ohio.',
    'Wazazi au walezi wa kisheria wanaweza kujaza na kutuma mtandaoni sehemu zinazohusika za fomu. Huenda maelekezo, nyaraka au sahihi za ziada kutoka kwa mtaalamu wa afya aliyehitimu zikahitajika.',
    'Kutuma fomu hakuwaruhusu wafanyakazi moja kwa moja kuanza kutoa dawa. Kituo lazima kipitie nyaraka na kukamilisha masharti yoyote yanayohusika.'],
};

// ---------------------------------------------------------------- field helpers
// t: text | area | date | check | yesno | checks | rep. r: required (boolean or condition). s: shown (condition).
// Conditions are functions of (answers, row) so they run identically in the browser and on the server.
const F = (id, t, label, o = {}) => ({ id, t, label, max: t === 'area' ? 2000 : 200, ...o });
const yes = id => a => a[id] === 'yes';
const not = c => (a, r) => !c(a, r);
const all = (...c) => (a, r) => c.every(f => f(a, r));
const any = (...c) => (a, r) => c.some(f => f(a, r));
const checked = id => a => a[id] === true;

// ---------------------------------------------------------------- DCY 01236 (Rev. 7/2026)
const condition = [
  F('name', 'text', L('Special chronic health condition', 'Afección de salud crónica especial', 'Affection chronique particulière', 'الحالة الصحية المزمنة الخاصة', 'Hali maalum ya afya ya kudumu'), { r: true }),
  F('signs', 'area', L('What are the signs, symptoms, or situations which require staff to take action, perform a medical procedure and/or administer medication or medical food?', '¿Qué signos, síntomas o situaciones requieren que el personal actúe, realice un procedimiento médico o administre un medicamento o alimento médico?', 'Quels signes, symptômes ou situations exigent que le personnel intervienne, effectue un acte médical ou administre un médicament ou un aliment médical ?', 'ما العلامات أو الأعراض أو المواقف التي تتطلب من الموظفين اتخاذ إجراء أو تنفيذ إجراء طبي أو إعطاء دواء أو غذاء طبي؟', 'Ni dalili, ishara au hali zipi zinazohitaji wafanyakazi kuchukua hatua, kufanya utaratibu wa kitabibu au kutoa dawa au chakula tiba?'), { r: true }),
  F('avoidNA', 'check', L('Activities, foods, conditions to avoid: Not Applicable', 'Actividades, alimentos o condiciones que evitar: no corresponde', 'Activités, aliments, conditions à éviter : sans objet', 'الأنشطة أو الأطعمة أو الظروف التي يجب تجنبها: لا ينطبق', 'Shughuli, vyakula au hali za kuepuka: Haihusiki')),
  F('avoid', 'area', L('What are the activities, foods, conditions, etc. to avoid?', '¿Qué actividades, alimentos, condiciones, etc. se deben evitar?', 'Quels activités, aliments, conditions, etc. faut-il éviter ?', 'ما الأنشطة أو الأطعمة أو الظروف وغيرها التي يجب تجنبها؟', 'Ni shughuli, vyakula, hali n.k. zipi za kuepuka?'), { s: (a, r) => r.avoidNA !== true, r: (a, r) => r.avoidNA !== true }),
  F('care', 'area', L('What are the instructions to care for the child or perform a medical procedure?', '¿Cuáles son las instrucciones para cuidar al niño/a o realizar un procedimiento médico?', 'Quelles sont les instructions pour s’occuper de l’enfant ou effectuer un acte médical ?', 'ما تعليمات رعاية الطفل أو تنفيذ الإجراء الطبي؟', 'Ni maelekezo gani ya kumhudumia mtoto au kufanya utaratibu wa kitabibu?'), { r: true }),
  F('actions', 'checks', L('If the child’s health condition does not improve or side effects to medication appear, trained staff will do one or more of the following:', 'Si la afección del niño/a no mejora o aparecen efectos secundarios del medicamento, el personal capacitado hará una o más de las siguientes acciones:', 'Si l’état de santé de l’enfant ne s’améliore pas ou si des effets secondaires apparaissent, le personnel formé fera une ou plusieurs des actions suivantes :', 'إذا لم تتحسن حالة الطفل الصحية أو ظهرت آثار جانبية للدواء، سيقوم الموظفون المدرَّبون بواحد أو أكثر مما يلي:', 'Ikiwa hali ya afya ya mtoto haiboreki au madhara ya dawa yanaonekana, wafanyakazi waliofunzwa watafanya moja au zaidi ya yafuatayo:'), {
    o: [['call911', L('Call 9-1-1', 'Llamar al 9-1-1', 'Appeler le 9-1-1', 'الاتصال بالرقم 9-1-1', 'Piga 9-1-1')], ['callParent', L('Call Parent', 'Llamar al padre o la madre', 'Appeler le parent', 'الاتصال بأحد الوالدين', 'Mpigie mzazi')], ['other', L('Other', 'Otro', 'Autre', 'غير ذلك', 'Nyingine')]], r: true }),
  F('actionsOther', 'text', L('Other action', 'Otra acción', 'Autre mesure', 'إجراء آخر', 'Hatua nyingine'), { s: (a, r) => (r.actions ?? []).includes('other'), r: (a, r) => (r.actions ?? []).includes('other') }),
  F('evac', 'area', L('Additional information and/or what is needed if the child care program must be evacuated', 'Información adicional o lo que se necesita si se debe evacuar el programa de cuidado infantil', 'Informations supplémentaires ou ce qui est nécessaire en cas d’évacuation du programme', 'معلومات إضافية و/أو ما يلزم إذا اضطر برنامج رعاية الأطفال إلى الإخلاء', 'Taarifa za ziada na/au kinachohitajika ikiwa programu ya malezi italazimika kuhamishwa')),
  F('needsMed', 'yesno', L('Does this condition require administering medication or medical food?', '¿Esta afección requiere administrar un medicamento o alimento médico?', 'Cette affection nécessite-t-elle l’administration d’un médicament ou d’un aliment médical ?', 'هل تتطلب هذه الحالة إعطاء دواء أو غذاء طبي؟', 'Je, hali hii inahitaji kutoa dawa au chakula tiba?'), { r: true }),
];
const medication = [
  F('name', 'text', L('Name of medication/medical food', 'Nombre del medicamento o alimento médico', 'Nom du médicament ou de l’aliment médical', 'اسم الدواء/الغذاء الطبي', 'Jina la dawa/chakula tiba'), { r: true }),
  F('dosage', 'text', L('Dosage of medication/medical food', 'Dosis del medicamento o alimento médico', 'Dose du médicament ou de l’aliment médical', 'جرعة الدواء/الغذاء الطبي', 'Dozi ya dawa/chakula tiba'), { r: true }),
  F('time', 'text', L('Time of medication/medical food administration', 'Hora de administración del medicamento o alimento médico', 'Heure d’administration du médicament ou de l’aliment médical', 'وقت إعطاء الدواء/الغذاء الطبي', 'Muda wa kutoa dawa/chakula tiba'), { r: (a, r) => r.symptoms !== true }),
  F('symptoms', 'check', L('Administer because symptoms are present', 'Administrar porque hay síntomas', 'Administrer en présence de symptômes', 'يُعطى عند ظهور الأعراض', 'Toa kwa sababu dalili zipo')),
];
const DCY_01236 = {
  id: 'dcy-01236', documentId: 'dcy-01236', official: true, code: 'DCY 01236', revision: 'Rev. 7/2026', category: 'health-care-plan',
  title: L('Health Care Plan & Medication Authorization', 'Plan de atención médica y autorización de medicamentos', 'Plan de soins et autorisation de médicaments', 'خطة الرعاية الصحية وتفويض إعطاء الأدوية', 'Mpango wa Huduma ya Afya na Idhini ya Dawa'),
  officialTitle: 'Health Care Plan Documentation & Permission to Administer Medication for Early Care and Education Programs',
  description: L('Complete this form to provide information about your child\'s chronic health condition, care instructions or permission to administer medication or medical foods.',
    'Complete este formulario para informar sobre la afección de salud crónica de su hijo/a, las instrucciones de cuidado o el permiso para administrar medicamentos o alimentos médicos.',
    'Remplissez ce formulaire pour donner des renseignements sur l’affection chronique de votre enfant, les instructions de soins ou l’autorisation d’administrer des médicaments ou des aliments médicaux.',
    'أكمل هذا النموذج لتقديم معلومات عن الحالة الصحية المزمنة لطفلك أو تعليمات الرعاية أو الإذن بإعطاء الأدوية أو الأغذية الطبية.',
    'Jaza fomu hii kutoa taarifa kuhusu hali ya afya ya kudumu ya mtoto wako, maelekezo ya huduma au ruhusa ya kutoa dawa au vyakula tiba.'),
  clarification: true,
  sections: [
    { id: 'plan', who: 'parent', title: L('Health care plan documentation', 'Documentación del plan de atención médica', 'Documentation du plan de soins', 'توثيق خطة الرعاية الصحية', 'Nyaraka za mpango wa huduma ya afya'), fields: [
      F('noCondition', 'check', L('My child does not have a special chronic health condition or diagnosis. (Skip to the permission to administer medication section.)', 'Mi hijo/a no tiene una afección o diagnóstico de salud crónico especial. (Pase a la sección de permiso para administrar medicamentos).', 'Mon enfant n’a pas d’affection ou de diagnostic chronique particulier. (Passez à la section sur l’autorisation d’administrer des médicaments.)', 'ليس لدى طفلي حالة صحية مزمنة خاصة أو تشخيص. (انتقل إلى قسم الإذن بإعطاء الأدوية.)', 'Mtoto wangu hana hali maalum ya afya ya kudumu wala utambuzi. (Ruka hadi sehemu ya ruhusa ya kutoa dawa.)')),
      F('clinicianAttached', 'check', L('Additional information/documentation is attached from a licensed dentist, licensed physician, physician assistant (PA), or advanced practice registered nurse (APRN). It may serve as a substitute for this section.', 'Se adjunta información o documentación adicional de un dentista o médico con licencia, un asistente médico (PA) o un enfermero/a de práctica avanzada (APRN). Puede sustituir esta sección.', 'Des renseignements ou documents supplémentaires d’un dentiste ou médecin agréé, d’un assistant médical (PA) ou d’une infirmière en pratique avancée (APRN) sont joints. Ils peuvent remplacer cette section.', 'مرفق معلومات/مستندات إضافية من طبيب أسنان مرخّص أو طبيب مرخّص أو مساعد طبيب (PA) أو ممرض ممارس متقدم (APRN)، ويمكن أن تحل محل هذا القسم.', 'Taarifa/nyaraka za ziada kutoka kwa daktari wa meno mwenye leseni, daktari mwenye leseni, msaidizi wa daktari (PA) au muuguzi wa ngazi ya juu (APRN) zimeambatishwa. Zinaweza kuchukua nafasi ya sehemu hii.'), { s: not(checked('noCondition')) }),
      F('conditions', 'rep', L('Condition', 'Afección', 'Affection', 'الحالة', 'Hali'), { f: condition, min: 1, maxRows: 3,
        note: L('Complete separate documentation for each condition that requires different actions to be taken.', 'Complete documentación por separado para cada afección que requiera medidas diferentes.', 'Remplissez une documentation distincte pour chaque affection nécessitant des mesures différentes.', 'أكمل توثيقًا منفصلًا لكل حالة تتطلب إجراءات مختلفة.', 'Jaza nyaraka tofauti kwa kila hali inayohitaji hatua tofauti.'),
        s: not(checked('noCondition')), r: all(not(checked('noCondition')), not(checked('clinicianAttached'))) }),
    ] },
    { id: 'meds', who: 'parent', title: L('Permission to administer medication', 'Permiso para administrar medicamentos', 'Autorisation d’administrer des médicaments', 'الإذن بإعطاء الأدوية', 'Ruhusa ya kutoa dawa'),
      note: L('Instructions from a licensed dentist, licensed physician, physician assistant (PA), or advanced practice registered nurse (APRN) are required for administering: medical foods; prescription medications, including samples; non-prescription medicines containing aspirin; and topical preventative products, lotions or non-prescription medications when the instructions for use exceed or do not match the manufacturer\'s instructions or are not stored in the original container.',
        'Se requieren instrucciones de un dentista o médico con licencia, un asistente médico (PA) o un enfermero/a de práctica avanzada (APRN) para administrar: alimentos médicos; medicamentos con receta, incluidas muestras; medicamentos de venta libre que contengan aspirina; y productos tópicos preventivos, lociones o medicamentos de venta libre cuando las instrucciones de uso superen o no coincidan con las del fabricante o no se guarden en el envase original.',
        'Des instructions d’un dentiste ou médecin agréé, d’un assistant médical (PA) ou d’une infirmière en pratique avancée (APRN) sont requises pour administrer : des aliments médicaux ; des médicaments sur ordonnance, y compris les échantillons ; des médicaments sans ordonnance contenant de l’aspirine ; et des produits topiques préventifs, lotions ou médicaments sans ordonnance lorsque le mode d’emploi dépasse ou ne correspond pas à celui du fabricant, ou s’ils ne sont pas conservés dans leur contenant d’origine.',
        'يلزم الحصول على تعليمات من طبيب أسنان مرخّص أو طبيب مرخّص أو مساعد طبيب (PA) أو ممرض ممارس متقدم (APRN) لإعطاء: الأغذية الطبية؛ والأدوية الموصوفة بما فيها العينات؛ والأدوية غير الموصوفة التي تحتوي على الأسبرين؛ والمنتجات الموضعية الوقائية أو المستحضرات أو الأدوية غير الموصوفة عندما تتجاوز تعليمات الاستخدام تعليمات الشركة المصنّعة أو لا تطابقها، أو عندما لا تُحفظ في عبوتها الأصلية.',
        'Maelekezo kutoka kwa daktari wa meno mwenye leseni, daktari mwenye leseni, msaidizi wa daktari (PA) au muuguzi wa ngazi ya juu (APRN) yanahitajika kutoa: vyakula tiba; dawa za kuandikiwa, zikiwemo sampuli; dawa zisizo za kuandikiwa zenye aspirini; na bidhaa za kupaka za kinga, losheni au dawa zisizo za kuandikiwa pale maelekezo ya matumizi yanapozidi au kutofautiana na ya mtengenezaji, au hazihifadhiwi kwenye chombo cha asili.'),
      fields: [
        F('medsRequested', 'yesno', L('Are you asking the center to administer medication or medical food?', '¿Solicita que el centro administre un medicamento o alimento médico?', 'Demandez-vous au centre d’administrer un médicament ou un aliment médical ?', 'هل تطلب من المركز إعطاء دواء أو غذاء طبي؟', 'Je, unaomba kituo kitoe dawa au chakula tiba?'), { r: true }),
        F('weight', 'text', L('Weight (if needed to determine dosage)', 'Peso (si es necesario para determinar la dosis)', 'Poids (si nécessaire pour déterminer la dose)', 'الوزن (إذا لزم لتحديد الجرعة)', 'Uzito (ikiwa unahitajika kuamua dozi)'), { s: yes('medsRequested') }),
        F('instructionsNA', 'check', L('Not applicable: instructions are not required because the prescription medication is stored in the original container with a prescription label that includes the child\'s full name, exact dosage, and directions for use.', 'No corresponde: no se requieren instrucciones porque el medicamento con receta se guarda en el envase original con una etiqueta que incluye el nombre completo del niño/a, la dosis exacta y las indicaciones de uso.', 'Sans objet : aucune instruction n’est requise, car le médicament sur ordonnance est conservé dans son contenant d’origine avec une étiquette indiquant le nom complet de l’enfant, la dose exacte et le mode d’emploi.', 'لا ينطبق: لا تلزم تعليمات لأن الدواء الموصوف محفوظ في عبوته الأصلية مع ملصق الوصفة الذي يتضمن الاسم الكامل للطفل والجرعة الدقيقة وإرشادات الاستخدام.', 'Haihusiki: maelekezo hayahitajiki kwa sababu dawa ya kuandikiwa imehifadhiwa kwenye chombo cha asili chenye lebo ya dawa inayoonyesha jina kamili la mtoto, dozi kamili na maelekezo ya matumizi.'), { s: yes('medsRequested') }),
        F('instructions', 'area', L('What are the instructions to administer medication or medical food?', '¿Cuáles son las instrucciones para administrar el medicamento o alimento médico?', 'Quelles sont les instructions pour administrer le médicament ou l’aliment médical ?', 'ما تعليمات إعطاء الدواء أو الغذاء الطبي؟', 'Ni maelekezo gani ya kutoa dawa au chakula tiba?'), { s: all(yes('medsRequested'), not(checked('instructionsNA'))), r: all(yes('medsRequested'), not(checked('instructionsNA'))) }),
        F('unavailable', 'area', L('What actions are to be taken if the medication or medical food is not available?', '¿Qué medidas se deben tomar si el medicamento o alimento médico no está disponible?', 'Quelles mesures prendre si le médicament ou l’aliment médical n’est pas disponible ?', 'ما الإجراءات الواجب اتخاذها إذا لم يتوفر الدواء أو الغذاء الطبي؟', 'Hatua gani zichukuliwe ikiwa dawa au chakula tiba hakipatikani?'), { s: yes('medsRequested'), r: yes('medsRequested') }),
        F('medications', 'rep', L('Medication/medical food', 'Medicamento o alimento médico', 'Médicament ou aliment médical', 'الدواء/الغذاء الطبي', 'Dawa/chakula tiba'), { f: medication, min: 1, maxRows: 3,
          note: L('List each medication or medical food separately.', 'Indique cada medicamento o alimento médico por separado.', 'Indiquez chaque médicament ou aliment médical séparément.', 'اذكر كل دواء أو غذاء طبي على حدة.', 'Orodhesha kila dawa au chakula tiba peke yake.'),
          s: yes('medsRequested'), r: yes('medsRequested') }),
        F('validFrom', 'date', L('Permission begins on (optional)', 'El permiso comienza el (opcional)', 'Début de l’autorisation (facultatif)', 'يبدأ الإذن في (اختياري)', 'Ruhusa inaanza tarehe (si lazima)'), { s: yes('medsRequested') }),
        F('validUntil', 'date', L('Permission ends on (optional — the form is updated at least annually)', 'El permiso termina el (opcional; el formulario se actualiza al menos una vez al año)', 'Fin de l’autorisation (facultatif — le formulaire est mis à jour au moins une fois par an)', 'ينتهي الإذن في (اختياري — يُحدَّث النموذج سنويًا على الأقل)', 'Ruhusa inaisha tarehe (si lazima — fomu husasishwa angalau kila mwaka)'), { s: yes('medsRequested') }),
      ] },
    { id: 'attest', who: 'parent', title: L('Parent/guardian attestation', 'Declaración del padre, la madre o el tutor', 'Attestation du parent ou tuteur', 'إقرار الوالد/الوالدة أو الوصي', 'Uthibitisho wa mzazi/mlezi'), fields: [
      F('attest', 'checks', L('By signing this form I attest that (check all that apply):', 'Al firmar este formulario declaro que (marque todo lo que corresponda):', 'En signant ce formulaire, j’atteste que (cochez tout ce qui s’applique) :', 'بتوقيعي على هذا النموذج أُقرّ بما يلي (اختر كل ما ينطبق):', 'Kwa kusaini fomu hii ninathibitisha kwamba (chagua yote yanayohusika):'), {
        o: [['info', L('I have provided information for care or implementing a medical procedure', 'He proporcionado información para el cuidado o la realización de un procedimiento médico', 'J’ai fourni des renseignements pour les soins ou la réalisation d’un acte médical', 'قدّمتُ معلومات للرعاية أو لتنفيذ إجراء طبي', 'Nimetoa taarifa za huduma au utekelezaji wa utaratibu wa kitabibu')],
          ['trainedProcedure', L('I have trained staff and have given permission to perform the procedure', 'He capacitado al personal y he dado permiso para realizar el procedimiento', 'J’ai formé le personnel et j’ai autorisé la réalisation de l’acte', 'درّبتُ الموظفين وأذنتُ بتنفيذ الإجراء', 'Nimewafunza wafanyakazi na nimetoa ruhusa ya kufanya utaratibu')],
          ['trainedMedication', L('I have trained staff and have given permission to administer medication to my child', 'He capacitado al personal y he dado permiso para administrar medicamentos a mi hijo/a', 'J’ai formé le personnel et j’ai autorisé l’administration de médicaments à mon enfant', 'درّبتُ الموظفين وأذنتُ بإعطاء الدواء لطفلي', 'Nimewafunza wafanyakazi na nimetoa ruhusa ya kumpa mtoto wangu dawa')]],
        note: L('Check a training statement only if you personally trained staff. Leave it unchecked if training has not happened yet.', 'Marque una declaración de capacitación solo si usted capacitó personalmente al personal. Déjela sin marcar si la capacitación aún no se ha realizado.', 'Cochez une déclaration de formation uniquement si vous avez personnellement formé le personnel. Laissez-la décochée si la formation n’a pas encore eu lieu.', 'اختر عبارة التدريب فقط إذا درّبت الموظفين بنفسك، واتركها دون تحديد إذا لم يتم التدريب بعد.', 'Chagua kauli ya mafunzo tu ikiwa wewe mwenyewe uliwafunza wafanyakazi. Iache bila kuchagua ikiwa mafunzo bado hayajafanyika.') }),
    ] },
    { id: 'clinician', who: 'clinician', outstanding: true, title: L('Licensed physician, physician assistant, advanced practice registered nurse, licensed dentist', 'Médico, asistente médico, enfermero/a de práctica avanzada o dentista con licencia', 'Médecin, assistant médical, infirmière en pratique avancée ou dentiste agréé', 'طبيب مرخّص أو مساعد طبيب أو ممرض ممارس متقدم أو طبيب أسنان مرخّص', 'Daktari, msaidizi wa daktari, muuguzi wa ngazi ya juu au daktari wa meno mwenye leseni'),
      note: L('Required only if their instructions are provided on this form, prescribed medication does not have a prescription label, or as directed by the manufacturer\'s instructions.', 'Solo se requiere si sus instrucciones se incluyen en este formulario, si el medicamento recetado no tiene etiqueta de receta o según lo indiquen las instrucciones del fabricante.', 'Requis uniquement si leurs instructions figurent sur ce formulaire, si le médicament prescrit n’a pas d’étiquette d’ordonnance ou selon les instructions du fabricant.', 'مطلوب فقط إذا وردت تعليماتهم في هذا النموذج، أو لم يكن للدواء الموصوف ملصق وصفة، أو وفقًا لتعليمات الشركة المصنّعة.', 'Inahitajika tu ikiwa maelekezo yao yametolewa kwenye fomu hii, dawa iliyoandikiwa haina lebo ya dawa, au kama inavyoelekezwa na mtengenezaji.'), fields: [] },
    { id: 'trainer', who: 'trainer', outstanding: true, title: L('Certified professional trainer', 'Capacitador/a profesional certificado/a', 'Formateur professionnel certifié', 'مدرّب مهني معتمد', 'Mkufunzi mtaalamu aliyethibitishwa'),
      note: L('Not required if the parent/guardian provided instructions for care, training or administering medication.', 'No se requiere si el padre, la madre o el tutor proporcionó las instrucciones de cuidado, capacitación o administración de medicamentos.', 'Non requis si le parent ou tuteur a fourni les instructions de soins, de formation ou d’administration des médicaments.', 'غير مطلوب إذا قدّم الوالد/الوصي تعليمات الرعاية أو التدريب أو إعطاء الدواء.', 'Haihitajiki ikiwa mzazi/mlezi ametoa maelekezo ya huduma, mafunzo au utoaji wa dawa.'), fields: [] },
    { id: 'staff', who: 'staff', outstanding: true, title: L('Program staff training signatures and administration record', 'Firmas de capacitación del personal y registro de administración', 'Signatures de formation du personnel et registre d’administration', 'توقيعات تدريب الموظفين وسجل إعطاء الدواء', 'Sahihi za mafunzo ya wafanyakazi na kumbukumbu ya utoaji dawa'), fields: [] },
  ],
  attachments: { category: 'health-care-plan', max: 5, label: L('Clinician instructions, prescriptions or other health care documentation (optional)', 'Instrucciones del profesional de la salud, recetas u otra documentación médica (opcional)', 'Instructions du professionnel de santé, ordonnances ou autres documents médicaux (facultatif)', 'تعليمات مقدم الرعاية الصحية أو الوصفات أو مستندات صحية أخرى (اختياري)', 'Maelekezo ya mtaalamu wa afya, maagizo ya dawa au nyaraka nyingine za afya (si lazima)'),
    r: checked('clinicianAttached') },
};

// ---------------------------------------------------------------- Heart to Heart center forms (approved Parent Portal editions)
const H2H_13 = {
  id: 'individual-allergy-care-record', documentId: 'individual-allergy-care-record', code: 'H2H-13', revision: 'v1.1', category: 'health-care-plan',
  title: L('Individual Allergy Care Record', 'Registro individual de atención de alergias', 'Fiche individuelle de prise en charge des allergies', 'سجل رعاية الحساسية الفردي', 'Kumbukumbu ya Huduma ya Mzio ya Mtoto'),
  clarification: true,
  sections: [
    { id: 'child', who: 'parent', title: L('Child-specific information', 'Datos específicos del niño(a)', 'Renseignements propres à l’enfant', 'بيانات خاصة بالطفل', 'Maelezo mahususi ya mtoto'), fields: [
      F('classroom', 'text', L('Classroom', 'Salón', 'Classe', 'الفصل', 'Darasa')),
      F('emergency', 'text', L('Parent / emergency contact / phone', 'Padre o madre / contacto de emergencia / teléfono', 'Parent / contact d’urgence / téléphone', 'أحد الوالدين / جهة الاتصال في حالات الطوارئ / الهاتف', 'Mzazi / mtu wa kuwasiliana naye wakati wa dharura / simu'), { r: true }),
      F('clinician', 'text', L('Clinician / phone', 'Profesional clínico / teléfono', 'Professionnel de santé / téléphone', 'المختص الطبي / الهاتف', 'Mtaalamu wa afya / simu')),
      F('allergens', 'area', L('Allergen(s) / diagnosis', 'Alérgeno(s) / diagnóstico', 'Allergène(s) / diagnostic', 'مسبِّب (مسبِّبات) الحساسية / التشخيص', 'Kisababishi au visababishi vya mzio / utambuzi wa ugonjwa'), { r: true }),
      F('exposure', 'area', L('Exposure risks / avoidance / safe substitutions', 'Riesgos de exposición / cómo evitarlos / sustituciones seguras', 'Risques d’exposition / éviction / substitutions sans danger', 'مخاطر التعرّض / طرق التجنّب / البدائل الآمنة', 'Hatari za kukutana na kisababishi / jinsi ya kuepuka / mbadala salama')),
      F('mild', 'area', L('Mild symptoms / authorized response', 'Síntomas leves / respuesta autorizada', 'Symptômes légers / réponse autorisée', 'الأعراض الخفيفة / الاستجابة المصرَّح بها', 'Dalili zisizo kali / hatua iliyoidhinishwa')),
      F('severe', 'area', L('Severe symptoms / emergency response / 911', 'Síntomas graves / respuesta de emergencia / 911', 'Symptômes graves / intervention d’urgence / 911', 'الأعراض الشديدة / الاستجابة الطارئة / 911', 'Dalili kali / hatua za dharura / 911'), { r: true }),
      F('medication', 'area', L('Medication / strength / dose / route', 'Medicamento / concentración / dosis / vía de administración', 'Médicament / concentration / dose / voie d’administration', 'الدواء / التركيز / الجرعة / طريقة الإعطاء', 'Dawa / ukolezi wa dawa (strength) / dozi / njia ya kutoa')),
      F('when', 'area', L('When to give / repeat-dose instructions', 'Cuándo administrarlo / instrucciones para repetir la dosis', 'Quand l’administrer / instructions pour une nouvelle dose', 'متى يُعطى / تعليمات تكرار الجرعة', 'Wakati wa kutoa / maelekezo ya kurudia dozi')),
      F('missing', 'area', L('Missing medication / contingency arrangements', 'Medicamento faltante / plan de contingencia', 'Médicament manquant / mesures prévues en cas d’indisponibilité', 'الدواء غير المتوفر / ترتيبات الطوارئ البديلة', 'Dawa isiyopatikana / mipango mbadala')),
    ] },
    { id: 'staff', who: 'staff', outstanding: true, title: L('Completed by the center', 'Lo completa el centro', 'Rempli par le centre', 'يُكمله المركز', 'Hujazwa na kituo'),
      items: ['Medication received / quantity / expiry', 'Exact routine and emergency storage location', 'Playground / travel / evacuation handoff', 'Plan signed date / annual review due', 'Permission signed date / expiry', 'Trained primary / backup staff', 'Administrator signature and date', 'Verification checklist'], fields: [] },
  ],
  attachments: { category: 'health-care-plan', max: 5, label: L('Current care plan or clinician instructions (optional)', 'Plan de atención vigente o instrucciones del profesional clínico (opcional)', 'Plan de soins en vigueur ou instructions du professionnel de santé (facultatif)', 'خطة الرعاية السارية أو تعليمات المختص الطبي (اختياري)', 'Mpango wa sasa wa huduma au maelekezo ya mtaalamu wa afya (si lazima)') },
};
const TRANSITION_IN = {
  id: 'transition-into-center', documentId: 'transition-into-center', code: 'H2H-05', revision: 'v1.1', category: 'other',
  title: L('Transition Into Center', 'Transición al centro', 'Transition vers le centre', 'الانتقال إلى المركز', 'Kuhamia Kituoni'),
  sections: [
    { id: 'family', who: 'parent', title: L('Family notes', 'Notas de la familia', 'Notes de la famille', 'ملاحظات الأسرة', 'Maelezo ya familia'), fields: [
      F('start', 'date', L('Start date', 'Fecha de inicio', 'Date de début', 'تاريخ البدء', 'Tarehe ya kuanza')),
      F('language', 'text', L('Home language / communication preference', 'Idioma del hogar / preferencia de comunicación', 'Langue parlée à la maison / mode de communication préféré', 'لغة المنزل / طريقة التواصل المفضّلة', 'Lugha ya nyumbani / njia ya mawasiliano inayopendelewa'), { r: true }),
      F('comfort', 'area', L('Comfort routines / interests', 'Rutinas para tranquilizarlo / intereses', 'Routines de réconfort / centres d’intérêt', 'روتين الطمأنة / الاهتمامات', 'Taratibu za kumtuliza / mambo anayopenda')),
      F('supports', 'area', L('Feeding, sleep, toileting / health supports', 'Alimentación, sueño, uso del baño / apoyos de salud', 'Repas, sommeil, propreté / mesures de soutien liées à la santé', 'التغذية والنوم واستخدام المرحاض / الدعم الصحي', 'Kula, kulala, kutumia choo / msaada wa kiafya')),
    ] },
    { id: 'staff', who: 'staff', outstanding: true, title: L('Completed by the center', 'Lo completa el centro', 'Rempli par le centre', 'يُكمله المركز', 'Hujazwa na kituo'),
      items: ['Classroom / teacher / schedule', 'Orientation / visit / follow-up dates', 'Support actions / responsible staff', 'Teacher signature', 'Administrator signature and date'], fields: [] },
  ],
};
const TRANSITION_WITHIN = {
  id: 'transition-within-center', documentId: 'transition-within-center', code: 'H2H-05', revision: 'v1.2', category: 'other',
  title: L('Transition Within Center', 'Transición dentro del centro', 'Transition au sein du centre', 'الانتقال داخل المركز', 'Kuhama Ndani ya Kituo'),
  sections: [
    { id: 'family', who: 'parent', title: L('Family input', 'Aportes de la familia', 'Avis de la famille', 'رأي الأسرة', 'Maoni ya familia'), fields: [
      F('reason', 'area', L('Reason / readiness / family input', 'Motivo / preparación / aportes de la familia', 'Motif / degré de préparation / avis de la famille', 'السبب / الاستعداد / رأي الأسرة', 'Sababu / utayari / maoni ya familia'), { r: true }),
    ] },
    { id: 'staff', who: 'staff', outstanding: true, title: L('Completed by the center', 'Lo completa el centro', 'Rempli par le centre', 'يُكمله المركز', 'Hujazwa na kituo'),
      items: ['Current room / teacher', 'Receiving room / teacher', 'Visit dates / times / supervision', 'Transition start / end / move dates', 'Health, language and support handoff', 'Ratio / capacity checked by', 'Administrator, current teacher and receiving teacher signatures'], fields: [] },
  ],
};
const TRANSITION_OUT = {
  id: 'transition-out-of-center', documentId: 'transition-out-of-center', code: 'H2H-05', revision: 'v1.1', category: 'other',
  title: L('Transition Out of Center', 'Transición fuera del centro', 'Départ du centre', 'الانتقال خارج المركز', 'Kuondoka Kituoni'),
  sections: [
    { id: 'family', who: 'parent', title: L('Family notes', 'Notas de la familia', 'Notes de la famille', 'ملاحظات الأسرة', 'Maelezo ya familia'), fields: [
      F('reason', 'area', L('Reason', 'Motivo', 'Motif', 'السبب', 'Sababu'), { r: true }),
      F('lastDay', 'date', L('Expected last day', 'Último día previsto', 'Dernier jour prévu', 'آخر يوم متوقع', 'Siku ya mwisho inayotarajiwa'), { r: true }),
      F('receiving', 'text', L('Receiving school / care (optional)', 'Escuela o programa de cuidado que lo recibe (opcional)', 'École ou mode de garde d’accueil (facultatif)', 'المدرسة أو جهة الرعاية المستقبِلة (اختياري)', 'Shule au huduma ya malezi inayompokea (si lazima)')),
      F('priorities', 'area', L('Family priorities / readiness support', 'Prioridades de la familia / apoyo para la preparación', 'Priorités de la famille / soutien à la préparation', 'أولويات الأسرة / دعم الاستعداد', 'Vipaumbele vya familia / msaada wa utayari')),
      F('referrals', 'area', L('Referrals / consent for records transfer', 'Remisiones a servicios / consentimiento para transferir los registros', 'Orientations / consentement au transfert des dossiers', 'الإحالات / الموافقة على نقل السجلات', 'Rufaa / idhini ya kuhamisha kumbukumbu')),
      F('followUp', 'text', L('Follow-up contact (if agreed)', 'Contacto de seguimiento (si se acordó)', 'Contact de suivi (si convenu)', 'التواصل للمتابعة (إذا تم الاتفاق عليه)', 'Mawasiliano ya ufuatiliaji (ikiwa yamekubaliwa)')),
    ] },
    { id: 'staff', who: 'staff', outstanding: true, title: L('Completed by the center', 'Lo completa el centro', 'Rempli par le centre', 'يُكمله المركز', 'Hujazwa na kituo'),
      items: ['Classroom / teacher', 'Belongings / medication returned', 'Final account / PFCC coordination', 'Administrator signature and date'], fields: [] },
  ],
};

// Parent Handbook H2H-01 v2.7, section 11: "Parent acknowledgment — complete separately for each child". The statement and
// the ten items are the handbook's own approved wording in each edition. No box is preselected and every item is optional:
// a parent acknowledges only what was actually received. Administrator verification stays open for the center.
const HANDBOOK_ACK = {
  id: 'parent-handbook-acknowledgment', documentId: 'parent-handbook', code: 'H2H-01', revision: 'v2.7', category: 'other',
  title: L('Parent Handbook Acknowledgment', 'Constancia de recepción del Manual para familias', 'Accusé de réception du Manuel des parents', 'إقرار استلام دليل الأسر', 'Uthibitisho wa Kupokea Mwongozo wa Familia'),
  sections: [
    { id: 'ack', who: 'parent', title: L('Parent acknowledgment — complete separately for each child', 'Constancia de recepción de los padres — completar por separado para cada niño', 'Accusé de réception du parent — à remplir séparément pour chaque enfant', 'إقرار الوالد بالاستلام — يُستكمل لكل طفل على حدة', 'Uthibitisho wa mzazi wa kupokea nyaraka — jaza tofauti kwa kila mtoto'),
      note: L('I acknowledge only the documents actually received, as checked below, and have had an opportunity to ask questions and request language or accessibility assistance. Separate signed agreements and authorizations govern my child’s care. This acknowledgment does not waive legal rights or substitute for required consent forms.',
        'Confirmo únicamente los documentos efectivamente recibidos, marcados abajo, y que he tenido oportunidad de hacer preguntas y solicitar asistencia lingüística o de accesibilidad. Los acuerdos y autorizaciones firmados por separado rigen el cuidado de mi hijo. Esta constancia no implica renunciar a derechos legales ni sustituye los formularios de consentimiento requeridos.',
        'Je confirme uniquement la réception des documents effectivement reçus, cochés ci-dessous, et avoir eu la possibilité de poser des questions et de demander une assistance linguistique ou d’accessibilité. Les accords et autorisations signés séparément régissent la garde de mon enfant. Cet accusé de réception ne constitue pas une renonciation à des droits légaux et ne remplace pas les formulaires de consentement requis.',
        'أُقرّ فقط بالوثائق التي استلمتها فعليًا، كما أشرت أدناه، وبأنني أُتيحت لي فرصة لطرح الأسئلة وطلب المساعدة اللغوية أو المتعلقة بإمكانية الوصول. وتحكم الاتفاقات والأذونات الموقّعة المنفصلة رعاية طفلي. ولا يشكّل هذا الإقرار تنازلًا عن الحقوق القانونية ولا يحل محل نماذج الموافقة المطلوبة.',
        'Ninathibitisha kupokea tu nyaraka nilizopokea kwa kweli, kama nilivyoziweka alama hapa chini, na nimepata fursa ya kuuliza maswali na kuomba msaada wa lugha au wa ufikivu. Makubaliano na ruhusa tofauti zilizosainiwa zinaongoza malezi ya mtoto wangu. Uthibitisho huu hauondoi haki za kisheria wala kuchukua nafasi ya fomu za idhini zinazohitajika.'),
      fields: [
        F('received', 'checks', L('Documents actually received', 'Documentos efectivamente recibidos', 'Documents effectivement reçus', 'الوثائق المستلمة فعليًا', 'Nyaraka zilizopokelewa kwa kweli'), { r: true, o: [
          ['handbook', L('Parent Handbook v2.7', 'Manual para familias v2.7', 'Manuel des parents v2.7', 'دليل الأسر v2.7', 'Mwongozo wa Familia v2.7')],
          ['appendixC', L('Official Ohio Appendix C (copy received)', 'Apéndice C oficial de Ohio (copia recibida)', 'Annexe C officielle de l’Ohio (copie reçue)', 'الملحق C الرسمي لأوهايو (تم استلام نسخة)', 'Kiambatisho C rasmi cha Ohio (nakala imepokelewa)')],
          ['contract', L('Signed Parent/Provider Contract', 'Contrato entre Padres y Proveedor firmado', 'Contrat parent/prestataire signé', 'عقد الوالد/مقدم الخدمة الموقّع', 'Mkataba wa Mzazi/Mtoa Huduma uliosainiwa')],
          ['attendance', L('Absent Days and Attendance Policy', 'Política de Días de Ausencia y Asistencia', 'Politique des jours d’absence et de présence', 'سياسة أيام الغياب والحضور', 'Sera ya Siku za Kutohudhuria na Mahudhurio')],
          ['fees', L('Tuition & Fee Schedule (if applicable)', 'Tabla de Tarifas y Cargos (si corresponde)', 'Barème des frais de garde et autres frais (si applicable)', 'جدول رسوم الرعاية والتكاليف (عند الاقتضاء)', 'Ratiba ya Ada za Malezi na Ada Nyingine (inapohusika)')],
          ['withdrawal', L('Withdrawal & Termination', 'Retiro y Terminación', 'Retrait et résiliation', 'الانسحاب وإنهاء التسجيل', 'Kujiondoa na Kusitishwa kwa Usajili')],
          ['resources', L('Community Resources / applicable transition materials', 'Recursos Comunitarios / materiales de transición aplicables', 'Ressources communautaires / documents de transition applicables', 'موارد المجتمع/مواد الانتقال المعمول بها', 'Rasilimali za Jamii / nyaraka zinazotumika za mabadiliko ya hatua za malezi')],
          ['health', L('Applicable health information', 'Información de salud aplicable', 'Informations de santé applicables', 'المعلومات الصحية المعمول بها', 'Taarifa za afya zinazohusika')],
          ['screening', L('Developmental Screening and Assessment Disclosure', 'Divulgación sobre Detección y Evaluación del Desarrollo', 'Déclaration de dépistage et d’évaluation du développement', 'الإفصاح عن الفحص النمائي والتقييم', 'Taarifa kuhusu Uchunguzi wa Awali na Tathmini ya Ukuaji')],
          ['reunification', L('Emergency reunification information', 'Información de reunificación de emergencia', 'Informations de réunification d’urgence', 'معلومات لمّ الشمل في الطوارئ', 'Taarifa za kuunganishwa tena wakati wa dharura')],
        ] }),
        F('languageReceived', 'text', L('Language received', 'Idioma recibido', 'Langue reçue', 'لغة الوثائق المستلمة', 'Lugha ya nyaraka zilizopokelewa'), { r: true, max: 60 }),
        F('suppliedOn', 'date', L('Date materials supplied', 'Fecha de entrega de materiales', 'Date de remise des documents', 'تاريخ تقديم الوثائق', 'Tarehe ya kukabidhiwa nyaraka'), { r: true }),
      ] },
    { id: 'staff', who: 'staff', outstanding: true, title: L('Completed by the center', 'Lo completa el centro', 'Rempli par le centre', 'يُكمله المركز', 'Hujazwa na kituo'),
      items: ['Administrator/designee signature and date', 'Staff verification of each item actually received; any missing required item remains outstanding'], fields: [] },
  ],
};

// Withdrawal and Termination H2H-07 v1.2. The policy asks families for two written submissions: the family withdrawal
// notice (last day and desired contact method) and a request for review of a proposed center decision (within 5 business
// days). These capture exactly what the policy asks for; no new terms, fees or consent wording are added.
const WT_STAFF = { id: 'staff', who: 'staff', outstanding: true, title: L('Completed by the center', 'Lo completa el centro', 'Rempli par le centre', 'يُكمله المركز', 'Hujazwa na kituo'), fields: [] };
const WITHDRAWAL_NOTICE = {
  id: 'withdrawal-notice', documentId: 'withdrawal-and-termination', code: 'H2H-07', revision: 'v1.2', category: 'other',
  title: L('Written Withdrawal Notice', 'Aviso de retiro por escrito', 'Préavis écrit de retrait', 'إشعار كتابي بالانسحاب', 'Notisi ya Maandishi ya Kujiondoa'),
  sections: [
    { id: 'notice', who: 'parent', title: L('Family-initiated withdrawal', 'Retiro por iniciativa de la familia', 'Retrait à l’initiative de la famille', 'الانسحاب بمبادرة من الأسرة', 'Kujiondoa kwa uamuzi wa familia'),
      note: L('A parent may withdraw a child at any time. For private-pay care, the required notice is 14 calendar days in writing, with the last day and desired contact method stated.',
        'El padre o la madre puede retirar al niño en cualquier momento. Para el cuidado de pago privado, se requiere un aviso por escrito con 14 días calendario de anticipación, en el que se indique el último día y el medio de contacto preferido.',
        'Un parent peut retirer son enfant à tout moment. Pour la garde financée à titre privé, un préavis écrit de 14 jours civils est requis, précisant le dernier jour et le moyen de contact souhaité.',
        'يجوز للوالد سحب الطفل في أي وقت. وفي الرعاية المدفوعة بشكل خاص، يلزم إشعار كتابي قبل 14 يومًا تقويميًا يُذكر فيه اليوم الأخير ووسيلة التواصل المفضّلة.',
        'Mzazi anaweza kumwondoa mtoto katika huduma ya malezi wakati wowote. Kwa huduma ya malezi inayolipiwa na familia yenyewe (private-pay), notisi ya maandishi siku 14 za kalenda kabla ya kuondoka inahitajika, ikieleza siku ya mwisho na njia ya mawasiliano inayopendelewa.'),
      fields: [
        F('lastDay', 'date', L('Last day of care', 'Último día de cuidado', 'Dernier jour de garde', 'آخر يوم للرعاية', 'Siku ya mwisho ya malezi'), { r: true }),
        F('contact', 'text', L('Desired contact method', 'Medio de contacto preferido', 'Moyen de contact souhaité', 'وسيلة التواصل المفضّلة', 'Njia ya mawasiliano inayopendelewa'), { r: true }),
        F('reason', 'area', L('Reason (optional)', 'Motivo (opcional)', 'Motif (facultatif)', 'السبب (اختياري)', 'Sababu (si lazima)')),
      ] },
    { ...WT_STAFF, items: ['Administrator acknowledgment of the notice and effective last day', 'Any applicable notice waiver, county PFCC authorization coordination and final account', 'Transition Out of Center plan, if the family wants one'] },
  ],
};
const REVIEW_REQUEST = {
  id: 'review-request', documentId: 'withdrawal-and-termination', code: 'H2H-07', revision: 'v1.2', category: 'other',
  title: L('Request for Review of a Center Decision', 'Solicitud de revisión de una decisión del centro', 'Demande de réexamen d’une décision du centre', 'طلب مراجعة قرار المركز', 'Ombi la Mapitio ya Uamuzi wa Kituo'),
  sections: [
    { id: 'request', who: 'parent', title: L('Notice and opportunity to resolve', 'Aviso y oportunidad para resolver', 'Préavis et possibilité de régler la situation', 'الإشعار وفرصة الحل', 'Notisi na nafasi ya kutatua'),
      note: L('Review requests must be made within 5 business days. The administrator issues a written decision and effective date.',
        'Las solicitudes de revisión deben presentarse dentro de 5 días hábiles. El administrador emite una decisión por escrito con su fecha de vigencia.',
        'Les demandes de réexamen doivent être présentées dans un délai de 5 jours ouvrables. L’administrateur rend une décision écrite précisant sa date d’effet.',
        'يجب تقديم طلبات المراجعة خلال 5 أيام عمل. ويُصدر مدير المركز قرارًا كتابيًا مع تاريخ سريانه.',
        'Maombi ya mapitio lazima yawasilishwe ndani ya siku 5 za kazi. Msimamizi hutoa uamuzi wa maandishi pamoja na tarehe ya kuanza kutumika.'),
      fields: [
        F('decisionDate', 'date', L('Date of the written proposed decision you received', 'Fecha de la propuesta de decisión por escrito que recibió', 'Date de la proposition de décision écrite reçue', 'تاريخ القرار المقترح المكتوب الذي استلمته', 'Tarehe ya uamuzi unaopendekezwa wa maandishi uliopokea'), { r: true }),
        F('response', 'area', L('Your response and what you would like the center to review', 'Su respuesta y lo que desea que el centro revise', 'Votre réponse et ce que vous souhaitez que le centre réexamine', 'ردّك وما تودّ أن يراجعه المركز', 'Jibu lako na unachotaka kituo kipitie'), { r: true, max: 4000 }),
        F('contact', 'text', L('Desired contact method', 'Medio de contacto preferido', 'Moyen de contact souhaité', 'وسيلة التواصل المفضّلة', 'Njia ya mawasiliano inayopendelewa'), { r: true }),
      ] },
    { ...WT_STAFF, items: ['Administrator review and written decision with effective date', 'Accommodation review where applicable'] },
  ],
};

export const SUPPLEMENTAL_FORMS = Object.fromEntries([DCY_01236, H2H_13, TRANSITION_IN, TRANSITION_WITHIN, TRANSITION_OUT, HANDBOOK_ACK, WITHDRAWAL_NOTICE, REVIEW_REQUEST].map(f => [f.id, f]));
export const UPLOAD_ONLY_CATEGORY = 'other';
export const MODES = ['online', 'upload'];

// ---------------------------------------------------------------- shared validation
export const REFERENCE_RE = /^H2H-\d{8}-[0-9A-F]{8}$/;
const EMAIL_RE = /^[^\s@<>()",;:]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));
const filled = v => (typeof v === 'string' && v.trim() !== '') || v === true || (Array.isArray(v) && v.length > 0);
const cond = (c, a, r) => typeof c === 'function' ? c(a, r ?? a) : Boolean(c);
export const IDENTITY_FIELDS = ['childFirst', 'childLast', 'childDob', 'reference', 'parentName', 'parentRel', 'parentEmail', 'parentPhone'];

// Returns { ok, errors: {path: code}, clean } where `clean` holds only parent-role fields that are visible under the rules.
// Anything else in the request (clinician/staff fields, hidden answers, unknown keys) is dropped and never stored.
export function validateSupplemental(form, mode, identity, answers) {
  const errors = {}; const clean = {}; const id = {};
  const err = (path, code) => { errors[path] ??= code; };
  const str = (v, max) => typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max + 1) : '';
  for (const k of IDENTITY_FIELDS) id[k] = str(identity?.[k], k === 'parentEmail' ? 254 : 120);
  for (const k of ['childFirst', 'childLast', 'parentName', 'parentRel']) if (!id[k]) err(k, 'required'); else if (id[k].length > 100) err(k, 'long');
  if (!isDate(id.childDob)) err('childDob', id.childDob ? 'date' : 'required');
  else if (id.childDob > new Date().toISOString().slice(0, 10) || id.childDob < '1990-01-01') err('childDob', 'date');
  id.reference = id.reference.toUpperCase();
  if (id.reference && !REFERENCE_RE.test(id.reference)) err('reference', 'reference');
  if (!EMAIL_RE.test(id.parentEmail)) err('parentEmail', id.parentEmail ? 'email' : 'required');
  if (id.parentPhone && !/^[0-9+().\-\s]{7,24}$/.test(id.parentPhone)) err('parentPhone', 'required');
  if (!MODES.includes(mode)) err('mode', 'choose');
  if (mode === 'upload') return { ok: !Object.keys(errors).length, errors, identity: id, clean: {} };
  const one = (f, value, a, row, path, out) => {
    if (!cond(f.s ?? true, a, row)) return;
    const need = cond(f.r ?? false, a, row);
    if (f.t === 'check') { if (value === true) out[f.id] = true; else if (need) err(path, 'required'); return; }
    if (f.t === 'yesno') { if (value === 'yes' || value === 'no') out[f.id] = value; else if (need || value !== undefined && value !== '') err(path, 'choose'); return; }
    if (f.t === 'checks') {
      const allowed = new Set(f.o.map(([v]) => v));
      const v = Array.isArray(value) ? [...new Set(value.filter(x => allowed.has(x)))] : [];
      if (v.length) out[f.id] = v; else if (need) err(path, 'required'); return;
    }
    if (f.t === 'date') { if (value === undefined || value === '') { if (need) err(path, 'required'); return; } if (!isDate(value)) err(path, 'date'); else out[f.id] = value; return; }
    const v = str(value, f.max);
    if (!v) { if (need) err(path, 'required'); return; }
    if (v.length > f.max) err(path, 'long'); else out[f.id] = v;
  };
  for (const section of form.sections) {
    if (section.who !== 'parent') continue; // never accepted from the website
    for (const f of section.fields) {
      if (f.t !== 'rep') { one(f, answers?.[f.id], { ...answers, ...clean }, undefined, f.id, clean); continue; }
      if (!cond(f.s ?? true, { ...answers, ...clean })) continue;
      // A row the parent left completely empty is not an answer (an optional repeat may stay blank).
      const rows = (Array.isArray(answers?.[f.id]) ? answers[f.id].slice(0, f.maxRows) : []).filter(row => row && typeof row === 'object' && Object.values(row).some(filled));
      const out = [];
      rows.forEach((row, i) => { const r = {}; const src = row && typeof row === 'object' ? row : {};
        for (const g of f.f) one(g, src[g.id], { ...answers, ...clean }, { ...src, ...r }, `${f.id}.${i}.${g.id}`, r);
        out.push(r); });
      if (out.length < (cond(f.r ?? false, { ...answers, ...clean }) ? f.min : 0)) err(f.id, 'required');
      if (out.length) clean[f.id] = out;
    }
  }
  // DCY 01236: a condition that requires medication, or a medication-only request, needs the permission section.
  if (form.id === 'dcy-01236') {
    const medsFromConditions = (clean.conditions ?? []).some(c => c.needsMed === 'yes');
    if (medsFromConditions && clean.medsRequested !== 'yes') err('medsRequested', 'required');
    if (clean.noCondition && clean.medsRequested === 'no') err('medsRequested', 'required');
  }
  return { ok: !Object.keys(errors).length, errors, identity: id, clean };
}

// What remains open on a parent-completed submission. English: the Director's record language.
export function outstandingItems(form, mode, clean, attachmentCount) {
  const out = [];
  if (mode === 'upload') { out.push('Center review of the uploaded completed form and any signatures it still needs'); return out; }
  if (form.id === 'dcy-01236') {
    const meds = clean.medsRequested === 'yes';
    const procedure = (clean.conditions ?? []).length > 0;
    if (clean.clinicianAttached && !attachmentCount) out.push('Clinician documentation marked as attached was not uploaded');
    if (meds) {
      out.push('Health care professional instructions and signature where required (prescription medication without a label that includes the child’s full name, exact dosage and directions; medical foods; aspirin; topical or non-prescription products used outside manufacturer instructions)');
      out.push('Program staff training signatures for each person who will administer medication or medical food');
      out.push('Center verification of the medication, original container and label before any administration');
    }
    if (procedure) out.push('Program staff training signatures for each person who will perform the procedure (and certified professional trainer signature if a trainer provided instructions)');
    out.push('Center review — this submission does not authorize medication administration until the center completes its review');
    return out;
  }
  for (const s of form.sections) if (s.outstanding && s.items) for (const item of s.items) out.push(item);
  out.push('Center review');
  return out;
}
