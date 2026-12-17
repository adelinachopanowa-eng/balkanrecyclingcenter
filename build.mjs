// Builds the static site into dist/.
// Each page in src/pages (sub-folders included) starts with a meta comment:
//   <!-- page: {"title": "...", "active": "home", "description": "..."} -->
// Optional meta keys:
//   "section": "recycling" (default) or "terminal" – picks the menu, the header button and the accent colour
//   "image":   path of the social-share picture, e.g. "/images/site-aerial.jpg"
//   "terminal": true – adds the terminal's LocalBusiness structured data
//   "service": {"name": "...", "type": "..."} – adds Service structured data for the page
// The page is wrapped in src/layout.html with the shared header and footer.
// The build also writes sitemap.xml and robots.txt, and turns every
// <div class="faq"> block of <details> into FAQPage structured data.
//
// Languages: pages under src/pages/en are English, all others Bulgarian.
// ALTERNATES pairs each page with its translation: the pair gets hreflang
// links and the БГ / EN switch in the header leads from one to the other.
// A page without a translation switches to the other language's home page.

import { readFile, writeFile, readdir, mkdir, rm, copyFile, cp } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, 'src');
const out = join(root, 'dist');

export const SITE_URL = 'https://www.balkanrecyclingcenter.com';
const DEFAULT_IMAGE = '/images/hero-site.jpg';

const EMAIL = 'balkanrecyclingcenter@gmail.com';

// IndexNow (Bing, Yandex, Seznam…): the key is published at /<key>.txt so
// those search engines accept URL submissions for this site.
const INDEXNOW_KEY = '146c55570299340a6449b722638b40a8';
const TELEPHONE = '+359 877 775 577';

// Formspree form that receives the enquiries from the site's three forms
// (contact, terminal inquiry, home). Paste its ID: the part after /f/ in the
// form's endpoint, e.g. 'xqkrabcd' for https://formspree.io/f/xqkrabcd.
// While it is empty, sending a form opens the visitor's e-mail program with
// the enquiry already written to EMAIL.
const FORMSPREE_FORM_ID = 'xeakkvvw';
const FORM_ACTION = FORMSPREE_FORM_ID ? `https://formspree.io/f/${FORMSPREE_FORM_ID}` : `mailto:${EMAIL}`;

const SECTIONS_BG = {
  recycling: {
    nav: [
      ['oo', 'За организации', '/oo'],
      ['producers', 'За вносители', '/producers'],
      ['streams', 'Потоци и капацитет', '/streams'],
      ['process', 'Как работим', '/#process'],
      ['trust', 'За нас', '/trust'],
    ],
    cta: ['Свържете се за партньорство', '/contact'],
  },
  terminal: {
    nav: [
      ['terminal', 'Терминал', '/zhp-terminal'],
      ['transshipment', 'Претоварване', '/zhp-terminal/pretovarvane'],
      ['storage', 'Съхранение', '/zhp-terminal/sahranenie'],
      ['scales', 'Кантари', '/zhp-terminal/kantari'],
      ['cargo', 'Товари', '/zhp-terminal/tovari'],
    ],
    cta: ['Изпратете запитване', '/zhp-terminal/zapitvane'],
  },
};

const SECTIONS_EN = {
  recycling: {
    nav: [
      ['recycling', 'Recycling', '/en#recycling'],
      ['terminal', 'Rail terminal', '/en/rail-terminal'],
      ['about', 'About us', '/en#about'],
    ],
    cta: ['Contact us', '/en#contact'],
  },
  terminal: {
    nav: [
      ['terminal', 'Terminal', '/en/rail-terminal'],
      ['transshipment', 'Transshipment', '/en/rail-terminal/transshipment'],
      ['storage', 'Storage', '/en/rail-terminal/storage'],
      ['scales', 'Weighbridges', '/en/rail-terminal/weighbridges'],
      ['cargo', 'Cargo', '/en/rail-terminal/cargo'],
    ],
    cta: ['Send an enquiry', '/en/rail-terminal/enquiry'],
  },
};

