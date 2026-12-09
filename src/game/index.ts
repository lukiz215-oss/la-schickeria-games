import { drei } from './drei';
import { farbfalle, merk, reaktion, schnellfinger, zielsumme } from './games-action';
import { schaetzen, wievielehier, zeitgefuehl, zeitreise } from './games-estimate';
import { blossnicht, emoji, hoeher, quiz, wahr, wervonuns, zeitstrahl } from './games-quiz';
import type { GameDef } from './types';

export const GAMES: Record<string, GameDef> = Object.fromEntries(
  [drei, schaetzen, zeitreise, zeitgefuehl, wievielehier, wahr, quiz, hoeher, emoji, zeitstrahl, blossnicht, wervonuns, schnellfinger, reaktion, zielsumme, merk, farbfalle].map((g) => [g.id, g]),
);

export const ESTIMATE_GAMES = ['schaetzen', 'zeitreise', 'zeitgefuehl', 'wievielehier'];
export const OTHER_GAMES = Object.keys(GAMES).filter((id) => id !== 'drei' && !ESTIMATE_GAMES.includes(id));
const EASY_FIRST = ['wahr', 'quiz', 'hoeher'];

const shuffle = <T,>(a: T[]) => {
  const c = [...a];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
};

/**
 * Rundenplan: In jedem Drittel einmal „Drei, Zwei, Eins“ (bei 15 Runden fünfmal, also alle drei Runden),
 * mindestens ein Schätzspiel pro Drittel, Runde 1 ist ein leichtes Spiel, sonst keine Wiederholungen.
 */
export function buildPlan(rounds: number): string[] {
  const plan: (string | null)[] = Array(rounds).fill(null);
  const dreiCount = rounds >= 15 ? 5 : rounds >= 12 ? 4 : 3;
  const seg = rounds / dreiCount;
  for (let i = 0; i < dreiCount; i++) {
    const lo = Math.max(1, Math.floor(i * seg));
    const hi = Math.max(lo, Math.floor((i + 1) * seg) - 1);
    let pos = lo + Math.floor(Math.random() * (hi - lo + 1));
    while (plan[pos] !== null && pos < rounds - 1) pos++;
    plan[pos] = 'drei';
  }
  plan[0] = shuffle(EASY_FIRST)[0];
  const used = new Set([plan[0]]);
  const estimates = shuffle(ESTIMATE_GAMES);
  const thirds = [0, 1, 2].map((t) => [Math.floor((t * rounds) / 3), Math.floor(((t + 1) * rounds) / 3)]);
  for (const [lo, hi] of thirds) {
    const free = shuffle(Array.from({ length: hi - lo }, (_, k) => lo + k).filter((p) => plan[p] === null));
    const est = estimates.find((e) => !used.has(e));
    if (free.length && est) {
      plan[free[0]] = est;
      used.add(est);
    }
  }
  const rest = shuffle([...ESTIMATE_GAMES, ...OTHER_GAMES].filter((g) => !used.has(g)));
  for (let p = 0; p < rounds; p++) if (plan[p] === null) plan[p] = rest.shift() ?? shuffle(OTHER_GAMES)[0];
  return plan as string[];
}
