import { ref, update } from 'firebase/database';
import { db, serverNow } from '../lib/firebase';
import type { Players, Settings, Teams } from '../lib/types';
import { membersOf } from './common';
import { GAMES, OTHER_GAMES } from './index';
import type { Ctx, GameDef, Inputs, Step } from './types';
import { type WheelOutcome, resolveOne, spinMs } from './wheel';

export interface RoomState {
  phase: string;
  round: number;
  total: number;
  gameId: string | null;
  inputKey: string | null;
  startedAt: number | null;
  endsAt: number | null;
  paused?: boolean;
  remaining?: number | null;
  span?: number | null;
  pub?: any;
  final?: number | null;
  finaleRequested?: boolean;
  golden?: boolean;
}

export interface HostData {
  code: string;
  state: RoomState;
  settings: Settings;
  plan: string[];
  players: Players;
  teams: Teams;
  secret: any;
  inputs: Inputs;
  wheel: Record<string, { stake?: number; spin?: number | boolean; result?: WheelOutcome }>;
  bets: Record<string, number>;
  drinks: Record<string, number>;
}

export const DUR = { intro: 6, reveal: 12, ranking: 7, wheel: 25, finaleIntro: 8, finalBet: 25, finalChoice: 20 };

/** Dauer einer Zwischenphase: Im Host-Modus (Standard) gibt es keinen Timer, der Host drückt „Weiter“. */
const hold = (d: HostData, secs: number) => (d.settings?.auto ? secs : null);
export const FINALS = ['schaetzen', 'drei', null] as const;

export const activeTeams = (teams: Teams, players: Players) =>
  Object.keys(teams ?? {}).filter((t) => membersOf(teams, players, t).length > 0);

const ctxOf = (d: HostData): Ctx => ({
  teams: d.teams ?? {},
  players: d.players ?? {},
  settings: d.settings,
  round: d.state.round,
  teamIds: activeTeams(d.teams, d.players),
  sudden: d.state.final === 1,
});

/** Firebase verbietet `undefined`; JSON entfernt solche Felder. Leere Listen speichert Firebase gar nicht, daher lesen Spiele sie mit `?? []`. */
const clean = (patch: Record<string, unknown>) => JSON.parse(JSON.stringify(patch, (_k, v) => (v === undefined ? null : v)));
const write = (d: HostData, patch: Record<string, unknown>) => update(ref(db, `rooms/${d.code}`), clean(patch));

function stateFor(d: HostData, s: Partial<RoomState>, duration: number | null): Record<string, unknown> {
  const now = serverNow();
  const next: RoomState = {
    ...d.state,
    ...s,
    startedAt: now,
    endsAt: duration === null ? null : now + duration * 1000,
    paused: false,
    remaining: null,
  };
  return { state: next };
}

/** Setzt absolute Zeitpunkte für Spiele, die mit Server-Zeit arbeiten. */
function withTimes(pub: any, start: number) {
  if (!pub) return pub;
  const p = { ...pub };
  if (p.goAtOffset) {
    p.goAt = start + p.goAtOffset;
    p.stopAt = p.goAt + p.tapSeconds * 1000;
  }
  if (p.greenDelay) p.greenAt = start + p.greenDelay;
  if (p.showMs) p.hideAt = start + p.showMs;
  return p;
}

const isGolden = (round: number, total: number) => round > total / 3 && round % 3 === 0;

// ---------- Übergänge ----------

export function startIntro(d: HostData, round: number) {
  const gameId = d.plan[round - 1];
  return write(d, stateFor(d, { phase: 'intro', round, gameId, pub: null, inputKey: null, final: null, golden: isGolden(round, d.state.total) }, hold(d, DUR.intro)));
}

function applyStep(d: HostData, step: Step, def: GameDef) {
  const now = serverNow();
  const key = step.inputKey === undefined ? (d.state.final != null ? `f${d.state.final}` : `r${d.state.round}`) : step.inputKey;
  return write(d, {
    ...stateFor(d, { phase: 'play', pub: withTimes(step.pub, now), inputKey: key }, step.duration),
    'secret/game': step.secret ?? d.secret?.game ?? null,
    progress: null,
    [`log/${now}`]: `${def.id}: Schritt`,
  });
}

