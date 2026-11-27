import { parseExpressionAt } from 'acorn';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sanitizeHtml from 'sanitize-html';
import sharp from 'sharp';

const origin = 'https://hkrealtindo.com';
const articlePath = '/article/promo-cluster-cemara-tahap-1-h-city-sawangan';
const routes = {
  '/beranda': 'Beranda',
  '/tentang-kami/sejarah-perusahaan': 'Sejarah Perusahaan',
  '/bisnis-kami': 'Bisnis Kami',
  '/bisnis-kami/perumahan/h-city-sawangan': 'H City Sawangan',
  '/hubungan-investor/laporan-tahunan': 'Laporan Tahunan',
  '/media/promosi': 'Promosi',
  '/kontak/kontak-kami': 'Kontak Kami',
};
const permittedHosts = new Set(['hkrealtindo.com', 'www.hkrealtindo.com', 'hcitysawangan.id']);
const mediaExtensions = /\.(?:gif|jpe?g|png|webp|avif|svg|pdf|mp4|webm)$/i;
const embeddedUrls = /(?:https?:\/\/|\/(?:assets|storage)\/)[^\s"'<>]+/g;
const htmlContent = /<[a-z][^>]*>/i;
const mediaFolder = fileURLToPath(new URL('../apps/site/fixtures/hkr/media/', import.meta.url));
const mediaCache = fileURLToPath(new URL('../.local/hkr/media-originals/', import.meta.url));
const website = process.argv.includes('--website');

function property(node, key) {
  return node?.properties?.find(field => (field.key?.name ?? field.key?.value) === key)?.value;
}

function readPublicLiteral(node) {
  if (!node || (node.type === 'UnaryExpression' && node.operator === 'void')) return null;
  if (node.type === 'Literal') return node.value;
  if (node.type === 'ArrayExpression') return node.elements.map(readPublicLiteral);
  if (node.type === 'ObjectExpression') return Object.fromEntries(node.properties.map(field => {
    if (field.type !== 'Property' || field.kind !== 'init' || field.computed || field.method) {
      throw new Error('Expected a literal property in the public page data.');
    }
    return [field.key.name ?? field.key.value, readPublicLiteral(field.value)];
  }));
  if (node.type === 'UnaryExpression' && node.operator === '-' && typeof node.argument.value === 'number') {
    return -node.argument.value;
  }
  if (node.type === 'NewExpression' && node.callee.name === 'Date' &&
      node.arguments.length === 1 && node.arguments[0].type === 'Literal') {
    return new Date(node.arguments[0].value).toISOString();
  }
  throw new Error(`Unexpected ${node.type} in the public page data.`);
}

async function pageData(path, locale = 'id', allowMissing = false) {
  const response = await fetch(origin + path, {
    signal: AbortSignal.timeout(20_000),
    headers: { Cookie: 'PARAGLIDE_LOCALE=' + locale },
  });
  if (allowMissing && response.status === 404) return null;
  if (!response.ok) throw new Error(`${path} returned HTTP ${response.status}.`);
  const html = await response.text();
  const start = html.indexOf('kit.start(app, element,');
  if (start < 0) throw new Error(`${path} did not include a public page data payload.`);
  const state = parseExpressionAt(html, html.indexOf('{', start), { ecmaVersion: 'latest' });
  const nodes = property(state, 'data')?.elements;
  if (!nodes?.length) throw new Error(`${path} did not include SvelteKit route data.`);
  return Object.assign({}, ...nodes.map(node => readPublicLiteral(property(node, 'data'))));
}

async function articleCards(listSection) {
  const categories = listSection.meta.article_categories_main;
  const filters = listSection.meta.article_categories_filter;
  const results = await Promise.all(filters.map(async filter => {
    const url = new URL('/api/public/article/list', origin);
    url.searchParams.set('limit', '12');
    for (const category of categories) url.searchParams.append('article_category_main_ids[]', category.id);
    url.searchParams.append('article_category_ids[]', filter.id);
    const cards = [];
    let pages = 1;
    for (let page = 1; page <= pages; page++) {
      url.searchParams.set('page', String(page));
      const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`Public article list returned HTTP ${response.status} for ${filter.name}.`);
      const { data, meta } = await response.json();
      if (!Array.isArray(data)) throw new Error(`Invalid public article list for ${filter.name}.`);
      cards.push(...data);
      pages = meta?.totalPages ?? 1;
    }
    return cards.map(({ title, slug, thumbnail, created_at, excerpt, categories }) => ({
      title, slug, thumbnail, created_at, excerpt, categories,
    }));
  }));
  return [...new Map(results.flat().map(article => [article.slug, article])).values()];
}

