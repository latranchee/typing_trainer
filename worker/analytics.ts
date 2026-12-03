/**
 * Visit counts through PostHog, served from petitdoigt.ca's own address.
 *
 * Every page carries a small inline gate (scripts/analytics/gate.mjs) that waits for the
 * visitor's first scroll, click, touch, key or mouse move, then loads /api/ph.js. A page that
 * nobody touches, such as one a speed test loads, never loads analytics. /api/ph.js holds the
 * project token (the POSTHOG_TOKEN secret, kept out of the repository) and loads PostHog's
 * library through /ingest/, which this Worker forwards to PostHog's US cloud.
 *
 * Cookieless: PostHog sets no cookie and keeps nothing in the browser. Its servers count
 * visitors with a daily hash of the IP address and browser, then drop both from the event,
 * so the visitor's country is read here, from Cloudflare, and sent as a property instead.
 * The project's "Cookieless tracking" setting (Settings > Web analytics) must stay on, or
 * PostHog discards every event.
 */
import type { Env } from './env';

const API_HOST = 'us.i.posthog.com';
const ASSET_HOST = 'us-assets.i.posthog.com';
const UI_HOST = 'https://us.posthog.com';

/** The PostHog settings every page shares. Only events: no replay, surveys, heatmaps or flags. */
const CONFIG = {
  ui_host: UI_HOST,
  defaults: '2026-08-30',
  cookieless_mode: 'always',
  person_profiles: 'never',
  autocapture: true,
  // Without /flags the project's remote settings never load, so nothing switches on from the dashboard.
  advanced_disable_flags: true,
  disable_session_recording: true,
  disable_surveys: true,
  capture_heatmaps: false,
  capture_dead_clicks: false,
  capture_exceptions: false,
  capture_performance: false,
};

/** Two capital letters, as Cloudflare gives them; anything else is left out. */
const countryOf = (request: Request): string | null => {
  const country = (request as Request & { cf?: { country?: unknown } }).cf?.country;
  return typeof country === 'string' && /^[A-Z]{2}$/.test(country) && country !== 'XX' && country !== 'T1' ? country : null;
};

/** The loader the gate fetches: PostHog's library through /ingest/, then the events the page queued. */
export function analyticsScript(request: Request, env: Env): Response {
  const token = env.POSTHOG_TOKEN;
  if (!token) return new Response('', { status: 404, headers: { 'cache-control': 'no-store' } });
  const country = countryOf(request);
  const script = `(()=>{const w=window,d=document;if(w.posthog&&w.posthog.__loaded)return;const s=d.createElement('script');s.async=true;s.src=location.origin+'/ingest/static/array.js';s.onload=()=>{const ph=w.posthog;if(!ph||!ph.init)return;ph.init(${JSON.stringify(token)},Object.assign({api_host:location.origin+'/ingest'},${JSON.stringify(CONFIG)}));const c=${JSON.stringify(country)};if(c){let n=c;try{n=new Intl.DisplayNames(['en'],{type:'region'}).of(c)||c}catch(e){}ph.register({$geoip_country_code:c,$geoip_country_name:n})}const q=(w.pd&&w.pd.q)||[];w.pd=(e,p)=>ph.capture(e,p);for(const a of q)ph.capture(a[0],a[1])};d.head.append(s)})();\n`;
  return new Response(script, {
    headers: {
      'content-type': 'text/javascript; charset=utf-8',
      // The country differs per visitor: kept in that visitor's browser only.
      'cache-control': 'private, max-age=600',
    },
  });
}

/**
 * /ingest/* to PostHog: the library and its settings from the asset host, cached at the edge;
 * events to the API host with the visitor's address, which PostHog needs for its daily count.
 * Cookies never leave, and the only credential passed on is a project token.
 */
export async function proxyPostHog(request: Request, ctx: ExecutionContext, url: URL): Promise<Response> {
  const path = url.pathname.slice('/ingest'.length) + url.search;
  if (path.startsWith('/static/') || path.startsWith('/array/')) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('', { status: 405 });
    const cache = caches.default;
    const hit = await cache.match(request);
    if (hit) return hit;
    const response = await fetch(`https://${ASSET_HOST}${path}`);
    if (response.ok) ctx.waitUntil(cache.put(request, response.clone()));
    return response;
  }
  const headers = new Headers(request.headers);
  headers.delete('cookie');
  if (!/^Bearer phc_/.test(headers.get('authorization') ?? '')) headers.delete('authorization');
  headers.set('x-forwarded-for', request.headers.get('cf-connecting-ip') ?? '');
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  return fetch(`https://${API_HOST}${path}`, {
    method: request.method,
    headers,
    body: hasBody ? await request.arrayBuffer() : null,
    redirect: 'manual',
  });
}
