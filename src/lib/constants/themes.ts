import type { AccentColor, ThemeDefinition } from '@/types/domain';

export const rewardThemes: ThemeDefinition[] = [
  {
    id: 'default',
    name: 'Default',
    description: 'Neutrale Glasoptik mit ruhiger, klarer Kontrastführung.',
    preview: 'from-slate-200/80 via-white/90 to-sky-100/70',
    unlockAt: 0,
  },
  {
    id: 'ocean',
    name: 'Ocean',
    description: 'Kühler Fokus mit aqua-blauen Reflexen.',
    preview: 'from-cyan-200/80 via-sky-100/90 to-blue-200/70',
    unlockAt: 120,
  },
  {
    id: 'sunset',
    name: 'Sunset',
    description: 'Warme Akzente für lange Lernsessions am Abend.',
    preview: 'from-amber-100/80 via-orange-100/90 to-rose-200/75',
    unlockAt: 260,
  },
];

export const rewardThemePalettes: Record<
  ThemeDefinition['id'],
  {
    accent: string;
    accentRgb: string;
    accentSoft: string;
    accentSoftRgb: string;
    pageBottom: string;
    pageTop: string;
  }
> = {
  default: {
    accent: '#0f766e',
    accentRgb: '15 118 110',
    accentSoft: 'rgba(15, 118, 110, 0.14)',
    accentSoftRgb: '184 230 226',
    pageBottom: '#edf3f7',
    pageTop: '#f8fbfc',
  },
  ocean: {
    accent: '#0ea5e9',
    accentRgb: '14 165 233',
    accentSoft: 'rgba(14, 165, 233, 0.16)',
    accentSoftRgb: '186 230 255',
    pageBottom: '#e3f4ff',
    pageTop: '#effbff',
  },
  sunset: {
    accent: '#f97316',
    accentRgb: '249 115 22',
    accentSoft: 'rgba(249, 115, 22, 0.14)',
    accentSoftRgb: '255 221 196',
    pageBottom: '#ffefe5',
    pageTop: '#fff7ed',
  },
};

export const accentColorMap: Record<
  AccentColor,
  {
    accent: string;
    accentRgb: string;
    accentSoft: string;
    accentSoftRgb: string;
  }
> = {
  blue: {
    accent: '#4d7aff',
    accentRgb: '77 122 255',
    accentSoft: 'rgba(77, 122, 255, 0.18)',
    accentSoftRgb: '186 214 255',
  },
  green: {
    accent: '#26a170',
    accentRgb: '38 161 112',
    accentSoft: 'rgba(38, 161, 112, 0.18)',
    accentSoftRgb: '182 242 213',
  },
  amber: {
    accent: '#d18512',
    accentRgb: '209 133 18',
    accentSoft: 'rgba(209, 133, 18, 0.18)',
    accentSoftRgb: '252 224 164',
  },
  rose: {
    accent: '#d64f7d',
    accentRgb: '214 79 125',
    accentSoft: 'rgba(214, 79, 125, 0.18)',
    accentSoftRgb: '252 205 221',
  },
};
