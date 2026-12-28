import {
  borders,
  fontFamilies,
  layout,
  motion,
  radii,
  reader,
  sizes,
  spacing,
  typeScale,
} from './tokens';
import type {
  AppTheme,
  ShiftTone,
  StatusTone,
  StatusToneColors,
  ThemeColors,
  ToneColors,
} from './types';

/** No claro, as áreas grandes usam o mesmo pastel das pequenas. */
const tone = (ink: string, bg: string, line: string): StatusToneColors => ({
  ink,
  bg,
  line,
  wash: bg,
  washLine: line,
});

/** Cores do tema claro (":root" do protótipo V3). */
const colors: ThemeColors = {
  brand: '#003468',
  brandHighlight: '#004891',
  onBrand: '#FFFFFF',
  onBrandSelected: '#FFFFFF',
  onBrandMuted: 'rgba(255,255,255,0.76)',
  brandRule: 'rgba(255,255,255,0.14)',
  onBrandPressed: 'rgba(255,255,255,0.16)',
  onBrandTrack: 'rgba(255,255,255,0.18)',
  onBrandRing: 'rgba(255,255,255,0.2)',

  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceMuted: '#F6F7F9',
  surfacePressed: '#F6F7F9',
  surfaceStrong: '#EDF0F4',
  sheet: '#FFFFFF',
  float: '#FFFFFF',

  rule: '#E4E7EC',
  ruleStrong: '#D0D5DD',
  fieldBorder: '#B8BFCA',
  gridRule: '#E4E7EC',

  ink: '#101828',
  inkMuted: '#5D6679',
  inkSubtle: '#7C8596',

  accent: '#004891',
  fill: '#004891',
  /** Acento 88% + tinta 12%. */
  fillPressed: '#02427F',
  onFill: '#FFFFFF',
  accentSoft: '#E8F0FA',
  accentLine: '#BBD0EC',
  selection: '#CFE0F5',
  noticeWarnAction: '#004891',
  noticeBadAction: '#004891',

  logo: '#003468',
  scrim: 'rgba(10,20,40,0.44)',
  pressedOverlay: 'rgba(16,24,40,0.10)',

  snackbar: '#1C2433',
  onSnackbar: '#F2F4F7',
  snackbarSuccess: '#8FD9A8',
  snackbarError: '#F7A39B',

  shadow: '#000C20',
};

/** Significados: saúde da nota/vagas, situação da disciplina, avisos. */
const status: Record<StatusTone, StatusToneColors> = {
  good: tone('#17673A', '#DDF5E3', '#A9DDB7'),
  warn: tone('#715600', '#FAF4CC', '#E5D682'),
  bad: tone('#A4261E', '#FCE4E2', '#F1B5AF'),
  neutral: tone('#4A5263', '#EDEFF3', '#D3D8E0'),
  info: tone(colors.accent, colors.accentSoft, colors.accentLine),
};

/** Turnos: Manhã (amarelo), Tarde (pêssego), Noite (azul-claro). */
const shift: Record<ShiftTone, ToneColors> = {
  morning: { ink: '#665400', bg: '#FBF8D6', line: '#E6DC98' },
  afternoon: { ink: '#894A0F', bg: '#FFEEDB', line: '#F0CBA4' },
  night: { ink: '#0A5A73', bg: '#DEF3FA', line: '#A6D8E9' },
};

export const lightTheme: AppTheme = {
  name: 'light',
  colors,
  campusMap: {
    ground: '#EDF0F4',
    street: '#FFFFFF',
    streetEdge: '#CBD3DC',
    land: '#DCEAD8',
    landEdge: '#A9C3A6',
    patio: '#CBE0C5',
    path: '#F6F3EA',
    pathEdge: '#CFC5AC',
    railbed: '#DEE4EB',
    rail: '#B4BFCC',
    water: '#A9D8EE',
    shadow: 'rgba(30,55,80,0.16)',
    roof: '#FBFCFE',
    roofEdge: '#9FB0C3',
    front: '#C6D2E0',
    side: '#A9B9CB',
    frontWindow: '#7F95AE',
    sideWindow: '#8094AB',
    floor: {
      base: '#E6ECF3',
      edge: '#4C6179',
      room: '#FFFFFF',
      guessed: '#F6F8FB',
      wall: '#8398AF',
      wallSide: '#C3CFDC',
      pillar: '#6C8198',
      library: '#D9E8FB',
      office: '#FDEBD3',
      auditorium: '#EDE4F7',
      toilet: '#DCEBF7',
      service: '#D3DDE8',
      lift: '#33475E',
    },
  },
  sheetColors: {},
  status,
  shift,
  fonts: fontFamilies,
  typography: typeScale,
  spacing,
  layout,
  radii,
  borders,
  sizes,
  motion,
  reader,
  shadows: {
    panel: {
      shadowColor: colors.shadow,
      shadowOpacity: 0.3,
      shadowRadius: 16,
      shadowOffset: { width: -12, height: 0 },
      elevation: 16,
    },
    sheet: {
      shadowColor: '#101828',
      shadowOpacity: 0.18,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: -10 },
      elevation: 24,
    },
    snackbar: {
      shadowColor: '#000000',
      shadowOpacity: 0.24,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 8 },
      elevation: 8,
    },
  },
};
