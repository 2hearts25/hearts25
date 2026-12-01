#!/usr/bin/env python3
"""Generates p1.json (1.1.0-P1 marketing, family support, programs, FAQ, SEO copy) for all five languages.
Run from the repo root: python3 tools/gen-p1.py
Edit the dictionaries below, regenerate, then run `node build.mjs`."""
import json, os, sys

# RETIRED (final release, December 1, 2026). p1.json now holds management-approved wording (marketing claims approved
# November 28, 2026) that this generator does not contain; running it would overwrite that wording. Edit p1.json directly.
if os.environ.get("H2H_ALLOW_STALE_P1_GENERATOR") != "yes-overwrite-approved-wording":
    sys.exit("tools/gen-p1.py is retired: p1.json is the approved source. Edit p1.json directly.")

L = {}

# ---------------------------------------------------------------- ENGLISH
L['en'] = dict(
 home=dict(
  h="More Than Childcare. We're Here for Your Whole Family.",
  intro="At Heart to Heart Enrichment Center, we believe supporting children means supporting their families, too. From early learning and homework assistance to helping families navigate public benefits, we are committed to helping our community grow and thrive.",
  cta=["Explore Family Support","Request More Information","Schedule a Tour"],
  cards=[
   ["Wraparound Services","Supporting families beyond childcare through individualized assistance and connections to community resources."],
   ["Public Benefits Assistance","Helping families understand and navigate available public benefits and assistance programs."],
   ["Free Childcare for Eligible Families","Welcoming families participating in Ohio's Publicly Funded Child Care program."],
   ["Homework Assistance","Dedicated homework time for school-age children, with help available when needed."],
   ["Toddler Potty Training","Patient, encouraging potty training support as toddlers develop independence."],
   ["Free Meals","Free meals for children in our care."],
   ["Free School Transportation","School pickup offered within 10 miles of the center, subject to route availability."],
   ["Multicultural Community","A welcoming environment for families from diverse cultural and linguistic backgrounds."]]),
 fs=dict(
  sections=[
   ["Supporting Your Entire Family","Heart to Heart provides support beyond traditional childcare. We know that finding care, paying for it and managing work, school and home can be hard, and we want families to feel welcome asking for help."],
   ["Wraparound Services","We help families identify what they need, understand the resources available to them and connect with appropriate community assistance. Support is individualized, because every family's situation is different."],
   ["Public Benefits Assistance","Our team can help you understand available public benefits, learn how applications work and identify the agencies or resources that can help. Applications are submitted to, and decisions are made by, the agencies that run each program."],
   ["Childcare Financial Assistance","Ohio families who participate in Publicly Funded Child Care (PFCC) are welcome at Heart to Heart. Eligible families with full coverage receive childcare at no tuition cost, and PFCC families pay no registration fee. We can help you understand your childcare benefits and the application steps. The PFCC program and your county agency determine eligibility, authorized coverage and any copay."],
   ["Family and Community Resources","If you need help beyond childcare, ask us. We can help you find community resources such as food, health care and family services, and point you to organizations that can assist."],
   ["Community and Family Events","Heart to Heart is committed to community engagement and family enrichment activities that bring families together. We will share event information with families when plans are confirmed."]],
  direct=["What we provide directly and what we refer","Directly: childcare, free meals for children in our care, free school transportation within our pickup area, homework time and help, and help with questions about our programs and enrollment. Through referrals and resource navigation: public benefits, health care, food assistance and other community services provided by outside organizations. Heart to Heart is not a government agency, a licensed benefits advisor or a legal representative, and it does not decide benefits eligibility."],
  res=dict(h="Public benefits and community resources",
   intro="These are official external programs. Each agency determines eligibility and runs its own application process.",
   help="Not sure where to begin? Our team can help you understand available resources and connect you with the appropriate organizations.",
   disclaimer="Heart to Heart does not provide these benefits directly. Eligibility and decisions belong to the agency that administers each program.",
   notice="For your privacy, please do not send Social Security numbers, benefits account logins, income documents, government ID numbers or medical records through our website forms.",
   items=[["Ohio Publicly Funded Child Care (Cuyahoga County child care assistance)","pfcc"],["Ohio Benefits (apply for and manage benefits)","benefits"],["Cuyahoga County Job and Family Services","cuyahoga"],["SNAP food assistance (apply through Ohio Benefits)","snap"],["Medicaid (Ohio Department of Medicaid)","medicaid"],["WIC nutrition program (Ohio Department of Health)","wic"],["Ohio Works First cash assistance (Ohio Department of Job and Family Services)","owf"],["211 Ohio community resource directory","211"],["United Way of Greater Cleveland 2-1-1 Resource Line","uw"]])),
 prog={
  "heads":["Program overview","Developmental goals and social-emotional growth","Activities and learning through play","Daily care and family communication","Services for your family"],
  "infants-toddlers":[
   "Our infant and toddler program offers warm, attentive care for our youngest children. Caregivers help children settle in, feel secure and adjust to new routines.",
   "We focus on building trust and early communication, supporting growing independence and helping children begin to connect with caregivers and peers.",
   "Children explore through play, songs, stories and hands-on discovery that match their age and abilities.",
   "Caregivers follow children's individual needs for feeding, rest and diapering, and share how the day went with families.",
   "Free meals for children in our care, potty training support for toddlers, and family support including help understanding childcare benefits. PFCC families are welcome."],
  "preschool":[
   "Our preschool program helps children build confidence, curiosity and early learning skills in a caring, structured environment.",
   "We support language, early math and literacy readiness, cooperation, sharing, following routines and managing big feelings.",
   "Learning happens through play, creative activities, stories, music and time with friends, with activities suited to the age group.",
   "Children are cared for through a predictable daily routine, and staff keep in touch with families about how their child is doing.",
   "Free meals for children in our care, potty training support where needed, and family support including help understanding childcare benefits. PFCC families are welcome."],
  "school-age":[
   "Our school-age program supports children before and after school hours with caring supervision, activities and a place to belong.",
   "We encourage responsibility, positive study habits, teamwork and confidence, and we help children build friendships.",
   "Children enjoy play, creative activities and time to relax and socialize after a long school day.",
   "Staff care for children through the afternoon routine and keep families informed.",
   "Homework time and assistance when needed, free school transportation with pickup within 10 miles of the center (subject to school and route availability), free meals for children in our care, and family support. PFCC families are welcome."]},
 hw=dict(h="Learning Doesn't End When School Does",
  p="Our school-age program provides dedicated homework time in a supportive environment. Children are encouraged to complete their school assignments, develop positive study habits and build confidence in their abilities. Our staff are available to provide homework assistance when needed.",
  b=["A dedicated opportunity to complete school assignments.","Support when children encounter difficulties.","Encouragement of independence and positive study habits.","More opportunities for family time after childcare."]),
 potty=dict(h="Growing Independence, One Milestone at a Time",
  p="We provide patient, encouraging potty training support for toddlers as they develop independence and confidence. Our staff work alongside parents to support consistent routines and each child's individual developmental readiness.",
  b=["Positive encouragement.","Respect for each child's developmental readiness.","Open communication with parents.","Consistency between home and childcare.","Respectful, supportive care."]),
 faqLinks=dict(register="Register your child",tour="Schedule a tour",info="Request more information",safety="Safety and licensing",license="Ohio Child Care Search",support="Family support",programs="Our programs",tuition="Tuition and childcare assistance",contact="Contact us",privacy="Privacy"),
 faq=[
  ["What are your operating hours?","We are open 6:00 AM–6:00 PM. Call us to confirm holiday schedules.","contact"],
  ["Where is Heart to Heart located?","3095 W. 25th Street, Cleveland, Ohio 44113.","contact"],
  ["Do you accept PFCC families?","Yes. Families who participate in Ohio's Publicly Funded Child Care (PFCC) program are welcome.","tuition"],
  ["Can my family qualify for free childcare?","Free childcare tuition is available for eligible families who receive full coverage through PFCC. Ohio's PFCC program and your county agency determine eligibility, authorized coverage and any copay. We can help you understand the process.","tuition"],
  ["Is there an application fee?","No. There is no application fee.","register"],
  ["Do you charge PFCC registration fees?","No. PFCC families pay no registration fee.","tuition"],
  ["Are meals provided?","Yes. We provide free meals for children in our care. Call us with questions about menus or allergies.","programs"],
  ["Do you offer school transportation?","Yes. We offer free school transportation for school-age children.","programs"],
  ["How far does your school pickup service extend?","School pickup is offered within 10 miles of the center, subject to school and route availability. Contact us to confirm your school.","contact"],
  ["Do children receive homework assistance?","Yes. School-age children have dedicated homework time, and staff provide homework assistance when needed.","programs"],
  ["Do you help toddlers with potty training?","Yes. We provide patient, encouraging potty training support in partnership with parents and based on each child's developmental readiness. Potty training is not a requirement for enrollment.","programs"],
  ["What are wraparound services?","Wraparound services support families beyond childcare through individualized assistance and connections to community resources.","support"],
  ["Can you help my family navigate public benefits?","We can help you understand available public benefits and application steps and connect you with the right organizations. The agencies that run each program make eligibility decisions.","support"],
  ["How can I schedule a tour?","Use the tour request form or call (216) 938-6771. A requested time is not confirmed until our team follows up.","tour"],
  ["How can I request more information?","Use the Request More Information form or call us. Please do not include children's names, medical details or ID numbers in the form.","info"],
  ["How do I register my child?","Complete the online registration form. Our team will contact you about availability, required paperwork and next steps.","register"],
  ["How can I verify your Ohio childcare license?","Search Ohio Child Care Search for Heart to Heart Enrichment Center or license number 000000300622.","license"],
  ["What staff safety and training policies does the center maintain?","Staff are subject to applicable comprehensive screening, including state and federal criminal background checks. Center policy calls for appropriate CPR, first aid and communicable disease training. See our Safety page for details.","safety"],
  ["What languages is the website available in?","English, Spanish, French, Arabic and Swahili. This describes the website only; ask the team about language support in person.","contact"],
  ["Does submitting an online registration guarantee enrollment?","No. Registration lets us know you are interested. Enrollment depends on availability, paperwork and confirmation from our team.","register"]],
 seo=dict(
  home_title="Childcare & Daycare in Cleveland, OH | Heart to Heart Enrichment Center",
  home_desc="Heart to Heart Enrichment Center offers childcare, free tuition for eligible families, free meals, school transportation, homework assistance and family support in Cleveland, Ohio. Schedule a tour or request more information.",
  meta={
   "programs":["Childcare Programs in Cleveland, Ohio","Infant, toddler, preschool and school-age childcare on West 25th Street in Cleveland, with free meals, school transportation, homework assistance and potty training support."],
   "programs/infants-toddlers":["Infant & Toddler Childcare in Cleveland","Nurturing infant and toddler daycare in Cleveland, Ohio, with free meals and patient potty training support. PFCC families welcome."],
   "programs/preschool":["Preschool Childcare in Cleveland","Preschool childcare in Cleveland, Ohio with learning through play, free meals and family support. PFCC families welcome."],
   "programs/school-age":["School-Age Childcare with Homework Help in Cleveland","School-age childcare in Cleveland with homework assistance, free school transportation within 10 miles and free meals. PFCC families welcome."],
   "family-support":["Family Support & Public Benefits Assistance in Cleveland","Wraparound services and help understanding public benefits, PFCC childcare assistance and community resources for Cleveland families."],
   "tuition-assistance":["Free & Affordable Childcare for Eligible Families in Cleveland","PFCC childcare provider in Cleveland. Free tuition for eligible families with full coverage, no application fee and no registration fee for PFCC families."],
   "faq":["Childcare FAQ | Hours, PFCC, Meals, Transportation","Answers about hours, PFCC and free childcare, meals, school transportation, homework help, potty training, safety and registration in Cleveland."]}),
 privacy=["Website analytics","We count visits and clicks, such as page views, button and phone-link clicks, form starts and successful submissions, together with your website language, the website you came from and campaign tags in the link (UTM parameters). We store only daily totals. We never send names, email addresses, phone numbers, free-text messages or other personal details to analytics, and we use no advertising pixels or cross-site tracking. The site does not run analytics if your browser sends a Do Not Track or Global Privacy Control signal."]
)