export function beginGame(d: HostData) {
  const def = GAMES[d.state.gameId ?? ''];
  if (!def) return nextRound(d);
  return applyStep(d, def.setup(ctxOf(d)), def);
}

const POINTS = { estimate: [300, 200, 100, 50], mini: [200, 150, 100, 50] };

export function finishPlay(d: HostData) {
  const def = GAMES[d.state.gameId ?? ''];
  if (!def) return nextRound(d);
  const ctx = ctxOf(d);
  if (def.step) {
    const next = def.step(ctx, d.state.pub, d.secret?.game, d.inputs ?? {});
    if (next) return applyStep(d, next, def);
  }
  const res = def.score(ctx, d.state.pub, d.secret?.game, d.inputs ?? {});
  const order = res.order.map((g) => g.filter((t) => ctx.teamIds.includes(t))).filter((g) => g.length);
  const missing = ctx.teamIds.filter((t) => !order.flat().includes(t));
  if (missing.length) order.push(missing);

  const G = order.length;
  const points: Record<string, number> = {};
  const final = d.state.final;
  const bets: Record<string, number> = d.secret?.bets ?? {};
  order.forEach((group, g) => {
    for (const t of group) {
      if (final != null) {
        const bet = bets[t] ?? 0;
        points[t] = G === 1 ? 0 : g === 0 ? bet : g < G / 2 ? 0 : -bet;
      } else {
        let p: number;
        if (G > 1 && g === G - 1) p = 0;
        else if (def.kind === 'drei') p = Math.max(100, 500 - 100 * g);
        else {
          const table = POINTS[def.kind === 'estimate' ? 'estimate' : 'mini'];
          p = table[Math.min(g, table.length - 1)];
        }
        points[t] = d.state.golden ? p * 2 : p;
      }
    }
  });
  const losers = G > 1 ? order[G - 1] : [];
  const drinkers = [...losers.flatMap((t) => membersOf(ctx.teams, ctx.players, t)), ...(res.extraDrinkers ?? [])];

  const patch: Record<string, unknown> = {};
  for (const [t, p] of Object.entries(points)) patch[`teams/${t}/score`] = (ctx.teams[t]?.score ?? 0) + p;
  const drinkCount: Record<string, number> = {};
  drinkers.forEach((u) => (drinkCount[u] = (drinkCount[u] ?? 0) + 1));
  for (const [u, n] of Object.entries(drinkCount)) patch[`drinks/${u}`] = (d.drinks?.[u] ?? 0) + n;
  patch[`results/r${d.state.round}`] = {
    gameId: def.id,
    order,
    points,
    reveal: res.reveal ?? null,
    drinkers,
    summary: res.summary,
    golden: !!d.state.golden,
    bets: final != null ? bets : null,
  };
  return write(d, { ...patch, ...stateFor(d, { phase: 'reveal', inputKey: null }, hold(d, DUR.reveal)), progress: null });
}

export function afterReveal(d: HostData) {
  const f = d.state.final;
  if (f != null) return f < 2 ? startBet(d, f + 1) : ceremony(d);
  return write(d, stateFor(d, { phase: 'ranking', pub: null }, hold(d, DUR.ranking)));
}

export function startWheel(d: HostData) {
  return write(d, { ...stateFor(d, { phase: 'wheel', pub: null, inputKey: null }, null), [`wheel/r${d.state.round}`]: null, progress: null });
}

/**
 * Wertet jedes Rad aus, sobald das Team es angeschubst hat. Mit `forceRest` dreht der Host
 * die Räder der Teams, die noch nicht angeschubst haben.
 */
