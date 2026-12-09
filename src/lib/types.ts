// Datenmodell laut Systemskizze (rooms/{code}/...)

export type TeamSize = 1 | 2;
export type DrinkMode = 'alkohol' | 'alkoholfrei' | 'ersatz';

export type Phase =
  | 'setup'
  | 'lobby'
  | 'intro'
  | 'play'
  | 'reveal'
  | 'ranking'
  | 'wheelStake'
  | 'wheelSpin'
  | 'wheelResolve'
  | 'finaleIntro'
  | 'finalBet'
  | 'finalPlay'
  | 'finalReveal'
  | 'ceremony'
  | 'ended';

export interface Settings {
  teamSize: TeamSize;
  roundsBeforeFinale: 6 | 9 | 12 | 15;
  disabledWheelFields: string[];
  drinkCapPerFiveMin: number | null;
}

export interface Avatar {
  kind: 'emoji' | 'selfie';
  /** Emoji-Zeichen oder JPEG als Data-URL (128 x 128 px). */
  value: string;
}

export interface Player {
  name: string;
  avatar: Avatar;
  teamId: string | null;
  drinkMode: DrinkMode;
  online: boolean;
  joinedAt: number;
}

export interface Team {
  name: string;
  color: string;
  members: Record<string, true>;
  score: number;
}

export interface GameState {
  phase: Phase;
  round: number;
  gameId: string | null;
  startedAt: number | null;
  endsAt: number | null;
  paused: boolean;
  /** Öffentliche Spieldaten, niemals die Lösung vor der Auflösung. */
  publicData: unknown;
  finaleRequested: 'afterRound' | null;
}
