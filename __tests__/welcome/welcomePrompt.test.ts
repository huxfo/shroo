/** When the sign-in prompt on arrival may show (`constants/welcomePrompt.ts`). */
import { lookedRound, markWelcomeSeen, peekPendingSignIn, setPendingSignIn, shouldShowWelcome, takePendingSignIn, welcomeSeen } from '@/constants/welcomePrompt';

const base = { platform: 'web', configured: true, status: 'anonymous' as const, pathname: '/', seen: false };

describe('shouldShowWelcome', () => {
  it('shows to a new, signed-out visitor on an ordinary page', () => {
    expect(shouldShowWelcome(base)).toBe(true);
    expect(shouldShowWelcome({ ...base, pathname: '/shop/women' })).toBe(true);
  });

  it('never shows to someone signed in, or before sign-in has loaded', () => {
    expect(shouldShowWelcome({ ...base, status: 'authenticated' })).toBe(false);
    expect(shouldShowWelcome({ ...base, status: 'loading' })).toBe(false);
  });

  it('shows once only', () => {
    expect(shouldShowWelcome({ ...base, seen: true })).toBe(false);
  });

  it('stays off forms, checkout and legal pages', () => {
    for (const pathname of ['/sign-in', '/join', '/checkout', '/privacy', '/terms', '/cookies', '/list-your-shop']) {
      expect(shouldShowWelcome({ ...base, pathname })).toBe(false);
    }
  });

  it('needs the website and a working sign-in', () => {
    expect(shouldShowWelcome({ ...base, platform: 'ios' })).toBe(false);
    expect(shouldShowWelcome({ ...base, configured: false })).toBe(false);
  });
});

describe('remembering the choice', () => {
  it('is remembered once a button is pressed', () => {
    expect(welcomeSeen()).toBe(false);
    markWelcomeSeen('guest');
    expect(welcomeSeen()).toBe(true);
  });
});

describe('handing the email to the sign-in page', () => {
  it('is taken once', () => {
    setPendingSignIn({ email: 'a@b.co', joinEmails: false });
    expect(peekPendingSignIn()).toEqual({ email: 'a@b.co', joinEmails: false });
    expect(takePendingSignIn()).toEqual({ email: 'a@b.co', joinEmails: false });
    expect(takePendingSignIn()).toBeNull();
  });
});

describe('waiting for a look round', () => {
  it('waits for 45 seconds or 6 clicks, whichever comes first', () => {
    expect(lookedRound({ msOnSite: 30_000, clicks: 5 })).toBe(false);
    expect(lookedRound({ msOnSite: 45_000, clicks: 0 })).toBe(true);
    expect(lookedRound({ msOnSite: 5_000, clicks: 6 })).toBe(true);
  });
});