export function resolveSpins(d: HostData, forceRest = false) {
  const ctx = ctxOf(d);
  const todo = ctx.teamIds.filter((t) => !d.wheel?.[t]?.result && (d.wheel?.[t]?.spin || forceRest));
  if (!todo.length) return Promise.resolve();
  const scores: Record<string, number> = Object.fromEntries(ctx.teamIds.map((t) => [t, ctx.teams[t]?.score ?? 0]));
  const patch: Record<string, unknown> = {};
  const drinkCount: Record<string, number> = {};
  const now = serverNow();
  for (const t of todo) {
    const o = resolveOne(ctx.teams, ctx.players, ctx.teamIds, scores, t, Number(d.wheel?.[t]?.stake ?? 0), d.settings.drinkFields);
    if (!d.wheel?.[t]?.spin) patch[`wheel/r${d.state.round}/${t}/spin`] = 6;
    patch[`wheel/r${d.state.round}/${t}/result`] = { ...o, at: now };
    o.drinkers.forEach((u) => (drinkCount[u] = (drinkCount[u] ?? 0) + 1));
  }
  for (const t of ctx.teamIds) if (scores[t] !== (ctx.teams[t]?.score ?? 0)) patch[`teams/${t}/score`] = scores[t];
  for (const [u, n] of Object.entries(drinkCount)) patch[`drinks/${u}`] = (d.drinks?.[u] ?? 0) + n;
  return write(d, patch);
}

/** Sind alle Räder fertig gedreht (inkl. Animation)? */
function wheelsSettled(d: HostData) {
  const ctx = ctxOf(d);
  return ctx.teamIds.every((t) => {
    const w = d.wheel?.[t];
    return w?.result?.at != null && serverNow() > w.result.at + spinMs(w.result, Number(w.spin) || 6) + 1500;
  });
}

export function nextRound(d: HostData) {
  if (d.state.finaleRequested || d.state.round >= d.state.total) return write(d, stateFor(d, { phase: 'finaleIntro', pub: null, gameId: null, inputKey: null }, hold(d, DUR.finaleIntro)));
  return startIntro(d, d.state.round + 1);
}

export function startFinaleNow(d: HostData) {
  return write(d, { ...stateFor(d, { phase: 'finaleIntro', pub: null, gameId: null, inputKey: null, finaleRequested: true }, hold(d, DUR.finaleIntro)), progress: null });
}

export function startBet(d: HostData, f: number) {
  return write(d, {
    ...stateFor(d, { phase: 'finalBet', final: f, round: 100 + f, gameId: FINALS[f], pub: { final: f }, inputKey: null, golden: false }, hold(d, DUR.finalBet)),
    [`bets/f${f}`]: null,
    'secret/bets': null,
    progress: null,
  });
}

export function finishBet(d: HostData) {
  const ctx = ctxOf(d);
  const amounts: Record<string, number> = {};
  const pcts: Record<string, number> = {};
  for (const t of ctx.teamIds) {
    const pct = Math.min(100, Math.max(0, Number(d.bets?.[t] ?? 0)));
    pcts[t] = pct;
    amounts[t] = Math.round((Math.max(0, ctx.teams[t]?.score ?? 0) * pct) / 100);
  }
  const f = d.state.final ?? 0;
  const patch: Record<string, unknown> = { 'secret/bets': amounts, 'secret/betPcts': pcts };
  if (f === 2) {
    const ranked = [...ctx.teamIds].sort((a, b) => (ctx.teams[a]?.score ?? 0) - (ctx.teams[b]?.score ?? 0));
    const options = [...OTHER_GAMES].sort(() => Math.random() - 0.5).slice(0, 3);
    return write(d, {
      ...patch,
      ...stateFor(d, { phase: 'finalChoice', pub: { final: 2, options, chooser: ranked[0] }, inputKey: 'f2choice' }, DUR.finalChoice),
    });
  }
  return write(d, { ...patch, ...stateFor(d, { phase: 'intro', pub: null, inputKey: null }, hold(d, DUR.intro)) });
}

export function finishChoice(d: HostData) {
  const { options, chooser } = d.state.pub;
  const pickId = d.inputs?.[chooser]?.v;
  const gameId = options.includes(pickId) ? pickId : options[Math.floor(Math.random() * options.length)];
  return write(d, stateFor(d, { phase: 'intro', gameId, pub: null, inputKey: null }, hold(d, DUR.intro)));
}

