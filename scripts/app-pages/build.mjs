// Writes the trainer page of each language in APP_PAGES (pages.mjs): a copy of the built
// dist/index.html at <lang>/<slug>/ with that language's title, description, canonical,
// language tags and fallback links, and the hreflang links between the copies and the root.
// Runs after `vite build` and the guide build (which lists these pages in sitemap.xml).
// node scripts/app-pages/build.mjs [--out dist]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { OG_LOCALE } from '../data-pages/i18n.mjs';
import { APP_PAGES, appAlternates, appPath } from './pages.mjs';

const SITE = 'https://petitdoigt.ca';
const repo = resolve(import.meta.dirname, '..', '..');
const outArg = process.argv.indexOf('--out');
const OUT = resolve(repo, outArg > 0 ? process.argv[outArg + 1] : 'dist');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Replaces the one match of `re`, and fails the build when the page no longer has it. */
function swap(html, re, to) {
  if (!re.test(html)) throw new Error(`app-pages: dist/index.html has no ${re}; update scripts/app-pages/build.mjs`);
  return html.replace(re, to);
}

const alternates = appAlternates(SITE)
  .map((a) => `<link rel="alternate" hreflang="${a.hreflang}" href="${esc(a.url)}" />`)
  .join('\n    ');
const withAlternates = (html, canonical) =>
  swap(html.replace(/\n\s*<link rel="alternate" hreflang[^>]*>/g, ''), /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${esc(canonical)}" />\n    ${alternates}`);

const rootFile = join(OUT, 'index.html');
const root = readFileSync(rootFile, 'utf8');

for (const [lang, page] of Object.entries(APP_PAGES)) {
  const path = appPath(lang);
  const url = `${SITE}/${path}`;
  const file = join(OUT, path, 'index.html');
  if (existsSync(file)) throw new Error(`app-pages: ${path} is already a page (a guide or database slug?)`);
  const up = '../'.repeat(path.split('/').filter(Boolean).length);

  const ld = JSON.parse(root.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  Object.assign(ld, { url, description: page.description, inLanguage: lang });
  const noscript = `<p>${esc(page.noscript.lead)}</p>\n        ${page.noscript.links.map(([href, label]) => `<a href="/${href}" style="color: inherit">${esc(label)}</a>`).join(' ·\n        ')}`;

  let html = root;
  html = swap(html, /<html lang="en">/, `<html lang="${lang}" data-ui="${lang}">`);
  html = html.replace(/(src|href)="\.\//g, `$1="${up}`);
  html = swap(html, /<title>[^<]*<\/title>/, `<title>${esc(page.title)}</title>`);
  html = swap(html, /(<meta\s+name="description"\s+content=")[^"]*"/, `$1${esc(page.description)}"`);
  html = swap(html, /(<meta property="og:title" content=")[^"]*"/, `$1${esc(page.title)}"`);
  html = swap(html, /(<meta\s+property="og:description"\s+content=")[^"]*"/, `$1${esc(page.description)}"`);
  html = swap(html, /(<meta property="og:url" content=")[^"]*"( \/>)/, `$1${esc(url)}"$2\n    <meta property="og:locale" content="${OG_LOCALE[lang]}" />`);
  html = swap(html, /<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">\n${JSON.stringify(ld, null, 2)}\n    </script>`);
  html = swap(html, /<p>The typing trainer needs JavaScript[\s\S]*?(\n\s*<\/nav>)/, `${noscript}$1`);
  html = withAlternates(html, url);
  mkdirSync(join(OUT, path), { recursive: true });
  writeFileSync(file, html);
}

writeFileSync(rootFile, withAlternates(root, `${SITE}/`));
console.log(`app pages: ${Object.keys(APP_PAGES).map(appPath).join(', ') || 'none'} (+ hreflang on the root)`);
