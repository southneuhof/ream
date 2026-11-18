import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const origin = 'https://hkrealtindo.com';
const fullWebsite = process.argv.includes('--website');
const proofPaths = [
  '/beranda',
  '/tentang-kami/sejarah-perusahaan',
  '/bisnis-kami',
  '/bisnis-kami/perumahan/h-city-sawangan',
  '/hubungan-investor/laporan-tahunan',
  '/media/promosi',
  '/kontak/kontak-kami',
  '/article/promo-cluster-cemara-tahap-1-h-city-sawangan',
];
const websitePaths = [
  '/tentang-kami/visi-misi',
  '/tentang-kami/manajemen',
  '/bisnis-kami/apartemen/apartemen-the-enviro-cikarang',
  '/bisnis-kami/hotel/harper-hotel',
  '/gcg/sertifikasi-iso',
  '/hubungan-investor/laporan-keuangan',
  '/hubungan-investor/sorotan-keuangan',
  '/media/keberlanjutan',
  '/karir',
  '/kontak/permohonan-dokumen',
  '/kontak/pusat-bantuan',
];
const output = resolve(process.argv.slice(2).find(arg => !arg.startsWith('--')) ||
  (fullWebsite ? '.local/hkr/full/reference' : '.local/hkr/reference'));
const { pages } = JSON.parse(await readFile(new URL('../apps/apostrophe/hkr/content.json', import.meta.url), 'utf8'));
const viewports = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
};

await mkdir(output, { recursive: true });
const browser = await chromium.launch();

async function capture(path, device, locale) {
  const context = await browser.newContext({ viewport: viewports[device], deviceScaleFactor: 1 });
  if (locale === 'en') await context.addCookies([{ name: 'PARAGLIDE_LOCALE', value: 'en', url: origin }]);
  const fileName = `${device}-${locale === 'en' ? 'en-' : ''}${path.split('/').at(-1)}`;
  try {
    const page = await context.newPage();
    const response = await page.goto(origin + path, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    if (!response?.ok()) throw new Error(`${path} returned HTTP ${response?.status()}.`);
    await page.getByAltText('HK Realtindo').first().waitFor({ state: 'attached', timeout: 15_000 });
    await page.waitForLoadState('networkidle', { timeout: 6_000 }).catch(() => {});
    const modal = page.locator('[role="dialog"][data-state="open"]').first();
    if (await modal.isVisible()) {
      await page.screenshot({ path: resolve(output, fileName + '-popup.png'), animations: 'disabled', timeout: 20_000 });
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden', timeout: 5_000 });
    }
    await page.screenshot({ path: resolve(output, fileName + '.png'), animations: 'disabled', timeout: 20_000 });
    if (device === 'desktop') {
      await page.evaluate(async () => {
        const height = document.documentElement.scrollHeight;
        for (let y = 0; y < height; y += 600) {
          window.scrollTo({ top: y, behavior: 'instant' });
          await new Promise(resolve => setTimeout(resolve, 85));
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
        await new Promise(resolve => setTimeout(resolve, 500));
      });
      await page.screenshot({ path: resolve(output, fileName + '-full.png'), fullPage: true, animations: 'disabled', timeout: 35_000 });
      const markup = await page.locator('body').evaluate(body => {
        const clone = body.cloneNode(true);
        clone.querySelectorAll('script').forEach(node => node.remove());
        const area = clone.querySelector('div.flex.flex-col.col-span-4');
        return { body: clone.innerHTML, sections: area ? [...area.children].map(child => child.outerHTML) : [] };
      });
      await writeFile(resolve(output, fileName + '.html'), markup.body);
      const liveSections = !fullWebsite && pages[path]?.sections;
      if (liveSections) {
        if (liveSections.length !== markup.sections.length) throw new Error(`${path} has a different number of sections in the public data and rendered page.`);
        const directory = resolve(output, 'sections', path.split('/').at(-1));
        await mkdir(directory, { recursive: true });
        for (const [index, { type }] of liveSections.entries()) {
          const position = String(index + 1).padStart(2, '0');
          await writeFile(resolve(directory, position + '-' + type + '.html'), markup.sections[index]);
        }
      }
    }
    console.log(`Captured ${device} ${path}.`);
  } finally {
    await context.close();
  }
}

try {
  const targets = (fullWebsite ? websitePaths : proofPaths).map(path => [path, 'id']);
  if (fullWebsite) targets.push(['/beranda', 'en'], ['/tentang-kami/visi-misi', 'en']);
  const jobs = targets.flatMap(([path, locale]) => Object.keys(viewports).map(device => [path, device, locale]));
  const failures = [];
  for (let index = 0; index < jobs.length; index += 4) {
    const results = await Promise.allSettled(jobs.slice(index, index + 4).map(job => capture(...job)));
    failures.push(...results.filter(result => result.status === 'rejected').map(result => result.reason));
  }
  if (failures.length) throw new AggregateError(failures, 'Some live references could not be captured.');
} finally {
  await browser.close();
}
