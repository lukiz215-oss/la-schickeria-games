import type { ComponentChildren } from 'preact';
import { Avatar, Button, fmt } from '../components/ui';
import { memberIds } from '../lib/teams';
import type { Players, Teams } from '../lib/types';
import type { TeamInput } from './types';

export const membersOf = (teams: Teams, players: Players, teamId: string) =>
  memberIds(teams[teamId] ?? {}).filter((u) => players[u]);

export function Locked({ text }: { text?: string }) {
  return (
    <div class="locked">
      <div class="locked-icon">✓</div>
      <strong>Eingeloggt</strong>
      <span>{text ?? 'Schau auf den Screen.'}</span>
    </div>
  );
}

export function LockBar({ input, lock, disabled, label }: { input: TeamInput | null; lock: () => void; disabled?: boolean; label?: string }) {
  return (
    <div class="lockbar">
      <Button onClick={lock} disabled={disabled || input?.locked}>
        {label ?? 'Einloggen'}
      </Button>
    </div>
  );
}

export function PartnerHint({ input, uid, players }: { input: TeamInput | null; uid: string; players: Players }) {
  if (!input?.by || input.by === uid || !players[input.by]) return null;
  return <p class="hint">✎ {players[input.by].name} hat zuletzt geändert</p>;
}

export function Question({ children, sub }: { children: ComponentChildren; sub?: ComponentChildren }) {
  return (
    <div class="question">
      <h2>{children}</h2>
      {sub && <p>{sub}</p>}
    </div>
  );
}

/** Liste der Teams mit ihrem Wert, für die Auflösung. */
export function TeamRows({
  rows,
  teams,
  players,
  highlight,
}: {
  rows: { teamId: string; label: ComponentChildren; sub?: ComponentChildren; good?: boolean }[];
  teams: Teams;
  players: Players;
  highlight?: string;
}) {
  return (
    <div class="rows">
      {rows.map((r, i) => {
        const t = teams[r.teamId];
        if (!t) return null;
        const members = membersOf(teams, players, r.teamId);
        return (
          <div key={r.teamId} class={`row ${r.teamId === highlight ? 'me' : ''}`} style={{ animationDelay: `${i * 120}ms` }}>
            <span class="row-place">{i + 1}</span>
            <span class="row-avatars">
              {members.map((u) => (
                <Avatar key={u} avatar={players[u].avatar} size={32} color={t.color} />
              ))}
            </span>
            <span class="row-name">
              {t.name}
              {r.sub && <small>{r.sub}</small>}
            </span>
            <span class={`row-value ${r.good ? 'good' : ''}`}>{r.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export const num = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? '–' : fmt(n));

export const normalize = (s: string) =>
  (s ?? '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(der|die|das|the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function levenshtein(a: string, b: string) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/** Tippfehler-tolerant: bis 2 Fehler (ab 6 Zeichen), sonst 1. */
export const fuzzyMatch = (guess: string, answers: string[]) => {
  const g = normalize(guess);
  if (!g) return false;
  return answers.some((a) => {
    const n = normalize(a);
    return levenshtein(g, n) <= (n.length >= 6 ? 2 : n.length >= 3 ? 1 : 0);
  });
};
