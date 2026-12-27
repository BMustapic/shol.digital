/** Brand colors: mint #8CE6B0 on almost black #111B17. Mint is too pale for text on white. */
export const Palette = {
  light: {
    background: '#F3F7F5',
    card: '#FFFFFF',
    /** Fields and chips sitting on the background or a card. */
    control: '#E4ECE8',
    pressed: '#D8E3DD',
    border: '#DFE8E3',
    text: '#111B17',
    textSecondary: '#58675F',
    accent: '#0F7448',
    accentSoft: '#D9F6E5',
    onAccent: '#FFFFFF',
    /** Money coming in. */
    positive: '#0F7448',
    warning: '#F2A600',
    danger: '#C9302F',
    dangerFill: '#DC3C3D',
    chartMuted: '#A9DFC2',
    heroTop: '#8CE6B0',
    hero: 'linear-gradient(180deg, #8CE6B0 0%, #C6F2D8 50%, #F3F7F5 100%)',
    heroControl: 'rgba(255, 255, 255, 0.75)',
  },
  dark: {
    background: '#111B17',
    card: '#1B2722',
    control: '#26342E',
    pressed: '#31423A',
    border: '#2A3832',
    text: '#F1F6F3',
    textSecondary: '#9DB0A7',
    accent: '#8CE6B0',
    accentSoft: '#1F4433',
    onAccent: '#111B17',
    positive: '#8CE6B0',
    warning: '#FBB315',
    danger: '#FF7A7A',
    dangerFill: '#DC3C3D',
    chartMuted: '#35664F',
    heroTop: '#245A41',
    hero: 'linear-gradient(180deg, #245A41 0%, #193A2B 50%, #111B17 100%)',
    heroControl: 'rgba(255, 255, 255, 0.14)',
  },
} as const;

export type Scheme = keyof typeof Palette;
export type Colors = { [K in keyof (typeof Palette)['light']]: string };

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const Radius = { md: 12, card: 20, pill: 999 } as const;

/** Keeps content readable on tablets. */
export const MaxWidth = 600;

// Each weight is loaded as its own family.
export const Font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;
