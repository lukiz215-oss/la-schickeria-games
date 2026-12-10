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
  at?: number; // Zeitpunkt der Auswertung (Server-Zeit)
}

/** Mindesteinsatz: 0 nur, wenn das Team keine Punkte hat. */
export function clampStake(stake: number | undefined, score: number): number {
  const max = Math.max(0, Math.min(200, score));
  if (max === 0) return 0;
  const min = Math.min(50, max);
  return Math.max(min, Math.min(max, Number(stake) || min));
}

/** Wertet das Rad eines Teams aus (sofort, sobald es angeschubst wurde). Ändert `scores` direkt. */
export function resolveOne(
  teams: Teams,
  players: Players,
  teamIds: string[],
  scores: Record<string, number>,
  t: string,
  stakeIn: number | undefined,
  drinkFields: boolean,
): WheelOutcome {
  const fields = fieldsFor(drinkFields);
  const members = (x: string) => Object.keys(teams[x]?.members ?? {}).filter((u) => players[u]);
  const stake = clampStake(stakeIn, scores[t]);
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
      delta = stake;
      text = stake ? `Einsatz verdoppelt: +${stake}` : 'Verdoppler, aber ohne Einsatz gibt es nichts.';
      break;
    case 'jackpot':
      delta = 3 * stake + 100;
      text = `Jackpot! +${delta}`;
      break;
    case 'bust':
      delta = -stake;
      text = stake ? `Pleite: Einsatz weg, −${stake}` : 'Pleite, aber ohne Einsatz kein Verlust.';
      break;
    case 'again':
      text = 'Nochmal gedreht, aber nichts passiert.';
      break;
    case 'shot':
      drinkers = members(t);
      text = 'Schnaps-Schatz: Jede Person im Team trinkt einen Shot.';
      break;
    case 'round':
      drinkers = teamIds.filter((x) => x !== t).flatMap(members);
      text = 'Runde für alle: Alle anderen Teams trinken.';
      break;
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
  for (const [x, dd] of Object.entries(others)) scores[x] += dd;
  return { stake, draws, field: idx, delta, text, drinkers, others };
}

// ---------- Animation (gemeinsam für Handy und Big Screen, damit beide gleich landen) ----------

export const SEG = 360 / WHEEL_FIELDS.length;
const PAUSE = 450;

/** Dauer der einzelnen Drehungen in ms (mehrere bei „Nochmal drehen“). */
export function spinParts(o: Pick<WheelOutcome, 'draws'>, spin: number): number[] {
  const s = Math.min(10, Math.max(1, Math.abs(spin) || 6));
  return (o.draws ?? []).map((_, k) => (k === 0 ? 3600 + s * 260 : 2800));
}

export const spinMs = (o: Pick<WheelOutcome, 'draws'>, spin: number) => spinParts(o, spin).reduce((a, b) => a + b + PAUSE, 0);

/** Kleiner, für alle Geräte gleicher Versatz, damit der Zeiger nicht immer genau in der Mitte landet. */
function jitter(seed: string, k: number) {
  let h = 2166136261;
  for (const c of `${seed}:${k}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000 * (SEG * 0.6) - SEG * 0.3;
}

/** Ziel-Winkel jeder Drehung, ausgehend von 0°. Feld i liegt (im Uhrzeigersinn ab oben) bei i*SEG + SEG/2. */
export function spinTargets(o: Pick<WheelOutcome, 'draws'>, spin: number, seed: string): number[] {
  const s = Math.min(10, Math.max(1, Math.abs(spin) || 6));
  const dir = spin < 0 ? -1 : 1;
  let r = 0;
  return (o.draws ?? []).map((field, k) => {
    const turns = k === 0 ? 3 + Math.round(s * 0.6) : 2;
    const want = jitter(seed, k) - (field * SEG + SEG / 2);
    const mod = (x: number) => ((x % 360) + 360) % 360;
    if (dir > 0) {
      const base = r + turns * 360;
      r = base + mod(want - base);
    } else {
      const base = r - turns * 360;
      r = base - mod(base - want);
    }
    return r;
  });
}

export { PAUSE as SPIN_PAUSE };
