/**
 * Shroo's own price checker (`functions/api/live`): asks the shop for one
 * product right now, refuses anything that isn't a shop Shroo shows.
 */
import { readLive, shopUrlFor } from '../../functions/_lib/live';
import { liveCheckBase } from '@/constants/catalog/live/catalogApi';

const ok = (body: string, status = 200) => ({ ok: status < 400, status, text: async () => body }) as unknown as Response;

describe('shopUrlFor', () => {
  it('builds the shop’s own product address for a shop Shroo shows', () => {
    expect(shopUrlFor('www.oipolloi.com', 'sunspel-crew', false)).toBe('https://www.oipolloi.com/products/sunspel-crew.js');
  });

  it('refuses a shop Shroo doesn’t show, including the fast-fashion ones taken off', () => {
    expect(shopUrlFor('evil.example', 'x', false)).toMatchObject({ status: 400 });
    expect(shopUrlFor('www.ohpolly.com', 'x', false)).toMatchObject({ status: 400 });
  });

  it('refuses a handle that could reach anything but a product', () => {
    expect(shopUrlFor('www.oipolloi.com', '..%2F..%2Fadmin', false)).toMatchObject({ status: 400 });
    expect(shopUrlFor('www.oipolloi.com', '%E0%A4%A', false)).toMatchObject({ status: 400 });
  });
});

describe('readLive', () => {
  it('passes the shop’s product JSON through, cacheable for a couple of minutes', async () => {
    const fetchImpl = jest.fn(async () => ok('{"id":1,"price":5500}'));
    const r = await readLive('www.oipolloi.com', 'tee', false, fetchImpl as unknown as typeof fetch);
    expect(r).toMatchObject({ status: 200, body: '{"id":1,"price":5500}' });
    expect(r.maxAge).toBeGreaterThan(0);
    expect(r.maxAge).toBeLessThanOrEqual(300);
  });

  it('says a product is gone when the shop answers 404', async () => {
    const r = await readLive('www.oipolloi.com', 'gone', false, (async () => ok('', 404)) as unknown as typeof fetch);
    expect(r.status).toBe(404);
  });

  it('never caches a failure, and never passes on a page that isn’t product data', async () => {
    const down = await readLive('www.oipolloi.com', 'x', false, (async () => ok('', 503)) as unknown as typeof fetch);
    expect(down).toMatchObject({ status: 502, maxAge: 0 });
    const wall = await readLive('www.oipolloi.com', 'x', false, (async () => ok('<html>checking your browser</html>')) as unknown as typeof fetch);
    expect(wall).toMatchObject({ status: 502, maxAge: 0 });
    const thrown = await readLive('www.oipolloi.com', 'x', false, (async () => {
      throw new Error('network');
    }) as unknown as typeof fetch);
    expect(thrown).toMatchObject({ status: 502, maxAge: 0 });
  });
});

describe('liveCheckBase', () => {
  it('uses the site’s own price checker on the published website', () => {
    expect(liveCheckBase(true, false)).toBe('/api');
  });
  it('asks shops directly only while developing, or in the app with no server', () => {
    expect(liveCheckBase(true, true)).toBeUndefined();
    expect(liveCheckBase(false, false)).toBeUndefined();
  });
});
