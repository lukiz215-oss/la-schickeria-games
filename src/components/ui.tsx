import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { serverNow } from '../lib/firebase';
import { teamGradient, teamSolid } from '../lib/teams';
import type { Avatar as AvatarT, Player, Team } from '../lib/types';

export function Avatar({ avatar, size = 48, color, dim }: { avatar?: AvatarT; size?: number; color?: number; dim?: boolean }) {
  const ring = color === undefined ? 'var(--line)' : teamSolid(color);
  const style = { width: size, height: size, borderColor: ring, opacity: dim ? 0.4 : 1, fontSize: size * 0.55 };
  if (avatar?.kind === 'selfie') return <img class="avatar" style={style} src={avatar.value} alt="" />;
  return (
    <span class="avatar" style={style}>
      {avatar?.value ?? '🎩'}
    </span>
  );
}

export function TeamCard({ team, players, children, empty }: { team: Team; players: Record<string, Player>; children?: ComponentChildren; empty?: number }) {
  const members = Object.keys(team.members ?? {}).filter((u) => players[u]);
  return (
    <div class="team-card" style={{ background: teamGradient(team.color) }}>
      <div class="team-avatars">
        {members.map((u) => (
          <Avatar key={u} avatar={players[u].avatar} size={44} dim={!players[u].online} />
        ))}
        {Array.from({ length: empty ?? 0 }, (_, i) => (
          <span key={i} class="avatar empty" style={{ width: 44, height: 44 }} />
        ))}
      </div>
      <div class="team-text">
        <strong>{team.name}</strong>
        <span>{members.map((u) => players[u].name).join(' & ') || 'leer'}</span>
      </div>
      {children}
    </div>
  );
}

/** Rendert regelmäßig neu und liefert die Server-Zeit. */
export function useNow(intervalMs = 200) {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function secondsLeft(endsAt: number | null | undefined, now: number) {
  if (!endsAt) return null;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function TimerBar({ startedAt, endsAt, color }: { startedAt?: number | null; endsAt?: number | null; color?: string }) {
  const now = useNow(100);
  if (!endsAt || !startedAt) return <div class="timer-bar paused" />;
  const total = Math.max(1, endsAt - startedAt);
  const frac = Math.min(1, Math.max(0, (endsAt - now) / total));
  return (
    <div class="timer-bar">
      <div style={{ width: `${frac * 100}%`, background: color ?? 'var(--gold)' }} />
    </div>
  );
}

export function TimerRing({ startedAt, endsAt, size = 120 }: { startedAt?: number | null; endsAt?: number | null; size?: number }) {
  const now = useNow(100);
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  const total = endsAt && startedAt ? Math.max(1, endsAt - startedAt) : 1;
  const frac = endsAt ? Math.min(1, Math.max(0, (endsAt - now) / total)) : 1;
  const s = secondsLeft(endsAt, now);
  return (
    <svg class="timer-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--line)" stroke-width="4" fill="none" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke="var(--gold)"
        stroke-width="4"
        fill="none"
        stroke-linecap="round"
        stroke-dasharray={c}
        stroke-dashoffset={c * (1 - frac)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="50%" dy="0.35em" text-anchor="middle" fill="var(--text)" font-size={size * 0.32} font-weight="700">
        {s ?? '⏸'}
      </text>
    </svg>
  );
}

export function Button(props: { onClick?: () => void; children: ComponentChildren; variant?: 'gold' | 'grey' | 'red'; disabled?: boolean; small?: boolean }) {
  return (
    <button
      class={`btn ${props.variant ?? 'gold'} ${props.small ? 'small' : ''}`}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div class="segmented">
      {options.map((o) => (
        <button key={String(o.value)} class={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Logo({ size = 'small' }: { size?: 'small' | 'big' }) {
  return <img class={`logo ${size === 'small' ? 'small' : ''}`} src="./logo.png" alt="La Schickeria Games" />;
}

export const fmt = (n: number) => Math.round(n).toLocaleString('de-DE');
export const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(Math.abs(n))}` : '±0');
