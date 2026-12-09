import type { Teams } from './types';

/** 8 Teamfarben als Farbverlauf wie die Karten der Apple-Games-App. */
export const TEAM_COLORS: { name: string; from: string; to: string }[] = [
  { name: 'Pink', from: '#ff4fa3', to: '#8a1f5c' },
  { name: 'Violett', from: '#a35bff', to: '#4b1d8f' },
  { name: 'Gold', from: '#f2c14e', to: '#8a6414' },
  { name: 'Grün', from: '#4cd964', to: '#1d6b2c' },
  { name: 'Blau', from: '#3d8bff', to: '#173f8a' },
  { name: 'Orange', from: '#ff8a3d', to: '#8f3d0d' },
  { name: 'Türkis', from: '#2ee6c5', to: '#0f6b5d' },
  { name: 'Rot', from: '#ff5a52', to: '#8a1d18' },
];

export const teamGradient = (color: number) => {
  const c = TEAM_COLORS[color % TEAM_COLORS.length];
  return `linear-gradient(135deg, ${c.from}, ${c.to})`;
};
export const teamSolid = (color: number) => TEAM_COLORS[color % TEAM_COLORS.length].from;

const TEAM_NAMES = [
  'Die Zylinder',
  'Schampus-Bande',
  'Fliegen-Träger',
  'Die Monokel',
  'Haute Volée',
  'Champagner-Clique',
  'Die Lackschuhe',
  'High Society',
  'Die Sektkorken',
  'Frack & Fliege',
  'Upper Class',
  'Die Kaviar-Crew',
];

export function nextTeamLook(teams: Teams | null | undefined): { name: string; color: number } {
  const list = Object.values(teams ?? {});
  const usedColors = new Set(list.map((t) => t.color));
  const usedNames = new Set(list.map((t) => t.name));
  let color = 0;
  while (usedColors.has(color) && color < TEAM_COLORS.length) color++;
  if (color >= TEAM_COLORS.length) color = list.length % TEAM_COLORS.length;
  const free = TEAM_NAMES.filter((n) => !usedNames.has(n));
  const name = free.length ? free[Math.floor(Math.random() * free.length)] : `Team ${list.length + 1}`;
  return { name, color };
}

export const memberIds = (t: { members?: Record<string, true> }) => Object.keys(t.members ?? {});
