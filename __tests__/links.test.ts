import { Alert, Linking } from 'react-native';

import { isValidHttpUrl, openExternal } from '@/constants/links';

/** External-link safety: validation + the never-throws open helper. */

describe('isValidHttpUrl', () => {
  it('accepts http(s) URLs', () => {
    expect(isValidHttpUrl('https://us.princesspolly.com/products/x')).toBe(true);
    expect(isValidHttpUrl('http://example.test')).toBe(true);
    expect(isValidHttpUrl('  https://example.test/x  ')).toBe(true); // trimmed
  });

  it('rejects everything else', () => {
    expect(isValidHttpUrl('')).toBe(false);
    expect(isValidHttpUrl('   ')).toBe(false);
    expect(isValidHttpUrl('ftp://example.test')).toBe(false);
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidHttpUrl('example.test')).toBe(false);
    expect(isValidHttpUrl('https://')).toBe(false);
    expect(isValidHttpUrl(null)).toBe(false);
    expect(isValidHttpUrl(undefined)).toBe(false);
    expect(isValidHttpUrl(42)).toBe(false);
  });
});

describe('openExternal', () => {
  let alertSpy: jest.SpyInstance;
  let canOpen: jest.SpyInstance;
  let open: jest.SpyInstance;

  beforeEach(() => {
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    canOpen = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  });
  afterEach(() => {
    alertSpy.mockRestore();
    canOpen.mockRestore();
    open.mockRestore();
  });

  it('opens a valid URL and reports success', async () => {
    const ok = await openExternal('https://example.test/x');
    expect(ok).toBe(true);
    expect(open).toHaveBeenCalledWith('https://example.test/x');
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('falls back to the fallback URL when the primary is bad', async () => {
    const ok = await openExternal('not-a-url', { fallbackUrl: 'https://example.test/search' });
    expect(ok).toBe(true);
    expect(open).toHaveBeenCalledWith('https://example.test/search');
  });

  it('alerts (does not throw) when there is no usable URL', async () => {
    const ok = await openExternal(undefined, { label: 'a dress' });
    expect(ok).toBe(false);
    expect(alertSpy).toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('alerts when the platform cannot open the link', async () => {
    canOpen.mockResolvedValueOnce(false);
    const ok = await openExternal('https://example.test/x');
    expect(ok).toBe(false);
    expect(alertSpy).toHaveBeenCalled();
  });

  it('swallows a thrown Linking error into an alert + false', async () => {
    open.mockRejectedValueOnce(new Error('no browser'));
    const ok = await openExternal('https://example.test/x');
    expect(ok).toBe(false);
    expect(alertSpy).toHaveBeenCalled();
  });
});
