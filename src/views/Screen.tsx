import QRCode from 'qrcode';
import { useEffect, useState } from 'preact/hooks';
import { GoldenBadge, Leaderboard, Podium, Reel } from '../components/game-ui';
import { Wheel } from '../components/Wheel';
import { Avatar, Button, Logo, TeamCard, TimerRing, fmt, signed } from '../components/ui';
import { membersOf } from '../game/common';
import { type RoomState, activeTeams } from '../game/engine';
import { GAMES } from '../game/index';
import { useDb, useUid, useWakeLock } from '../lib/hooks';
import { roomPath } from '../lib/room';
import { teamGradient } from '../lib/teams';
import type { Meta, Players, Settings, Teams } from '../lib/types';

export function Screen({ code }: { code?: string }) {
  const uid = useUid();
  useWakeLock();
  const [entry, setEntry] = useState('');
  if (!code)
    return (
      <main class="screen">
        <Logo size="big" />
        <h1>Big Screen koppeln</h1>
        <input
          class="code-input"
          inputMode="numeric"
          maxLength={4}
          placeholder="0000"
          value={entry}
          onInput={(e) => {
            const v = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 4);
            setEntry(v);
            if (v.length === 4) location.hash = `#/screen/${v}`;
          }}
        />
        <p class="hint">Den Code zeigt der Host auf seinem Handy.</p>
      </main>
    );
  if (!uid) return <main class="screen"><Logo size="big" /></main>;
  return <ScreenRoom code={code} />;
}

function ScreenRoom({ code }: { code: string }) {
  const meta = useDb<Meta>(roomPath(code, 'meta'));
  const settings = useDb<Settings>(roomPath(code, 'settings'));
  const state = useDb<RoomState>(roomPath(code, 'state'));
  const players = useDb<Players>(roomPath(code, 'players')) ?? {};
  const teams = useDb<Teams>(roomPath(code, 'teams')) ?? {};
  const progress = useDb<Record<string, boolean>>(roomPath(code, 'progress')) ?? {};
  const results = useDb<any>(state && ['reveal', 'ranking', 'wheel', 'wheelResolve', 'finalBet'].includes(state.phase) ? roomPath(code, `results/r${state.round}`) : null);
  const wheel = useDb<any>(state && ['wheel', 'wheelResolve'].includes(state.phase) ? roomPath(code, `wheel/r${state.round}`) : null);
  const drinks = useDb<Record<string, number>>(state?.phase === 'ceremony' ? roomPath(code, 'drinks') : null);

  if (meta === undefined || state === undefined) return <main class="screen"><Logo size="big" /></main>;
  if (meta === null)
    return (
      <main class="screen">
        <Logo size="big" />
        <p class="error">Spiel {code} nicht gefunden.</p>
        <Button onClick={() => (location.hash = '#/screen')}>Anderen Code eingeben</Button>
      </main>
    );
  return <ScreenView code={code} meta={meta} settings={settings ?? null} state={state} players={players} teams={teams} progress={progress} results={results} wheel={wheel} drinks={drinks} />;
}

export type ScreenData = {
  code: string;
  meta: Meta;
  settings: Settings | null;
  state: RoomState | null;
  players: Players;
  teams: Teams;
  progress: Record<string, boolean>;
  results?: any;
  wheel?: any;
  drinks?: Record<string, number> | null;
};