function mapStrings(value, transform) {
  if (typeof value === 'string') return transform(value);
  if (Array.isArray(value)) return value.map(item => mapStrings(item, transform));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, value]) => [key, mapStrings(value, transform)]));
}

function sanitizeContent(value) {
  if (!htmlContent.test(value)) return value;
  return sanitizeHtml(value, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img', 'iframe', 'figure', 'figcaption', 's'],
    allowedAttributes: {
      '*': ['class', 'style'],
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
      iframe: ['src', 'title', 'width', 'height', 'loading', 'allowfullscreen', 'referrerpolicy'],
    },
    allowedStyles: {
      '*': {
        'text-align': [/^(?:left|center|right|justify)$/],
        'text-decoration': [/^(?:underline|line-through)$/],
        'font-weight': [/^(?:bold|normal|[1-9]00)$/],
        'font-style': [/^(?:italic|normal)$/],
        'color': [/^#[0-9a-f]{3,8}$/i],
        'width': [/^[0-9.]+(?:px|%)$/],
        'height': [/^[0-9.]+(?:px|%)$/],
      },
    },
    allowedIframeHostnames: ['www.youtube.com', 'www.google.com', 'hkrdamar.viruma.id'],
  });
}

function mediaUrl(reference) {
  if (!/^(https?:\/\/|\/(assets|storage)\/)/.test(reference)) return null;
  const url = URL.parse(reference, origin);
  if (!url || !permittedHosts.has(url.hostname) || !mediaExtensions.test(url.pathname)) return null;
  url.protocol = 'https:';
  url.hash = '';
  return url;
}

function mediaReferences(value) {
  const url = mediaUrl(value);
  if (url) return [[value, url]];
  if (!htmlContent.test(value)) return [];
  return [...value.matchAll(embeddedUrls)].flatMap(([reference]) => {
    const url = mediaUrl(reference);
    return url ? [[reference, url]] : [];
  });
}

function mediaName(url) {
  let filename = basename(url.pathname);
  try { filename = decodeURIComponent(filename); } catch {}
  const extension = url.pathname.match(mediaExtensions)[0].toLowerCase();
  const stem = filename.slice(0, -extension.length).normalize('NFKD')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
  const hash = createHash('sha256').update(url.href).digest('hex').slice(0, 10);
  return `${stem || 'media'}-${hash}${extension}`;
}

async function downloadMedia(url) {
  const filename = mediaName(url);
  if (website) {
    for (const existing of new Set([filename, ...(/\.(?:jpe?g|png|avif)$/i.test(filename) ? [filename.replace(/\.[a-z]+$/, '.webp')] : [])])) {
      if ((await stat(join(mediaFolder, existing)).catch(() => null))?.size) return '/hkr/media/' + existing;
    }
  }
  const original = await originalBytes(url, filename);
  let actualName = filename;
  let bytes = original;
  if (original.length > (website ? 320_000 : 2 * 1024 * 1024) && /\.(?:jpe?g|png|webp|avif)$/i.test(filename)) {
    const optimized = await sharp(original).autoOrient()
      .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 94, alphaQuality: 100, preset: 'photo' })
      .toBuffer();
    if (optimized.length < original.length) {
      actualName = filename.replace(/\.[a-z]+$/, '.webp');
      bytes = optimized;
    }
  }
  await writeAtomically(join(mediaFolder, actualName), bytes);
  if (actualName !== filename) await unlink(join(mediaFolder, filename)).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  return '/hkr/media/' + actualName;
}

