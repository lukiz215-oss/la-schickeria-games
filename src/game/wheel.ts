import type { Players, Teams } from '../lib/types';

export interface WheelField {
  id: string;
  label: string;
  icon: string;
  drink: boolean;
}

/** 10 Felder wie im Konzept. Ohne Trinkfelder werden diese durch Punktefelder ersetzt. */
export const WHEEL_FIELDS: WheelField[] = [
  { id: 'double', label: 'Verdoppler', icon: '✖️2', drink: false },
  { id: 'jackpot', label: 'Jackpot', icon: '💰', drink: false },
  { id: 'bust', label: 'Pleite', icon: '💸', drink: false },
  { id: 'shot', label: 'Schnaps-Schatz', icon: '🥃', drink: true },
  { id: 'swap', label: 'Punktetausch', icon: '🔄', drink: false },
  { id: 'round', label: 'Runde für alle', icon: '🍻', drink: true },
  { id: 'ex', label: 'Und ex', icon: '🍺', drink: true },
  { id: 'ex', label: 'Und ex', icon: '🍺', drink: true },
  { id: 'share', label: 'Verteiler', icon: '🎁', drink: true },
  { id: 'again', label: 'Nochmal drehen', icon: '🔁', drink: false },
];

const DRY: Record<string, WheelField> = {
  shot: { id: 'plus100', label: '+100', icon: '➕', drink: false },
  round: { id: 'others50', label: 'Alle anderen −50', icon: '📉', drink: false },
  ex: { id: 'minus100', label: '−100', icon: '➖', drink: false },
  share: { id: 'plus150', label: '+150', icon: '🎉', drink: false },
};

export const fieldsFor = (drinkFields: boolean) => (drinkFields ? WHEEL_FIELDS : WHEEL_FIELDS.map((f) => (f.drink ? DRY[f.id] : f)));

export interface WheelOutcome {
  stake: number;
  draws: number[]; // Feldindizes inkl. „Nochmal drehen“
  field: number; // letztes Feld
  delta: number; // Punkteänderung für das Team
  text: string;
  drinkers: string[];
  others?: Record<string, number>; // Punkteänderung anderer Teams
}

/**
 * Wertet alle Räder aus, vom letzten zum ersten Platz. Gibt Ergebnisse und neue Punktestände zurück.
 */
export function resolveWheels(
  teams: Teams,
  players: Players,
  teamIds: string[],
  stakes: Record<string, number>,
  drinkFields: boolean,
): { outcomes: Record<string, WheelOutcome>; scores: Record<string, number>; order: string[] } {
  const fields = fieldsFor(drinkFields);
  const scores: Record<string, number> = Object.fromEntries(teamIds.map((t) => [t, teams[t]?.score ?? 0]));
  const order = [...teamIds].sort((a, b) => scores[a] - scores[b]); // letzter Platz zuerst
  const members = (t: string) => Object.keys(teams[t]?.members ?? {}).filter((u) => players[u]);
  const outcomes: Record<string, WheelOutcome> = {};
  for (const t of order) {
    const stake = Math.max(0, Math.min(stakes[t] ?? 0, Math.max(0, scores[t])));
    const draws: number[] = [];
    let idx = Math.floor(Math.random() * fields.length);
    draws.push(idx);
    let guard = 0;
    while (fields[idx].id === 'again' && guard++ < 3) {
      idx = Math.floor(Math.random() * fields.length);
      draws.push(idx);
    }
    const f = fields[idx];
    let delta = 0;
    let text = '';
    let drinkers: string[] = [];
    const others: Record<string, number> = {};
    switch (f.id) {
      case 'double':
        delta = Math.min(Math.max(0, scores[t]), 500) + stake;
        text = `Punkte verdoppelt: +${delta}`;
        break;
      case 'jackpot':
        delta = 300 + 3 * stake;
        text = `Jackpot! +${delta}`;
        break;
      case 'bust':
        delta = -stake - 100;
        text = `Pleite: ${delta}`;
        break;
      case 'again':
        text = 'Nochmal gedreht, aber nichts passiert.';
        break;
      case 'shot':
        drinkers = members(t);
        text = 'Schnaps-Schatz: Jede Person im Team trinkt einen Shot.';
        break;
      case 'round': {
        drinkers = teamIds.filter((x) => x !== t).flatMap(members);
        text = 'Runde für alle: Alle anderen Teams trinken.';
        break;
      }
      case 'ex':
        drinkers = members(t);
        text = 'Und ex! Das Team trinkt aus.';
        break;
      case 'share': {
        const pool = teamIds.filter((x) => x !== t).flatMap(members);
        drinkers = Array.from({ length: 3 }, () => pool[Math.floor(Math.random() * pool.length)]).filter(Boolean);
        text = `Verteiler: ${drinkers.map((u) => players[u]?.name).join(', ')} trinken.`;
        break;
      }
      case 'swap': {
        const ranked = [...teamIds].sort((a, b) => scores[b] - scores[a]);
        const pos = ranked.indexOf(t);
        const target = pos > 0 ? ranked[Math.max(0, pos - 2)] : null;
        if (target && scores[target] > scores[t]) {
          const diff = scores[target] - scores[t];
          delta = diff;
          others[target] = -diff;
          text = `Punktetausch mit ${teams[target]?.name}!`;
        } else text = 'Punktetausch: Ihr seid schon ganz oben.';
        break;
      }
      case 'plus100':
        delta = 100;
        text = '+100 Punkte';
        break;
      case 'plus150':
        delta = 150;
        text = '+150 Punkte';
        break;
      case 'minus100':
        delta = -100;
        text = '−100 Punkte';
        break;
      case 'others50':
        teamIds.filter((x) => x !== t).forEach((x) => (others[x] = -50));
        text = 'Alle anderen Teams verlieren 50 Punkte.';
        break;
    }
    scores[t] += delta;
    for (const [x, d] of Object.entries(others)) scores[x] += d;
    outcomes[t] = { stake, draws, field: idx, delta, text, drinkers, others };
  }
  return { outcomes, scores, order };
}
