import type { FunctionComponent } from 'preact';
import type { Players, Settings, Teams } from '../lib/types';

/** Eingabe eines Teams für einen Schritt: gemeinsame Teamantwort `v` und/oder Einzelwerte pro Person in `p`. */
export interface TeamInput {
  v?: any;
  by?: string;
  locked?: boolean;
  at?: number;
  p?: Record<string, { v: any; done?: boolean }>;
}
export type Inputs = Record<string, TeamInput>;

export interface Ctx {
  teams: Teams;
  players: Players;
  settings: Settings;
  round: number;
  /** Teams, die in dieser Runde mitspielen (mindestens ein Mitglied). */
  teamIds: string[];
  /** Sudden-Death-Variante im Finale. */
  sudden?: boolean;
}

export interface Step {
  pub: any;
  secret?: any;
  /** Dauer dieses Schritts in Sekunden. */
  duration: number;
  /** Eigener Eingabe-Schlüssel (sonst r{Runde}). null = keine Eingaben in diesem Schritt. */
  inputKey?: string | null;
}

export interface Score {
  /** Teams von gut nach schlecht, Gleichstände in einer Gruppe. */
  order: string[][];
  /** Daten für die Auflösung auf Screen und Handy. */
  reveal: any;
  /** Zusätzliche Personen, die trinken. */
  extraDrinkers?: string[];
  /** Ein Satz für den Host, z. B. die Lösung. */
  summary: string;
}

export interface PlayerProps {
  pub: any;
  uid: string;
  teamId: string;
  input: TeamInput | null;
  players: Players;
  teams: Teams;
  setTeam: (v: any) => void;
  lock: () => void;
  setMine: (v: any, done?: boolean) => void;
  startedAt: number;
  endsAt: number | null;
}

export interface ScreenProps {
  pub: any;
  players: Players;
  teams: Teams;
  progress: Record<string, boolean>;
  startedAt: number;
  endsAt: number | null;
}

export interface RevealProps {
  pub: any;
  reveal: any;
  players: Players;
  teams: Teams;
  uid?: string;
  teamId?: string;
}

export interface GameDef {
  id: string;
  name: string;
  rule: string;
  icon: string;
  kind: 'estimate' | 'mini' | 'drei';
  /** Wann ein Team „fertig“ ist: Teamantwort eingeloggt, alle Personen fertig, oder beides. */
  mode: 'team' | 'person' | 'mixed' | 'none';
  /** Darf das Spiel vor Zeitablauf enden, wenn alle fertig sind? */
  earlyEnd?: boolean;
  setup(ctx: Ctx): Step;
  /** Weiterer Schritt nach Zeitablauf (Mehrschritt-Spiele). null = Spiel vorbei. */
  step?(ctx: Ctx, pub: any, secret: any, inputs: Inputs): Step | null;
  score(ctx: Ctx, pub: any, secret: any, inputs: Inputs): Score;
  Player: FunctionComponent<PlayerProps>;
  Screen: FunctionComponent<ScreenProps>;
  Reveal: FunctionComponent<RevealProps>;
}

/** Sortiert Teams nach einem Wert in Gruppen (kleiner = besser, wenn asc). */
export function rankBy(teamIds: string[], value: (id: string) => number | null, asc = true): string[][] {
  const withVal = teamIds.map((id) => ({ id, v: value(id) }));
  const valid = withVal.filter((x) => x.v !== null && Number.isFinite(x.v)) as { id: string; v: number }[];
  const invalid = withVal.filter((x) => x.v === null || !Number.isFinite(x.v as number)).map((x) => x.id);
  valid.sort((a, b) => (asc ? a.v - b.v : b.v - a.v));
  const groups: string[][] = [];
  let last: number | null = null;
  for (const x of valid) {
    if (last !== null && Math.abs(x.v - last) < 1e-9) groups[groups.length - 1].push(x.id);
    else groups.push([x.id]);
    last = x.v;
  }
  if (invalid.length) groups.push(invalid);
  return groups;
}

export const personValues = (input: TeamInput | undefined, members: string[]) =>
  members.map((u) => input?.p?.[u]).filter((x): x is { v: any; done?: boolean } => !!x && x.v !== undefined && x.v !== null);