/** Reine Anzeige des Big Screens. Wird auch von der Demo mit Beispieldaten genutzt. */
export function ScreenView({ code, meta, settings, state, players, teams, progress, results, wheel, drinks }: ScreenData) {
  if (!state || state.phase === 'lobby' || meta.status === 'lobby') return <ScreenLobby code={code} players={players} teams={teams} settings={settings ?? null} />;

  const def = state.gameId ? GAMES[state.gameId] : null;
  const teamIds = activeTeams(teams, players);

  const body = (() => {
    switch (state.phase) {
      case 'intro':
        return (
          <div class="stage center">
            <p class="eyebrow">{state.final != null ? `Finalspiel ${state.final + 1} von 3` : `Runde ${state.round} von ${state.total}`}</p>
            <div class="game-icon huge">{def?.icon}</div>
            <h1 class="huge">{def?.name}</h1>
            <p class="rule">{def?.rule}</p>
            {state.golden && <GoldenBadge />}
          </div>
        );
      case 'play':
        if (!def) return null;
        return (
          <div class="stage">
            <div class="stage-top">
              <p class="eyebrow">
                {def.icon} {def.name}
              </p>
              <TimerRing startedAt={state.startedAt} endsAt={state.endsAt} size={110} />
            </div>
            <div class="stage-main">
              <def.Screen pub={state.pub} players={players} teams={teams} progress={progress} startedAt={state.startedAt ?? 0} endsAt={state.endsAt} />
            </div>
            {def.mode !== 'none' && <ProgressStrip teamIds={teamIds} teams={teams} players={players} progress={progress} />}
          </div>
        );
      case 'reveal':
        return (
          <div class="stage">
            <p class="eyebrow">
              Auflösung · {def?.name}
              {results?.golden ? ' · ★ doppelte Punkte' : ''}
            </p>
            {results && def && <def.Reveal pub={state.pub} reveal={results.reveal} players={players} teams={teams} />}
            {results && <PointsStrip results={results} teams={teams} players={players} />}
          </div>
        );
      case 'ranking':
        return (
          <div class="stage">
            <h1>Zwischenstand</h1>
            <Leaderboard teams={teams} players={players} deltas={results?.points} />
          </div>
        );
      case 'wheel': {
        const size = teamIds.length <= 2 ? 360 : teamIds.length <= 3 ? 320 : teamIds.length <= 4 ? 250 : 190;
        return (
          <div class="stage center">
            <h1>Glücksrad</h1>
            <p class="rule">Einsatz wählen und das Rad am Handy kräftig anschubsen.</p>
            <div class="wheels">
              {teamIds.map((t) => (
                <ScreenWheel key={t} t={t} teams={teams} w={wheel?.[t]} round={state.round} drinkFields={settings?.drinkFields ?? true} size={size} />
              ))}
            </div>
          </div>
        );
      }
      case 'wheelResolve': {
        const order: string[] = state.pub?.order ?? [];
        return (
          <div class="stage">
            <h1>Glücksrad</h1>
            <div class="reels">
              {order.map((t, i) => (
                <div key={t} class="reel-slot">
                  <strong>{teams[t]?.name}</strong>
                  <Reel outcome={wheel?.[t]?.result} drinkFields={settings?.drinkFields ?? true} delayMs={i * 3000} color={teams[t]?.color ?? 0} />
                </div>
              ))}
            </div>
          </div>
        );
      }
      case 'finaleIntro':
        return (
          <div class="stage center">
            <Logo size="big" />
            <h1 class="huge gold-text">FINALE</h1>
            <p class="rule">Drei Spiele. Vor jedem setzt jedes Team geheim 0 bis 100 % seiner Punkte.</p>
            <Leaderboard teams={teams} players={players} compact />
          </div>
        );
      case 'finalBet':
        return (
          <div class="stage center">
            <p class="eyebrow">Finalspiel {(state.final ?? 0) + 1} von 3</p>
            <h1>Setzt eure Punkte!</h1>
            <p class="rule">Geheim am Handy, 0 bis 100 %. Bestes Team verdoppelt den Einsatz, obere Hälfte behält ihn, untere Hälfte verliert ihn.</p>
            {state.gameId && <p class="rule">Nächstes Spiel: {GAMES[state.gameId]?.icon} {GAMES[state.gameId]?.name}</p>}
            {!state.gameId && <p class="rule">Das letzte Spiel wählt das Team auf dem letzten Platz.</p>}
            <ProgressStrip teamIds={teamIds} teams={teams} players={players} progress={progress} />
          </div>
        );
      case 'finalChoice':
        return (
          <div class="stage center">
            <h1>{teams[state.pub?.chooser]?.name} wählt das letzte Spiel</h1>
            <div class="options-row">
              {(state.pub?.options ?? []).map((id: string) => (
                <div key={id} class="game-option">
                  <span>{GAMES[id]?.icon}</span>
                  <strong>{GAMES[id]?.name}</strong>
                </div>
              ))}
            </div>
          </div>
        );
      case 'ceremony': {
        const top = drinks ? Object.entries(drinks).sort((a, b) => b[1] - a[1])[0] : null;
        return (
          <div class="stage center">
            <h1 class="gold-text">Siegerehrung</h1>
            {settings?.eventName && <p class="eyebrow">{settings.eventName}</p>}
            <Podium teams={teams} players={players} />
            <Leaderboard teams={teams} players={players} compact />
            {top && players[top[0]] && (
              <p class="rule">
                🍻 Durstigste Person: <Avatar avatar={players[top[0]].avatar} size={28} /> {players[top[0]].name} ({top[1]}×)
              </p>
            )}
          </div>
        );
      }
      default:
        return null;
    }
  })();

  return (
    <main class="big">
      {body}
      {state.paused && <div class="pause-overlay">⏸ Pause</div>}
      <footer class="big-foot">
        <img src="./logo.png" alt="" />
        <span>{settings?.eventName ? `${settings.eventName} · ` : ''}Spiel {code}</span>
      </footer>
    </main>
  );
}