# ---------------------------------------------------------------- SPANISH
L['es'] = dict(
 home=dict(
  h="Más que cuidado infantil. Estamos aquí para toda tu familia.",
  intro="En Heart to Heart Enrichment Center creemos que apoyar a los niños también significa apoyar a sus familias. Desde el aprendizaje temprano y la ayuda con las tareas hasta orientar a las familias sobre los beneficios públicos, nos comprometemos a ayudar a que nuestra comunidad crezca y prospere.",
  cta=["Conoce el apoyo familiar","Solicitar más información","Programar una visita"],
  cards=[
   ["Servicios integrales","Apoyamos a las familias más allá del cuidado infantil con ayuda individualizada y conexiones con recursos de la comunidad."],
   ["Ayuda con beneficios públicos","Ayudamos a las familias a entender y recorrer los beneficios públicos y programas de asistencia disponibles."],
   ["Cuidado gratuito para familias elegibles","Damos la bienvenida a las familias que participan en el programa Publicly Funded Child Care (PFCC) de Ohio."],
   ["Ayuda con las tareas","Tiempo dedicado a las tareas para niños en edad escolar, con ayuda cuando la necesiten."],
   ["Control de esfínteres para niños pequeños","Apoyo paciente y alentador mientras los niños pequeños ganan independencia."],
   ["Comidas gratis","Comidas gratis para los niños a nuestro cuidado."],
   ["Transporte escolar gratis","Recogida en la escuela dentro de 10 millas del centro, sujeta a la disponibilidad de rutas."],
   ["Comunidad multicultural","Un ambiente acogedor para familias de distintos orígenes culturales y lingüísticos."]]),
 fs=dict(
  sections=[
   ["Apoyo para toda tu familia","Heart to Heart ofrece apoyo más allá del cuidado infantil tradicional. Sabemos que encontrar cuidado, pagarlo y organizar el trabajo, la escuela y el hogar puede ser difícil, y queremos que las familias se sientan cómodas pidiendo ayuda."],
   ["Servicios integrales","Ayudamos a las familias a identificar lo que necesitan, entender los recursos disponibles y conectarse con la asistencia comunitaria adecuada. El apoyo es individualizado, porque cada familia es diferente."],
   ["Ayuda con beneficios públicos","Nuestro equipo puede ayudarte a entender los beneficios públicos disponibles, cómo funcionan las solicitudes y qué agencias o recursos pueden ayudarte. Las solicitudes se presentan ante las agencias que administran cada programa, y ellas toman las decisiones."],
   ["Asistencia económica para el cuidado infantil","Las familias de Ohio que participan en Publicly Funded Child Care (PFCC) son bienvenidas en Heart to Heart. Las familias elegibles con cobertura completa reciben cuidado sin costo de matrícula, y las familias PFCC no pagan cuota de inscripción. Podemos ayudarte a entender tus beneficios de cuidado infantil y los pasos de la solicitud. El programa PFCC y la agencia de tu condado determinan la elegibilidad, la cobertura autorizada y cualquier copago."],
   ["Recursos para la familia y la comunidad","Si necesitas ayuda más allá del cuidado infantil, pregúntanos. Podemos ayudarte a encontrar recursos comunitarios como alimentos, atención médica y servicios para familias, y orientarte hacia organizaciones que pueden ayudarte."],
   ["Eventos comunitarios y familiares","Heart to Heart se compromete con la participación comunitaria y con actividades de enriquecimiento familiar que reúnan a las familias. Compartiremos la información de los eventos cuando los planes estén confirmados."]],
  direct=["Lo que ofrecemos directamente y lo que derivamos","Directamente: cuidado infantil, comidas gratis para los niños a nuestro cuidado, transporte escolar gratis dentro de nuestra zona de recogida, tiempo y ayuda con las tareas, y ayuda con preguntas sobre nuestros programas y la inscripción. Mediante derivaciones y orientación sobre recursos: beneficios públicos, atención médica, asistencia alimentaria y otros servicios comunitarios que ofrecen organizaciones externas. Heart to Heart no es una agencia gubernamental, ni un asesor autorizado en beneficios, ni un representante legal, y no decide la elegibilidad para beneficios."],
  res=dict(h="Beneficios públicos y recursos comunitarios",
   intro="Estos son programas externos oficiales. Cada agencia determina la elegibilidad y administra su propio proceso de solicitud.",
   help="¿No sabes por dónde empezar? Nuestro equipo puede ayudarte a entender los recursos disponibles y conectarte con las organizaciones adecuadas.",
   disclaimer="Heart to Heart no ofrece estos beneficios directamente. La elegibilidad y las decisiones corresponden a la agencia que administra cada programa.",
   notice="Por tu privacidad, no envíes números de Seguro Social, claves de cuentas de beneficios, documentos de ingresos, números de identificación oficial ni expedientes médicos mediante los formularios de nuestro sitio.",
   items=[["Cuidado infantil con fondos públicos de Ohio (asistencia del condado de Cuyahoga)","pfcc"],["Ohio Benefits (solicitar y administrar beneficios)","benefits"],["Servicios de Trabajo y Familia del condado de Cuyahoga","cuyahoga"],["Asistencia alimentaria SNAP (solicita en Ohio Benefits)","snap"],["Medicaid (Departamento de Medicaid de Ohio)","medicaid"],["Programa de nutrición WIC (Departamento de Salud de Ohio)","wic"],["Asistencia en efectivo Ohio Works First (Departamento de Trabajo y Servicios Familiares de Ohio)","owf"],["Directorio de recursos comunitarios 211 Ohio","211"],["Línea de recursos 2-1-1 de United Way of Greater Cleveland","uw"]])),
 prog={
  "heads":["Descripción del programa","Metas de desarrollo y crecimiento socioemocional","Actividades y aprendizaje a través del juego","Cuidado diario y comunicación con la familia","Servicios para tu familia"],
  "infants-toddlers":[
   "Nuestro programa para bebés y niños pequeños ofrece un cuidado cálido y atento para los más pequeños. Los cuidadores ayudan a los niños a adaptarse, sentirse seguros y acostumbrarse a nuevas rutinas.",
   "Nos enfocamos en generar confianza y comunicación temprana, apoyar la independencia que va creciendo y ayudar a los niños a conectarse con sus cuidadores y compañeros.",
   "Los niños exploran mediante el juego, canciones, cuentos y descubrimientos con las manos, adecuados a su edad y capacidades.",
   "Los cuidadores atienden las necesidades individuales de cada niño para comer, descansar y cambiarse el pañal, y cuentan a las familias cómo fue el día.",
   "Comidas gratis para los niños a nuestro cuidado, apoyo para el control de esfínteres de los niños pequeños y apoyo familiar, incluida ayuda para entender los beneficios de cuidado infantil. Las familias PFCC son bienvenidas."],
  "preschool":[
   "Nuestro programa preescolar ayuda a los niños a ganar confianza, curiosidad y habilidades de aprendizaje temprano en un ambiente afectuoso y organizado.",
   "Apoyamos el lenguaje, la preparación en matemáticas y lectura inicial, la cooperación, el compartir, el seguimiento de rutinas y el manejo de las emociones intensas.",
   "El aprendizaje ocurre a través del juego, actividades creativas, cuentos, música y tiempo con amigos, con actividades adecuadas para el grupo de edad.",
   "Los niños reciben cuidado con una rutina diaria predecible, y el personal mantiene el contacto con las familias sobre cómo le va a su hijo.",
   "Comidas gratis para los niños a nuestro cuidado, apoyo para el control de esfínteres cuando se necesite y apoyo familiar, incluida ayuda para entender los beneficios de cuidado infantil. Las familias PFCC son bienvenidas."],
  "school-age":[
   "Nuestro programa para edad escolar apoya a los niños antes y después del horario escolar con supervisión afectuosa, actividades y un lugar donde sentirse parte.",
   "Fomentamos la responsabilidad, los buenos hábitos de estudio, el trabajo en equipo y la confianza, y ayudamos a los niños a hacer amistades.",
   "Los niños disfrutan del juego, de actividades creativas y de tiempo para relajarse y convivir después de un largo día escolar.",
   "El personal atiende a los niños durante la rutina de la tarde y mantiene informadas a las familias.",
   "Tiempo para las tareas y ayuda cuando se necesite, transporte escolar gratis con recogida dentro de 10 millas del centro (sujeta a la disponibilidad de escuela y ruta), comidas gratis para los niños a nuestro cuidado y apoyo familiar. Las familias PFCC son bienvenidas."]},
 hw=dict(h="El aprendizaje no termina cuando termina la escuela",
  p="Nuestro programa para edad escolar ofrece tiempo dedicado a las tareas en un ambiente de apoyo. Animamos a los niños a completar sus tareas escolares, desarrollar buenos hábitos de estudio y ganar confianza en sus capacidades. Nuestro personal puede ayudar con las tareas cuando se necesite.",
  b=["Una oportunidad dedicada para completar las tareas escolares.","Apoyo cuando los niños encuentran dificultades.","Fomento de la independencia y de buenos hábitos de estudio.","Más tiempo en familia después del cuidado infantil."]),
 potty=dict(h="Creciendo en independencia, un paso a la vez",
  p="Ofrecemos apoyo paciente y alentador para el control de esfínteres mientras los niños pequeños ganan independencia y confianza. Nuestro personal trabaja junto con los padres para mantener rutinas constantes y respetar la madurez de cada niño.",
  b=["Aliento positivo.","Respeto por la madurez de desarrollo de cada niño.","Comunicación abierta con los padres.","Coherencia entre el hogar y el cuidado infantil.","Cuidado respetuoso y de apoyo."]),
 faqLinks=dict(register="Inscribe a tu hijo",tour="Programar una visita",info="Solicitar más información",safety="Seguridad y licencia",license="Ohio Child Care Search",support="Apoyo familiar",programs="Nuestros programas",tuition="Matrícula y asistencia para el cuidado infantil",contact="Contáctanos",privacy="Privacidad"),
 faq=[
  ["¿Cuál es su horario?","Abrimos de 6:00 a. m. a 6:00 p. m. Llámanos para confirmar los horarios en días festivos.","contact"],
  ["¿Dónde está Heart to Heart?","En 3095 W. 25th Street, Cleveland, Ohio 44113.","contact"],
  ["¿Aceptan familias PFCC?","Sí. Las familias que participan en el programa Publicly Funded Child Care (PFCC) de Ohio son bienvenidas.","tuition"],
  ["¿Mi familia puede calificar para cuidado infantil gratuito?","La matrícula es gratuita para familias elegibles que reciben cobertura completa mediante PFCC. El programa PFCC de Ohio y la agencia de tu condado determinan la elegibilidad, la cobertura autorizada y cualquier copago. Podemos ayudarte a entender el proceso.","tuition"],
  ["¿Hay cuota de solicitud?","No. No hay cuota de solicitud.","register"],
  ["¿Cobran cuota de inscripción a las familias PFCC?","No. Las familias PFCC no pagan cuota de inscripción.","tuition"],
  ["¿Se ofrecen comidas?","Sí. Ofrecemos comidas gratis para los niños a nuestro cuidado. Llámanos si tienes preguntas sobre menús o alergias.","programs"],
  ["¿Ofrecen transporte escolar?","Sí. Ofrecemos transporte escolar gratis para niños en edad escolar.","programs"],
  ["¿Hasta dónde llega el servicio de recogida escolar?","La recogida escolar se ofrece dentro de 10 millas del centro, sujeta a la disponibilidad de escuela y ruta. Contáctanos para confirmar tu escuela.","contact"],
  ["¿Los niños reciben ayuda con las tareas?","Sí. Los niños en edad escolar tienen tiempo dedicado a las tareas, y el personal ayuda cuando se necesita.","programs"],
  ["¿Ayudan a los niños pequeños con el control de esfínteres?","Sí. Ofrecemos apoyo paciente y alentador, junto con los padres y según la madurez de cada niño. Controlar esfínteres no es requisito para inscribirse.","programs"],
  ["¿Qué son los servicios integrales?","Son servicios que apoyan a las familias más allá del cuidado infantil, con ayuda individualizada y conexiones con recursos de la comunidad.","support"],
  ["¿Pueden ayudar a mi familia con los beneficios públicos?","Podemos ayudarte a entender los beneficios públicos disponibles y los pasos de solicitud, y conectarte con las organizaciones adecuadas. Las agencias que administran cada programa deciden la elegibilidad.","support"],
  ["¿Cómo puedo programar una visita?","Usa el formulario de solicitud de visita o llama al (216) 938-6771. La hora solicitada no está confirmada hasta que nuestro equipo te contacte.","tour"],
  ["¿Cómo puedo solicitar más información?","Usa el formulario Solicitar más información o llámanos. No incluyas nombres de niños, datos médicos ni números de identificación en el formulario.","info"],
  ["¿Cómo inscribo a mi hijo?","Completa el formulario de inscripción en línea. Nuestro equipo se comunicará contigo sobre cupos, documentos requeridos y próximos pasos.","register"],
  ["¿Cómo puedo verificar su licencia de cuidado infantil de Ohio?","Busca en Ohio Child Care Search a Heart to Heart Enrichment Center o el número de licencia 000000300622.","license"],
  ["¿Qué políticas de seguridad y capacitación del personal mantiene el centro?","El personal se somete a la evaluación integral que corresponda, incluidas verificaciones de antecedentes penales estatales y federales. La política del centro contempla capacitación adecuada en RCP, primeros auxilios y enfermedades transmisibles. Consulta la página de Seguridad.","safety"],
  ["¿En qué idiomas está disponible el sitio web?","En inglés, español, francés, árabe y suajili. Esto describe solo el sitio web; pregunta al equipo por el apoyo de idiomas en persona.","contact"],
  ["¿Enviar una inscripción en línea garantiza el cupo?","No. La inscripción nos avisa de tu interés. El cupo depende de la disponibilidad, los documentos y la confirmación de nuestro equipo.","register"]],
 seo=dict(
  home_title="Cuidado infantil y guardería en Cleveland, OH | Heart to Heart Enrichment Center",
  home_desc="Heart to Heart Enrichment Center ofrece cuidado infantil, matrícula gratuita para familias elegibles, comidas gratis, transporte escolar, ayuda con las tareas y apoyo familiar en Cleveland, Ohio. Programa una visita o solicita información.",
  meta={
   "programs":["Programas de cuidado infantil en Cleveland, Ohio","Cuidado para bebés, niños pequeños, preescolar y edad escolar en West 25th Street, Cleveland, con comidas gratis, transporte escolar, ayuda con las tareas y apoyo para el control de esfínteres."],
   "programs/infants-toddlers":["Cuidado de bebés y niños pequeños en Cleveland","Guardería afectuosa para bebés y niños pequeños en Cleveland, Ohio, con comidas gratis y apoyo paciente para el control de esfínteres. Familias PFCC bienvenidas."],
   "programs/preschool":["Cuidado preescolar en Cleveland","Cuidado preescolar en Cleveland, Ohio, con aprendizaje a través del juego, comidas gratis y apoyo familiar. Familias PFCC bienvenidas."],
   "programs/school-age":["Cuidado en edad escolar con ayuda con las tareas en Cleveland","Cuidado para niños en edad escolar en Cleveland con ayuda con las tareas, transporte escolar gratis dentro de 10 millas y comidas gratis. Familias PFCC bienvenidas."],
   "family-support":["Apoyo familiar y ayuda con beneficios públicos en Cleveland","Servicios integrales y ayuda para entender beneficios públicos, asistencia PFCC para el cuidado infantil y recursos comunitarios para familias de Cleveland."],
   "tuition-assistance":["Cuidado infantil gratuito y asequible para familias elegibles en Cleveland","Proveedor PFCC en Cleveland. Matrícula gratuita para familias elegibles con cobertura completa, sin cuota de solicitud y sin cuota de inscripción para familias PFCC."],
   "faq":["Preguntas frecuentes | Horario, PFCC, comidas, transporte","Respuestas sobre horario, PFCC y cuidado gratuito, comidas, transporte escolar, tareas, control de esfínteres, seguridad e inscripción en Cleveland."]}),
 privacy=["Estadísticas del sitio web","Contamos visitas y clics, como páginas vistas, clics en botones y en enlaces de teléfono, inicios de formulario y envíos exitosos, junto con el idioma del sitio, el sitio de origen y las etiquetas de campaña del enlace (parámetros UTM). Guardamos solo totales diarios. Nunca enviamos nombres, correos electrónicos, teléfonos, mensajes de texto libre ni otros datos personales a las estadísticas, y no usamos píxeles publicitarios ni seguimiento entre sitios. El sitio no ejecuta estadísticas si tu navegador envía una señal de No rastrear o Global Privacy Control."]
)