async function writeAtomically(path, bytes) {
  const temporary = path + '.' + process.pid + '.part';
  await writeFile(temporary, bytes);
  await rename(temporary, path);
}

async function originalBytes(url, filename) {
  const cached = join(mediaCache, filename);
  if ((await stat(cached).catch(() => null))?.size) return readFile(cached);
  const previous = join(mediaFolder, filename);
  if ((await stat(previous).catch(() => null))?.size) {
    const bytes = await readFile(previous);
    await writeAtomically(cached, bytes);
    return bytes;
  }
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(45_000) });
  const mime = response.headers.get('content-type') || '';
  if (!response.ok || !/^(?:image\/|video\/|application\/(?:pdf|octet-stream))/.test(mime)) {
    await response.body?.cancel();
    throw new Error(`HTTP ${response.status}, ${mime}`);
  }
  const bytes = await boundedBody(response);
  if (!bytes.length) throw new Error('empty asset');
  if (/\.svg$/i.test(filename) && /<\s*(?:script|foreignObject)\b|\bon[a-z]+\s*=|javascript:/i.test(bytes.toString('utf8'))) {
    throw new Error('active SVG markup');
  }
  if (!website) await writeAtomically(cached, bytes);
  return bytes;
}

async function boundedBody(response) {
  const maximumBytes = 24 * 1024 * 1024;
  if (Number(response.headers.get('content-length')) > maximumBytes) {
    await response.body?.cancel();
    throw new Error('over 24 MiB');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    if (length > maximumBytes) throw new Error('over 24 MiB');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

async function localizeMedia(fixture) {
  await Promise.all([mkdir(mediaFolder, { recursive: true }), mkdir(mediaCache, { recursive: true })]);
  const references = new Map();
  mapStrings(fixture, value => {
    for (const [reference, url] of mediaReferences(value)) references.set(reference, url);
    return value;
  });
  const urls = [...new Map([...references.values()].map(url => [url.href, url])).values()];
  const paths = new Map();
  const failures = [];
  const batchSize = website ? 8 : 4;
  for (let offset = 0; offset < urls.length; offset += batchSize) {
    await Promise.all(urls.slice(offset, offset + batchSize).map(async url => {
      try {
        paths.set(url.href, await downloadMedia(url));
      } catch (error) {
        failures.push(`${url.href} (${error.message})`);
      }
    }));
  }
  for (const failure of failures.sort()) console.warn('Kept public URL:', failure);
  console.log(`Localized ${paths.size} of ${urls.length} public media URLs.`);
  return mapStrings(fixture, value => {
    for (const [reference, url] of mediaReferences(value)) {
      const local = paths.get(url.href);
      if (local) value = value.replaceAll(reference, local);
    }
    return value;
  });
}

function visibleSections(path, data) {
  if (!Array.isArray(data.sections)) throw new Error(`${path} did not include sections.`);
  return data.sections.filter(section => section.visible).map(section => ({
    type: section.section_type_code,
    name: section.name,
    meta: section.meta,
    data: section.data,
  }));
}

async function saveFixture(filename, fixture) {
  const destination = fileURLToPath(new URL(filename, import.meta.url));
  await mkdir(dirname(destination), { recursive: true });
  await writeAtomically(destination, JSON.stringify(fixture, null, 2) + '\n');
}

async function captureProof() {
  const entries = await Promise.all(Object.entries(routes).map(async ([path, title]) => {
    const data = await pageData(path);
    return [path, { title, sections: visibleSections(path, data), data }];
  }));
  const { article } = await pageData(articlePath);
  if (!article?.title) throw new Error(`${articlePath} did not include a published article.`);
  const base = entries[0][1].data;
  const shell = Object.fromEntries(['menu', 'primaryMenuPath', 'documentRequestMenuPath', 'helpCenterMenuPath', 'projectListMenuPath', 'companyProfile', 'collection']
    .map(key => [key, base[key]]));
  const pages = Object.fromEntries(entries.map(([path, { title, sections }]) => [path, { title, sections }]));
  const listing = await articleCards(pages['/media/promosi'].sections.find(section => section.type === 'article-list'));
  const fixture = mapStrings({ pages, article: { path: articlePath, ...article }, listing, shell }, sanitizeContent);
  const content = process.argv.includes('--skip-assets') ? fixture : await localizeMedia(fixture);
  await saveFixture('../apps/apostrophe/hkr/content.json', content);
  console.log(`Captured ${entries.length} public pages, one article, and ${listing.length} article cards.`);
}

async function captureArticleBodies() {
  const fixture = JSON.parse(await readFile(new URL('../apps/apostrophe/hkr/content.json', import.meta.url), 'utf8'));
  const highlights = Object.values(fixture.pages).flatMap(page => page.sections)
    .filter(section => section.type === 'article-highlights').flatMap(section => section.data?.article ?? []);
  const slugs = [...new Set([...fixture.listing, ...highlights].map(article => article.slug).filter(Boolean))].sort();
  const bodies = {};
  for (let offset = 0; offset < slugs.length; offset += 6) {
    await Promise.all(slugs.slice(offset, offset + 6).map(async slug => {
      const path = '/article/' + encodeURIComponent(slug);
      const data = await pageData(path, 'id', true);
      const content = data?.article?.content;
      if (data?.article?.slug === slug && typeof content === 'string' && content.trim()) bodies[slug] = sanitizeContent(content);
      else console.warn('No original article body at', path);
    }));
  }
  const sorted = Object.fromEntries(slugs.filter(slug => bodies[slug]).map(slug => [slug, bodies[slug]]));
  await saveFixture('../apps/apostrophe/hkr/article-bodies.json', await localizeMedia(sorted));
  console.log(`Captured ${Object.keys(sorted).length} of ${slugs.length} article bodies.`);
}

function menuPaths(menu, parent = '', visible = true) {
  return menu.flatMap(item => {
    const path = parent + '/' + item.slug;
    const exposed = visible && item.visible !== false;
    return [{ path, title: item.name, type: item.menu_item_type, visible: exposed }, ...menuPaths(item.children ?? [], path, exposed)];
  });
}

async function saveEnglishNavigation(menu) {
  const navigation = JSON.parse(await readFile(new URL('../apps/site/src/hkr/navigation.json', import.meta.url), 'utf8'));
  const entries = new Map();
  function index(items, parent = '') {
    for (const item of items) {
      const path = parent + '/' + item.slug;
      entries.set(path, item);
      index(item.children ?? [], path);
    }
  }
  index(menu);
  function translate(item) {
    const source = entries.get(item.path);
    return { ...item, name: source?.name || item.name, description: source?.description || item.description, children: item.children.map(translate) };
  }
  const footerLabels = {
    Lainnya: 'Others', 'Bisnis Kami': 'Our Business', Karir: 'Career', Apartemen: 'Apartment',
    Perumahan: 'Residential Housing', 'Gedung Kantor': 'Office Building',
  };
  navigation.menu = navigation.menu.map(translate);
  navigation.footer = navigation.footer.map(section => ({
    name: footerLabels[section.name] || section.name,
    links: section.links.map(item => ({ ...item, label: footerLabels[item.label] || item.label })),
  }));
  await saveFixture('../apps/site/src/hkr/navigation.en.json', navigation);
}

async function captureManagement(locale) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await context.addCookies([{ name: 'PARAGLIDE_LOCALE', value: locale, url: origin }]);
    const page = await context.newPage();
    await page.goto(origin + '/tentang-kami/manajemen', { waitUntil: 'domcontentloaded' });
    const en = locale === 'en';
    const title = en ? 'Management' : 'Manajemen';
    const names = en ? ['Board of Directors', 'Corporate Secretary & Internal Audit Unit'] :
      ['Direksi', 'Sekretaris Perusahaan & Satuan Pengawasan Intern'];
    const banner = await page.locator('[style*="background-image"]').filter({ hasText: title }).first().evaluate(
      node => node.style.backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1]?.replace(/\/\/+storage\//, '/storage/'),
    );
    const tabs = [];
    for (const name of names) {
      await page.getByRole('button', { name, exact: true }).click();
      const profiles = [];
      const cards = page.locator('button[data-dialog-trigger]:visible').filter({ has: page.locator('img') });
      await cards.first().waitFor();
      for (let index = 0; index < await cards.count(); index++) {
        const button = cards.nth(index);
        const profile = await button.evaluate(element => {
          const [name, role] = [...element.querySelectorAll('p')].map(node => node.textContent.trim());
          return { name, role, image: element.querySelector('img')?.src };
        });
        await button.click();
        const dialog = page.getByRole('dialog');
        await dialog.waitFor();
        const bio = await dialog.evaluate(element => element.querySelector('.rtf-content')?.innerHTML ||
          [...element.querySelectorAll('p')].slice(2).map(node => node.outerHTML).join(''));
        profiles.push({ ...profile, bio });
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
      }
      tabs.push({ title: name, profiles });
    }
    return [
      { type: 'general-banner', meta: { background_image: banner, add_overlay: true }, data: { content: { title } } },
      { type: 'management-directory', data: { title, tabs } },
    ];
  } finally {
    await browser.close();
  }
}

