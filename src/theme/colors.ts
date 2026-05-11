// src/theme/colors.ts
// Colors match SAS8 web app identity from screenshot:
// Dark navy header, teal accent, orange/cyan status dots, light grey background

export const Colors = {
  // Brand — from SAS8 header/sidebar
  primary:        '#1a3a4a',   // Dark navy
  primaryMid:     '#1e4d62',   // Slightly lighter navy (subheader)
  primaryLight:   '#2c6080',   // Hover states

  // Accents — teal (main action), cyan (info), orange (warning dot from screenshot)
  teal:           '#17a589',
  tealLight:      '#1abc9c',
  tealBg:         '#e8f8f5',
  cyan:           '#3498db',
  cyanBg:         '#eaf4fd',
  orange:         '#e67e22',
  orangeBg:       '#fef9e7',

  // Status
  red:            '#e74c3c',
  redBg:          '#fdf2f0',
  green:          '#27ae60',
  greenBg:        '#eafaf1',

  // Backgrounds
  bgPage:         '#f0f3f4',
  bgCard:         '#ffffff',
  bgCardHeader:   '#f8f9fa',

  // Text
  textPrimary:    '#2c3e50',
  textSecondary:  '#7f8c8d',
  textMuted:      '#95a5a6',
  textWhite:      '#ffffff',
  textWhiteMuted: 'rgba(255,255,255,0.65)',

  // Borders
  border:         '#d5dbdb',
  borderLight:    '#eaecee',

  // Disabled
  disabled:       '#bdc3c7',
  disabledBg:     '#ecf0f1',
};

export type ColorKey = keyof typeof Colors;
