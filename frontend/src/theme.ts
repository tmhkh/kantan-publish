import { createTheme } from '@mui/material';

export const INK = '#17324D';
export const SKY = '#DDF0FB';
export const SUN = '#FFD23F';
export const STOP = '#C8233A';
export const ASK = '#9A5200';
export const OK = '#1B7F4B';

/** 小学校の教科書に近い字形（Windows に標準で入っている）を優先する。外部のフォントは読み込まない */
const KIDS_FONT =
  '"UD デジタル 教科書体 NP-R","UD Digi Kyokasho NP-R","UD Digi Kyokasho NP","Hiragino Maru Gothic ProN","BIZ UDPGothic",sans-serif';
const PARENT_FONT = '"BIZ UDPGothic","Hiragino Sans","Yu Gothic UI","Noto Sans JP",sans-serif';

const palette = {
  primary: { main: '#0B63A5' },
  error: { main: STOP },
  warning: { main: ASK },
  success: { main: OK },
  text: { primary: INK, secondary: '#4A6076' },
} as const;

const focus = { '&.Mui-focusVisible': { outline: `4px solid ${INK}`, outlineOffset: 3 } };

export const kidsTheme = createTheme({
  palette: { ...palette, background: { default: SKY } },
  shape: { borderRadius: 18 },
  typography: {
    fontFamily: KIDS_FONT,
    fontSize: 18,
    h1: { fontSize: 'clamp(1.6rem, 4.6vw, 2.3rem)', fontWeight: 700, lineHeight: 1.4 },
    h2: { fontSize: 'clamp(1.25rem, 3.4vw, 1.6rem)', fontWeight: 700, lineHeight: 1.45 },
    body1: { fontSize: '1.25rem', lineHeight: 1.8 },
    button: { fontSize: '1.25rem', fontWeight: 700, textTransform: 'none' },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { minHeight: 60, paddingInline: 24, lineHeight: 1.35, ...focus } },
    },
    MuiButtonBase: { styleOverrides: { root: focus } },
  },
});

export const parentTheme = createTheme({
  palette: { ...palette, background: { default: '#F3F6F9' } },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: PARENT_FONT,
    h1: { fontSize: '1.5rem', fontWeight: 700 },
    h2: { fontSize: '1.15rem', fontWeight: 700 },
    button: { textTransform: 'none', fontWeight: 700 },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { minHeight: 44, ...focus } },
    },
  },
});
