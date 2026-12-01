/**
 * Disco design tokens. Every value comes from `public/styles.css` (the web app) or the inline styles in
 * `docs/mocks/*.dc.html`. Change a value here, never inline in a screen.
 */
import type { TextStyle, ViewStyle } from 'react-native';

export const colors = {
  ink: '#1D1A2F',
  muted: '#5E5873',
  muted2: '#4A4558',
  paper: '#FFFDF7',
  white: '#FFFFFF',
  purple: '#B79CFF',
  lav1: '#F1EBFF',
  lav2: '#E3D7FF',
  lav3: '#D9C8FF',
  lav4: '#C9B6FF',
  lav5: '#E6DEFF',
  backdrop: '#DCD3EC',
  green: '#79D18A',
  greenInk: '#1F7A50',
  yellow: '#FFD666',
  coral: '#FF6F59',
  coralTint: '#FFE0D6',
  red: '#FF8A7A',
  redInk: '#D93B25',
  gray: '#E4E1DA',
  hairline: '#E4E1DA',
  dashGray: '#C8C4BC',
  orangeInk: '#9A4A12',
  pink: '#F6A8CC',
  blue: '#9CC8FF',
  orange: '#FFB86B',
  sky: '#DDEFFC',
  cream: '#FFF0C2',
  lavText: '#8C7AC2',
} as const;

/**
 * Fonts are shipped as one static file per weight (see scripts/make_mobile_fonts.py), each registered as its own
 * family. That avoids iOS picking a synthesized weight. Use `font()` rather than fontWeight.
 */
export type Family = 'display' | 'body' | 'hand';
const WEIGHTS: Record<Family, number[]> = { display: [600, 700, 800], body: [400, 500, 600, 700, 800], hand: [600, 700] };
const PREFIX: Record<Family, string> = { display: 'Bricolage', body: 'Hanken', hand: 'Caveat' };
/** Bricolage's optical-size instances. Browsers set opsz to the pixel size; we pick the nearest bucket. */
const OPSZ = [14, 18, 22, 26, 30, 34, 44, 56];
const nearest = (list: number[], v: number) => list.reduce((best, x) => (Math.abs(x - v) < Math.abs(best - v) ? x : best), list[0]);
/**
 * Fonts ship as one static file per weight (and per optical size for the display face; see
 * scripts/make_mobile_fonts.py), each registered as its own family so iOS never synthesizes a weight.
 * Use font() rather than fontWeight, and pass the font size for display text.
 */
export function font(family: Family, weight = 400, size = 30): TextStyle {
  const w = nearest(WEIGHTS[family], weight);
  return { fontFamily: family === 'display' ? `${PREFIX[family]}-${w}-${nearest(OPSZ, size)}` : `${PREFIX[family]}-${w}` };
}
export { fontFiles } from './fonts.generated';

export const radii = { r6: 6, r8: 8, r10: 10, r12: 12, r14: 14, r16: 16, r18: 18, r20: 20, r22: 22, r24: 24, pill: 999 } as const;
export const border = 2;

/** Hard offset shadows, no blur (CSS `box-shadow: Npx Npx 0 ink`). */
export const shadow = (n: 2 | 3 | 4 | 5, color: string = colors.ink): ViewStyle => ({ boxShadow: `${n}px ${n}px 0px ${color}` });

/** Text styles named after the web classes they replace. */
export const type = {
  wordmark: { ...font('display', 800, 30), fontSize: 30, lineHeight: 32, letterSpacing: -0.6 },
  tagline: { ...font('body', 600), fontSize: 12, lineHeight: 16, color: colors.muted },
  title: { ...font('display', 800, 32), fontSize: 32, lineHeight: 36, letterSpacing: -0.32 },
  t30: { ...font('display', 800, 30), fontSize: 30, lineHeight: 34 },
  t24: { ...font('display', 800, 24), fontSize: 24, lineHeight: 30 },
  t34: { ...font('display', 800, 34), fontSize: 34, lineHeight: 38 },
  subtitle: { ...font('body', 600), fontSize: 14, lineHeight: 20, marginTop: 2 },
  subtitleMuted: { ...font('body', 400), fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 6 },
  eyebrow: { ...font('body', 700), fontSize: 12, lineHeight: 16, letterSpacing: 0.48, textTransform: 'uppercase' },
  meta: { ...font('body', 400), fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  meta12: { ...font('body', 400), fontSize: 12, lineHeight: 16, color: colors.muted },
  body15: { ...font('body', 400), fontSize: 15, lineHeight: 22 },
  body14: { ...font('body', 400), fontSize: 14, lineHeight: 20 },
  h21: { ...font('display', 700, 21), fontSize: 21, lineHeight: 26 },
  h19: { ...font('display', 700, 19), fontSize: 19, lineHeight: 24 },
  h18: { ...font('display', 700, 18), fontSize: 18, lineHeight: 24 },
  h24: { ...font('display', 700, 24), fontSize: 24, lineHeight: 30 },
  huge: { ...font('display', 800, 34), fontSize: 34, lineHeight: 38, letterSpacing: -0.34 },
  quote: { ...font('hand', 700), fontSize: 23, lineHeight: 26 },
  link: { ...font('body', 700), fontSize: 14, lineHeight: 20, textDecorationLine: 'underline' },
  fieldLabel: { ...font('display', 700, 19), fontSize: 19, lineHeight: 24 },
  /** Mock section labels: 13px, bold, 0.06em, uppercase. */
  section: { ...font('body', 700), fontSize: 13, letterSpacing: 0.78, textTransform: 'uppercase' },
} satisfies Record<string, TextStyle>;

export const quoteSizes = { 28: 30, 26: 28, 25: 27, 22: 24, 20: 22, 19: 21 } as const;

/** Score bubble colors (≥8 green, ≥6 yellow, else red). */
export const scoreColor = (n: number) => (n >= 8 ? colors.green : n >= 6 ? colors.yellow : colors.red);

/** Avatar backgrounds, copied from colorOf() in public/app.js. */
export const PALETTE: Record<string, string> = { purple: '#D9C8FF', orange: '#FFB86B', green: '#F6A8CC', blue: '#9CC8FF' };
export const EXTRA = ['#FFD666', '#C9B6FF', '#F6A8CC', '#9CC8FF', '#FFB86B', '#D9C8FF'];

export const layout = { gutter: 16, gutterRight: 20, header: 64, tabbar: 60, maxWidth: 430 } as const;