# ---------------------------------------------------------------- FRENCH
L['fr'] = dict(
 home=dict(
  h="Bien plus qu’une garde d’enfants. Nous sommes là pour toute votre famille.",
  intro="À Heart to Heart Enrichment Center, nous croyons que soutenir les enfants, c’est aussi soutenir leurs familles. De l’éveil précoce et de l’aide aux devoirs à l’accompagnement dans les aides publiques, nous nous engageons à aider notre communauté à grandir et à s’épanouir.",
  cta=["Découvrir le soutien aux familles","Demander plus d’informations","Planifier une visite"],
  cards=[
   ["Services d’accompagnement global","Un soutien aux familles au-delà de la garde, grâce à une aide personnalisée et à des liens avec les ressources de la communauté."],
   ["Aide pour les prestations publiques","Nous aidons les familles à comprendre les prestations et programmes d’aide publics et à s’y retrouver."],
   ["Garde gratuite pour les familles admissibles","Nous accueillons les familles qui participent au programme Publicly Funded Child Care (PFCC) de l’Ohio."],
   ["Aide aux devoirs","Un temps réservé aux devoirs pour les enfants d’âge scolaire, avec de l’aide au besoin."],
   ["Apprentissage de la propreté","Un accompagnement patient et encourageant pendant que les tout-petits gagnent en autonomie."],
   ["Repas gratuits","Des repas gratuits pour les enfants que nous accueillons."],
   ["Transport scolaire gratuit","Ramassage à l’école dans un rayon de 10 miles autour du centre, selon les trajets disponibles."],
   ["Communauté multiculturelle","Un cadre chaleureux pour les familles d’horizons culturels et linguistiques variés."]]),
 fs=dict(
  sections=[
   ["Soutenir toute votre famille","Heart to Heart offre un soutien qui va au-delà de la garde d’enfants traditionnelle. Trouver une place, la financer et concilier travail, école et maison peut être difficile ; nous voulons que les familles se sentent à l’aise pour demander de l’aide."],
   ["Services d’accompagnement global","Nous aidons les familles à cerner leurs besoins, à comprendre les ressources disponibles et à se mettre en lien avec l’aide communautaire appropriée. L’accompagnement est personnalisé, car chaque famille est différente."],
   ["Aide pour les prestations publiques","Notre équipe peut vous aider à comprendre les prestations publiques disponibles, le fonctionnement des demandes et les organismes ou ressources qui peuvent vous aider. Les demandes sont déposées auprès des organismes qui gèrent chaque programme, et ce sont eux qui décident."],
   ["Aide financière pour la garde d’enfants","Les familles de l’Ohio qui participent au programme Publicly Funded Child Care (PFCC) sont les bienvenues à Heart to Heart. Les familles admissibles bénéficiant d’une couverture complète n’ont aucuns frais de scolarité à payer, et les familles PFCC ne paient pas de frais d’inscription. Nous pouvons vous aider à comprendre vos prestations de garde et les étapes de la demande. Le programme PFCC et l’agence de votre comté déterminent l’admissibilité, la couverture autorisée et toute quote-part."],
   ["Ressources familiales et communautaires","Si vous avez besoin d’aide au-delà de la garde d’enfants, demandez-nous. Nous pouvons vous aider à trouver des ressources communautaires (alimentation, santé, services aux familles) et vous orienter vers des organismes qui peuvent vous aider."],
   ["Événements communautaires et familiaux","Heart to Heart s’engage dans la vie communautaire et dans des activités d’enrichissement qui rassemblent les familles. Nous communiquerons les informations sur les événements une fois les projets confirmés."]],
  direct=["Ce que nous offrons directement et ce vers quoi nous orientons","Directement : la garde d’enfants, les repas gratuits pour les enfants que nous accueillons, le transport scolaire gratuit dans notre zone de ramassage, le temps et l’aide pour les devoirs, et de l’aide pour vos questions sur nos programmes et l’inscription. Par orientation et accompagnement vers les ressources : prestations publiques, santé, aide alimentaire et autres services communautaires offerts par des organismes extérieurs. Heart to Heart n’est ni un organisme gouvernemental, ni un conseiller agréé en prestations, ni un représentant légal, et ne décide pas de l’admissibilité aux prestations."],
  res=dict(h="Prestations publiques et ressources communautaires",
   intro="Ces programmes officiels sont extérieurs au centre. Chaque organisme détermine l’admissibilité et gère sa propre procédure de demande.",
   help="Vous ne savez pas par où commencer ? Notre équipe peut vous aider à comprendre les ressources disponibles et à vous mettre en lien avec les organismes appropriés.",
   disclaimer="Heart to Heart n’offre pas directement ces prestations. L’admissibilité et les décisions relèvent de l’organisme qui gère chaque programme.",
   notice="Pour protéger votre vie privée, n’envoyez pas de numéro de sécurité sociale, d’identifiants de compte de prestations, de justificatifs de revenus, de numéros de pièce d’identité ni de dossiers médicaux via les formulaires de notre site.",
   items=[["Garde d’enfants financée par l’Ohio (aide du comté de Cuyahoga)","pfcc"],["Ohio Benefits (demander et gérer des prestations)","benefits"],["Services de l’emploi et de la famille du comté de Cuyahoga","cuyahoga"],["Aide alimentaire SNAP (demande via Ohio Benefits)","snap"],["Medicaid (département de Medicaid de l’Ohio)","medicaid"],["Programme de nutrition WIC (département de la Santé de l’Ohio)","wic"],["Aide en espèces Ohio Works First (département de l’Emploi et des Services à la famille de l’Ohio)","owf"],["Répertoire de ressources communautaires 211 Ohio","211"],["Ligne de ressources 2-1-1 de United Way of Greater Cleveland","uw"]])),
 prog={
  "heads":["Présentation du programme","Objectifs de développement et épanouissement socio-émotionnel","Activités et apprentissage par le jeu","Soins quotidiens et communication avec la famille","Services pour votre famille"],
  "infants-toddlers":[
   "Notre programme pour bébés et tout-petits offre des soins chaleureux et attentifs aux plus jeunes. Les éducateurs aident les enfants à s’adapter, à se sentir en sécurité et à s’habituer aux nouvelles routines.",
   "Nous misons sur la confiance et la communication précoce, soutenons l’autonomie naissante et aidons les enfants à créer des liens avec les adultes et les autres enfants.",
   "Les enfants explorent par le jeu, les chansons, les histoires et la découverte manuelle, adaptés à leur âge et à leurs capacités.",
   "Les éducateurs respectent les besoins de chaque enfant pour les repas, le repos et les changes, et racontent aux familles le déroulement de la journée.",
   "Repas gratuits pour les enfants que nous accueillons, accompagnement de l’apprentissage de la propreté pour les tout-petits et soutien aux familles, y compris de l’aide pour comprendre les prestations de garde. Les familles PFCC sont les bienvenues."],
  "preschool":[
   "Notre programme préscolaire aide les enfants à gagner en confiance, en curiosité et en compétences d’apprentissage précoce dans un cadre bienveillant et structuré.",
   "Nous soutenons le langage, la préparation aux premiers apprentissages en calcul et en lecture, la coopération, le partage, le respect des routines et la gestion des grandes émotions.",
   "L’apprentissage passe par le jeu, les activités créatives, les histoires, la musique et le temps entre amis, avec des activités adaptées au groupe d’âge.",
   "Les enfants sont accueillis selon une routine quotidienne prévisible, et l’équipe reste en contact avec les familles sur le quotidien de leur enfant.",
   "Repas gratuits pour les enfants que nous accueillons, accompagnement de l’apprentissage de la propreté au besoin et soutien aux familles, y compris de l’aide pour comprendre les prestations de garde. Les familles PFCC sont les bienvenues."],
  "school-age":[
   "Notre programme pour enfants d’âge scolaire accompagne les enfants avant et après l’école avec une surveillance bienveillante, des activités et un lieu où ils se sentent à leur place.",
   "Nous encourageons le sens des responsabilités, de bonnes habitudes de travail, l’esprit d’équipe et la confiance, et nous aidons les enfants à se faire des amis.",
   "Les enfants profitent du jeu, d’activités créatives et de moments pour se détendre et échanger après une longue journée d’école.",
   "L’équipe encadre les enfants pendant la routine de l’après-midi et tient les familles informées.",
   "Temps consacré aux devoirs et aide au besoin, transport scolaire gratuit avec ramassage dans un rayon de 10 miles du centre (selon l’école et les trajets disponibles), repas gratuits pour les enfants que nous accueillons et soutien aux familles. Les familles PFCC sont les bienvenues."]},
 hw=dict(h="L’apprentissage ne s’arrête pas à la sortie de l’école",
  p="Notre programme pour enfants d’âge scolaire offre un temps réservé aux devoirs dans un cadre bienveillant. Nous encourageons les enfants à terminer leurs travaux scolaires, à acquérir de bonnes habitudes de travail et à prendre confiance en leurs capacités. Notre équipe peut aider pour les devoirs au besoin.",
  b=["Un moment réservé pour terminer les travaux scolaires.","Du soutien lorsque les enfants rencontrent des difficultés.","Un encouragement à l’autonomie et à de bonnes habitudes de travail.","Plus de temps en famille après la garde."]),
 potty=dict(h="Grandir en autonomie, une étape à la fois",
  p="Nous offrons un accompagnement patient et encourageant de l’apprentissage de la propreté pendant que les tout-petits gagnent en autonomie et en confiance. Notre équipe travaille avec les parents pour maintenir des routines cohérentes et respecter la maturité de chaque enfant.",
  b=["Des encouragements positifs.","Le respect de la maturité de chaque enfant.","Une communication ouverte avec les parents.","La cohérence entre la maison et la garde.","Des soins respectueux et bienveillants."]),
 faqLinks=dict(register="Inscrire votre enfant",tour="Planifier une visite",info="Demander plus d’informations",safety="Sécurité et licence",license="Ohio Child Care Search",support="Soutien aux familles",programs="Nos programmes",tuition="Frais et aide pour la garde d’enfants",contact="Nous contacter",privacy="Confidentialité"),
 faq=[
  ["Quels sont vos horaires ?","Nous sommes ouverts de 6 h à 18 h. Appelez-nous pour confirmer les horaires des jours fériés.","contact"],
  ["Où se trouve Heart to Heart ?","Au 3095 W. 25th Street, Cleveland, Ohio 44113.","contact"],
  ["Acceptez-vous les familles PFCC ?","Oui. Les familles qui participent au programme Publicly Funded Child Care (PFCC) de l’Ohio sont les bienvenues.","tuition"],
  ["Ma famille peut-elle bénéficier de la garde gratuite ?","Les frais de scolarité sont gratuits pour les familles admissibles qui bénéficient d’une couverture complète via le PFCC. Le programme PFCC de l’Ohio et l’agence de votre comté déterminent l’admissibilité, la couverture autorisée et toute quote-part. Nous pouvons vous aider à comprendre la procédure.","tuition"],
  ["Y a-t-il des frais de dossier ?","Non. Il n’y a pas de frais de dossier.","register"],
  ["Facturez-vous des frais d’inscription aux familles PFCC ?","Non. Les familles PFCC ne paient pas de frais d’inscription.","tuition"],
  ["Les repas sont-ils fournis ?","Oui. Nous offrons des repas gratuits aux enfants que nous accueillons. Appelez-nous pour toute question sur les menus ou les allergies.","programs"],
  ["Proposez-vous un transport scolaire ?","Oui. Nous offrons un transport scolaire gratuit pour les enfants d’âge scolaire.","programs"],
  ["Jusqu’où va votre service de ramassage scolaire ?","Le ramassage scolaire est offert dans un rayon de 10 miles autour du centre, selon l’école et les trajets disponibles. Contactez-nous pour confirmer votre école.","contact"],
  ["Les enfants reçoivent-ils de l’aide aux devoirs ?","Oui. Les enfants d’âge scolaire disposent d’un temps réservé aux devoirs, et l’équipe aide au besoin.","programs"],
  ["Aidez-vous les tout-petits à apprendre la propreté ?","Oui. Nous offrons un accompagnement patient et encourageant, en lien avec les parents et selon la maturité de chaque enfant. La propreté n’est pas une condition d’inscription.","programs"],
  ["Que sont les services d’accompagnement global ?","Ce sont des services qui soutiennent les familles au-delà de la garde, grâce à une aide personnalisée et à des liens avec les ressources de la communauté.","support"],
  ["Pouvez-vous aider ma famille avec les prestations publiques ?","Nous pouvons vous aider à comprendre les prestations publiques disponibles et les étapes de la demande, et vous mettre en lien avec les bons organismes. Ce sont les organismes qui gèrent chaque programme qui décident de l’admissibilité.","support"],
  ["Comment planifier une visite ?","Utilisez le formulaire de demande de visite ou appelez le (216) 938-6771. L’horaire demandé n’est pas confirmé tant que notre équipe ne vous a pas recontacté.","tour"],
  ["Comment demander plus d’informations ?","Utilisez le formulaire Demander plus d’informations ou appelez-nous. N’indiquez ni nom d’enfant, ni détail médical, ni numéro d’identité dans le formulaire.","info"],
  ["Comment inscrire mon enfant ?","Remplissez le formulaire d’inscription en ligne. Notre équipe vous contactera au sujet des places disponibles, des documents requis et des prochaines étapes.","register"],
  ["Comment vérifier votre licence de garde d’enfants de l’Ohio ?","Recherchez Heart to Heart Enrichment Center ou le numéro de licence 000000300622 dans Ohio Child Care Search.","license"],
  ["Quelles politiques de sécurité et de formation du personnel le centre maintient-il ?","Le personnel fait l’objet des vérifications complètes applicables, y compris des vérifications des antécédents judiciaires au niveau de l’État et au niveau fédéral. La politique du centre prévoit une formation adaptée en RCR, en premiers secours et en maladies transmissibles. Consultez la page Sécurité.","safety"],
  ["Dans quelles langues le site est-il disponible ?","En anglais, espagnol, français, arabe et swahili. Cela concerne uniquement le site web ; renseignez-vous auprès de l’équipe sur le soutien linguistique sur place.","contact"],
  ["Envoyer une inscription en ligne garantit-il une place ?","Non. L’inscription nous indique votre intérêt. L’admission dépend des places disponibles, des documents et de la confirmation de notre équipe.","register"]],
 seo=dict(
  home_title="Garde d’enfants et garderie à Cleveland, OH | Heart to Heart Enrichment Center",
  home_desc="Heart to Heart Enrichment Center offre garde d’enfants, frais de scolarité gratuits pour les familles admissibles, repas gratuits, transport scolaire, aide aux devoirs et soutien aux familles à Cleveland, Ohio. Planifiez une visite ou demandez des informations.",
  meta={
   "programs":["Programmes de garde d’enfants à Cleveland, Ohio","Garde de bébés, tout-petits, préscolaire et âge scolaire sur West 25th Street à Cleveland, avec repas gratuits, transport scolaire, aide aux devoirs et accompagnement de la propreté."],
   "programs/infants-toddlers":["Garde de bébés et de tout-petits à Cleveland","Garderie chaleureuse pour bébés et tout-petits à Cleveland, Ohio, avec repas gratuits et accompagnement patient de la propreté. Familles PFCC bienvenues."],
   "programs/preschool":["Garde préscolaire à Cleveland","Garde préscolaire à Cleveland, Ohio, avec apprentissage par le jeu, repas gratuits et soutien aux familles. Familles PFCC bienvenues."],
   "programs/school-age":["Garde d’âge scolaire avec aide aux devoirs à Cleveland","Garde d’enfants d’âge scolaire à Cleveland avec aide aux devoirs, transport scolaire gratuit dans un rayon de 10 miles et repas gratuits. Familles PFCC bienvenues."],
   "family-support":["Soutien aux familles et aide pour les prestations publiques à Cleveland","Accompagnement global et aide pour comprendre les prestations publiques, l’aide PFCC à la garde et les ressources communautaires pour les familles de Cleveland."],
   "tuition-assistance":["Garde gratuite et abordable pour les familles admissibles à Cleveland","Prestataire PFCC à Cleveland. Frais de scolarité gratuits pour les familles admissibles avec couverture complète, sans frais de dossier ni frais d’inscription pour les familles PFCC."],
   "faq":["FAQ garde d’enfants | Horaires, PFCC, repas, transport","Réponses sur les horaires, le PFCC et la garde gratuite, les repas, le transport scolaire, l’aide aux devoirs, la propreté, la sécurité et l’inscription à Cleveland."]}),
 privacy=["Statistiques du site","Nous comptons les visites et les clics, comme les pages vues, les clics sur les boutons et sur les liens de téléphone, les débuts de formulaire et les envois réussis, ainsi que la langue du site, le site d’origine et les balises de campagne du lien (paramètres UTM). Nous ne conservons que des totaux quotidiens. Nous n’envoyons jamais de noms, d’adresses courriel, de numéros de téléphone, de messages libres ni d’autres données personnelles aux statistiques, et nous n’utilisons ni pixels publicitaires ni suivi intersites. Le site n’exécute pas les statistiques si votre navigateur envoie un signal Ne pas suivre ou Global Privacy Control."]
)

