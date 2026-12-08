import { Platform } from 'react-native';

/** Design tokens. One place to change the look of the whole app. */
export const colors = {
  bg: '#0B0B0D',
  surface: '#141417',
  surfaceHi: '#1B1B20',
  line: '#26262D',
  text: '#F4F4F6',
  textDim: '#A1A1AB',
  textFaint: '#6B6B75',
  red: '#E5383B',
  redDeep: '#A4161A',
  redSoft: 'rgba(229,56,59,0.14)',
  redGlow: 'rgba(229,56,59,0.38)',
  green: '#3DDC97',
  amber: '#F5B841',
  white: '#FFFFFF',
};

/** Dark card backdrops, one picked per name so the deck feels varied. */
export const cardGradients: [string, string][] = [
  ['#5C1013', '#120708'],
  ['#7A1620', '#150608'],
  ['#3E0E14', '#0C0506'],
  ['#8A1D22', '#1A0809'],
  ['#4D1125', '#10060B'],
  ['#6A1A12', '#140807'],
];

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const font = {
  regular: Platform.select({ ios: 'System', default: undefined }),
  size: { xs: 12, sm: 14, md: 16, lg: 18, xl: 22, xxl: 28, hero: 38 },
};

export const shadow = {
  card: {
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
  glow: {
    shadowColor: colors.red,
    shadowOpacity: 0.55,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
};
