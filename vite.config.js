import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { bareShaders, plainPictures, site } from './tools/plugins.mjs';

const { homepage } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const PAGES = ['index', 'privacy', 'prywatnosc', '404'];

// The page needs nothing from outside and runs no inline script or style. Whoever hosts it should
// send these headers too
const HEADERS = {
  'Content-Security-Policy': [
    "default-src 'none'",
    ...['script', 'style', 'img', 'font', 'connect', 'manifest'].map((k) => `${k}-src 'self'`),
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

// assets/floofsy-1a2b3c4d.js, assets/cat-1a2b3c4d.bin
const HASH = '-[hash:8][extname]';
function assetName({ names, originalFileNames }) {
  const [name] = names,
    folder = originalFileNames[0]?.match(/bodies\/(\w+)\//)?.[1];
  if (folder) return `assets/${folder}${HASH}`;
  if (name.endsWith('.css')) return `assets/${name === 'index.css' ? 'floofsy' : 'page'}${HASH}`;
  return `assets/${name.replace(/(-wght-normal)?\.\w+$/, '')}${HASH}`;
}

export default defineConfig({
  appType: 'mpa',
  assetsInclude: ['**/*.bin'],
  plugins: [bareShaders(), plainPictures(), site(homepage, PAGES)],
  preview: { headers: HEADERS },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    modulePreload: false,
    chunkSizeWarningLimit: 3000,
    rolldownOptions: {
      input: PAGES.map((p) => `${p}.html`),
      output: {
        comments: false,
        hashCharacters: 'hex',
        entryFileNames: 'assets/floofsy-[hash:8].js',
        assetFileNames: assetName,
        minify: {
          compress: { dropConsole: true, dropDebugger: true },
          mangle: true,
          codegen: true,
        },
      },
    },
  },
});