export function ceremony(d: HostData) {
  return write(d, { ...stateFor(d, { phase: 'ceremony', pub: null, inputKey: null }, null), progress: null });
}

/** Läuft der Timer ab (oder drückt der Host „Weiter“), geht es hiermit in die nächste Phase. */
export function advance(d: HostData) {
  switch (d.state.phase) {
    case 'intro':
      return beginGame(d);
    case 'play':
      return finishPlay(d);
    case 'reveal':
      return afterReveal(d);
    case 'ranking':
      return startWheel(d);
    case 'wheel': {
      const ids = activeTeams(d.teams, d.players);
      return ids.some((t) => !d.wheel?.[t]?.result) ? resolveSpins(d, true) : nextRound(d);
    }
    case 'wheelResolve':
      return nextRound(d);
    case 'finaleIntro':
      return startBet(d, 0);
    case 'finalBet':
      return finishBet(d);
    case 'finalChoice':
      return finishChoice(d);
    default:
      return Promise.resolve();
  }
}

/** Runde ohne Punkte beenden. */
export function skipRound(d: HostData) {
  if (d.state.final != null) return d.state.final < 2 ? startBet(d, d.state.final + 1) : ceremony(d);
  return nextRound(d);
}

export function pause(d: HostData) {
  if (d.state.paused || !d.state.endsAt) return Promise.resolve();
  return write(d, {
    'state/paused': true,
    'state/remaining': Math.max(0, d.state.endsAt - serverNow()),
    'state/span': d.state.endsAt - (d.state.startedAt ?? d.state.endsAt),
    'state/endsAt': null,
  });
}

export function resume(d: HostData) {
  if (!d.state.paused) return Promise.resolve();
  const now = serverNow();
  const rem = d.state.remaining ?? 5000;
  const span = Math.max(rem, d.state.span ?? rem);
  return write(d, { 'state/paused': false, 'state/remaining': null, 'state/endsAt': now + rem, 'state/startedAt': now + rem - span });
}

export function adjustScore(d: HostData, teamId: string, delta: number) {
  return write(d, { [`teams/${teamId}/score`]: (d.teams?.[teamId]?.score ?? 0) + delta, [`log/${serverNow()}`]: `Korrektur ${teamId} ${delta}` });
}

/** Sind alle Teams fertig, sodass die Phase vorzeitig enden darf? */
export function allDone(d: HostData): boolean {
  const ctx = ctxOf(d);
  if (!ctx.teamIds.length) return false;
  const s = d.state;
  if (s.phase === 'wheel') return !!d.settings?.auto && wheelsSettled(d);
  if (s.phase === 'finalBet') return ctx.teamIds.every((t) => d.bets?.[t] !== undefined);
  if (s.phase === 'finalChoice') return d.inputs?.[s.pub?.chooser]?.v !== undefined;
  if (s.phase !== 'play') return false;
  const def = GAMES[s.gameId ?? ''];
  if (!def?.earlyEnd) return false;
  return ctx.teamIds.every((t) => teamDone(def, d, t));
}

export function teamDone(def: GameDef, d: HostData, t: string) {
  const inp = d.inputs?.[t];
  const members = membersOf(d.teams, d.players, t);
  const persons = members.every((u) => inp?.p?.[u]?.done);
  if (def.mode === 'team') return !!inp?.locked;
  if (def.mode === 'person') return persons;
  if (def.mode === 'mixed') return !!inp?.locked && persons;
  return false;
}

export function progressOf(d: HostData): Record<string, boolean> {
  const ctx = ctxOf(d);
  const s = d.state;
  const out: Record<string, boolean> = {};
  for (const t of ctx.teamIds) {
    if (s.phase === 'wheel') out[t] = !!d.wheel?.[t]?.result;
    else if (s.phase === 'finalBet') out[t] = d.bets?.[t] !== undefined;
    else if (s.phase === 'play') {
      const def = GAMES[s.gameId ?? ''];
      out[t] = def ? teamDone(def, d, t) : false;
    }
  }
  return out;
}