function ScreenWheel({ t, teams, w, round, drinkFields, size }: { t: string; teams: Teams; w: any; round: number; drinkFields: boolean; size: number }) {
  const [done, setDone] = useState(false);
  return (
    <div class="wheel-slot">
      <strong>{teams[t]?.name}</strong>
      <Wheel drinkFields={drinkFields} outcome={w?.result} spin={w?.spin} seed={`${round}:${t}`} color={teams[t]?.color ?? 0} size={size} onDone={() => setDone(true)} />
      <span class="hint">{done && w?.result ? w.result.text : w?.spin ? 'dreht …' : w?.stake != null ? `Einsatz ${w.stake} · bereit` : 'wählt den Einsatz …'}</span>
    </div>
  );
}

function ScreenLobby({ code, players, teams, settings }: { code: string; players: Players; teams: Teams; settings: Settings | null }) {
  const [qr, setQr] = useState('');
  const join = `${location.origin}${location.pathname}#/join/${code}`;
  useEffect(() => {
    QRCode.toDataURL(join, { margin: 1, width: 560 }).then(setQr);
  }, [join]);
  const teamIds = activeTeams(teams, players);
  const loose = Object.keys(players).filter((u) => !players[u].teamId || !teams[players[u].teamId!]);
  return (
    <main class="big lobby">
      <div class="lobby-top">
        <div class="lobby-brand">
          <Logo size="big" />
          {settings?.eventName && <h1 class="event-title">{settings.eventName}</h1>}
        </div>
        <div class="join-box">
          {qr && <img class="qr" src={qr} alt={`QR-Code für Spiel ${code}`} />}
          <div>
            <p class="eyebrow">Mitspielen</p>
            <p class="code">{code}</p>
            <p class="hint">{location.host}{location.pathname} öffnen und Code eingeben</p>
          </div>
        </div>
      </div>
      <div class="lobby-teams">
        {teamIds.map((t) => (
          <TeamCard key={t} team={teams[t]} players={players} empty={settings?.teamSize === 2 ? 2 - membersOf(teams, players, t).length : 0} />
        ))}
        {loose.map((u) => (
          <div key={u} class="loose">
            <Avatar avatar={players[u].avatar} size={56} />
            <span>{players[u].name}</span>
          </div>
        ))}
      </div>
      {Object.keys(players).length === 0 && <p class="rule center">Scannt den QR-Code mit der Handykamera.</p>}
    </main>
  );
}

function ProgressStrip({ teamIds, teams, players, progress }: { teamIds: string[]; teams: Teams; players: Players; progress: Record<string, boolean> }) {
  const done = teamIds.filter((t) => progress[t]).length;
  return (
    <div class="progress-strip">
      <span>
        {done} von {teamIds.length} fertig
      </span>
      {teamIds.map((t) => (
        <span key={t} class={`progress-team ${progress[t] ? 'done' : ''}`}>
          {membersOf(teams, players, t).map((u) => (
            <Avatar key={u} avatar={players[u].avatar} size={40} color={teams[t].color} dim={!progress[t]} />
          ))}
        </span>
      ))}
    </div>
  );
}

function PointsStrip({ results, teams, players }: { results: any; teams: Teams; players: Players }) {
  const drinkers: string[] = Array.from(new Set(results.drinkers ?? []));
  return (
    <div class="points-strip">
      {Object.entries(results.points ?? {})
        .sort((a: any, b: any) => b[1] - a[1])
        .map(([t, p]: any) => (
          <span key={t} class="points-chip" style={{ background: teamGradient(teams[t]?.color ?? 0) }}>
            {teams[t]?.name} <strong>{signed(p)}</strong>
            {results.bets && <small> (Einsatz {fmt(results.bets[t] ?? 0)})</small>}
          </span>
        ))}
      {drinkers.length > 0 && (
        <p class="drinkers">
          🥃 Es trinken:{' '}
          {drinkers.map((u) => (
            <span key={u} class="chip">
              <Avatar avatar={players[u]?.avatar} size={24} /> {players[u]?.name}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
