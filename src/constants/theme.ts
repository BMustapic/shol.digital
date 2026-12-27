export const Palette = {
  light: {
    background: '#F4F5F7',
    card: '#FFFFFF',
    /** Fields and chips sitting on the background or a card. */
    control: '#E9EBEF',
    pressed: '#DFE2E8',
    border: '#E4E7EB',
    text: '#14171A',
    textSecondary: '#5F6872',
    accent: '#4F55F1',
    accentSoft: '#E4E6FE',
    onAccent: '#FFFFFF',
    /** Money coming in. */
    positive: '#006C10',
    warning: '#F2A600',
    danger: '#C9302F',
    dangerFill: '#DC3C3D',
    chartMuted: '#C3C7FA',
    heroTop: '#BFC5FF',
    hero: 'linear-gradient(180deg, #BFC5FF 0%, #DDE0FF 45%, #F4F5F7 100%)',
    heroControl: 'rgba(255, 255, 255, 0.75)',
  },
  dark: {
    background: '#0B0C0F',
    card: '#191B20',
    control: '#24272E',
    pressed: '#30343C',
    border: '#282B32',
    text: '#FFFFFF',
    textSecondary: '#9BA3AE',
    accent: '#5D63F5',
    accentSoft: '#25284F',
    onAccent: '#FFFFFF',
    positive: '#2FC145',
    warning: '#FBB315',
    danger: '#FF7A7A',
    dangerFill: '#DC3C3D',
    chartMuted: '#3A3E7A',
    heroTop: '#2B2F86',
    hero: 'linear-gradient(180deg, #2B2F86 0%, #191B45 50%, #0B0C0F 100%)',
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
