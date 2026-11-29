// The trainer page in each interface language. The trainer is one built page (dist/index.html,
// English, at the root); scripts/app-pages/build.mjs copies it to <lang>/<slug>/ with that
// language's title, description and language tags, and the trainer opens in that language
// there (<html data-ui>, read by src/core/launch.ts). Each slug is the phrase people type most
// to find a typing trainer in that language.
// A language without a page here links to the root with ?lang=.

import { APP_LANGS } from '../guides/strings.mjs';

export const APP_PAGES = {
  de: {
    // The most searched way to ask for a typing trainer in German, ahead of "10 Finger tippen" and "Tipptrainer".
    // The guide "Zehnfingersystem" (de/zehnfingersystem/) explains the method; this page is the tool.
    slug: '10-finger-schreiben-lernen',
    title: '10 Finger schreiben lernen: kostenloser Tipptrainer · petitdoigt',
    description: '10 Finger schreiben lernen, kostenlos und ohne Anmeldung. Jede Taste ist nach dem Finger gefärbt, der sie drückt, auf QWERTZ und 10 weiteren Layouts.',
    noscript: {
      lead: 'Der Tipptrainer braucht JavaScript. Die Ratgeber funktionieren ohne:',
      links: [
        ['de/', 'Tipp-Ratgeber'],
        ['de/tastaturen/', 'Tastaturen'],
        ['de/tastaturen/finder/', 'Tastatur-Finder'],
        ['de/switches/', 'Tastatur-Switches'],
      ],
    },
  },
};

/** The trainer page of this language from the root, without a leading slash: '' for the root. */
export const appPath = (lang) => (APP_PAGES[lang] ? `${lang}/${APP_PAGES[lang].slug}/` : '');

/**
 * A link into the trainer, from a page whose way back to the root is `up` ('../../'), on a drill.
 * A language with its own trainer page links there; the others open the root with ?lang=.
 */
export function trainerHref(lang, up, drill = 'words', layout = null) {
  const params = new URLSearchParams();
  if (!APP_PAGES[lang] && APP_LANGS.includes(lang)) params.set('lang', lang);
  if (layout) params.set('layout', layout);
  const query = params.toString();
  return `${up}${appPath(lang)}${query ? `?${query}` : ''}#${drill}`;
}

/** hreflang alternates of the trainer: the root in English (and as x-default), each page in its language. */
export const appAlternates = (site) => [
  { hreflang: 'en', url: `${site}/` },
  ...Object.keys(APP_PAGES).map((lang) => ({ hreflang: lang, url: `${site}/${appPath(lang)}` })),
  { hreflang: 'x-default', url: `${site}/` },
];
