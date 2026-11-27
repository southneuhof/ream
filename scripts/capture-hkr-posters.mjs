import { createReadStream } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const { pages } = JSON.parse(await readFile(new URL('../apps/apostrophe/hkr/content.json', import.meta.url), 'utf8'));
const { id, en } = JSON.parse(await readFile(new URL('../apps/apostrophe/hkr/website-pages.json', import.meta.url), 'utf8'));
const mediaFolder = fileURLToPath(new URL('../apps/site/fixtures/hkr/media/', import.meta.url));
const files = new Set();
for (const page of [...Object.values(pages), ...Object.values(id.pages), ...Object.values(en.pages)]) {
  for (const section of page.sections) {
    if (!section.type.includes('hero-banner')) continue;
    for (const { media } of section.data.banner ?? []) {
      if (media?.startsWith('/hkr/media/') && /\.(?:mp4|webm)$/i.test(media)) files.add(basename(media));
    }
  }
}

const source = createServer(async (req, res) => {
  if (req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<!DOCTYPE html><title>HKR poster capture</title>');
    return;
  }
  const filename = req.url?.slice(1) ?? '';
  if (!files.has(filename)) {
    res.writeHead(404).end();
    return;
  }
  const path = join(mediaFolder, filename);
  const info = await stat(path).catch(() => null);
  if (!info?.size) {
    res.writeHead(404).end();
    return;
  }
  const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
  if (start > end || (req.headers.range && !range)) {
    res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
    return;
  }
  res.writeHead(range ? 206 : 200, {
    'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1,
    'Content-Type': filename.endsWith('.webm') ? 'video/webm' : 'video/mp4',
    ...(range ? { 'Content-Range': `bytes ${start}-${end}/${info.size}` } : {}),
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = createReadStream(path, { start, end });
  stream.on('error', () => res.destroy());
  res.once('close', () => stream.destroy());
  stream.pipe(res);
});

await new Promise((resolve, reject) => {
  source.once('error', reject);
  source.listen(0, '127.0.0.1', resolve);
});

let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${source.address().port}/`);
  for (const filename of files) {
    if ((await stat(join(mediaFolder, filename + '-poster.webp')).catch(() => null))?.size) continue;
    const { dataUrl, time, width, height } = await page.evaluate(async (videoPath) => {
      const video = document.createElement('video');
      video.muted = true;
      video.preload = 'auto';
      document.body.append(video);

      function waitForFrame(event) {
        return new Promise((resolve, reject) => {
          const cleanup = () => {
            clearTimeout(timeout);
            video.removeEventListener(event, handleFrame);
            video.removeEventListener('error', handleError);
          };
          const handleFrame = () => {
            cleanup();
            resolve();
          };
          const handleError = () => {
            cleanup();
            reject(new Error(video.error?.message || 'Video could not be decoded.'));
          };
          const timeout = setTimeout(() => {
            cleanup();
            reject(new Error('Timed out while decoding a poster frame.'));
          }, 12_000);
          video.addEventListener(event, handleFrame, { once: true });
          video.addEventListener('error', handleError, { once: true });
        });
      }

      try {
        const loaded = waitForFrame('loadeddata');
        video.src = videoPath;
        await loaded;
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1280 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        const context = canvas.getContext('2d', { willReadFrequently: true });
        const times = [0, 0.05, 0.15, 0.35, 0.65, 1].filter(time => time < video.duration);
        for (const time of times) {
          if (time > 0) {
            const sought = waitForFrame('seeked');
            video.currentTime = time;
            await sought;
          }
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let lit = 0;
          for (let offset = 0; offset < pixels.length; offset += 64) {
            if (Math.max(pixels[offset], pixels[offset + 1], pixels[offset + 2]) > 18) lit++;
          }
          if (lit > 0.04 * pixels.length / 64 || time === times.at(-1)) {
            return { dataUrl: canvas.toDataURL('image/webp', 0.86), time, width: canvas.width, height: canvas.height };
          }
        }
        throw new Error('Video did not expose a decodable first frame.');
      } finally {
        video.removeAttribute('src');
        video.load();
        video.remove();
      }
    }, '/' + filename);
    const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
    const poster = filename + '-poster.webp';
    await writeFile(join(mediaFolder, poster), bytes);
    console.log(`${poster} ${width}x${height} at ${time}s (${bytes.length} bytes)`);
  }
} finally {
  await browser?.close();
  source.close();
}
