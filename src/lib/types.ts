// Datenmodell laut Systemskizze (rooms/{code}/...)

export type TeamSize = 1 | 2;
export type DrinkMode = 'alkohol' | 'alkoholfrei' | 'ersatz';
export type RoomStatus = 'lobby' | 'running' | 'ended';

export type Phase =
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

export type RoundCount = 6 | 9 | 12 | 15;

export interface Settings {
  teamSize: TeamSize;
  roundsBeforeFinale: RoundCount;
  drinkFields: boolean;
  /** Optionaler Name des Abends, z. B. „Lukas' Geburtstag“. */
  eventName?: string;
  /** true = Phasen schalten nach Zeit weiter; sonst entscheidet der Host. */
  auto?: boolean;
}

export interface Meta {
  hostUid: string;
  createdAt: number;
  status: RoomStatus;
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
  color: number;
  members?: Record<string, true>;
  score: number;
}

export interface GameState {
  phase: Phase;
  round: number;
}

export type Players = Record<string, Player>;
export type Teams = Record<string, Team>;
