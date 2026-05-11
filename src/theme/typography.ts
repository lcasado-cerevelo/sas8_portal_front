// src/theme/typography.ts
import { StyleSheet } from 'react-native';
import { Colors } from './colors';

export const Typography = StyleSheet.create({
  h1: { fontSize: 20, fontWeight: '700', color: Colors.textPrimary, lineHeight: 28 },
  h2: { fontSize: 16, fontWeight: '600', color: Colors.textPrimary, lineHeight: 22 },
  h3: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary, lineHeight: 20 },
  body: { fontSize: 14, color: Colors.textPrimary, lineHeight: 20 },
  bodySmall: { fontSize: 12, color: Colors.textSecondary, lineHeight: 17 },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  caption: { fontSize: 11, color: Colors.textMuted, lineHeight: 15 },
  link: { fontSize: 13, color: Colors.teal, fontWeight: '500' },
});

export const Spacing = {
  xs:  4,
  sm:  8,
  md:  12,
  lg:  16,
  xl:  24,
  xxl: 32,
} as const;

export const Radius = {
  sm: 3,
  md: 6,
  lg: 10,
  pill: 20,
} as const;
