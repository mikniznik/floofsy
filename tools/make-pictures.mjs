// node tools/make-pictures.mjs cat dog : takes poster.webp of these bodies, the pictures shown
// without 3D, from the built page. Without a name it takes the picture in the README.
// It needs playwright-core, Chrome and a fresh `npm run build`.
import { readFileSync, writeFileSync } from 'node:fs';
import { preview } from 'vite';

const { chromium } = await import('playwright-core').catch(() => {
  throw new Error('playwright-core is missing: npm install --include=optional');
});
const asked = process.argv.slice(2),
  server = await preview({ preview: { port: 0, open: false }, logLevel: 'error' }),
  url = server.resolvedUrls.local[0],
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-gpu', '--ignore-gpu-blocklist'],
  });

// Chrome adds a colour profile to a WebP. Only the pixels are kept
function pixelsOnly(webp) {
  const chunks = [];
  for (let i = 12; i < webp.length - 8;) {
    const size = webp.readUInt32LE(i + 4),
      end = i + 8 + size + (size % 2);
    if (/^VP8[ L]$/.test(webp.toString('latin1', i, i + 4))) chunks.push(webp.subarray(i, end));
    i = end;
  }
  const data = Buffer.concat(chunks),
    head = Buffer.from('RIFF\0\0\0\0WEBP', 'latin1');
  head.writeUInt32LE(data.length + 4, 4);
  return Buffer.concat([head, data]);
}
async function open(viewport, link, more) {
  const context = await browser.newContext({ viewport, locale: 'en-GB', ...more }),
    page = await context.newPage();
  await page.goto(url + link);
  await page.waitForSelector('body.ready');
  await page.waitForTimeout(3000);
  return page;
}
async function poster(id) {
  const page = await open({ width: 600, height: 720 }, `#v=1&shape=${id}`);
  await page.click('#save');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#kinds [data-v=room]'),
  ]);
  const png = readFileSync(await file.path()).toString('base64'),
    webp = await page.evaluate(async (data) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)),
        picture = await createImageBitmap(new Blob([bytes], { type: 'image/png' })),
        canvas = document.createElement('canvas'),
        g = canvas.getContext('2d');
      canvas.width = 600;
      canvas.height = 720;
      g.imageSmoothingQuality = 'high';
      g.drawImage(picture, 0, 0, 600, 720);
      return canvas.toDataURL('image/webp', 0.86).split(',')[1];
    }, png);
  writeFileSync(
    new URL(`../src/parts/bodies/${id}/poster.webp`, import.meta.url),
    pixelsOnly(Buffer.from(webp, 'base64')),
  );
  await page.context().close();
}

try {
  for (const id of asked) {
    await poster(id);
    console.log(id);
  }
  if (!asked.length) {
    const link = '#v=1&shape=arch&material=fur-long&color=sun&eyes=wide',
      page = await open({ width: 1200, height: 750 }, link, { deviceScaleFactor: 2 });
    await page.screenshot({
      path: 'docs/floofsy.jpg',
      type: 'jpeg',
      quality: 86,
    });
    console.log('docs/floofsy.jpg');
  }
} finally {
  await browser.close();
  await server.close();
}
