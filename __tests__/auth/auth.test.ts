import {
  needsSentCode,
  pickSecondFactor,
  SECOND_FACTOR_LABEL,
  unsupportedSecondFactorMessage,
  webSafeTokenCache,
  type SecondFactorStrategy,
} from '@/constants/auth';

/**
 * Pure logic for the sign-in second-factor step. See `constants/auth.ts` for
 * why this exists: an account landing on `needs_second_factor` used to be a
 * dead end ("this app doesn't support that yet") regardless of which
 * strategy the account actually needed.
 */

describe('pickSecondFactor', () => {
  it('prefers totp, then backup_code, then email_code, then phone_code', () => {
    expect(pickSecondFactor([{ strategy: 'phone_code' }, { strategy: 'totp' }])).toBe('totp');
    expect(pickSecondFactor([{ strategy: 'phone_code' }, { strategy: 'backup_code' }])).toBe('backup_code');
    expect(pickSecondFactor([{ strategy: 'phone_code' }, { strategy: 'email_code' }])).toBe('email_code');
    expect(pickSecondFactor([{ strategy: 'phone_code' }])).toBe('phone_code');
  });

  it('is indifferent to the order factors are listed in', () => {
    const forward = pickSecondFactor([{ strategy: 'email_code' }, { strategy: 'totp' }]);
    const backward = pickSecondFactor([{ strategy: 'totp' }, { strategy: 'email_code' }]);
    expect(forward).toBe('totp');
    expect(backward).toBe('totp');
  });

  it('returns null for an empty list', () => {
    expect(pickSecondFactor([])).toBeNull();
  });

  it('returns null when every supported strategy is email_link (unhandled)', () => {
    expect(pickSecondFactor([{ strategy: 'email_link' }])).toBeNull();
  });

  it('ignores an unrecognised strategy string rather than crashing', () => {
    expect(pickSecondFactor([{ strategy: 'some_future_strategy' }, { strategy: 'totp' }])).toBe('totp');
  });
});

describe('needsSentCode', () => {
  it('is true only for the two strategies that require a send step first', () => {
    expect(needsSentCode('email_code')).toBe(true);
    expect(needsSentCode('phone_code')).toBe(true);
    expect(needsSentCode('totp')).toBe(false);
    expect(needsSentCode('backup_code')).toBe(false);
  });
});

describe('SECOND_FACTOR_LABEL', () => {
  it('has a human label for every strategy pickSecondFactor can return', () => {
    const strategies: SecondFactorStrategy[] = ['totp', 'backup_code', 'email_code', 'phone_code'];
    for (const s of strategies) {
      expect(typeof SECOND_FACTOR_LABEL[s]).toBe('string');
      expect(SECOND_FACTOR_LABEL[s].length).toBeGreaterThan(0);
    }
  });
});

describe('unsupportedSecondFactorMessage', () => {
  it('names the specific strategy rather than a generic refusal', () => {
    expect(unsupportedSecondFactorMessage([{ strategy: 'email_link' }])).toContain('email_link');
  });

  it('de-duplicates repeated strategies', () => {
    const msg = unsupportedSecondFactorMessage([{ strategy: 'email_link' }, { strategy: 'email_link' }]);
    expect(msg.match(/email_link/g)).toHaveLength(1);
  });

  it('falls back to generic phrasing for an empty list rather than an empty sentence', () => {
    expect(unsupportedSecondFactorMessage([])).toContain('an additional step');
  });

  it('points at the web dashboard as the actual next step', () => {
    expect(unsupportedSecondFactorMessage([{ strategy: 'email_link' }])).toMatch(/web dashboard/i);
  });
});

describe('webSafeTokenCache', () => {
  const cache = { getToken: () => null, saveToken: () => {}, clearToken: () => {} };

  it('withholds the cache on web — expo-secure-store has no web implementation', () => {
    expect(webSafeTokenCache(cache, 'web')).toBeUndefined();
  });

  it('passes the cache through on native platforms', () => {
    expect(webSafeTokenCache(cache, 'ios')).toBe(cache);
    expect(webSafeTokenCache(cache, 'android')).toBe(cache);
  });
});

describe('Clerk error codes', () => {
  // Imported here so the rest of this file's imports stay as they were.
  const { clerkErrorCode, isNewEmail } = jest.requireActual('@/constants/auth') as typeof import('@/constants/auth');

  it('reads the server code from errors[], not the generic top-level code', () => {
    const apiError = { code: 'api_response_error', errors: [{ code: 'form_identifier_not_found', message: 'Couldn’t find your account.' }] };
    expect(clerkErrorCode(apiError)).toBe('form_identifier_not_found');
    expect(isNewEmail(apiError)).toBe(true);
  });

  it('falls back to the top-level code, and is false for other errors', () => {
    expect(clerkErrorCode({ code: 'network_error' })).toBe('network_error');
    expect(isNewEmail({ errors: [{ code: 'form_code_incorrect' }] })).toBe(false);
    expect(isNewEmail(null)).toBe(false);
  });
});
