import {
  isCheckoutDisabled,
  isSignInDisabled,
  isWebGateActive,
  isWebGateAllowedPath,
  WEB_GATE_ALLOWED_PATHS,
} from '@/constants/webGate';

describe('webGate', () => {
  it('the page gate is off — shroo.uk shows the real app', () => {
    expect(isWebGateActive('web')).toBe(false);
    expect(isWebGateActive('ios')).toBe(false);
    expect(isWebGateActive('android')).toBe(false);
  });

  it('sign-in and checkout stay disabled on web regardless of the page gate', () => {
    expect(isSignInDisabled('web')).toBe(true);
    expect(isSignInDisabled('ios')).toBe(false);
    expect(isSignInDisabled('android')).toBe(false);

    expect(isCheckoutDisabled('web')).toBe(true);
    expect(isCheckoutDisabled('ios')).toBe(false);
    expect(isCheckoutDisabled('android')).toBe(false);
  });

  it('allows only the landing, privacy and contact paths — still correct for if the page gate is ever switched back on', () => {
    expect(WEB_GATE_ALLOWED_PATHS).toEqual(['/', '/privacy', '/contact']);
    for (const p of WEB_GATE_ALLOWED_PATHS) expect(isWebGateAllowedPath(p)).toBe(true);
  });

  it('blocks everything else, including dynamic and auth routes', () => {
    for (const p of [
      '/search',
      '/style',
      '/sign-in',
      '/sign-up',
      '/reset-password',
      '/account',
      '/checkout',
      '/wardrobe',
      '/profile',
      '/profile-add',
      '/profile-edit',
      '/listing/cur:some-id',
      '/wardrobe/tops',
      '/_sitemap',
    ]) {
      expect(isWebGateAllowedPath(p)).toBe(false);
    }
  });

  it('treats a direct .html request the same as its clean path — both hosts still serve the literal file', () => {
    expect(isWebGateAllowedPath('/privacy.html')).toBe(true);
    expect(isWebGateAllowedPath('/contact.html')).toBe(true);
    expect(isWebGateAllowedPath('/index.html')).toBe(true);
    expect(isWebGateAllowedPath('/sign-in.html')).toBe(false);
    expect(isWebGateAllowedPath('/search.html')).toBe(false);
  });

  it('is not fooled by a trailing slash', () => {
    expect(isWebGateAllowedPath('/privacy/')).toBe(true);
    expect(isWebGateAllowedPath('/contact/')).toBe(true);
  });
});
