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

import { readFile, writeFile, readdir, mkdir, rm, copyFile, cp } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, 'src');
const out = join(root, 'dist');

export const SITE_URL = 'https://www.balkanrecyclingcenter.com';
const DEFAULT_IMAGE = '/images/hero-site.jpg';

const EMAIL = 'balkanrecyclingcenter@gmail.com';
const TELEPHONE = '+359 877 775 577';

// Formspree form that receives the enquiries from the site's three forms
// (contact, terminal inquiry, home). Paste its ID: the part after /f/ in the
// form's endpoint, e.g. 'xqkrabcd' for https://formspree.io/f/xqkrabcd.
// While it is empty, sending a form opens the visitor's e-mail program with
// the enquiry already written to EMAIL.
const FORMSPREE_FORM_ID = 'xeakkvvw';
const FORM_ACTION = FORMSPREE_FORM_ID ? `https://formspree.io/f/${FORMSPREE_FORM_ID}` : `mailto:${EMAIL}`;

const SECTIONS = {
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
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'ул. „Проф. Иван Георгов“ № 1',
    addressLocality: 'София',
    postalCode: '1220',
    addressCountry: 'BG',
  },
};

const TERMINAL_ID = `${SITE_URL}/zhp-terminal#terminal`;
const TERMINAL = {
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  '@id': TERMINAL_ID,
  name: 'ЖП терминал Военна рампа',
  alternateName: 'Balkan Recycling Center – ЖП терминал',
  description:
    'Претоварване вагон – камион, разтоварване и товарене на вагони, временно съхранение и претегляне на насипни товари в София. Индустриален ЖП клон с възможност за товарене до 17 вагона наведнъж. Сертифицирани електронни везни ESIT: ЖП везна до 120 т и автокантар до 60 т.',
  url: `${SITE_URL}/zhp-terminal`,
  image: `${SITE_URL}/images/site-aerial.jpg`,
  email: EMAIL,
  telephone: TELEPHONE,
  address: ORGANIZATION.address,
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

function renderNav(section, active) {
  return SECTIONS[section].nav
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

function renderHead(meta, path) {
  const url = SITE_URL + path;
  const image = SITE_URL + (meta.image ?? DEFAULT_IMAGE);
  return [
    `<link rel="canonical" href="${url}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="bg_BG">',
    '<meta property="og:site_name" content="Balkan Recycling Center">',
    `<meta property="og:title" content="${escapeAttr(meta.title)}">`,
    `<meta property="og:description" content="${escapeAttr(meta.description ?? '')}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${image}">`,
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n');
}

async function build() {
  const [layout, header, footer] = await Promise.all([
    read('layout.html'),
    read('partials/header.html'),
    read('partials/footer.html'),
  ]);

  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  const pages = await listPages(join(src, 'pages'));
  const sitemap = [];

  for (const file of pages) {
    const raw = await read(join('pages', file));
    const match = raw.match(/^<!--\s*page:\s*(\{.*?\})\s*-->\s*/s);
    if (!match) throw new Error(`${file}: missing <!-- page: {...} --> meta comment`);
    const meta = JSON.parse(match[1]);
    const section = meta.section ?? 'recycling';
    if (!SECTIONS[section]) throw new Error(`${file}: unknown section "${section}"`);
    let content = raw.slice(match[0].length).replaceAll('{{form_action}}', FORM_ACTION);
    if (content.includes('data-enquiry')) content += '\n<script src="/forms.js" defer></script>';
    if (content.includes('video-embed')) content += '\n<script src="/video.js" defer></script>';
    const path = urlPath(file);
    const [ctaLabel, ctaHref] = SECTIONS[section].cta;

    const schemas = [];
    if (path === '/') schemas.push(ORGANIZATION);
    if (meta.terminal) schemas.push(TERMINAL);
    if (meta.service) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: meta.service.name,
        serviceType: meta.service.type,
        description: meta.description,
        url: SITE_URL + path,
        provider: { '@id': TERMINAL_ID, name: TERMINAL.name },
        areaServed: { '@type': 'Country', name: 'България' },
      });
    }
    const faq = faqSchema(content);
    if (faq) schemas.push(faq);

    const headerHtml = header
      .replace('{{nav}}', () => renderNav(section, meta.active))
      .replace('{{cta_label}}', () => ctaLabel)
      .replace('{{cta_href}}', () => ctaHref)
      .replace('{{division_recycling}}', () => (section === 'recycling' ? ' aria-current="true"' : ''))
      .replace('{{division_terminal}}', () => (section === 'terminal' ? ' aria-current="true"' : ''));

    const html = layout
      .replace('{{title}}', () => meta.title)
      .replace('{{description}}', () => escapeAttr(meta.description ?? ''))
      .replace('{{head}}', () => [renderHead(meta, path), ...schemas.map(jsonLd)].join('\n'))
      .replace('{{body_class}}', () => `theme-${section}`)
      .replace('{{header}}', () => headerHtml)
      .replace('{{content}}', () => content)
      .replace('{{footer}}', () => footer);

    await mkdir(dirname(join(out, file)), { recursive: true });
    await writeFile(join(out, file), html);
    if (!meta.noindex) sitemap.push(SITE_URL + path);
  }

  await writeFile(
    join(out, 'sitemap.xml'),
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      sitemap.map((loc) => `  <url><loc>${loc}</loc></url>`).join('\n') +
      '\n</urlset>\n',
  );
  await writeFile(join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);

  await copyFile(join(src, 'styles.css'), join(out, 'styles.css'));
  await copyFile(join(src, 'favicon.svg'), join(out, 'favicon.svg'));
  await copyFile(join(src, 'forms.js'), join(out, 'forms.js'));
  await copyFile(join(src, 'video.js'), join(out, 'video.js'));
  await cp(join(src, 'images'), join(out, 'images'), { recursive: true });
  console.log(`Built ${pages.length} pages into dist/`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
