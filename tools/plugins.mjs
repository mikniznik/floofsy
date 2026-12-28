// What the build does beyond Vite.
import { parseSync, Visitor } from 'rolldown/utils';

const GLSL =
  /\b(gl_[A-Z]|vec[234]|uniform |precision |void main|mat[34]|float |texelFetch)|#(define|include|if)/;
// last: nothing follows the string, so a comment may run to its end
const uncomment = (s, last) =>
  s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/[ \t]*\/\/[^\n]*(\n|$)/g, (m, end) => {
    if (!end && !last) throw new Error('a comment runs into ${ }: ' + m.slice(0, 80));
    return end;
  });
// Lines are joined, but for those that begin with # and the ends, which may belong to one that does
function squeeze(s) {
  const lines = s
      .split('\n')
      .map((l, i, all) => (i ? l.trimStart() : l).replace(i < all.length - 1 ? /[ \t]+$/ : '', ''))
      .filter((l, i, all) => l || !i || i === all.length - 1),
    fixed = lines.map(
      (l, i) => !i || i === lines.length - 1 || l[0] === '#' || lines[i - 1].endsWith('\\'),
    );
  return lines.reduce((a, l, i) => a + (fixed[i - 1] || fixed[i] ? '\n' : ' ') + l);
}
const bare = (s, last) => squeeze(uncomment(s, last));

// A minifier leaves strings alone, so comments and indents inside shaders are taken out here, those
// of three.js included
export const bareShaders = () => ({
  name: 'bare-shaders',
  apply: 'build',
  transform: {
    filter: { id: /\.m?js$/ },
    handler(code, id) {
      const cuts = [],
        { program } = parseSync(id, code);
      new Visitor({
        TemplateLiteral({ quasis }) {
          if (!GLSL.test(quasis.map((q) => q.value.raw).join(' '))) return;
          quasis.forEach((q, i) => {
            const { raw } = q.value,
              text = bare(raw, i === quasis.length - 1),
              at = code.indexOf(raw, q.start);
            if (text !== raw) cuts.push([at, at + raw.length, text]);
          });
        },
        Literal({ value, start, end }) {
          if (typeof value === 'string' && GLSL.test(value) && /\/\/|\/\*/.test(value))
            cuts.push([start, end, JSON.stringify(bare(value, true))]);
        },
      }).visit(program);
      if (!cuts.length) return;
      cuts.sort((a, b) => b[0] - a[0]);
      for (const [from, to, text] of cuts) code = code.slice(0, from) + text + code.slice(to);
      return { code, map: null };
    },
  },
});

// A picture that carries anything but pixels stops the build
export const plainPictures = () => ({
  name: 'plain-pictures',
  apply: 'build',
  generateBundle(_, bundle) {
    for (const { type, fileName, source } of Object.values(bundle)) {
      if (type !== 'asset' || !fileName.endsWith('.webp')) continue;
      const b = Buffer.from(source);
      for (let i = 12; i < b.length - 8;) {
        const chunk = b.toString('latin1', i, i + 4),
          size = b.readUInt32LE(i + 4);
        if (!['VP8 ', 'VP8L', 'VP8X', 'ALPH'].includes(chunk))
          this.error(`${fileName} carries ${chunk}`);
        i += 8 + size + (size % 2);
      }
    }
  },
});

// The address of the site (homepage in package.json) in the pages, robots.txt and sitemap.xml
export const site = (address, pages) => ({
  name: 'site',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replaceAll('%SITE%', address),
  },
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      const emit = (fileName, source) => this.emitFile({ type: 'asset', fileName, source }),
        listed = pages.filter((p) => p !== '404').map((p) => (p === 'index' ? '' : p + '.html'));
      emit('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${address}/sitemap.xml\n`);
      emit(
        'sitemap.xml',
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${listed
          .map((p) => `<url><loc>${address}/${p}</loc></url>`)
          .join('')}</urlset>`,
      );
      for (const file of Object.values(bundle))
        if (file.fileName.endsWith('.html'))
          file.source = file.source.replace(/>\s*\n\s*</g, '><').trim();
    },
  },
});
