export const STYLE_TAGS = [
  'Minimalist',
  'Streetwear',
  'Old Money',
  'Y2K',
  'Vintage',
  'Athleisure',
  'Techwear',
  'Preppy',
  'Grunge',
  'Formal',
] as const;

export type StyleTag = (typeof STYLE_TAGS)[number];

export const STYLE_ADJECTIVES: Record<StyleTag, string[]> = {
  Minimalist: ['Clean-Lined', 'Unadorned', 'Tonal', 'Pared-Back'],
  Streetwear: ['Oversized', 'Boxy', 'Heavyweight', 'Graphic'],
  'Old Money': ['Tailored', 'Refined', 'Heritage', 'Quiet-Luxury'],
  Y2K: ['Low-Rise', 'Metallic', 'Butterfly', 'Y2K-Style'],
  Vintage: ['Vintage-Wash', 'Worn-In', 'Retro', 'Distressed'],
  Athleisure: ['Performance', 'Stretch', 'Breathable', 'Sport'],
  Techwear: ['Water-Resistant', 'Utility', 'Strapped', 'Technical'],
  Preppy: ['Cable-Knit', 'Collared', 'Varsity', 'Pleated'],
  Grunge: ['Distressed', 'Flannel-Lined', 'Faded', 'Frayed'],
  Formal: ['Tailored', 'Structured', 'Pressed', 'Suited'],
};

export const DEFAULT_ADJECTIVES = ['Classic', 'Relaxed-Fit', 'Cropped', 'Essential', 'Everyday'];