# ---------------------------------------------------------------- ARABIC
L['ar'] = dict(
 home=dict(
  h="أكثر من رعاية الأطفال. نحن هنا لأسرتك كلها.",
  intro="في Heart to Heart Enrichment Center نؤمن بأن دعم الأطفال يعني دعم أسرهم أيضًا. من التعلّم المبكر والمساعدة في الواجبات المدرسية إلى مساعدة الأسر على فهم المنافع العامة والتعامل معها، نلتزم بمساعدة مجتمعنا على النمو والازدهار.",
  cta=["اطّلع على دعم الأسرة","اطلب مزيدًا من المعلومات","احجز زيارة"],
  cards=[
   ["خدمات داعمة شاملة","ندعم الأسر إلى ما هو أبعد من رعاية الأطفال عبر مساعدة مخصّصة وربطها بموارد المجتمع."],
   ["المساعدة في المنافع العامة","نساعد الأسر على فهم المنافع العامة وبرامج المساعدة المتاحة والتعامل معها."],
   ["رعاية مجانية للأسر المؤهلة","نرحّب بالأسر المشاركة في برنامج رعاية الأطفال الممولة حكوميًا (PFCC) في أوهايو."],
   ["المساعدة في الواجبات المدرسية","وقت مخصّص للواجبات لأطفال المرحلة المدرسية، مع مساعدة عند الحاجة."],
   ["دعم التدرّب على استخدام المرحاض","دعم صبور ومشجّع بينما يكتسب الأطفال الصغار الاستقلالية."],
   ["وجبات مجانية","وجبات مجانية للأطفال في رعايتنا."],
   ["نقل مدرسي مجاني","استقبال الأطفال من المدرسة ضمن 10 أميال من المركز، بحسب توفّر المسارات."],
   ["مجتمع متعدد الثقافات","بيئة مرحِّبة بالأسر من خلفيات ثقافية ولغوية متنوعة."]]),
 fs=dict(
  sections=[
   ["دعم أسرتك بأكملها","يقدّم Heart to Heart دعمًا يتجاوز رعاية الأطفال التقليدية. ندرك أن العثور على رعاية وتحمّل تكلفتها وتنظيم العمل والدراسة والبيت قد يكون صعبًا، ونريد أن تشعر الأسر بالراحة في طلب المساعدة."],
   ["خدمات داعمة شاملة","نساعد الأسر على تحديد احتياجاتها وفهم الموارد المتاحة لها والتواصل مع المساعدة المناسبة في المجتمع. الدعم مخصّص لكل أسرة لأن ظروف كل أسرة مختلفة."],
   ["المساعدة في المنافع العامة","يمكن لفريقنا مساعدتك على فهم المنافع العامة المتاحة وكيفية عمل الطلبات وتحديد الجهات أو الموارد التي يمكنها مساعدتك. تُقدَّم الطلبات إلى الجهات التي تدير كل برنامج، وهي التي تتخذ القرارات."],
   ["المساعدة المالية لرعاية الأطفال","الأسر في أوهايو المشاركة في برنامج رعاية الأطفال الممولة حكوميًا (PFCC) مرحَّب بها في Heart to Heart. تحصل الأسر المؤهلة ذات التغطية الكاملة على الرعاية دون رسوم دراسية، ولا تدفع أسر PFCC رسوم تسجيل. يمكننا مساعدتك على فهم منافع رعاية الأطفال وخطوات التقديم. يحدّد برنامج PFCC ومكتب المقاطعة الأهلية والتغطية المعتمدة وأي مشاركة في التكلفة."],
   ["موارد الأسرة والمجتمع","إذا احتجت إلى مساعدة تتجاوز رعاية الأطفال فاسألنا. يمكننا مساعدتك في العثور على موارد مجتمعية مثل الغذاء والرعاية الصحية وخدمات الأسرة، وإرشادك إلى جهات يمكنها مساعدتك."],
   ["فعاليات المجتمع والأسرة","يلتزم Heart to Heart بالمشاركة المجتمعية وبأنشطة إثراء الأسرة التي تجمع العائلات. سنشارك معلومات الفعاليات مع الأسر عندما تتأكد الخطط."]],
  direct=["ما نقدّمه مباشرة وما نحيل إليه","مباشرة: رعاية الأطفال، والوجبات المجانية للأطفال في رعايتنا، والنقل المدرسي المجاني ضمن منطقة الاستقبال لدينا، ووقت الواجبات والمساعدة فيها، والمساعدة في أسئلتك حول برامجنا والتسجيل. عبر الإحالة والإرشاد إلى الموارد: المنافع العامة والرعاية الصحية والمساعدة الغذائية وخدمات مجتمعية أخرى تقدّمها جهات خارجية. Heart to Heart ليس جهة حكومية ولا مستشارًا مرخّصًا في المنافع ولا ممثلًا قانونيًا، ولا يقرّر أهلية الحصول على المنافع."],
  res=dict(h="المنافع العامة وموارد المجتمع",
   intro="هذه برامج رسمية خارجية. تحدّد كل جهة الأهلية وتدير إجراءات التقديم الخاصة بها.",
   help="لست متأكدًا من أين تبدأ؟ يمكن لفريقنا مساعدتك على فهم الموارد المتاحة وربطك بالجهات المناسبة.",
   disclaimer="لا يقدّم Heart to Heart هذه المنافع مباشرة. الأهلية والقرارات من اختصاص الجهة التي تدير كل برنامج.",
   notice="حفاظًا على خصوصيتك، يُرجى عدم إرسال أرقام الضمان الاجتماعي أو بيانات الدخول إلى حسابات المنافع أو مستندات الدخل أو أرقام الهوية الرسمية أو السجلات الطبية عبر نماذج موقعنا.",
   items=[["رعاية الأطفال الممولة حكوميًا في أوهايو (مساعدة مقاطعة كوياهوغا)","pfcc"],["Ohio Benefits (للتقدّم بطلب المنافع وإدارتها)","benefits"],["خدمات الوظائف والأسرة في مقاطعة كوياهوغا","cuyahoga"],["المساعدة الغذائية SNAP (قدّم طلبك عبر Ohio Benefits)","snap"],["Medicaid (إدارة Medicaid في أوهايو)","medicaid"],["برنامج التغذية WIC (إدارة الصحة في أوهايو)","wic"],["المساعدة النقدية Ohio Works First (إدارة الوظائف وخدمات الأسرة في أوهايو)","owf"],["دليل موارد المجتمع 211 Ohio","211"],["خط موارد 2-1-1 التابع لـ United Way of Greater Cleveland","uw"]])),
 prog={
  "heads":["نظرة عامة على البرنامج","أهداف النمو والتطور الاجتماعي والعاطفي","الأنشطة والتعلّم من خلال اللعب","الرعاية اليومية والتواصل مع الأسرة","خدمات لأسرتك"],
  "infants-toddlers":[
   "يقدّم برنامج الرضّع والأطفال الصغار رعاية دافئة ومنتبهة لأصغر أطفالنا. يساعد مقدّمو الرعاية الأطفال على الاستقرار والشعور بالأمان والتأقلم مع الروتين الجديد.",
   "نركّز على بناء الثقة والتواصل المبكر ودعم الاستقلالية المتنامية ومساعدة الأطفال على التواصل مع مقدّمي الرعاية وأقرانهم.",
   "يستكشف الأطفال من خلال اللعب والأغاني والقصص والاكتشاف العملي بما يناسب أعمارهم وقدراتهم.",
   "يراعي مقدّمو الرعاية احتياجات كل طفل في الطعام والراحة وتغيير الحفاض، ويطلعون الأسر على كيف مرّ اليوم.",
   "وجبات مجانية للأطفال في رعايتنا، ودعم التدرّب على استخدام المرحاض للأطفال الصغار، ودعم للأسرة يشمل المساعدة في فهم منافع رعاية الأطفال. أسر PFCC مرحَّب بها."],
  "preschool":[
   "يساعد برنامج ما قبل المدرسة الأطفال على بناء الثقة والفضول ومهارات التعلّم المبكر في بيئة حانية ومنظّمة.",
   "ندعم اللغة والاستعداد المبكر للرياضيات والقراءة والتعاون والمشاركة واتباع الروتين والتعامل مع المشاعر الكبيرة.",
   "يحدث التعلّم من خلال اللعب والأنشطة الإبداعية والقصص والموسيقى والوقت مع الأصدقاء، بأنشطة تناسب الفئة العمرية.",
   "يحظى الأطفال برعاية ضمن روتين يومي متوقَّع، ويبقى الفريق على تواصل مع الأسر حول حال أطفالهم.",
   "وجبات مجانية للأطفال في رعايتنا، ودعم التدرّب على استخدام المرحاض عند الحاجة، ودعم للأسرة يشمل المساعدة في فهم منافع رعاية الأطفال. أسر PFCC مرحَّب بها."],
  "school-age":[
   "يدعم برنامج المرحلة المدرسية الأطفال قبل الدوام المدرسي وبعده برقابة حانية وأنشطة ومكان يشعرون فيه بالانتماء.",
   "نشجّع المسؤولية وعادات الدراسة الإيجابية والعمل الجماعي والثقة، ونساعد الأطفال على تكوين الصداقات.",
   "يستمتع الأطفال باللعب والأنشطة الإبداعية ووقت للاسترخاء والتواصل بعد يوم دراسي طويل.",
   "يرعى الفريق الأطفال خلال روتين فترة ما بعد الظهر ويُبقي الأسر على اطّلاع.",
   "وقت مخصّص للواجبات ومساعدة عند الحاجة، ونقل مدرسي مجاني مع استقبال الأطفال ضمن 10 أميال من المركز (بحسب توفّر المدرسة والمسار)، ووجبات مجانية للأطفال في رعايتنا، ودعم للأسرة. أسر PFCC مرحَّب بها."]},
 hw=dict(h="التعلّم لا يتوقف عند انتهاء المدرسة",
  p="يوفّر برنامج المرحلة المدرسية لدينا وقتًا مخصّصًا للواجبات في بيئة داعمة. نشجّع الأطفال على إكمال واجباتهم المدرسية وتكوين عادات دراسية إيجابية وبناء الثقة بقدراتهم. وفريقنا متاح لتقديم المساعدة في الواجبات عند الحاجة.",
  b=["فرصة مخصّصة لإكمال الواجبات المدرسية.","دعم عندما يواجه الأطفال صعوبات.","تشجيع الاستقلالية وعادات الدراسة الإيجابية.","مزيد من الوقت للأسرة بعد انتهاء الرعاية."]),
 potty=dict(h="استقلالية تنمو، خطوة بعد خطوة",
  p="نقدّم دعمًا صبورًا ومشجّعًا للتدرّب على استخدام المرحاض بينما يكتسب الأطفال الصغار الاستقلالية والثقة. يعمل فريقنا مع الوالدين لدعم روتين ثابت ومراعاة جاهزية كل طفل للنمو.",
  b=["التشجيع الإيجابي.","احترام جاهزية كل طفل للنمو.","تواصل مفتوح مع الوالدين.","الاتساق بين البيت والرعاية.","رعاية محترمة وداعمة."]),
 faqLinks=dict(register="سجّل طفلك",tour="احجز زيارة",info="اطلب مزيدًا من المعلومات",safety="السلامة والترخيص",license="Ohio Child Care Search",support="دعم الأسرة",programs="برامجنا",tuition="الرسوم والمساعدة في رعاية الأطفال",contact="اتصل بنا",privacy="الخصوصية"),
 faq=[
  ["ما ساعات العمل لديكم؟","نعمل من 6:00 صباحًا حتى 6:00 مساءً. اتصل بنا لتأكيد مواعيد العطلات.","contact"],
  ["أين يقع Heart to Heart؟","3095 W. 25th Street, Cleveland, Ohio 44113.","contact"],
  ["هل تقبلون أسر PFCC؟","نعم. الأسر المشاركة في برنامج رعاية الأطفال الممولة حكوميًا (PFCC) في أوهايو مرحَّب بها.","tuition"],
  ["هل يمكن لأسرتي أن تحصل على رعاية مجانية؟","الرسوم الدراسية مجانية للأسر المؤهلة التي تحصل على تغطية كاملة عبر PFCC. يحدّد برنامج PFCC في أوهايو ومكتب مقاطعتك الأهلية والتغطية المعتمدة وأي مشاركة في التكلفة. يمكننا مساعدتك على فهم الإجراءات.","tuition"],
  ["هل توجد رسوم تقديم؟","لا. لا توجد رسوم تقديم.","register"],
  ["هل تفرضون رسوم تسجيل على أسر PFCC؟","لا. لا تدفع أسر PFCC رسوم تسجيل.","tuition"],
  ["هل تُقدَّم وجبات؟","نعم. نقدّم وجبات مجانية للأطفال في رعايتنا. اتصل بنا لأي أسئلة عن قوائم الطعام أو الحساسية.","programs"],
  ["هل تقدّمون نقلًا مدرسيًا؟","نعم. نقدّم نقلًا مدرسيًا مجانيًا لأطفال المرحلة المدرسية.","programs"],
  ["إلى أي مدى تمتد خدمة الاستقبال من المدرسة؟","نستقبل الأطفال من المدارس ضمن 10 أميال من المركز، بحسب توفّر المدرسة والمسار. تواصل معنا لتأكيد مدرستك.","contact"],
  ["هل يحصل الأطفال على مساعدة في الواجبات؟","نعم. لأطفال المرحلة المدرسية وقت مخصّص للواجبات، ويقدّم الفريق المساعدة عند الحاجة.","programs"],
  ["هل تساعدون الأطفال الصغار في التدرّب على استخدام المرحاض؟","نعم. نقدّم دعمًا صبورًا ومشجّعًا بالتعاون مع الوالدين وبحسب جاهزية كل طفل. والتدرّب على المرحاض ليس شرطًا للتسجيل.","programs"],
  ["ما الخدمات الداعمة الشاملة؟","هي خدمات تدعم الأسر إلى ما هو أبعد من رعاية الأطفال عبر مساعدة مخصّصة وربطها بموارد المجتمع.","support"],
  ["هل يمكنكم مساعدة أسرتي في المنافع العامة؟","يمكننا مساعدتك على فهم المنافع العامة المتاحة وخطوات التقديم وربطك بالجهات المناسبة. الجهات التي تدير كل برنامج هي التي تقرّر الأهلية.","support"],
  ["كيف أحجز زيارة؟","استخدم نموذج طلب الزيارة أو اتصل على (216) 938-6771. لا يُعدّ الموعد المطلوب مؤكَّدًا إلا بعد أن يتواصل معك فريقنا.","tour"],
  ["كيف أطلب مزيدًا من المعلومات؟","استخدم نموذج طلب مزيد من المعلومات أو اتصل بنا. يُرجى عدم كتابة أسماء الأطفال أو تفاصيل طبية أو أرقام هوية في النموذج.","info"],
  ["كيف أسجّل طفلي؟","املأ نموذج التسجيل عبر الإنترنت. سيتواصل معك فريقنا بشأن الأماكن المتاحة والوثائق المطلوبة والخطوات التالية.","register"],
  ["كيف أتحقق من ترخيص رعاية الأطفال في أوهايو؟","ابحث في Ohio Child Care Search عن Heart to Heart Enrichment Center أو رقم الترخيص 000000300622.","license"],
  ["ما سياسات سلامة الموظفين وتدريبهم لدى المركز؟","يخضع الموظفون للفحص الشامل المعمول به، بما في ذلك التحقق من السجل الجنائي على مستوى الولاية والمستوى الاتحادي. وتنص سياسة المركز على تدريب مناسب في الإنعاش القلبي الرئوي والإسعافات الأولية والأمراض المعدية. راجع صفحة السلامة.","safety"],
  ["بأي لغات يتوفر الموقع؟","الإنجليزية والإسبانية والفرنسية والعربية والسواحيلية. هذا يخص الموقع فقط؛ اسأل الفريق عن الدعم اللغوي عند الزيارة.","contact"],
  ["هل يضمن إرسال التسجيل عبر الإنترنت قبول طفلي؟","لا. يخبرنا التسجيل باهتمامك. يعتمد القبول على توفّر الأماكن والوثائق وتأكيد فريقنا.","register"]],
 seo=dict(
  home_title="رعاية الأطفال والحضانة في كليفلاند، أوهايو | Heart to Heart Enrichment Center",
  home_desc="يقدّم Heart to Heart Enrichment Center رعاية الأطفال ورسومًا دراسية مجانية للأسر المؤهلة ووجبات مجانية ونقلًا مدرسيًا ومساعدة في الواجبات ودعمًا للأسرة في كليفلاند، أوهايو. احجز زيارة أو اطلب المزيد من المعلومات.",
  meta={
   "programs":["برامج رعاية الأطفال في كليفلاند، أوهايو","رعاية الرضّع والأطفال الصغار وما قبل المدرسة والمرحلة المدرسية في West 25th Street بكليفلاند، مع وجبات مجانية ونقل مدرسي ومساعدة في الواجبات ودعم التدرّب على المرحاض."],
   "programs/infants-toddlers":["رعاية الرضّع والأطفال الصغار في كليفلاند","حضانة حانية للرضّع والأطفال الصغار في كليفلاند، أوهايو، مع وجبات مجانية ودعم صبور للتدرّب على المرحاض. أسر PFCC مرحَّب بها."],
   "programs/preschool":["رعاية ما قبل المدرسة في كليفلاند","رعاية ما قبل المدرسة في كليفلاند، أوهايو، مع التعلّم من خلال اللعب ووجبات مجانية ودعم للأسرة. أسر PFCC مرحَّب بها."],
   "programs/school-age":["رعاية المرحلة المدرسية مع مساعدة في الواجبات في كليفلاند","رعاية لأطفال المرحلة المدرسية في كليفلاند مع مساعدة في الواجبات ونقل مدرسي مجاني ضمن 10 أميال ووجبات مجانية. أسر PFCC مرحَّب بها."],
   "family-support":["دعم الأسرة والمساعدة في المنافع العامة في كليفلاند","خدمات داعمة شاملة ومساعدة في فهم المنافع العامة ومساعدة PFCC لرعاية الأطفال وموارد المجتمع لأسر كليفلاند."],
   "tuition-assistance":["رعاية أطفال مجانية وميسورة للأسر المؤهلة في كليفلاند","مزوّد رعاية PFCC في كليفلاند. رسوم دراسية مجانية للأسر المؤهلة ذات التغطية الكاملة، دون رسوم تقديم ودون رسوم تسجيل لأسر PFCC."],
   "faq":["أسئلة شائعة عن رعاية الأطفال | الساعات وPFCC والوجبات والنقل","إجابات عن ساعات العمل وPFCC والرعاية المجانية والوجبات والنقل المدرسي والواجبات والتدرّب على المرحاض والسلامة والتسجيل في كليفلاند."]}),
 privacy=["تحليلات الموقع","نحصي الزيارات والنقرات، مثل مشاهدات الصفحات والنقر على الأزرار وروابط الهاتف وبدء النماذج وعمليات الإرسال الناجحة، إلى جانب لغة الموقع والموقع الذي جئت منه ووسوم الحملة في الرابط (معلمات UTM). نحتفظ بالمجاميع اليومية فقط. لا نرسل أبدًا الأسماء أو عناوين البريد الإلكتروني أو أرقام الهاتف أو الرسائل النصية الحرة أو أي بيانات شخصية أخرى إلى التحليلات، ولا نستخدم بكسلات إعلانية ولا تتبعًا عبر المواقع. لا يشغّل الموقع التحليلات إذا أرسل متصفحك إشارة عدم التتبع أو Global Privacy Control."]
)

