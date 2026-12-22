import { tidyName, tidyPrice } from '@/constants/tidy';

describe('tidyPrice', () => {
  it('drops empty pence and keeps real ones', () => {
    expect(tidyPrice('£60.00')).toBe('£60');
    expect(tidyPrice('£1,250.00 + $20.00')).toBe('£1,250 + $20');
    expect(tidyPrice('£24.50')).toBe('£24.50');
  });
});

describe('tidyName', () => {
  it('sets a shouted name in title case', () => {
    expect(tidyName('TOMB SHADE CLOAK')).toBe('Tomb Shade Cloak');
    expect(tidyName("MEN'S T-SHIRT (BLACK)")).toBe("Men's T-Shirt (Black)");
  });
  it('leaves a name with any lower case, or only short initials, alone', () => {
    expect(tidyName('DREAM Corduroy Skirt')).toBe('DREAM Corduroy Skirt');
    expect(tidyName('MA-1')).toBe('MA-1');
  });
});
