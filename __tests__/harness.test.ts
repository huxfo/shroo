import { isValidHttpUrl } from '@/constants/links';

describe('test harness', () => {
  it('runs and resolves @/ path aliases', () => {
    expect(isValidHttpUrl('https://example.com/x')).toBe(true);
    expect(isValidHttpUrl('not a url')).toBe(false);
  });
});
