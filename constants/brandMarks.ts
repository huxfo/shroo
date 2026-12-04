/**
 * Little retailer logos, pulled from each brand's own site icon and trimmed
 * tight to their real content — no padding, no forced square. `ratio` is
 * each file's own width/height, measured once when the asset was captured;
 * `BrandMark` sizes the rendered image off it so a round mark stays round and
 * a wide wordmark stays wide, rather than every logo being cropped into the
 * same square.
 */

type Mark = { source: number; ratio: number };

const MARKS: Record<string, Mark> = {
  'Princess Polly': { source: require('@/assets/images/brands/princess-polly.png'), ratio: 85 / 72 },
  Edikted: { source: require('@/assets/images/brands/edikted.png'), ratio: 1 },
  'White Fox': { source: require('@/assets/images/brands/white-fox.png'), ratio: 1 },
  'Motel Rocks': { source: require('@/assets/images/brands/motel-rocks.png'), ratio: 81 / 48 },
  'Oh Polly': { source: require('@/assets/images/brands/oh-polly.png'), ratio: 1 },
  'H&M': { source: require('@/assets/images/brands/hm.png'), ratio: 82 / 55 },
  Jigsaw: { source: require('@/assets/images/brands/jigsaw.png'), ratio: 1 },
  'Sabo Skirt': { source: require('@/assets/images/brands/sabo-skirt.png'), ratio: 22 / 32 },
  'Tiger Mist': { source: require('@/assets/images/brands/tiger-mist.png'), ratio: 86 / 46 },
  Peppermayo: { source: require('@/assets/images/brands/peppermayo.png'), ratio: 1 },
  'Public Desire': { source: require('@/assets/images/brands/public-desire.png'), ratio: 1 },
  'Femme Luxe': { source: require('@/assets/images/brands/femme-luxe.png'), ratio: 1 },
  Lounge: { source: require('@/assets/images/brands/lounge.png'), ratio: 1 },
  'Rebellious Fashion': { source: require('@/assets/images/brands/rebellious-fashion.png'), ratio: 1 },
  'Beginning Boutique': { source: require('@/assets/images/brands/beginning-boutique.png'), ratio: 1 },
  'True Classic': { source: require('@/assets/images/brands/true-classic.png'), ratio: 1 },
  'Taylor Stitch': { source: require('@/assets/images/brands/taylor-stitch.png'), ratio: 1 },
  Percival: { source: require('@/assets/images/brands/percival.png'), ratio: 69 / 27 },
  'Sixth June': { source: require('@/assets/images/brands/sixth-june.png'), ratio: 72 / 58 },
  // Missy Empire, Mack Weldon, Killstar, Dolls Kill, Disturbia,
  // Kate's Clothing, Punk Rock Shop and RollerSnakes have no logo asset
  // captured yet — they fall through to the initials fallback below rather
  // than show nothing or a wrong image.
};

export function brandMark(brand: string): Mark | undefined {
  return MARKS[brand];
}
