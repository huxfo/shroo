/** The page side of the anonymous counters: only on shroo.uk, nothing stored, funnel rows once per visit. */
import { Linking, Platform } from 'react-native';

import { _resetAnalytics, arrivedFrom, track, trackVisit } from '@/constants/analytics';
import { openExternal } from '@/constants/links';

const sent = () => (global.fetch as jest.Mock).mock.calls.flatMap((c) => JSON.parse(c[1].body).events);

const g = global as unknown as { window: { location?: { hostname: string; search: string } } };
const at = (hostname: string, search = '') => {
  g.window.location = { hostname, search };
};

describe('analytics', () => {
  const realFetch = global.fetch;
  const realOS = Platform.OS;
  beforeAll(() => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
  });
  beforeEach(() => {
    _resetAnalytics();
    global.fetch = jest.fn(async () => ({ ok: true })) as never;
    at('shroo.uk');
  });
  afterAll(() => {
    global.fetch = realFetch;
    Object.defineProperty(Platform, 'OS', { value: realOS, configurable: true });
    delete g.window.location;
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

  it('counts where a tagged visit came from, such as a sticker’s QR code', () => {
    jest.useFakeTimers();
    at('shroo.uk', '?utm_source=sticker&utm_medium=qr&utm_campaign=laptop');
    trackVisit();
    jest.runAllTimers();
    jest.useRealTimers();
    expect(sent()).toEqual([{ kind: 'visit' }, { kind: 'arrival', from: 'sticker/laptop' }]);
  });

  it('arrivedFrom keeps only plain letters and numbers', () => {
    expect(arrivedFrom('')).toBe('');
    expect(arrivedFrom('?utm_campaign=x')).toBe('');
    expect(arrivedFrom('?utm_source=Sticker')).toBe('sticker');
    expect(arrivedFrom('?utm_source=<b>&utm_campaign=a/b')).toBe('b/ab');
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
});
