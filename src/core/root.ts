/**
 * The trainer's own folder: where its assets, the API, the switch sounds and the written pages
 * sit. The trainer page is served there and again once per language, a folder or two deeper
 * (`/de/10-finger-schreiben-lernen/`), so an address read against the page would miss them.
 * The built script lives in `<root>/assets/`; the development server serves the root at `/`.
 * The same build works at a domain root and under a sub-path such as /typing_trainer/.
 */
export const ROOT: URL = import.meta.env.DEV
  ? new URL('/', globalThis.location?.href ?? 'http://localhost/')
  : new URL(/* @vite-ignore */ '../', import.meta.url);

/** An address under the trainer's folder: `atRoot('privacy/')`. */
export const atRoot = (path: string): string => new URL(path, ROOT).href;