async function captureWebsite() {
  const locales = ['id', 'en'];
  const homes = Object.fromEntries(await Promise.all(locales.map(async locale => [locale, await pageData('/beranda', locale)])));
  const menus = Object.fromEntries(locales.map(locale => [locale, menuPaths(homes[locale].menu)]));
  const paths = new Set(Object.values(menus).flat().filter(item => item.type === 'page').map(item => item.path));
  for (const home of Object.values(homes)) {
    for (const path of [home.primaryMenuPath, home.helpCenterMenuPath, home.documentRequestMenuPath, home.projectListMenuPath]) {
      if (path?.startsWith('/')) paths.add(path);
    }
  }
  const output = {};
  for (const locale of locales) {
    const menu = new Map(menus[locale].map(item => [item.path, item]));
    const pages = {};
    const missing = [];
    const candidates = [...paths];
    for (let offset = 0; offset < candidates.length; offset += 6) {
      const batch = await Promise.all(candidates.slice(offset, offset + 6).map(async path =>
        [path, path === '/beranda' ? homes[locale] : await pageData(path, locale, true)]));
      for (const [path, data] of batch) {
        if (!data) {
          missing.push(path);
          continue;
        }
        const item = menu.get(path);
        const sections = path === '/tentang-kami/manajemen' && !data.sections ?
          await captureManagement(locale) : visibleSections(path, { sections: data.sections ?? [] });
        for (const section of sections) {
          if (section.type === 'article-highlights' || section.type === 'article-list') {
            delete section.data.article;
          }
        }
        if (locale === 'en' && !sections.length) continue;
        pages[path] = {
          title: item?.title || path.split('/').at(-1).replaceAll('-', ' '),
          sections,
        };
      }
    }
    output[locale] = { pages, missing, menu: homes[locale].menu };
    console.log(`Captured ${Object.keys(pages).length} ${locale} pages. ${missing.length} candidates returned 404.`);
  }
  await saveEnglishNavigation(output.en.menu);
  const proof = JSON.parse(await readFile(new URL('../apps/apostrophe/hkr/content.json', import.meta.url), 'utf8'));
  for (const path of Object.keys(proof.pages)) delete output.id.pages[path];
  const snapshot = mapStrings(output, sanitizeContent);
  const content = process.argv.includes('--skip-assets') ? snapshot : await localizeMedia(snapshot);
  await saveFixture('../apps/apostrophe/hkr/website-pages.json', content);
}

if (process.argv.includes('--article-bodies')) await captureArticleBodies();
else if (website) await captureWebsite();
else await captureProof();
