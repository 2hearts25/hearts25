
import { cp, mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { inquiryForm } from './inquiry-form.mjs';
import { requestInfoForm } from './request-info-form.mjs';
import { netlifyTourForm } from './netlify-tour-form.mjs';
import { nlFooter } from './newsletter-site.mjs';
import { ENGLISH_DOCUMENT_RECEIPT_VERSION, ENGLISH_HANDBOOK_RECEIPT, MULTILINGUAL_DOCUMENT_RECEIPT_VERSION, handbookReceipt, withdrawalEdition } from './enrollment/agreements.mjs';

const read = async file => JSON.parse((await readFile(new URL(file, import.meta.url), 'utf8')).replace(/^\uFEFF/, ''));
const locales = await read('./locales.json');
const pages = await read('./pages.json');
const policies = await read('./policy-content.json');
const directorBooking = await read('./director-booking-content.json');
const forms = await read('./forms.json');
const p0 = await read('./p0.json');
const p0Safety = await read('./p0-safety.json');
const registrations = await read('./registration.json');
const p1 = await read('./p1.json');
const trust = await read('./trust-content.json');
import { SUPPLEMENTAL_FORMS, SUPP_UI, MEDICATION_CLARIFICATION, text as suppText } from './enrollment/supplemental-forms.mjs';
const enrollI18n = Object.fromEntries(await Promise.all(['en','es','fr','ar','sw'].map(async code => [code, (await import('./enrollment/i18n/' + code + '.mjs')).default])));
const { siblingCopy } = await import('./enrollment/sibling-copy.mjs');
const requestInfo = await read('./request-info.json');
const documentManifest = await read('./enrollment/document-links.json');
const virtualTour = await read('./virtual-tour-content.json');
const homeCopy = await read('./homepage-content.json');
const enrollEndpoint = 'https://zebeclcvrdmisnxkwode.supabase.co/functions/v1/submit-enrollment';
// The form version comes from enrollment/agreements.mjs. Publishing this build switches the website to form 1.3.0-E3, which the
// backend accepts only after the enrollment_v130 flag is turned on (see docs/RELEASE_1_3_0_ACTIVATION.md).
const { FORM_VERSION: enrollVersion, DOCUMENT_RECEIPTS } = await import('./enrollment/agreements.mjs');
for (const receipt of [...DOCUMENT_RECEIPTS, ENGLISH_HANDBOOK_RECEIPT]) {
  const file = await readFile(new URL('./public/assets/documents/' + receipt.asset, import.meta.url));
  if (createHash('sha256').update(file).digest('hex') !== receipt.sha256) {
    throw new Error('Receipt document checksum mismatch: ' + receipt.asset);
  }
}
const supabaseAuth = 'https://zebeclcvrdmisnxkwode.supabase.co/auth/v1';
// Private, never-indexed pages: no analytics, no-store (see public/_headers)
const privatePages = ['register/documents','staff/documents','parent-portal/forms'];
const formEndpoint = 'https://zebeclcvrdmisnxkwode.supabase.co/functions/v1/website-inquiry';
const agePages = ['programs/infants-toddlers','programs/preschool','programs/school-age'];
const languages = Object.keys(locales);
const terms = Object.fromEntries(await Promise.all(languages.map(async language => {
  const copy = await readFile(new URL(`./terms/${language}.md`, import.meta.url), 'utf8');
  return [language, copy.replaceAll('\r\n', '\n').trim()];
})));
const nonIndexableSlugs = new Set(['404', 'thank-you', 'registration-received', 'information-received', ...privatePages]);
const socialLocales = {en:'en_US',es:'es_US',fr:'fr_US',ar:'ar_US',sw:'sw_US'};
const policyLabels = {en:'Nondiscrimination',es:'No discriminación',ar:'عدم التمييز',sw:'Kutobagua',fr:'Non-discrimination'};
const termsTitle = language => terms[language].split('\n', 1)[0].slice(2);
const moreLabels = {en:'More',es:'Más',ar:'المزيد',sw:'Zaidi',fr:'Plus'};
const portalSlug = 'parent-portal';
const brand = 'Heart to Heart Enrichment Center';
const licenseNumber = '000000300622';
const awardAsset = '/assets/ohio-sutq-bronze.webp';
const tel = 'tel:+12169386771';
const phone = '<bdi dir="ltr">(216) 938-6771</bdi>';
const address = '<bdi dir="ltr">3095 W. 25th Street<br>Cleveland, OH 44113</bdi>';
const external = {
  license: 'https://childcaresearch.ohio.gov/',
  provider: 'https://childcaresearch.ohio.gov/provider/300622/',
  startingPoint: 'https://starting-point.org/provider/heart-to-heart-enrichment-center/',
  sutq: 'https://codes.ohio.gov/ohio-administrative-code/chapter-5180:2-17',
  county: 'https://hhs.cuyahogacounty.gov/programs/child-care-assistance-programs',
  ohio: 'https://childcaresearch.ohio.gov/',
  pfcc: 'https://hhs.cuyahogacounty.gov/programs/child-care-assistance-programs',
  benefits: 'https://benefits.ohio.gov/',
  snap: 'https://benefits.ohio.gov/',
  cuyahoga: 'https://hhs.cuyahogacounty.gov/',
  medicaid: 'https://medicaid.ohio.gov/families-and-individuals',
  wic: 'https://www.fna.usda.gov/wic/eligibility-tool',
  owf: 'https://jfs.ohio.gov/',
  '211': 'https://www.211oh.org/',
  uw: 'https://www.unitedwaygc.org/get-help/2-1-1-resource-line/',
  map: 'https://www.google.com/maps/search/?api=1&query=3095%20W%2025th%20Street%2C%20Cleveland%2C%20OH%2044113'
};
const site = 'https://hearts25.com';
const socialImage = site + '/assets/classroom-1200.webp';
const childcareBusiness = {
  '@context': 'https://schema.org',
  '@type': ['ChildCare', 'LocalBusiness'],
  '@id': site + '/#childcare-center',
  name: brand,
  url: site + '/',
  logo: site + '/assets/logo-512.png',
  telephone: '+1-216-938-6771',
  address: {
    '@type': 'PostalAddress',
    streetAddress: '3095 W. 25th Street',
    addressLocality: 'Cleveland',
    addressRegion: 'OH',
    postalCode: '44113',
    addressCountry: 'US'
  },
  identifier: {'@type':'PropertyValue',name:'Ohio child care center license number',value:licenseNumber},
  foundingDate: '2014',
  award: 'Ohio Step Up To Quality Bronze',
  sameAs: [external.provider, external.startingPoint],
  paymentAccepted: 'Ohio Publicly Funded Child Care (PFCC)',
  areaServed: {'@type':'City',name:'Cleveland, Ohio'}
};
// Programs listed in structured data are the same program cards and links shown on the homepage.
const programCatalog = language => ({'@type':'OfferCatalog',name:locales[language].nav[0],itemListElement:locales[language].cards.map(([name],index) => ({'@type':'Offer',itemOffered:{'@type':'Service',name,url:site + path(language,agePages[index])}}))});
const virtualStatus = {en:'Coming Soon',es:'Próximamente',ar:'قريبًا',sw:'Inakuja hivi karibuni',fr:'Bientôt disponible'};
const path = (language, page = '') => '/' + [language === 'en' ? '' : language, page].filter(Boolean).map(part => part + '/').join('');
const escape = str => String(str).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const link = (url, text, attrs = '') => `<a href="${escape(url)}"${attrs ? ' ' + attrs : ''}>${escape(text)}</a>`;
const button = (url, text, secondary = false) => link(url, text, `class="button${secondary ? ' secondary' : ''}"`);
const current = (left, right) => left === right ? 'aria-current="page"' : '';
const list = entries => `<ul>${entries.map(entry => `<li>${entry}</li>`).join('')}</ul>`;
const globe = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg>';
const chevron = '<svg class="chevron" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>';
const menuIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path class="bars" d="M4 7h16M4 12h16M4 17h16"/><path class="cross" d="M6 6l12 12M18 6 6 18"/></svg>';
const heart = '<span class="mark" aria-hidden="true"><span>♥</span><span>♥</span><span>♥</span><span>♥</span></span>';
const logo = language => `<a class="brand" href="${path(language)}">${heart}<span lang="en"><strong>Heart to Heart</strong><small>Enrichment Center</small></span></a>`;

const documentBase = 'https://zebeclcvrdmisnxkwode.supabase.co/storage/v1/object/public/' + encodeURIComponent(documentManifest.bucket) + '/';
// translatedIds: documents whose edition in the visitor's language (and portalPublication metadata) is used even when the
// catalog otherwise lists the English editions (D-02: the R3 enrollment catalog uses the visitor's Parent Handbook v2.7).
const buildDocumentCatalog = (includeTranslations = false, currentEnglish = true, translatedIds = []) => Object.fromEntries(languages.map(language => {
  const ui = documentManifest.locales[language];
  const languageNames = new Intl.DisplayNames([language], {type:'language'});
  const dates = new Intl.DateTimeFormat(language === 'ar' ? 'ar-u-nu-latn' : language, {dateStyle:'long',timeZone:'UTC'});
  const entries = documentManifest.documents.map(({portalPublication, englishPublication, ...document}) =>
    currentEnglish && language === "en" && englishPublication ? { ...document, ...englishPublication } :
    (includeTranslations || translatedIds.includes(document.id) || document.id === 'withdrawal-and-termination') && portalPublication
      ? { ...document, ...portalPublication }
      : document);
  const documents = entries.map(({copy,object:englishObject,asset:englishAsset,language:englishLanguage,effectiveDate,editions,...document}) => {
    const translatedObject = (includeTranslations || translatedIds.includes(document.id) || document.id === 'withdrawal-and-termination') && editions?.[language];
    const object = translatedObject || englishObject;
    const asset = translatedObject ? undefined : englishAsset;
    const pdfLanguage = translatedObject ? language : englishLanguage;
    if (!includeTranslations && document.id === 'withdrawal-and-termination') {
      const edition = withdrawalEdition(language);
      if (document.status !== 'available' || document.reference !== edition.documentId
        || document.revision !== edition.revision || pdfLanguage !== edition.language
        || object !== edition.object || effectiveDate !== edition.effectiveDate) {
        throw new Error(`Withdrawal enrollment edition mismatch for ${language}`);
      }
    }
    const url = document.status === 'available'
      ? asset ? '/assets/documents/' + encodeURIComponent(asset)
        : object ? documentBase + object.split('/').map(encodeURIComponent).join('/') : null
      : null;
    const metadata = [
      document.reference,
      pdfLanguage && `${ui.pdfLanguage}${language === 'fr' ? ' : ' : ': '}${languageNames.of(pdfLanguage)}`,
      document.revision,
      effectiveDate && `${ui.effective} ${language === 'fr' ? dates.format(new Date(effectiveDate)).replace(/^1 /, '1er ') : dates.format(new Date(effectiveDate))}`,
      copy[language].effectiveCondition
    ].filter(Boolean).join(' · ');
    return { ...document, ...copy[language], language:pdfLanguage, effectiveDate, metadata,
      view:url, download:url && (asset ? url : url + '?download=' + encodeURIComponent(object.split('/').at(-1))),
      ...(asset && { downloadFilename: asset }) };
  });
  return [language, { ui, documents }];
}));

const portalByLocale = buildDocumentCatalog(true);

function dropdown(language, page, inHeader = false) {
  const labels = {en:'Website language',es:'Idioma del sitio',ar:'لغة الموقع',sw:'Lugha ya tovuti',fr:'Langue du site'};
  return `<details class="language" data-dropdown><summary aria-label="${labels[language]} · ${escape(locales[language].language)}">${globe}<span lang="${language}">${escape(locales[language].language)}</span>${inHeader ? chevron : ''}</summary>${list(languages.map(option => link(path(option, page), locales[option].language, `data-language="${option}" lang="${option}" hreflang="${option}" ${current(option,language)}`)))}</details>`;
}

function header(language, page, slug, {tour, register, portal, virtualNav}) {
  const t = locales[language];
  const label = escape(t.menu);
  const info = p0[language][0];
  const navLink = (key, text) => link(path(language,key),text,current(key,slug));
  const primary = [
    navLink('programs',t.nav[0]),
    navLink('enrollment',t.nav[2]),
    navLink('safety',trust[language].safety),
    navLink('contact',t.nav[7])
  ].join('');
  const tuition = overrides[language]?.['tuition-assistance']?.title ?? pages['tuition-assistance'].title;
  const information = [
    portal,
    navLink('about',t.nav[5]),
    navLink('our-day',t.nav[1]),
    navLink('family-support',t.nav[3]),
    navLink('tuition-assistance',tuition),
    navLink('community',t.footer[6]),
    navLink('faq',t.nav[6]),
    virtualNav
  ];
  const more = list([...information,navLink('request-information',info)]);
  return `<div class="top"><div class="wrap"><span class="location">${escape(t.where)}</span><div class="top-links"><a class="top-phone" href="${tel}">${phone}</a>${link(path(language,portalSlug),portalByLocale[language].ui.title,`class="top-portal" ${current(portalSlug,slug)}`)}${dropdown(language,page,true)}</div></div></div>
<header class="header"><div class="wrap">${logo(language)}
<nav class="desktop" aria-label="${label}"><div class="nav-links">${primary}<details class="nav-more" data-dropdown><summary>${moreLabels[language]}${chevron}</summary>${more}</details></div><div class="nav-conversion">${tour}${register}</div></nav>
<details class="mobile" data-dropdown><summary>${menuIcon}<span>${label}</span></summary><nav aria-label="${label}"><div class="menu-actions">${register}${tour}${button(path(language,'request-information'),info,true)}</div><div class="menu-links">${primary}</div><div class="menu-links menu-secondary">${information.join('')}${link(tel,t.call)}</div></nav></details></div></header>`;
}

function frame(language, slug, title, description, body, meta = {}) {
  const t = locales[language];
  const home = path(language);
  const page = slug === '404' ? '' : slug;
  const confirmations = ['thank-you','registration-received','information-received'];
  const formScript = slug === 'parent-portal/forms' ? '<link rel="stylesheet" href="/assets/enrollment/app.css"><script type="module" src="/assets/enrollment/supplemental.js"></script>' : slug === 'register/documents' ? '<link rel="stylesheet" href="/assets/enrollment/app.css"><script type="module" src="/assets/enrollment/documents.js"></script>' : slug === 'staff/documents' ? '<link rel="stylesheet" href="/assets/enrollment/app.css"><script type="module" src="/assets/enrollment/staff.js"></script>' : slug === 'register' ? '<link rel="stylesheet" href="/assets/enrollment/app.css"><script type="module" src="/assets/enrollment/app.js"></script>' : ['enrollment','contact','tour','request-information',...confirmations].includes(slug) ? '<script defer src="/assets/inquiry.js"></script>' : '';
  const url = site + path(language, page);
  const q = trust[language];
  const tour = link(path(language,'tour'), t.tour, `class="button" ${current('tour',slug)}`);
  const register = button(path(language,'register'), registrations[language].title, true);
  const portal = link(path(language,portalSlug),portalByLocale[language].ui.title,current(portalSlug,slug));
  const virtualNav = link(path(language,'virtual-tour'),virtualTour[language].title,current('virtual-tour',slug));
  const showMobileBar = !['register','enrollment','tour','contact','request-information',...confirmations,...privatePages].includes(slug);
  const foot = t.footer;
  const showFooterNl = !privatePages.includes(slug) && !confirmations.includes(slug);
  const indexable = !nonIndexableSlugs.has(slug);
  const alternate = indexable ? languages.map(key => `<link rel="alternate" hreflang="${key}" href="${site + path(key, page)}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${site + path('en', page)}">` : '';
  const socialAlternates = indexable ? languages.filter(key => key !== language).map(key => `<meta property="og:locale:alternate" content="${socialLocales[key]}">`).join('') : '';
  const suggestion = Object.entries({es:'¿Prefieres ver el sitio en español?',ar:'هل تفضّل عرض الموقع بالعربية؟',sw:'Je, ungependa kuona tovuti kwa Kiswahili?',fr:'Préférez-vous consulter le site en français ?'}).map(([code,prompt]) => `<div class="suggestion" lang="${code}" dir="${code === 'ar' ? 'rtl' : 'ltr'}" data-suggest="${code}" hidden>${link(path(code,page),prompt,`data-language="${code}"`)}</div>`).join('');
  return `<!doctype html>
<html lang="${language}" dir="${language === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${indexable ? '' : '<meta name="robots" content="noindex,nofollow">'}
<title>${escape(meta.fullTitle ?? (meta.metaTitle ?? title) + ' | ' + brand)}</title><meta name="description" content="${escape(description)}">
${indexable ? `<link rel="canonical" href="${url}">` + alternate : ''}
<meta property="og:title" content="${escape(meta.fullTitle ?? meta.metaTitle ?? title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${url}"><meta property="og:type" content="website"><meta property="og:locale" content="${socialLocales[language]}">${socialAlternates}<meta name="twitter:card" content="summary_large_image"><meta property="og:site_name" content="${brand}"><meta property="og:image" content="${socialImage}"><meta property="og:image:alt" content="${escape(t.alts[0])}">${meta.jsonld ? '<script type="application/ld+json">' + JSON.stringify(meta.jsonld).replace(/</g,'\\u003c') + '</script>' : ''}
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/assets/apple-touch-icon.png"><link rel="stylesheet" href="/assets/site.css">${language === 'ar' ? '<link rel="stylesheet" href="/assets/site-ar.css">' : ''}<script defer src="/assets/language.js"></script>${showFooterNl ? '<script defer src="/assets/newsletter.js"></script>' : ''}${privatePages.includes(slug) ? '' : '<script defer src="/assets/analytics.js"></script>'}${formScript}
</head><body${showMobileBar ? ' class="has-mobile-bar"' : ''}>
${link('#main',t.skip,'class="skip"')}
${header(language,page,slug,{tour,register,portal,virtualNav})}
${suggestion}
<main id="main" tabindex="-1"${confirmations.includes(slug) ? ' data-confirmation hidden' : ''}>${body}</main>
<footer class="footer"><div class="wrap">
<div>${logo(language)}<address>${address}<br><a href="${tel}">${phone}</a><br>${escape(p0[language][10])}</address><p class="footer-rating">${link(path(language,'safety'),q.rating)}</p></div>
<div><strong>${escape(foot[0])}</strong>${list([link(path(language,'about'),t.nav[5]),link(path(language,'programs'),t.nav[0]),link(path(language,'safety'),q.safety),link(path(language,'contact'),t.nav[7]),link(path(language,'community'),foot[6])])}</div>
<div><strong>${escape(foot[1])}</strong>${list([portal,link(path(language,'register'),registrations[language].title),link(path(language,'tour'),t.tour),virtualNav,link(path(language,'request-information'),p0[language][0]),link(path(language,'parents'),foot[5]),link(path(language,'privacy'),foot[2]),link(path(language,'terms'),termsTitle(language),current('terms',slug)),link(path(language,'accessibility'),foot[3]),link(path(language,'nondiscrimination'),policyLabels[language])])}${dropdown(language,page)}</div>
${showFooterNl ? nlFooter(language, escape) : ''}</div></footer>${showMobileBar ? `<div class="mobile-bar">${button(tel,t.call,true)}${tour}</div>` : ''}
</body></html>`;
}

function photo(t, name, index, eager = false) {
  return `<figure class="feature"><img src="/assets/${name}-1200.webp" srcset="/assets/${name}-640.webp 640w, /assets/${name}-800.webp 800w, /assets/${name}-1200.webp 1200w" sizes="(max-width: 768px) calc(100vw - 2rem), (max-width: 1280px) 50vw, 630px" width="1200" height="${index ? 800 : 675}" alt="${escape(t.alts[index])}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'}><figcaption>${escape(t.photos)}</figcaption></figure>`;
}

// 2026-12-06: Parent Portal electronic completion. Each parent-completable document lists its online forms; every form offers
// Complete Online and Upload Completed Form through the shared supplemental submission page.
function portalFormActions(language, document) {
  const ids = document.onlineForms ?? [];
  if (!ids.length) return '';
  const base = path(language,'parent-portal/forms');
  const clarification = ids.some(id => SUPPLEMENTAL_FORMS[id].clarification) && document.id === 'dcy-01236'
    ? `<div class="portal-note">${MEDICATION_CLARIFICATION[language].map(p => `<p>${escape(p)}</p>`).join('')}</div>` : '';
  const rows = ids.map(id => {
    const form = SUPPLEMENTAL_FORMS[id];
    const title = suppText(form.title, language);
    const label = action => `aria-label="${escape(suppText(SUPP_UI[action], language) + ' — ' + title)}"`;
    return `${ids.length > 1 ? `<p class="portal-form-title">${escape(title)}</p>` : ''}<div class="portal-actions">${link(base + '?form=' + id,suppText(SUPP_UI.completeOnline,language),`class="button" ${label('completeOnline')}`)}${link(base + '?form=' + id + '&mode=upload',suppText(SUPP_UI.uploadCompleted,language),`class="button secondary" ${label('uploadCompleted')}`)}</div>`;
  }).join('');
  return `<div class="portal-forms">${rows}</div>${clarification}`;
}
function portalPage(language) {
  const {ui, documents} = portalByLocale[language];
  const categories = Object.entries(ui.categories).map(([category,title]) => {
    const cards = documents.filter(document => document.category === category).map(document => {
      const attrs = action => `aria-label="${escape(ui[action] + ' — ' + document.title + (action === 'view' ? ' (' + ui.newTab + ')' : ''))}"`;
      return `<article class="portal-document" aria-labelledby="${document.id}"><div class="portal-document-copy">
<span class="portal-document-icon" aria-hidden="true"></span>
<div><h3 id="${document.id}">${escape(document.title)}</h3><p>${escape(document.description)}</p></div></div>
${document.view ? `<p class="portal-metadata">${escape(document.metadata)}</p>
<div class="portal-actions">${link(document.view,ui.view,`class="button" target="_blank" rel="noopener noreferrer" ${attrs('view')}`)}${link(document.download,ui.download,`class="button secondary" ${attrs('download')}${document.downloadFilename ? ' download="' + escape(document.downloadFilename) + '"' : ''}`)}</div>${portalFormActions(language, document)}`
    : `<p class="portal-pending">${escape(ui.pending)}</p>`}</article>`;
    }).join('');
    return cards ? `<section class="portal-category" aria-labelledby="portal-${category}"><h2 id="portal-${category}">${escape(title)}</h2><div class="portal-grid">${cards}</div></section>` : '';
  }).join('');
  return {title:ui.title,intro:ui.intro,body:`<article class="page portal section wrap">
<h1>${escape(ui.title)}</h1><p class="portal-headline">${escape(ui.headline)}</p><p class="intro">${escape(ui.intro)}</p>
${categories}
<section class="note portal-help" aria-labelledby="portal-help"><h2 id="portal-help">${escape(ui.help)}</h2>
<address>${address}<br><a href="${tel}">${phone}</a></address>
<div class="actions">${button(path(language,'request-information'),p0[language][0],true)}</div></section>
<p>${privacyLink(language)}</p>
</article>`};
}

function virtualTourPreview(language, standalone = false) {
  const copy = virtualTour[language];
  const tour = path(language,'tour');
  if (!standalone) return `<section class="virtual-preview virtual-summary" aria-labelledby="virtual-title"><div class="wrap">
<p class="virtual-status">${escape(copy.title)} — ${escape(virtualStatus[language])}</p>
<h2 id="virtual-title">${escape(copy.heading)}</h2><p>${escape(homeCopy[language].virtual)}</p>
<div class="actions">${button(tour,locales[language].tour)}</div></div></section>`;
  return `<section class="virtual-preview" aria-labelledby="virtual-title"><div class="wrap virtual-layout">
<div class="virtual-title-card"><h1 id="virtual-title">${escape(copy.title)}</h1><p class="virtual-status">${escape(virtualStatus[language])}</p></div>
<div class="virtual-copy"><h2>${escape(copy.heading)}</h2><p>${escape(copy.intro)}</p><p>${escape(copy.preview)}</p>
<p>${escape(copy.visit)}</p><div class="actions">${button(tour,copy.action)}</div></div>
</div></section>`;
}

function directorBookingSection(language, insidePage = false) {
  const { heading, body, action, accessibleAction } = directorBooking.copy[language];
  const sectionClass = insidePage ? "note" : "wrap home-section";
  const attributes = `class="button" target="_blank" rel="noopener noreferrer" aria-label="${escape(accessibleAction)}"`;
  return `<section class="${sectionClass} director-booking" aria-labelledby="director-booking-heading"><h2 id="director-booking-heading">${escape(heading)}</h2>
<p>${escape(body)}</p><div class="actions">${link(directorBooking.url,action,attributes)}</div></section>`;
}

function homepage(language) {
  const t = locales[language];
  const q = trust[language];
  const c = homeCopy[language];
  const offer = p0[language];
  const route = key => path(language,key);
  return `<section class="hero-band"><div class="hero wrap">
<div class="hero-copy"><h1><span class="eyebrow">${escape(t.where)}</span> ${escape(t.home[0])}<em>${escape(t.home[1])}</em></h1><p>${escape(t.home[2])}</p>
<div class="actions">${button(route('register'),registrations[language].title)}<div class="tour-choices">${button(route('tour'),t.tour,true)}${link(route('virtual-tour'),virtualTour[language].title,'class="virtual-pill"')}</div>${button(route('request-information'),p0[language][0],true)}${button(tel,t.call,true)}</div></div>
${photo(t,'classroom',0,true)}</div></section>
${qualitySection(language,true)}
<section class="wrap home-section affordability"><h2>${escape(offer[7])}</h2>
${list([q.offer[1],offer[9],offer[12],offer[11]].map(escape))}
<p>${escape(q.offer[0])} ${escape(q.offer[2])}</p><div class="actions">${button(route('tuition-assistance'),q.assistance,true)}</div></section>
<section class="wrap home-section home-programs" aria-labelledby="programs-heading"><h2 id="programs-heading">${escape(c.programsHeading)}</h2>
<div class="cards home-cards">${t.cards.map(([title],index) => `<article class="card"><h3>${link(route(agePages[index]),title)}</h3><p>${escape(c.programs[index])}</p></article>`).join('')}</div>
<div class="actions">${button(route('programs'),c.programsAction,true)}</div></section>
${servicesSection(language)}
${virtualTourPreview(language)}
${directorBookingSection(language)}`;
}

const overrides = await read('./page-translations.json');

function qualitySection(language, onHome = false) {
  const q = trust[language];
  return `<section class="quality${onHome ? ' quality-summary' : ''}" aria-labelledby="quality-heading"><div class="${onHome ? 'wrap ' : ''}quality-inner">
<img class="quality-award"${onHome ? ' loading="lazy"' : ''} src="${awardAsset}" width="256" height="364" alt="${escape(q.alt)}">
<div class="quality-copy">
<h2 id="quality-heading">${escape(q.rating)}</h2>
<p>${escape(onHome ? homeCopy[language].licensed : q.system)}</p>
${onHome ? '' : `<p class="quality-facts"><strong>${escape(q.licensed)}</strong><span>${escape(q.number)} <bdi dir="ltr">${licenseNumber}</bdi></span><span>${escape(q.since)}</span></p><p>${escape(q.licenseDetails)}</p>`}
<div class="quality-links">${onHome ? link(path(language,'safety'),q.safety) : ''}${link(external.provider,q.verify)}${onHome ? '' : link(external.sutq,q.programLink)}</div>
</div></div></section>`;
}

function servicesSection(language) {
  const c = p1[language].home;
  const copy = homeCopy[language];
  return `<section class="wrap home-section services" aria-labelledby="services-heading"><h2 id="services-heading">${escape(c.h)}</h2><p>${escape(copy.servicesIntro)}</p>
<div class="cards home-cards">${copy.services.map(([title,description]) => `<article class="card"><span class="card-icon" aria-hidden="true">♥</span><h3>${escape(title)}</h3><p>${escape(description)}</p></article>`).join('')}</div>
<div class="actions">${button(path(language,'family-support'),c.cta[0],true)}</div></section>`;
}

function resourcesSection(language) {
  const r = p1[language].fs.res;
  const handbook = portalByLocale[language].documents.find(document => document.id === 'parent-handbook');
  return `<section class="resources"><h2>${escape(r.h)}</h2><p>${escape(r.intro)}</p><p class="help"><strong>${escape(r.help)}</strong></p><ul>${r.items.map(([label,key]) => `<li>${link(external[key],label,'rel="noopener" dir="auto"')}</li>`).join('')}</ul><p class="note">${escape(r.disclaimer)}</p><p class="note">${escape(r.notice)}</p><p>${link(path(language,portalSlug) + '#parent-handbook',handbook.title)}</p><p>${privacyLink(language)}</p></section>`;
}

function privacyLink(language) {
  return link(path(language,'privacy'),locales[language].footer[2]);
}

function faqTarget(language, key) {
  const routes = {register:'register',tour:'tour',info:'request-information',safety:'safety',support:'family-support',programs:'programs',tuition:'tuition-assistance',contact:'contact',privacy:'privacy'};
  return key === 'provider' ? external.provider : key === 'license' ? external.license : path(language, routes[key]);
}

function p1Override(language, slug) {
  const c = p1[language];
  const q = trust[language];
  if (agePages.includes(slug)) {
    const texts = c.prog[slug.split('/')[1]];
    const extra = slug === 'programs/school-age' ? [[c.hw.h, c.hw.p, c.hw.b]] : slug === 'programs/infants-toddlers' ? [[c.potty.h, c.potty.p, c.potty.b]] : [];
    return { intro: q.programs[agePages.indexOf(slug)], sections: [...texts.slice(1).map((text,index) => [c.prog.heads[index + 1], text]), ...extra] };
  }
  if (slug === 'programs') return { intro:q.programLead, sections:[], links:locales[language].cards.map(([title],index) => [title,agePages[index]]) };
  if (slug === 'our-day') return { intro:q.day, sections:[] };
  if (slug === 'safety') return { title:q.safety, intro:q.recognition, sections:[], links:[] };
  if (slug === 'family-support') return { sections: [...c.fs.sections, c.fs.direct], links: [] };
  if (slug === 'faq') return { questions: [[q.question,q.answer,'provider'],...c.faq] };
  if (slug === 'privacy') return { privacyExtra: c.privacy };
  if (slug === 'enrollment') return { enrollExtra: [c.prog.heads[4], c.prog['school-age'][4]] };
  return {};
}


function registrationPages(language) {
  const copy = registrations[language];
  const ui = enrollI18n[language].ui;
  const t = locales[language];
  const page = path(language,'register');
  return {
    register: {
      title:ui.title,
      intro:ui.lead,
      body:`<article class="page section wrap"><h1>${escape(ui.title)}</h1><p class="intro">${escape(ui.lead)}</p>
<noscript><p class="note">${escape(ui.jsRequired)}</p><div class="actions">${button(tel,t.call,true)}${button(path(language,'tour'),t.tour,true)}${button(path(language,'request-information'),p0[language][0],true)}</div></noscript>
<p>${privacyLink(language)}</p>
<div id="enroll-app" class="enroll" lang="${language}" dir="${enrollI18n[language].dir}" data-lang="${language}" data-endpoint="${enrollEndpoint}" data-version="${enrollVersion}"><p class="loading" role="status">${escape(ui.saving)}</p></div></article>`
    },
    'register/documents': {
      title:ui.accessTitle,
      intro:ui.accessLead,
      body:`<article class="page section wrap"><noscript><p class="note">${escape(ui.jsRequired)}</p></noscript><div id="docs-app" class="enroll" lang="${language}" dir="${enrollI18n[language].dir}" data-lang="${language}" data-endpoint="${enrollEndpoint}"><p class="loading" role="status">${escape(ui.saving)}</p></div></article>`
    },
    'registration-received': {
      title:siblingCopy[language].siblingFinished,
      intro:siblingCopy[language].siblingCorrection,
      body:`<article class="page section wrap"><div class="enroll"><h1>${escape(siblingCopy[language].siblingFinished)}</h1><p>${escape(siblingCopy[language].siblingCorrection)}</p><div class="actions">${button(path(language,'register'),ui.start)}${button(path(language),ui.home,true)}</div></div></article>`
    }
  };
}
function p0Content(language) {
  const c = p0[language];
  return '<h2>'+escape(c[7])+'</h2>'+c.slice(8,13).filter((_,i)=>i!==1).map(text=>'<p>'+escape(text)+'</p>').join('')+
    '<div class="actions">'+button(path(language,'request-information'),c[0],true)+'</div>';
}
function informationPage(language) {
  const ui = requestInfo[language];
  const form = requestInfoForm({ copy: { ...forms[language], type: p0[language][0], consent: p0[language][2] }, ui, language, path, locales, escape, action: formEndpoint });
  return { title: ui.h1, intro: ui.lead, body: '<article class="page section wrap"><h1>' + escape(ui.h1) + '</h1><p class="intro">' + escape(ui.lead) + '</p><section class="note" aria-labelledby="overview-heading"><h2 id="overview-heading">' + escape(ui.overview) + '</h2><ul>' + ui.items.map(item => '<li>' + escape(item) + '</li>').join('') + '</ul></section>' + form + '</article>' };
}
// The 2026 family dinner is listed only until it ends; builds made afterwards leave it out.
const thanksgivingEnds = Date.parse('2026-11-25T15:00:00-05:00');
function thanksgivingDinner([title, date, invitation, menu, closing, locationLabel, contactLabel]) {
  return `<section><h2>${escape(title)}</h2><p><strong>${escape(date)}</strong></p>
<p>${escape(invitation)}</p><p>${escape(menu)}</p><p>${escape(closing)}</p>
<p><strong>${escape(locationLabel)}</strong> <bdi dir="ltr">Heart to Heart Enrichment Center</bdi><br><bdi dir="ltr">3095 W. 25th Street</bdi><br><bdi dir="ltr">Cleveland, OH 44113</bdi></p>
<p><strong>${escape(contactLabel)}</strong> <a href="${tel}">${phone}</a></p></section>`;
}
// Search description for a policy page: the opening sentences of the approved policy text in the same language.
function policySummary(copy) {
  const opening = copy.split(/\r?\n\r?\n/).find(block => !/^(#|\*\*|- )/.test(block) && !block.includes('•') && block.length > 80);
  if (!opening) return undefined;
  const text = opening.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1');
  const sentences = text.match(/[^.!?؟]+[.!?؟]+[”"»)]*\s*/g) ?? [text];
  let summary = sentences.shift().trim();
  while (sentences.length && summary.length + sentences[0].trim().length < 160) summary += ' ' + sentences.shift().trim();
  // A single long opening sentence is shortened at a word boundary so search results do not cut it mid-word.
  return summary.length > 165 ? summary.slice(0, summary.lastIndexOf(' ', 157)).replace(/[,;:،]$/,'') + '…' : summary;
}
function policyBody(copy, language) {
  const inline = text => {
    const parts = text.split(/(\[[^\]]+\]\((?:(?:https:\/\/|mailto:|tel:)[^)]+|\/privacy\/)\))/g);
    return parts.map(part => {
      const match = part.match(/^\[([^\]]+)\]\((.+)\)$/);
      if (match?.[2] === '/privacy/') return link(path(language,'privacy'),match[1]);
      return match ? link(match[2],match[1],'dir="ltr"') : escape(part)
        .replace(/\\\r?\n/g,'<br>')
        .replace('3095 W. 25th Street, Cleveland, OH 44113','<bdi dir="ltr">3095 W. 25th Street, Cleveland, OH 44113</bdi>')
        .replace(/216-938-6771/g,link(tel,'216-938-6771','dir="ltr"'));
    }).join('');
  };
  let intro = false;
  const blocks = copy.split(/\r?\n\r?\n/).map(block => {
    if (block.startsWith('# ')) return `<h1>${inline(block.slice(2))}</h1>`;
    if (block.startsWith('## ')) return `<h2>${inline(block.slice(3))}</h2>`;
    if (block.startsWith('### ')) return `<h3>${inline(block.slice(4))}</h3>`;
    if (block.startsWith('- ')) return list(block.split(/\r?\n/).map(item => inline(item.slice(2))));
    // A paragraph that opens with a bold lead-in ("**Title.** text") keeps only the lead-in bold.
    const leadIn = block.match(/^\*\*([^*]+)\*\*\s+([\s\S]+)$/);
    if (leadIn) { intro = false; return `<p><strong>${inline(leadIn[1])}</strong> ${inline(leadIn[2])}</p>`; }
    if (block.startsWith('**')) {
      intro = block.includes('|');
      return `<p><strong>${inline(block.slice(2,-2))}</strong></p>`;
    }
    if (block.startsWith('¿Necesita ayuda en español?')) return '<p lang="es" dir="ltr">' + inline(block) + '</p>';
    const paragraph = intro ? `<p class="intro">${inline(block)}</p>` : `<p>${inline(block)}</p>`;
    intro = false;
    return paragraph;
  });
  const sections = blocks.join('').split(/(?=<h2>)/);
  return sections[0] + sections.slice(1).map(section => '<section>' + section + '</section>').join('');
}
function pageContent(language, slug) {
  if (slug === 'virtual-tour') return {title:virtualTour[language].title,fullTitle:p1[language].seo.meta[slug]?.[2],intro:virtualTour[language].visit,description:p1[language].seo.meta[slug]?.[1] ?? `${virtualStatus[language]}. ${virtualTour[language].visit}`,body:virtualTourPreview(language,true) + "\n" + directorBookingSection(language)};
  const t = locales[language];
  const q = trust[language];
  const english = pages[slug];
  const form = forms[language];
  const isForm = ['enrollment','tour','contact'].includes(slug);
  const offer = slug === 'enrollment' ? form.waiver : slug === 'tuition-assistance' ? form.free : '';
  const formContent = slug === 'tour' ? netlifyTourForm({language,path,locales,escape,copy:form,endpoint:formEndpoint})
    : isForm ? inquiryForm({ copy:form, language, kind:slug, path, locales, escape, action:formEndpoint }) : '';
  const common = {
    tour: {title: language === 'en' ? english.title : t.visit[0], intro:q.visit},
    contact: {title: language === 'en' ? english.title : t.nav[7], intro:t.contactBody},
    enrollment: {title: language === 'en' ? english.title : t.nav[2], intro:t.enrollBody}
  };
  const p1o = p1Override(language, slug);
  const translation = { ...((language === 'en' ? {} : overrides[language]?.[slug]) ?? {}), ...p1o };
  const page = { ...english, ...common[slug], ...translation };
  if (!page.intro) throw new Error('Missing introduction for ' + language + '/' + slug);
  const detailKeys = ['sections','questions','links'];
  const hasEnglish = language !== 'en' && detailKeys.some(key => english[key] && !translation?.[key]);
  const detailAttrs = key => language !== 'en' && !translation?.[key] ? ' lang="en" dir="ltr"' : '';
  const tourPath = path(language,'tour') + (english.age ? '?age=' + english.age : '');
  const threeCta = ['programs/infants-toddlers','programs/preschool','programs/school-age','family-support','faq'].includes(slug);
  const actions = slug === '404' ? '' : threeCta ? `<div class="actions">${button(path(language,'register'),registrations[language].title)}${button(path(language,'request-information'),p0[language][0],true)}${button(tourPath,t.tour,true)}</div>` : slug === 'enrollment' ? `<div class="actions">${button(path(language,'register'),registrations[language].title)}${button(tourPath,t.tour,true)}</div>` : slug === 'tuition-assistance' ? `<div class="actions">${button(tel,form.tuition)}</div>` : ['tour','contact'].includes(slug)
    ? `<div class="actions">${button(tel,t.call)}${button(external.map,t.directions,true)}</div>`
    : `<div class="actions">${button(tourPath,t.tour)}</div>`;
  const localAddress = ['tour','contact'].includes(slug) ? `<section class="note"><address>${address}</address><a href="${tel}">${phone}</a></section>` : '';
  const safety = slug === 'safety' ? `${qualitySection(language)}${p0Safety[language].map(item=>{const [heading,paragraph]=item.split('|');return `<section><h2>${escape(heading)}</h2><p>${escape(paragraph)}</p></section>`}).join('')}<div class="actions">${['09','10','14','18','19'].map(rule=>link('https://codes.ohio.gov/ohio-administrative-code/rule-5180:2-12-'+rule,'OAC 5180:2-12-'+rule,language === 'ar' ? 'dir="ltr"' : '')).join(' ')} ${link('https://codes.ohio.gov/ohio-revised-code/section-5104.034','ORC 5104.034',language === 'ar' ? 'dir="ltr"' : '')}</div><div class="actions">${button(path(language,'request-information'),p0[language][0],true)}</div>` : '';
  const links = page.links?.map(([label,target]) => link(external[target] ?? path(language,target),label));
  const showRating = ['about','enrollment','faq'].includes(slug);
  const seo = p1[language].seo.meta[slug];
  const policy = policies[language][slug];
  return {
    title: page.title, intro:page.intro, metaTitle: seo?.[0], fullTitle: seo?.[2], description: policy ? policySummary(policy) : showRating && `${q.rating}. ${seo?.[1] ?? page.intro}`.length <= 165 ? `${q.rating}. ${seo?.[1] ?? page.intro}` : seo?.[1],
    body: policy ? `<article class="page policy section wrap">${policyBody(policy,language)}${slug === 'privacy' ? `<p>${link(path(language,'terms'),termsTitle(language))}</p>` : ''}${actions}</article>` : `<article class="page section wrap">${hasEnglish ? `<p class="note">${escape(t.fallback)}</p>` : ''}
<h1>${escape(language === 'en' && page.h1 || page.title)}</h1><p class="intro">${escape(page.intro)}</p>${(language === 'en' ? page.local : translation.local) ? `<p>${escape(page.local)}${(language === 'en' ? page.localLink : translation.localLink) ? ' ' + link(path(language,page.localLink[1]),page.localLink[0]) : ''}</p>` : ''}${offer ? `<p class="offer">${escape(offer)}</p>` : ''}${page.thanksgiving && Date.now() < thanksgivingEnds ? thanksgivingDinner(page.thanksgiving) : ''}
${slug === 'about' ? `<section><h2>${escape(q.about[0])}</h2><p>${escape(q.about[1])}</p><p>${escape(q.about[2])}</p><p>${escape(p1[language].home.cards[7][1])}</p><p>${link(path(language,'community'),t.footer[6])}</p></section>` : ''}
${showRating && slug !== 'faq' ? `<p class="note">${link(path(language,'safety'),q.rating)}</p>` : ''}
${['enrollment','parents'].includes(slug) ? `<p class="actions">${button(path(language,portalSlug),portalByLocale[language].ui.title,true)}</p><p>${privacyLink(language)}</p>` : ''}
${slug === 'tour' ? `<p>${link(path(language,'virtual-tour'),virtualTour[language].title)} · ${escape(virtualStatus[language])}</p>` : ''}
${slug === 'our-day' ? list(q.rhythm.map(escape)) : ''}
${slug === 'programs' ? page.links.map(([title,target],index) => `<section><h2>${link(path(language,target),title)}</h2><p>${escape(q.programs[index])}</p></section>`).join('') : ''}
${['programs','enrollment','contact','tuition-assistance','faq','family-support'].includes(slug) ? `<section>${p0Content(language)}</section>` : ''}
${slug === 'privacy' ? `<p>${escape(registrations[language].privacy)}</p>` : ''}
${safety}
<div${detailAttrs("sections")}>${slug !== 'safety' ? (page.sections?.map(([heading,text,bullets]) => `<section><h2>${escape(heading)}</h2><p>${escape(text)}</p>${bullets ? list(bullets.map(escape)) : ''}</section>`).join('') ?? '') : ''}${page.enrollExtra ? `<section><h2>${escape(page.enrollExtra[0])}</h2><p>${escape(page.enrollExtra[1])}</p></section>` : ''}${page.privacyExtra ? `<section><h2>${escape(page.privacyExtra[0])}</h2><p>${escape(page.privacyExtra[1])}</p></section>` : ''}</div>${slug === 'family-support' ? resourcesSection(language) : ''}
<div${detailAttrs("questions")}>${page.questions?.map(([question,answer,key]) => `<details><summary>${escape(question)}</summary><p>${escape(answer)}</p>${key ? `<p>${link(faqTarget(language,key),key === 'provider' ? q.verify : p1[language].faqLinks[key],key === 'license' ? 'rel="noopener"' : '')}</p>` : ''}</details>`).join('') ?? ''}</div>
<div${detailAttrs("links")}>${links?.length && slug !== 'programs' ? list(links) : ''}</div>${localAddress}${actions}${slug === 'contact' ? directorBookingSection(language,true) : ''}${formContent}</article>`
  };
}

const dist = new URL('./dist/', import.meta.url);
const anonKey = process.env.H2H_PUBLIC_ANON_KEY;
if (!anonKey || !/^[A-Za-z0-9_.-]+$/.test(anonKey)) throw new Error('Set H2H_PUBLIC_ANON_KEY to the project’s public anon JWT before building.');
{ // Safety guard: the key is shipped to every visitor, so it must be the public anon key, never service_role.
  let role;
  try { role = JSON.parse(Buffer.from(anonKey.split('.')[1] ?? '', 'base64url').toString('utf8')).role; } catch { role = undefined; }
  if (role !== 'anon') throw new Error('H2H_PUBLIC_ANON_KEY must be the public anon key (JWT role "anon"). Refusing to build.');
}
await mkdir(dist,{recursive:true});
await cp(new URL('./public/',import.meta.url),dist,{recursive:true});
for (const name of ['inquiry.js','analytics.js']) {
  const clientScript = new URL('assets/' + name,dist);
  await writeFile(clientScript,(await readFile(clientScript,'utf8')).replace('__H2H_PUBLIC_ANON_KEY__',anonKey),'utf8');
}
await mkdir(new URL('assets/enrollment/i18n/',dist),{recursive:true});
await copyFile(new URL('./enrollment/core.mjs',import.meta.url),new URL('assets/enrollment/core.js',dist));
await copyFile(new URL('./enrollment/sibling-copy.mjs',import.meta.url),new URL('assets/enrollment/sibling-copy.js',dist));
// 1.3.0 shared modules (same files the Edge Function uses), served as .js with their relative imports rewritten
for (const name of ['ack-wording','agreements','evidence','file-check','financial','sibling']) await writeFile(new URL('assets/enrollment/' + name + '.js',dist),(await readFile(new URL('./enrollment/' + name + '.mjs',import.meta.url),'utf8')).replace(/from '\.\/([a-z-]+)\.mjs'/g,"from './$1.js'"),'utf8');
await copyFile(new URL('./enrollment/schema.json',import.meta.url),new URL('assets/enrollment/schema.json',dist));
await writeFile(new URL('assets/enrollment/document-links.json',dist),JSON.stringify(buildDocumentCatalog(false, false)),'utf8');
await writeFile(new URL(`assets/enrollment/document-links-${ENGLISH_DOCUMENT_RECEIPT_VERSION}.json`,dist),JSON.stringify(buildDocumentCatalog()),'utf8');
{ // D-02: the R3 enrollment catalog shows each family the Parent Handbook v2.7 in their language. The file it links must be the
  // exact edition the R3 receipt records (same object/asset, language and revision), or the build stops.
  const catalog = buildDocumentCatalog(false, true, ['parent-handbook']);
  for (const language of languages) {
    const shown = catalog[language].documents.find(document => document.id === 'parent-handbook');
    const receipt = handbookReceipt(language);
    const target = receipt.asset ? '/assets/documents/' + encodeURIComponent(receipt.asset) : documentBase + encodeURIComponent(receipt.object);
    if (shown?.view !== target || shown.revision !== receipt.revision || shown.language !== receipt.documentLanguage) {
      throw new Error(`R3 handbook catalog/receipt mismatch for ${language}: ${shown?.view} ${shown?.revision} ${shown?.language}`);
    }
  }
  await writeFile(new URL(`assets/enrollment/document-links-${MULTILINGUAL_DOCUMENT_RECEIPT_VERSION}.json`,dist),JSON.stringify(catalog),'utf8');
}
for (const [code,data] of Object.entries(enrollI18n)) await writeFile(new URL('assets/enrollment/i18n/' + code + '.json',dist),JSON.stringify(data),'utf8');
await writeFile(new URL('assets/enrollment/supplemental-forms.js',dist),await readFile(new URL('./enrollment/supplemental-forms.mjs',import.meta.url),'utf8'),'utf8');
for (const name of ['app.js','documents.js','staff.js','supplemental.js','approval.js']) { const appFile = new URL('assets/enrollment/' + name,dist); await writeFile(appFile,(await readFile(appFile,'utf8')).replace('__H2H_PUBLIC_ANON_KEY__',anonKey),'utf8'); }
// Search title/description overrides (p1.json) for pages that are not built by pageContent.
function withSeo(language, slug, page) {
  const entry = p1[language].seo.meta[slug];
  return entry ? {...page, metaTitle:entry[0], description:entry[1], fullTitle:entry[2]} : page;
}
let count = 0;
const indexable = [];
for (const language of languages) {
  const t = locales[language];
  const seoHome = p1[language].seo;
  const pagesForLocale = {'':{title:t.home.slice(0,2).join(''),description:seoHome.home_desc,fullTitle:seoHome.home_title,jsonld:{...childcareBusiness,description:seoHome.home_desc,hasOfferCatalog:programCatalog(language)},body:homepage(language)},...registrationPages(language),'request-information':withSeo(language,'request-information',informationPage(language)),[portalSlug]:withSeo(language,portalSlug,portalPage(language))};
  const infoConfirmation = forms[language].received;
  const ri = requestInfo[language];
  pagesForLocale['information-received'] = {title:ri.doneTitle,intro:ri.doneBody,body:`<article class="page section wrap"><div class="done"><h1>${escape(ri.doneTitle)}</h1><p class="intro">${escape(ri.doneBody)}</p><p>${escape(ri.doneCall)} <a href="${tel}">${phone}</a><br>${escape(ri.hours)}</p><div class="actions">${button(path(language),ri.home)}</div></div></article>`};
  for (const slug of Object.keys(pages)) pagesForLocale[slug] = pageContent(language,slug);
  const termsCopy = terms[language];
  const termsOpening = termsCopy.split('\n\n').find(block => !/^(#|\*\*)/.test(block) && block !== brand);
  pagesForLocale.terms = {
    title:termsTitle(language),
    description:termsOpening,
    body:`<article class="page policy section wrap">${policyBody(termsCopy,language)}</article>`
  };
  pagesForLocale['parent-portal/forms'] = {title:suppText(SUPP_UI.completeOnline,language) + ' — ' + portalByLocale[language].ui.title,intro:suppText(SUPP_UI.privacy,language),
    body:`<article class="page section wrap"><noscript><p class="note">${escape(suppText(SUPP_UI.jsRequired,language))}</p><p>${link(path(language,portalSlug),suppText(SUPP_UI.back,language))}</p></noscript><div id="supp-app" class="enroll" lang="${language}" dir="${enrollI18n[language].dir}" data-lang="${language}" data-endpoint="${enrollEndpoint}" data-portal="${path(language,portalSlug)}"><p class="loading" role="status">${escape(enrollI18n[language].ui.saving)}</p></div></article>`};
  pagesForLocale['staff/documents'] = {title:'Enrollment documents — staff',intro:'Authorized staff only.',body:`<article class="page section wrap"><noscript><p class="note">JavaScript is required.</p></noscript><div id="staff-app" class="enroll" data-endpoint="${enrollEndpoint}" data-auth="${supabaseAuth}"><p class="loading" role="status">Loading…</p></div></article>`};
  for (const [slug,page] of Object.entries(pagesForLocale)) {
    const route = path(language,slug === '404' ? '' : slug).slice(1);
    const destination = join(route,slug === '404' ? '404.html' : 'index.html');
    const output = new URL(destination.replaceAll('\\','/'),dist);
    const folder = dirname(destination).replaceAll('\\','/');
    await mkdir(new URL(folder + '/',dist),{recursive:true});
    await writeFile(output,frame(language,slug,page.title,page.description ?? page.intro,page.body,{metaTitle:page.metaTitle,fullTitle:page.fullTitle,jsonld:page.jsonld}),'utf8');
    if (!nonIndexableSlugs.has(slug)) indexable.push([language,slug]);
    count += 1;
  }
}
const urlFor = (language, slug) => site + path(language, slug);
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
  indexable.map(([language,slug]) => '<url><loc>' + urlFor(language,slug) + '</loc>' +
    languages.filter(other => indexable.some(([l,s]) => l === other && s === slug)).map(other => '<xhtml:link rel="alternate" hreflang="' + other + '" href="' + urlFor(other,slug) + '"/>').join('') +
    '<xhtml:link rel="alternate" hreflang="x-default" href="' + urlFor('en',slug) + '"/></url>').join('\n') + '\n</urlset>\n';
await writeFile(new URL('sitemap.xml',dist),sitemap,'utf8');
console.log('Built ' + count + ' pages across ' + languages.length + ' languages.');

