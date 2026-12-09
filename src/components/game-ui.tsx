import { useEffect, useState } from 'preact/hooks';
import { membersOf } from '../game/common';
import { fieldsFor, type WheelOutcome } from '../game/wheel';
import { teamGradient, teamSolid } from '../lib/teams';
import type { Players, Teams } from '../lib/types';
import { Avatar, fmt, signed } from './ui';

export function Leaderboard({ teams, players, deltas, highlight, compact }: { teams: Teams; players: Players; deltas?: Record<string, number>; highlight?: string; compact?: boolean }) {
  const ids = Object.keys(teams ?? {})
    .filter((t) => membersOf(teams, players, t).length)
    .sort((a, b) => (teams[b].score ?? 0) - (teams[a].score ?? 0));
  return (
    <div class={`board ${compact ? 'compact' : ''}`}>
      {ids.map((t, i) => {
        const d = deltas?.[t];
        return (
          <div key={t} class={`board-row ${t === highlight ? 'me' : ''}`} style={{ animationDelay: `${i * 80}ms` }}>
            <span class="board-place">{i + 1}</span>
            <span class="board-swatch" style={{ background: teamGradient(teams[t].color) }} />
            <span class="board-avatars">
              {membersOf(teams, players, t).map((u) => (
                <Avatar key={u} avatar={players[u].avatar} size={compact ? 28 : 40} color={teams[t].color} />
              ))}
            </span>
            <span class="board-name">{teams[t].name}</span>
            <span class="board-score">
              {fmt(teams[t].score ?? 0)}
              {d !== undefined && <small class={d > 0 ? 'plus' : d < 0 ? 'minus' : ''}>{signed(d)}</small>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Slot-Walze: dreht und landet auf dem Ergebnisfeld. */
export function Reel({ outcome, drinkFields, delayMs, color, big }: { outcome?: WheelOutcome; drinkFields: boolean; delayMs: number; color: number; big?: boolean }) {
  const fields = fieldsFor(drinkFields);
  const [stage, setStage] = useState<'wait' | 'spin' | 'done'>('wait');
  useEffect(() => {
    if (!outcome) return;
    const a = setTimeout(() => setStage('spin'), delayMs);
    const b = setTimeout(() => setStage('done'), delayMs + 2200);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [outcome?.field, delayMs]);
  const f = outcome ? fields[outcome.field] : null;
  return (
    <div class={`reel ${stage} ${big ? 'big' : ''}`} style={{ '--team': teamSolid(color) } as any}>
      <div class="reel-window">
        {stage === 'spin' && (
          <div class="reel-strip">
            {[...fields, ...fields, ...fields].map((x, i) => (
              <div key={i} class="reel-cell">
                <span>{x.icon}</span>
                <small>{x.label}</small>
              </div>
            ))}
          </div>
        )}
        {stage === 'done' && f && (
          <div class={`reel-cell landed ${f.id === 'jackpot' ? 'jackpot' : ''}`}>
            <span>{f.icon}</span>
            <small>{f.label}</small>
          </div>
        )}
        {stage === 'wait' && (
          <div class="reel-cell">
            <span>🎰</span>
          </div>
        )}
      </div>
      {stage === 'done' && outcome && (
        <p class="reel-text">
          {outcome.text}
          {outcome.stake > 0 && <small> (Einsatz {outcome.stake})</small>}
        </p>
      )}
    </div>
  );
}

export function GoldenBadge() {
  return <span class="golden">★ Goldene Runde · doppelte Punkte</span>;
}

export const PHASE_LABEL: Record<string, string> = {
  lobby: 'Lobby',
  intro: 'Ankündigung',
  play: 'Spielen',
  reveal: 'Auflösung',
  ranking: 'Rangliste',
  wheel: 'Glücksrad: Einsatz',
  wheelResolve: 'Glücksrad: Auflösung',
  finaleIntro: 'Finale',
  finalBet: 'Finale: Einsätze',
  finalChoice: 'Finale: Spielwahl',
  ceremony: 'Siegerehrung',
};

export function Podium({ teams, players }: { teams: Teams; players: Players }) {
  const ids = Object.keys(teams ?? {})
    .filter((t) => membersOf(teams, players, t).length)
    .sort((a, b) => (teams[b].score ?? 0) - (teams[a].score ?? 0))
    .slice(0, 3);
  const order = [ids[1], ids[0], ids[2]];
  return (
    <div class="podium">
      {order.map((t, i) =>
        t ? (
          <div key={t} class={`podium-step p${[2, 1, 3][i]}`}>
            <div class="podium-avatars">
              {membersOf(teams, players, t).map((u) => (
                <Avatar key={u} avatar={players[u].avatar} size={[56, 80, 48][i]} color={teams[t].color} />
              ))}
            </div>
            <strong>{teams[t].name}</strong>
            <span>{fmt(teams[t].score)}</span>
            <div class="podium-block" style={{ background: teamGradient(teams[t].color) }}>
              {[2, 1, 3][i]}
            </div>
          </div>
        ) : (
          <div key={i} class="podium-step" />
        ),
      )}
    </div>
  );
}