const LANGS = {
  bg: {
    sections: SECTIONS_BG,
    footer: 'partials/footer.html',
    ogLocale: 'bg_BG',
    country: 'България',
    home: '/',
    terminalHome: '/zhp-terminal',
    t_divisions: 'Направления',
    t_recycling: 'Рециклиране',
    t_terminal: 'ЖП терминал<span class="division-bar__long">&nbsp;за насипни товари</span>',
    t_phone_label: 'Телефон: 0877 775 577',
    phone_display: '0877 775 577',
    t_logo_label: 'Balkan Recycling Center – начало',
    t_menu_open: 'Отвори менюто',
    t_menu_close: 'Затвори менюто',
    t_main_menu: 'Основно меню',
  },
  en: {
    sections: SECTIONS_EN,
    footer: 'partials/footer.en.html',
    ogLocale: 'en_GB',
    country: 'Bulgaria',
    home: '/en',
    terminalHome: '/en/rail-terminal',
    t_divisions: 'Divisions',
    t_recycling: 'Recycling',
    t_terminal: '<span class="division-bar__long">Bulk Cargo&nbsp;</span>Rail Terminal',
    t_phone_label: 'Phone: +359 877 775 577',
    phone_display: '+359 877 775 577',
    t_logo_label: 'Balkan Recycling Center – home',
    t_menu_open: 'Open menu',
    t_menu_close: 'Close menu',
    t_main_menu: 'Main menu',
  },
};

// Bulgarian page <-> its English translation.
const ALTERNATES = new Map(
  [
    ['/', '/en'],
    ['/zhp-terminal', '/en/rail-terminal'],
    ['/zhp-terminal/pretovarvane', '/en/rail-terminal/transshipment'],
    ['/zhp-terminal/sahranenie', '/en/rail-terminal/storage'],
    ['/zhp-terminal/kantari', '/en/rail-terminal/weighbridges'],
    ['/zhp-terminal/tovari', '/en/rail-terminal/cargo'],
    ['/zhp-terminal/zapitvane', '/en/rail-terminal/enquiry'],
    ['/politika-za-lichni-danni', '/en/privacy-policy'],
  ].flatMap(([bg, en]) => [
    [bg, { bg, en }],
    [en, { bg, en }],
  ]),
);

const langOf = (path) => (path === '/en' || path.startsWith('/en/') ? 'en' : 'bg');

const ORGANIZATION = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  name: 'Balkan Recycling Center',
  alternateName: 'Балкански център за рециклиране',
  legalName: '„Балкански център за рециклиране“ ЕООД',
  url: `${SITE_URL}/`,
  email: EMAIL,
  telephone: TELEPHONE,
  identifier: 'ЕИК 202547155',
  logo: `${SITE_URL}/images/logo-512.png`,
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'ул. „Проф. Иван Георгов“ № 1',
    addressLocality: 'София',
    postalCode: '1220',
    addressCountry: 'BG',
  },
};

const WEBSITE = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#website`,
  name: 'Balkan Recycling Center',
  alternateName: 'Балкански център за рециклиране',
  url: `${SITE_URL}/`,
  inLanguage: ['bg', 'en'],
  publisher: { '@id': `${SITE_URL}/#organization` },
};

const MAP_URL =
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent('ул. Проф. Иван Георгов 1, 1220 София');

const TERMINAL_ID = `${SITE_URL}/zhp-terminal#terminal`;
const TERMINAL_NAME = 'ЖП терминал за насипни товари';
const TERMINAL_BG = {
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  '@id': TERMINAL_ID,
  name: TERMINAL_NAME,
  alternateName: ['Bulk Cargo Rail Terminal', 'Balkan Recycling Center – ЖП терминал'],
  description:
    'Претоварване вагон – камион, разтоварване и товарене на вагони, временно съхранение и претегляне на насипни товари в София. Индустриален ЖП клон с възможност за товарене до 17 вагона наведнъж. Сертифицирани електронни везни ESIT: ЖП везна до 120 т и автокантар до 60 т.',
  url: `${SITE_URL}/zhp-terminal`,
  image: `${SITE_URL}/images/site-aerial.jpg`,
  hasMap: MAP_URL,
  email: EMAIL,
  telephone: TELEPHONE,
  address: ORGANIZATION.address,
  openingHoursSpecification: {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    opens: '09:00',
    closes: '17:00',
  },
  areaServed: { '@type': 'Country', name: 'България' },
  parentOrganization: { '@id': ORGANIZATION['@id'], name: ORGANIZATION.name },
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Услуги на ЖП терминала',
    itemListElement: [
      ['Претоварване вагон – камион', '/zhp-terminal/pretovarvane'],
      ['Разтоварване и товарене на вагони', '/zhp-terminal/pretovarvane#vagoni'],
      ['Временно съхранение на насипни товари', '/zhp-terminal/sahranenie'],
      ['Претегляне на ЖП кантар и автокантар', '/zhp-terminal/kantari'],
    ].map(([name, path]) => ({
      '@type': 'Offer',
      itemOffered: { '@type': 'Service', name, url: SITE_URL + path },
    })),
  },
};