# ---------------------------------------------------------------- SWAHILI
L['sw'] = dict(
 home=dict(
  h="Zaidi ya malezi ya watoto. Tuko hapa kwa familia yako yote.",
  intro="Katika Heart to Heart Enrichment Center, tunaamini kuwasaidia watoto kunamaanisha kusaidia familia zao pia. Kuanzia kujifunza mapema na msaada wa kazi za nyumbani hadi kusaidia familia kuelewa na kupitia misaada ya umma, tumejitolea kusaidia jamii yetu kukua na kustawi.",
  cta=["Soma kuhusu msaada kwa familia","Omba maelezo zaidi","Panga ziara"],
  cards=[
   ["Huduma jumuishi","Tunasaidia familia zaidi ya malezi ya watoto kwa msaada wa kibinafsi na kuziunganisha na rasilimali za jamii."],
   ["Msaada kuhusu misaada ya umma","Tunasaidia familia kuelewa na kupitia misaada na programu za umma zinazopatikana."],
   ["Malezi bila malipo kwa familia zinazostahili","Tunakaribisha familia zinazoshiriki katika programu ya Publicly Funded Child Care (PFCC) ya Ohio."],
   ["Msaada wa kazi za nyumbani","Muda maalum wa kazi za nyumbani kwa watoto wa umri wa shule, na msaada unapohitajika."],
   ["Mafunzo ya kutumia choo kwa watoto wadogo","Msaada wa uvumilivu na kutia moyo watoto wadogo wanapopata uhuru."],
   ["Chakula bila malipo","Chakula bila malipo kwa watoto walio katika uangalizi wetu."],
   ["Usafiri wa shule bila malipo","Kuchukua watoto shuleni ndani ya maili 10 kutoka kituoni, kulingana na upatikanaji wa njia."],
   ["Jamii ya tamaduni mbalimbali","Mazingira ya ukarimu kwa familia za asili tofauti za kitamaduni na lugha."]]),
 fs=dict(
  sections=[
   ["Kusaidia familia yako yote","Heart to Heart hutoa msaada zaidi ya malezi ya kawaida ya watoto. Tunajua kupata huduma, kuigharamia na kusawazisha kazi, shule na nyumbani kunaweza kuwa vigumu, na tunataka familia ziwe huru kuomba msaada."],
   ["Huduma jumuishi","Tunasaidia familia kutambua mahitaji yao, kuelewa rasilimali zilizopo na kuunganishwa na msaada unaofaa wa jamii. Msaada hutolewa kulingana na hali ya kila familia, kwa sababu kila familia ni tofauti."],
   ["Msaada kuhusu misaada ya umma","Timu yetu inaweza kukusaidia kuelewa misaada ya umma inayopatikana, jinsi maombi yanavyofanya kazi na mashirika au rasilimali zinazoweza kukusaidia. Maombi huwasilishwa kwa mashirika yanayosimamia kila programu, na ndiyo hufanya maamuzi."],
   ["Msaada wa gharama za malezi","Familia za Ohio zinazoshiriki katika Publicly Funded Child Care (PFCC) zinakaribishwa Heart to Heart. Familia zinazostahili zenye ufadhili kamili hupata malezi bila ada ya masomo, na familia za PFCC hazilipi ada ya usajili. Tunaweza kukusaidia kuelewa faida zako za malezi na hatua za kuomba. Programu ya PFCC na ofisi ya kaunti yako huamua kustahili, ufadhili ulioidhinishwa na mchango wowote wa gharama."],
   ["Rasilimali za familia na jamii","Ukihitaji msaada zaidi ya malezi ya watoto, tuulize. Tunaweza kukusaidia kupata rasilimali za jamii kama chakula, huduma za afya na huduma za familia, na kukuelekeza kwa mashirika yanayoweza kusaidia."],
   ["Matukio ya jamii na familia","Heart to Heart imejitolea kushiriki katika jamii na shughuli za kuimarisha familia zinazowaleta familia pamoja. Tutashiriki taarifa za matukio na familia mipango itakapothibitishwa."]],
  direct=["Tunachotoa moja kwa moja na tunachoelekeza","Moja kwa moja: malezi ya watoto, chakula bila malipo kwa watoto walio katika uangalizi wetu, usafiri wa shule bila malipo ndani ya eneo letu la kuchukua watoto, muda na msaada wa kazi za nyumbani, na msaada kwa maswali kuhusu programu zetu na usajili. Kupitia rufaa na kuelekeza kwa rasilimali: misaada ya umma, huduma za afya, msaada wa chakula na huduma nyingine za jamii zinazotolewa na mashirika ya nje. Heart to Heart si shirika la serikali, si mshauri aliyeidhinishwa wa misaada, wala si mwakilishi wa kisheria, na haiamui kustahili misaada."],
  res=dict(h="Misaada ya umma na rasilimali za jamii",
   intro="Hizi ni programu rasmi za nje. Kila shirika huamua kustahili na husimamia utaratibu wake wa kuomba.",
   help="Huna uhakika wa kuanzia wapi? Timu yetu inaweza kukusaidia kuelewa rasilimali zilizopo na kukuunganisha na mashirika yanayofaa.",
   disclaimer="Heart to Heart haitoi misaada hii moja kwa moja. Kustahili na maamuzi ni la shirika linalosimamia kila programu.",
   notice="Kwa faragha yako, tafadhali usitume namba za Hifadhi ya Jamii, nywila za akaunti za misaada, nyaraka za kipato, namba za vitambulisho vya serikali wala kumbukumbu za matibabu kupitia fomu za tovuti yetu.",
   items=[["Malezi ya watoto yanayofadhiliwa na umma Ohio (msaada wa kaunti ya Cuyahoga)","pfcc"],["Ohio Benefits (kuomba na kusimamia misaada)","benefits"],["Huduma za Kazi na Familia za Kaunti ya Cuyahoga","cuyahoga"],["Msaada wa chakula SNAP (omba kupitia Ohio Benefits)","snap"],["Medicaid (Idara ya Medicaid ya Ohio)","medicaid"],["Programu ya lishe WIC (Idara ya Afya ya Ohio)","wic"],["Msaada wa fedha Ohio Works First (Idara ya Kazi na Huduma za Familia ya Ohio)","owf"],["Orodha ya rasilimali za jamii 211 Ohio","211"],["Laini ya rasilimali 2-1-1 ya United Way of Greater Cleveland","uw"]])),
 prog={
  "heads":["Muhtasari wa programu","Malengo ya ukuaji na maendeleo ya kijamii na kihisia","Shughuli na kujifunza kupitia mchezo","Huduma za kila siku na mawasiliano na familia","Huduma kwa familia yako"],
  "infants-toddlers":[
   "Programu yetu ya watoto wachanga na wadogo hutoa malezi ya joto na umakini kwa watoto wetu wadogo zaidi. Walezi huwasaidia watoto kutulia, kujisikia salama na kuzoea ratiba mpya.",
   "Tunalenga kujenga uaminifu na mawasiliano ya mapema, kuunga mkono uhuru unaokua na kuwasaidia watoto kuhusiana na walezi na wenzao.",
   "Watoto hugundua kupitia mchezo, nyimbo, hadithi na ugunduzi kwa mikono unaolingana na umri na uwezo wao.",
   "Walezi huzingatia mahitaji ya kila mtoto ya kula, kupumzika na kubadilishwa nepi, na huwaeleza familia siku ilivyokuwa.",
   "Chakula bila malipo kwa watoto walio katika uangalizi wetu, msaada wa mafunzo ya choo kwa watoto wadogo, na msaada kwa familia ikiwemo kuelewa faida za malezi. Familia za PFCC zinakaribishwa."],
  "preschool":[
   "Programu yetu ya awali ya shule huwasaidia watoto kujenga kujiamini, udadisi na stadi za kujifunza mapema katika mazingira ya upendo na mpangilio.",
   "Tunaunga mkono lugha, maandalizi ya hesabu na kusoma, ushirikiano, kushiriki, kufuata ratiba na kudhibiti hisia kubwa.",
   "Kujifunza hufanyika kupitia mchezo, shughuli za ubunifu, hadithi, muziki na muda na marafiki, kwa shughuli zinazofaa kundi la umri.",
   "Watoto hulelewa kwa ratiba ya kila siku inayotabirika, na wafanyakazi huwasiliana na familia kuhusu maendeleo ya mtoto wao.",
   "Chakula bila malipo kwa watoto walio katika uangalizi wetu, msaada wa mafunzo ya choo inapohitajika, na msaada kwa familia ikiwemo kuelewa faida za malezi. Familia za PFCC zinakaribishwa."],
  "school-age":[
   "Programu yetu ya umri wa shule huwasaidia watoto kabla na baada ya masaa ya shule kwa usimamizi wa upendo, shughuli na mahali pa kujisikia sehemu ya kikundi.",
   "Tunahimiza uwajibikaji, tabia nzuri za kusoma, kazi ya pamoja na kujiamini, na tunawasaidia watoto kupata marafiki.",
   "Watoto hufurahia mchezo, shughuli za ubunifu na muda wa kupumzika na kushirikiana baada ya siku ndefu ya shule.",
   "Wafanyakazi huwatunza watoto katika ratiba ya alasiri na kuwajulisha familia.",
   "Muda wa kazi za nyumbani na msaada unapohitajika, usafiri wa shule bila malipo na kuchukua watoto ndani ya maili 10 kutoka kituoni (kulingana na upatikanaji wa shule na njia), chakula bila malipo kwa watoto walio katika uangalizi wetu, na msaada kwa familia. Familia za PFCC zinakaribishwa."]},
 hw=dict(h="Kujifunza hakuishii shule inapoisha",
  p="Programu yetu ya umri wa shule hutoa muda maalum wa kazi za nyumbani katika mazingira ya msaada. Watoto huhimizwa kumaliza kazi zao za shule, kujenga tabia nzuri za kusoma na kujiamini katika uwezo wao. Wafanyakazi wetu wako tayari kutoa msaada wa kazi za nyumbani inapohitajika.",
  b=["Nafasi maalum ya kumaliza kazi za shule.","Msaada watoto wanapokumbana na ugumu.","Kuhimiza uhuru na tabia nzuri za kusoma.","Muda zaidi wa familia baada ya malezi."]),
 potty=dict(h="Kukua katika uhuru, hatua moja kwa wakati",
  p="Tunatoa msaada wa uvumilivu na kutia moyo wa mafunzo ya choo kwa watoto wadogo wanapopata uhuru na kujiamini. Wafanyakazi wetu hushirikiana na wazazi kuunga mkono ratiba thabiti na utayari wa maendeleo wa kila mtoto.",
  b=["Kutia moyo kwa njia chanya.","Kuheshimu utayari wa maendeleo wa kila mtoto.","Mawasiliano ya wazi na wazazi.","Uthabiti kati ya nyumbani na malezi.","Huduma ya heshima na msaada."]),
 faqLinks=dict(register="Sajili mtoto wako",tour="Panga ziara",info="Omba maelezo zaidi",safety="Usalama na leseni",license="Ohio Child Care Search",support="Msaada kwa familia",programs="Programu zetu",tuition="Ada na msaada wa malezi ya watoto",contact="Wasiliana nasi",privacy="Faragha"),
 faq=[
  ["Masaa yenu ya kazi ni yapi?","Tuko wazi kuanzia saa 12:00 asubuhi hadi saa 12:00 jioni (6:00 AM–6:00 PM). Tupigie kuthibitisha ratiba za sikukuu.","contact"],
  ["Heart to Heart iko wapi?","3095 W. 25th Street, Cleveland, Ohio 44113.","contact"],
  ["Je, mnakubali familia za PFCC?","Ndiyo. Familia zinazoshiriki katika programu ya Publicly Funded Child Care (PFCC) ya Ohio zinakaribishwa.","tuition"],
  ["Je, familia yangu inaweza kustahili malezi bila malipo?","Ada ya masomo ni bila malipo kwa familia zinazostahili zinazopata ufadhili kamili kupitia PFCC. Programu ya PFCC ya Ohio na ofisi ya kaunti yako huamua kustahili, ufadhili ulioidhinishwa na mchango wowote wa gharama. Tunaweza kukusaidia kuelewa mchakato.","tuition"],
  ["Je, kuna ada ya maombi?","Hapana. Hakuna ada ya maombi.","register"],
  ["Je, mnatoza ada ya usajili kwa familia za PFCC?","Hapana. Familia za PFCC hazilipi ada ya usajili.","tuition"],
  ["Je, chakula kinatolewa?","Ndiyo. Tunatoa chakula bila malipo kwa watoto walio katika uangalizi wetu. Tupigie kwa maswali kuhusu menyu au mzio.","programs"],
  ["Je, mnatoa usafiri wa shule?","Ndiyo. Tunatoa usafiri wa shule bila malipo kwa watoto wa umri wa shule.","programs"],
  ["Huduma yenu ya kuchukua watoto shuleni inafika umbali gani?","Kuchukua watoto shuleni hutolewa ndani ya maili 10 kutoka kituoni, kulingana na upatikanaji wa shule na njia. Wasiliana nasi kuthibitisha shule yako.","contact"],
  ["Je, watoto hupata msaada wa kazi za nyumbani?","Ndiyo. Watoto wa umri wa shule wana muda maalum wa kazi za nyumbani, na wafanyakazi hutoa msaada unapohitajika.","programs"],
  ["Je, mnawasaidia watoto wadogo katika mafunzo ya choo?","Ndiyo. Tunatoa msaada wa uvumilivu na kutia moyo kwa kushirikiana na wazazi na kulingana na utayari wa kila mtoto. Mafunzo ya choo si sharti la kujiandikisha.","programs"],
  ["Huduma jumuishi ni nini?","Ni huduma zinazosaidia familia zaidi ya malezi ya watoto kwa msaada wa kibinafsi na kuziunganisha na rasilimali za jamii.","support"],
  ["Je, mnaweza kusaidia familia yangu kupitia misaada ya umma?","Tunaweza kukusaidia kuelewa misaada ya umma inayopatikana na hatua za kuomba, na kukuunganisha na mashirika sahihi. Mashirika yanayosimamia kila programu ndiyo huamua kustahili.","support"],
  ["Ninawezaje kupanga ziara?","Tumia fomu ya kuomba ziara au piga (216) 938-6771. Muda ulioomba haujathibitishwa hadi timu yetu iwasiliane nawe.","tour"],
  ["Ninawezaje kuomba maelezo zaidi?","Tumia fomu ya Omba maelezo zaidi au tupigie. Tafadhali usiandike majina ya watoto, maelezo ya matibabu wala namba za vitambulisho kwenye fomu.","info"],
  ["Ninawezaje kumsajili mtoto wangu?","Jaza fomu ya usajili mtandaoni. Timu yetu itawasiliana nawe kuhusu nafasi, nyaraka zinazohitajika na hatua zinazofuata.","register"],
  ["Ninawezaje kuthibitisha leseni yenu ya malezi ya watoto ya Ohio?","Tafuta Heart to Heart Enrichment Center au namba ya leseni 000000300622 katika Ohio Child Care Search.","license"],
  ["Kituo kina sera gani za usalama na mafunzo ya wafanyakazi?","Wafanyakazi hupitia ukaguzi kamili unaotumika, ikiwemo ukaguzi wa rekodi za uhalifu za jimbo na shirikisho. Sera ya kituo inataka mafunzo yanayofaa ya CPR, huduma ya kwanza na magonjwa ya kuambukiza. Tazama ukurasa wa Usalama.","safety"],
  ["Tovuti inapatikana kwa lugha gani?","Kiingereza, Kihispania, Kifaransa, Kiarabu na Kiswahili. Hii inahusu tovuti pekee; uliza timu kuhusu msaada wa lugha ana kwa ana.","contact"],
  ["Je, kutuma usajili mtandaoni kunahakikisha nafasi?","Hapana. Usajili hutujulisha kuwa unavutiwa. Kupata nafasi kunategemea upatikanaji, nyaraka na uthibitisho wa timu yetu.","register"]],
 seo=dict(
  home_title="Malezi ya Watoto na Kituo cha Mchana Cleveland, OH | Heart to Heart Enrichment Center",
  home_desc="Heart to Heart Enrichment Center inatoa malezi ya watoto, ada ya masomo bila malipo kwa familia zinazostahili, chakula bila malipo, usafiri wa shule, msaada wa kazi za nyumbani na msaada kwa familia Cleveland, Ohio. Panga ziara au omba maelezo zaidi.",
  meta={
   "programs":["Programu za malezi ya watoto Cleveland, Ohio","Malezi ya watoto wachanga, wadogo, awali ya shule na umri wa shule West 25th Street, Cleveland, pamoja na chakula bila malipo, usafiri wa shule, msaada wa kazi za nyumbani na mafunzo ya choo."],
   "programs/infants-toddlers":["Malezi ya watoto wachanga na wadogo Cleveland","Malezi ya upendo kwa watoto wachanga na wadogo Cleveland, Ohio, pamoja na chakula bila malipo na msaada wa uvumilivu wa mafunzo ya choo. Familia za PFCC zinakaribishwa."],
   "programs/preschool":["Malezi ya awali ya shule Cleveland","Malezi ya awali ya shule Cleveland, Ohio yenye kujifunza kupitia mchezo, chakula bila malipo na msaada kwa familia. Familia za PFCC zinakaribishwa."],
   "programs/school-age":["Malezi ya umri wa shule yenye msaada wa kazi za nyumbani Cleveland","Malezi ya watoto wa umri wa shule Cleveland yenye msaada wa kazi za nyumbani, usafiri wa shule bila malipo ndani ya maili 10 na chakula bila malipo. Familia za PFCC zinakaribishwa."],
   "family-support":["Msaada kwa familia na misaada ya umma Cleveland","Huduma jumuishi na msaada wa kuelewa misaada ya umma, msaada wa PFCC kwa malezi ya watoto na rasilimali za jamii kwa familia za Cleveland."],
   "tuition-assistance":["Malezi ya watoto bila malipo na ya gharama nafuu kwa familia zinazostahili Cleveland","Mtoa huduma wa PFCC Cleveland. Ada ya masomo bila malipo kwa familia zinazostahili zenye ufadhili kamili, bila ada ya maombi na bila ada ya usajili kwa familia za PFCC."],
   "faq":["Maswali ya mara kwa mara kuhusu malezi | Masaa, PFCC, chakula, usafiri","Majibu kuhusu masaa, PFCC na malezi bila malipo, chakula, usafiri wa shule, kazi za nyumbani, mafunzo ya choo, usalama na usajili Cleveland."]}),
 privacy=["Takwimu za tovuti","Tunahesabu ziara na mibofyo, kama kurasa zilizotazamwa, mibofyo ya vitufe na viungo vya simu, kuanza kujaza fomu na kutuma kwa mafanikio, pamoja na lugha ya tovuti, tovuti uliyotoka na lebo za kampeni kwenye kiungo (vigezo vya UTM). Tunahifadhi jumla za kila siku pekee. Hatutumi kamwe majina, barua pepe, namba za simu, ujumbe wa maandishi huru wala taarifa nyingine binafsi kwenye takwimu, na hatutumii pikseli za matangazo wala ufuatiliaji kati ya tovuti. Tovuti haiendeshi takwimu ikiwa kivinjari chako kinatuma ishara ya Do Not Track au Global Privacy Control."]
)

json.dump(L, open('p1.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
print('p1.json written:', {k:len(v['faq']) for k,v in L.items()})
