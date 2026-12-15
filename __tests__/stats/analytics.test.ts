/** The page side of the anonymous counters: only on shroo.uk, nothing stored, funnel rows once per visit. */
import { Linking, Platform } from 'react-native';

import { _resetAnalytics, countId, track, trackVisit } from '@/constants/analytics';
import { resetCountConsent, setCountConsent } from '@/constants/consent';
import { openExternal } from '@/constants/links';

const bodies = () => (global.fetch as jest.Mock).mock.calls.map((c) => JSON.parse(c[1].body));
const sent = () => (global.fetch as jest.Mock).mock.calls.flatMap((c) => JSON.parse(c[1].body).events);

const g = global as unknown as { window: { location?: { hostname: string; search: string } } };
const at = (hostname: string, search = '') => {
  g.window.location = { hostname, search };
};

// A tiny cookie jar standing in for the browser's document.cookie.
const jar = new Map<string, string>();
const fakeDocument = {
  visibilityState: 'visible',
  addEventListener: () => {},
  get cookie() {
    return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  },
  set cookie(line: string) {
    const [pair, ...attrs] = line.split(';');
    const [k, v] = pair.split('=');
    if (attrs.some((a) => /max-age=0\b/i.test(a.trim()))) jar.delete(k.trim());
    else jar.set(k.trim(), v);
  },
};

describe('analytics', () => {
  const realFetch = global.fetch;
  const realOS = Platform.OS;
  beforeAll(() => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    (global as unknown as { document: unknown }).document = fakeDocument;
    (g.window as unknown as { addEventListener: () => void }).addEventListener ??= () => {};
  });
  beforeEach(() => {
    _resetAnalytics();
    resetCountConsent();
    jar.clear();
    global.fetch = jest.fn(async () => ({ ok: true })) as never;
    at('shroo.uk');
  });
  afterAll(() => {
    global.fetch = realFetch;
    Object.defineProperty(Platform, 'OS', { value: realOS, configurable: true });
    delete g.window.location;
    delete (global as unknown as { document?: unknown }).document;
  });

  it('sends a click out straight away with its funnel row, once per visit', () => {
    track('buy', { shop: 'Jigsaw', valueMinor: 5500 });
    track('buy', { shop: 'Jigsaw', valueMinor: 5500 });
    expect(sent()).toEqual([
      { kind: 'buy', shop: 'Jigsaw', valueMinor: 5500 },
      { kind: 'reach_buy' },
      { kind: 'buy', shop: 'Jigsaw', valueMinor: 5500 },
    ]);
  });

  it('counts the visit once', () => {
    jest.useFakeTimers();
    trackVisit();
    trackVisit();
    jest.runAllTimers();
    jest.useRealTimers();
    expect(sent()).toEqual([{ kind: 'visit' }]);
  });

  it('sends nothing away from shroo.uk, unless ?count=1 asks', () => {
    at('shroo-abc.pages.dev');
    track('buy', { shop: 'Jigsaw' });
    expect(global.fetch).not.toHaveBeenCalled();
    at('shroo-abc.pages.dev', '?count=1');
    track('buy', { shop: 'Jigsaw' });
    expect(global.fetch).toHaveBeenCalled();
  });

  it('openExternal counts the click and tags the shop link', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    await openExternal('https://www.jigsaw-online.com/products/coat', { track: { kind: 'buy', shop: 'Jigsaw', valueMinor: 100 } });
    expect(open.mock.calls[0][0]).toContain('utm_source=shroo');
    expect(sent()[0]).toEqual({ kind: 'buy', shop: 'Jigsaw', valueMinor: 100 });
  });

  describe('counting cookie', () => {
    it('sets nothing and sends no number without a yes', () => {
      track('buy', { shop: 'Jigsaw' });
      expect(document.cookie).not.toContain('shroo_count');
      expect(bodies()[0].id).toBeUndefined();
      setCountConsent('no');
      track('buy', { shop: 'Jigsaw' });
      expect(document.cookie).not.toContain('shroo_count');
      expect(bodies()[1].id).toBeUndefined();
    });

    it('after a yes, sets one random number and sends it with the counts', () => {
      setCountConsent('yes');
      const id = countId();
      expect(id).toMatch(/^[A-Za-z0-9-]{16,64}$/);
      expect(document.cookie).toContain(`shroo_count=${id}`);
      track('buy', { shop: 'Jigsaw' });
      track('buy', { shop: 'Jigsaw' });
      expect(bodies().map((b) => b.id)).toEqual([id, id]);
    });

    it('a yes after the visit was sent counts that visit for the browser once; a no deletes the cookie', () => {
      jest.useFakeTimers();
      trackVisit();
      jest.runAllTimers();
      jest.useRealTimers();
      setCountConsent('yes');
      const hello = bodies()[1];
      expect(hello).toEqual({ events: [], id: expect.any(String), visit: true });
      setCountConsent('no');
      expect(document.cookie).not.toContain('shroo_count');
    });
  });
});
