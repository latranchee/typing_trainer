import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GATE } from '../scripts/analytics/gate.mjs';
import { analyticsScript, proxyPostHog } from '../worker/analytics';
import type { Env } from '../worker/env';
import { track } from '../src/core/track';

const env = (token?: string) => ({ POSTHOG_TOKEN: token }) as unknown as Env;
const ctx = { waitUntil: () => undefined } as unknown as ExecutionContext;
const withCountry = (request: Request, country: string): Request => Object.defineProperty(request, 'cf', { value: { country } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('analytics gate', () => {
  it('sits in the trainer page as written in the shared module', () => {
    expect(readFileSync(new URL('../index.html', import.meta.url), 'utf8')).toContain(GATE);
  });

  it('loads nothing on its own: only an interaction asks for the loader', () => {
    expect(GATE).toContain("s.src='/api/ph.js'");
    expect(GATE).not.toMatch(/setTimeout\(go|load\(\)/);
  });

  it('queues events until the loader takes over', () => {
    const queued: unknown[] = [];
    vi.stubGlobal('pd', (event: string, props: unknown) => queued.push([event, props]));
    track('set_finished', { wpm: 61 });
    expect(queued).toEqual([['set_finished', { wpm: 61 }]]);
  });

  it('does nothing without the gate', () => {
    expect(() => track('set_finished')).not.toThrow();
  });
});

describe('/api/ph.js', () => {
  it('is missing while no token is set, so pages send nothing', async () => {
    const response = analyticsScript(new Request('https://petitdoigt.ca/api/ph.js'), env());
    expect(response.status).toBe(404);
  });

  it('carries the token, the cookieless settings and the country, cached per visitor', async () => {
    const response = analyticsScript(withCountry(new Request('https://petitdoigt.ca/api/ph.js'), 'CA'), env('phc_test'));
    const script = await response.text();
    expect(response.headers.get('cache-control')).toBe('private, max-age=600');
    expect(script).toContain('"phc_test"');
    expect(script).toContain('"cookieless_mode":"always"');
    expect(script).toContain('"person_profiles":"never"');
    expect(script).toContain('"disable_session_recording":true');
    expect(script).toContain("location.origin+'/ingest/static/array.js'");
    expect(script).toContain('const c="CA"');
  });

  it('leaves the country out when Cloudflare does not know it', async () => {
    const script = await analyticsScript(withCountry(new Request('https://petitdoigt.ca/api/ph.js'), 'XX'), env('phc_test')).text();
    expect(script).toContain('const c=null');
  });
});

describe('/ingest/ proxy', () => {
  it('sends events to the API host with the visitor address, without cookies or other credentials', async () => {
    const seen: Request[] = [];
    vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
      seen.push(new Request(input, init));
      return new Response('ok');
    });
    const request = new Request('https://petitdoigt.ca/ingest/i/v0/e/?compression=gzip-js', {
      method: 'POST',
      headers: { cookie: 'pd_session=secret', authorization: 'Basic abc', 'cf-connecting-ip': '203.0.113.9' },
      body: 'payload',
    });
    await proxyPostHog(request, ctx, new URL(request.url));
    const sent = seen[0];
    expect(sent.url).toBe('https://us.i.posthog.com/i/v0/e/?compression=gzip-js');
    expect(sent.headers.get('cookie')).toBeNull();
    expect(sent.headers.get('authorization')).toBeNull();
    expect(sent.headers.get('x-forwarded-for')).toBe('203.0.113.9');
    expect(await sent.text()).toBe('payload');
  });

  it('passes a project token on', async () => {
    const seen: Request[] = [];
    vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
      seen.push(new Request(input, init));
      return new Response('ok');
    });
    const request = new Request('https://petitdoigt.ca/ingest/batch/', { method: 'POST', headers: { authorization: 'Bearer phc_test' }, body: '{}' });
    await proxyPostHog(request, ctx, new URL(request.url));
    expect(seen[0].headers.get('authorization')).toBe('Bearer phc_test');
  });

  it('serves the library from the asset host, through the edge cache', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (input: string) => {
      urls.push(input);
      return new Response('js');
    });
    const stored: Request[] = [];
    vi.stubGlobal('caches', { default: { match: async () => undefined, put: async (request: Request) => void stored.push(request) } });
    const request = new Request('https://petitdoigt.ca/ingest/static/array.js');
    const response = await proxyPostHog(request, ctx, new URL(request.url));
    expect(await response.text()).toBe('js');
    expect(urls).toEqual(['https://us-assets.i.posthog.com/static/array.js']);
    expect(stored).toHaveLength(1);
  });
});