const TERMINAL_EN = {
  ...TERMINAL_BG,
  description:
    'Wagon-to-truck transshipment, loading and unloading of wagons, temporary storage and weighing of dry bulk cargo in Sofia, Bulgaria. Private rail siding that can load up to 17 wagons at a time. Certified electronic ESIT weighbridges: rail weighbridge up to 120 t and truck weighbridge up to 60 t.',
  url: `${SITE_URL}/en/rail-terminal`,
  areaServed: { '@type': 'Country', name: 'Bulgaria' },
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Rail terminal services',
    itemListElement: [
      ['Wagon-to-truck transshipment', '/en/rail-terminal/transshipment'],
      ['Loading and unloading of wagons', '/en/rail-terminal/transshipment#wagons'],
      ['Temporary storage of bulk cargo', '/en/rail-terminal/storage'],
      ['Weighing on rail and truck weighbridges', '/en/rail-terminal/weighbridges'],
    ].map(([name, path]) => ({
      '@type': 'Offer',
      itemOffered: { '@type': 'Service', name, url: SITE_URL + path },
    })),
  },
};
const TERMINAL = { bg: TERMINAL_BG, en: TERMINAL_EN };

const read = (p) => readFile(join(src, p), 'utf8');

const escapeAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const jsonLd = (data) =>
  `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
const stripTags = (html) =>
  html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// Recursively lists the .html files under dir, as paths relative to it.
async function listPages(dir, prefix = '') {
  const entries = await readdir(join(dir, prefix), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...(await listPages(dir, rel)));
    else if (entry.name.endsWith('.html')) files.push(rel);
  }
  return files.sort();
}

// "index.html" -> "/", "oo.html" -> "/oo", "zhp-terminal/index.html" -> "/zhp-terminal"
function urlPath(file) {
  const path = '/' + file.replace(/\.html$/, '').replace(/(^|\/)index$/, '');
  return path === '/' ? '/' : path.replace(/\/$/, '');
}

function renderNav(sections, section, active) {
  return sections[section].nav
    .map(([id, label, href]) => {
      const current = id === active ? ' aria-current="page"' : '';
      return `<a href="${href}"${current}>${label}</a>`;
    })
    .join('\n');
}

function faqSchema(content) {
  const faq = content.match(/<div class="card faq">([\s\S]*?)<\/div>/);
  if (!faq) return null;
  const items = [...faq[1].matchAll(/<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)];
  if (!items.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(([, q, a]) => ({
      '@type': 'Question',
      name: stripTags(q),
      acceptedAnswer: { '@type': 'Answer', text: stripTags(a) },
    })),
  };
}

// BreadcrumbList from the page's visible <nav class="breadcrumb">: its links, then the page itself.
function breadcrumbSchema(content, path) {
  const nav = content.match(/<nav class="breadcrumb"[^>]*>([\s\S]*?)<\/nav>/);
  if (!nav) return null;
  const links = [...nav[1].matchAll(/<a href="([^"]+)">([\s\S]*?)<\/a>/g)].map(([, href, name]) => [stripTags(name), href]);
  const current = stripTags(nav[1].replace(/<a [\s\S]*?<\/a>/g, '')).replace(/^\/\s*/, '').trim();
  const items = [...links, [current, path]];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, href], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: SITE_URL + href,
    })),
  };
}

function renderHead(meta, path, lang) {
  const url = SITE_URL + path;
  const image = SITE_URL + (meta.image ?? DEFAULT_IMAGE);
  const pair = ALTERNATES.get(path);
  const other = lang === 'bg' ? 'en' : 'bg';
  if (meta.noindex) return '<meta name="robots" content="noindex">';
  return [
    `<link rel="canonical" href="${url}">`,
    ...(pair
      ? [
          `<link rel="alternate" hreflang="bg" href="${SITE_URL + pair.bg}">`,
          `<link rel="alternate" hreflang="en" href="${SITE_URL + pair.en}">`,
          `<link rel="alternate" hreflang="x-default" href="${SITE_URL + pair.bg}">`,
        ]
      : []),
    '<meta property="og:type" content="website">',
    `<meta property="og:locale" content="${LANGS[lang].ogLocale}">`,
    ...(pair ? [`<meta property="og:locale:alternate" content="${LANGS[other].ogLocale}">`] : []),
    '<meta property="og:site_name" content="Balkan Recycling Center">',
    `<meta property="og:title" content="${escapeAttr(meta.title)}">`,
    `<meta property="og:description" content="${escapeAttr(meta.description ?? '')}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${image}">`,
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n');
}

// Photos: every <img> that points at /images/*.jpg is served as WebP with a
// srcset of the widths scripts/webp.py made (listed in src/images/webp.json).
// The JPEGs stay for og:image and the JSON-LD.
const WEBP = JSON.parse(await readFile(join(src, 'images', 'webp.json'), 'utf8'));
// The body font files each page needs first: Cyrillic text plus Latin digits.
const preload = (name) => `<link rel="preload" href="/fonts/${name}.woff2" as="font" type="font/woff2" crossorigin>`;
const FONT_PRELOAD = {
  bg: [preload('onest-cyrillic'), preload('onest-latin')].join('\n'),
  en: preload('onest-latin'),
};
const HERO_SIZES = '(max-width: 1000px) 100vw, 50vw';
const DEFAULT_SIZES = '(max-width: 1000px) 100vw, 40vw';

function webpEntry(jpgPath) {
  const key = jpgPath.replace(/^\/images\//, '').replace(/\.jpg$/, '');
  return WEBP[key] ?? WEBP[key.replace(/-\d+$/, '')];
}

function useWebp(content, file) {
  return content.replace(/<img\b[^>]*>/g, (tag) => {
    const srcMatch = tag.match(/\ssrc="(\/images\/[^"]+\.jpg)"/);
    if (!srcMatch) return tag;
    const entry = webpEntry(srcMatch[1]);
    if (!entry) throw new Error(`${file}: no WebP copies for ${srcMatch[1]} (run python3 scripts/webp.py)`);
    const files = entry.files;
    const fallback = (files.find(([w]) => w >= 960) ?? files[files.length - 1])[1];
    const srcset = files.map(([w, href]) => `${href} ${w}w`).join(', ');
    const isHero = /class="[^"]*\bt-(sub)?hero__photo\b/.test(tag);
    let sizes = tag.match(/\ssizes="([^"]*)"/)?.[1];
    if (isHero || !sizes || sizes === '100vw') sizes = isHero ? HERO_SIZES : sizes ?? DEFAULT_SIZES;
    let out = tag
      .replace(/\ssrcset="[^"]*"/, '')
      .replace(/\ssizes="[^"]*"/, '')
      .replace(srcMatch[0], ` src="${fallback}" srcset="${srcset}" sizes="${sizes}"`);
    return out;
  });
}

async function build() {
  const [layout, header, footerBg, footerEn] = await Promise.all([
    read('layout.html'),
    read('partials/header.html'),
    read(LANGS.bg.footer),
    read(LANGS.en.footer),
  ]);
  const footers = { bg: footerBg, en: footerEn };

  // Stylesheet and scripts get a ?v=<content hash> so browsers can cache them
  // for a year (see vercel.json) and still fetch a new copy after a change.
  const css = (await read('styles.css'))
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s+/gm, '')
    .replace(/\n{2,}/g, '\n');
  const version = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);
  const asset = {
    css: `/styles.css?v=${version(css)}`,
    forms: `/forms.js?v=${version(await read('forms.js'))}`,
    video: `/video.js?v=${version(await read('video.js'))}`,
    consent: `/consent.js?v=${version(await read('consent.js'))}`,
  };

  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  const pages = await listPages(join(src, 'pages'));
  const sitemap = [];

  for (const file of pages) {
    const raw = await read(join('pages', file));
    const match = raw.match(/^<!--\s*page:\s*(\{.*?\})\s*-->\s*/s);
    if (!match) throw new Error(`${file}: missing <!-- page: {...} --> meta comment`);
    const meta = JSON.parse(match[1]);
    const path = urlPath(file);
    const lang = langOf(path);
    const L = LANGS[lang];
    const section = meta.section ?? 'recycling';
    if (!L.sections[section]) throw new Error(`${file}: unknown section "${section}"`);
    let content = useWebp(raw.slice(match[0].length).replaceAll('{{form_action}}', FORM_ACTION), file);
    if (content.includes('data-enquiry')) content += `\n<script src="${asset.forms}" defer></script>`;
    if (content.includes('video-embed')) content += `\n<script src="${asset.video}" defer></script>`;
    const [ctaLabel, ctaHref] = L.sections[section].cta;
    const pair = ALTERNATES.get(path);
    const langSwitch =
      lang === 'bg'
        ? `<span class="lang__current">БГ</span><span aria-hidden="true">/</span><a href="${pair ? pair.en : LANGS.en.home}" lang="en" hreflang="en" title="English">EN</a>`
        : `<a href="${pair ? pair.bg : LANGS.bg.home}" lang="bg" hreflang="bg" title="Български">БГ</a><span aria-hidden="true">/</span><span class="lang__current">EN</span>`;

    const schemas = [];
    if (path === LANGS[lang].home) schemas.push(ORGANIZATION, WEBSITE);
    if (meta.terminal) schemas.push(TERMINAL[lang]);
    if (meta.service) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: meta.service.name,
        serviceType: meta.service.type,
        description: meta.description,
        url: SITE_URL + path,
        provider: { '@id': TERMINAL_ID, name: TERMINAL_NAME },
        areaServed: { '@type': 'Country', name: L.country },
      });
    }
    const crumbs = breadcrumbSchema(content, path);
    if (crumbs) schemas.push(crumbs);
    const faq = faqSchema(content);
    if (faq) schemas.push(faq);

    const strings = {
      ...L,
      home_href: L.home,
      terminal_href: L.terminalHome,
      lang_switch: langSwitch,
    };
    const headerHtml = header
      .replace('{{nav}}', () => renderNav(L.sections, section, meta.active))
      .replace('{{cta_label}}', () => ctaLabel)
      .replace('{{cta_href}}', () => ctaHref)
      .replace(/\{\{(t_\w+|home_href|terminal_href|phone_display|lang_switch)\}\}/g, (_, key) => strings[key])
      .replace('{{division_recycling}}', () => (section === 'recycling' ? ' aria-current="true"' : ''))
      .replace('{{division_terminal}}', () => (section === 'terminal' ? ' aria-current="true"' : ''));

    const html = layout
      .replace('{{lang}}', () => lang)
      .replace('{{styles_href}}', () => asset.css)
      .replace('{{consent_src}}', () => asset.consent)
      .replace('{{font_preload}}', () => FONT_PRELOAD[lang])
      .replace('{{title}}', () => meta.title)
      .replace('{{description}}', () => escapeAttr(meta.description ?? ''))
      .replace('{{head}}', () => [renderHead(meta, path, lang), ...schemas.map(jsonLd)].join('\n'))
      .replace('{{body_class}}', () => `theme-${section}`)
      .replace('{{header}}', () => headerHtml)
      .replace('{{content}}', () => content)
      .replace('{{footer}}', () => footers[lang]);

    await mkdir(dirname(join(out, file)), { recursive: true });
    await writeFile(join(out, file), html);
    if (!meta.noindex) sitemap.push(path);
  }

  await writeFile(
    join(out, 'sitemap.xml'),
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
      sitemap
        .map((path) => {
          const pair = ALTERNATES.get(path);
          const alternates = pair
            ? [['bg', pair.bg], ['en', pair.en], ['x-default', pair.bg]]
                .map(([hl, href]) => `\n    <xhtml:link rel="alternate" hreflang="${hl}" href="${SITE_URL + href}"/>`)
                .join('')
            : '';
          return `  <url>\n    <loc>${SITE_URL + path}</loc>${alternates}\n  </url>`;
        })
        .join('\n') +
      '\n</urlset>\n',
  );
  await writeFile(join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
  await writeFile(join(out, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY);

  await writeFile(join(out, 'styles.css'), css); // comments and indentation removed above
  await copyFile(join(src, 'favicon.svg'), join(out, 'favicon.svg'));
  await copyFile(join(src, 'forms.js'), join(out, 'forms.js'));
  await copyFile(join(src, 'video.js'), join(out, 'video.js'));
  await copyFile(join(src, 'consent.js'), join(out, 'consent.js'));
  await copyFile(join(src, 'llms.txt'), join(out, 'llms.txt')); // summary of the site for AI assistants (llmstxt.org)
  await cp(join(src, 'images'), join(out, 'images'), {
    recursive: true,
    filter: (path) => !path.endsWith('webp.json') && !path.endsWith('.md'),
  });
  await cp(join(src, 'fonts'), join(out, 'fonts'), { recursive: true });
  console.log(`Built ${pages.length} pages into dist/`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
