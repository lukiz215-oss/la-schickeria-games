import { SelfieCamera } from '../components/SelfieCamera';
import { Wheel } from '../components/Wheel';
import { type WheelOutcome, clampStake, spinMs } from '../game/wheel';
import { GameInfo } from '../components/GameInfo';
import { ref, serverTimestamp, set, update } from 'firebase/database';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { GoldenBadge, Leaderboard, PHASE_LABEL, Reel } from '../components/game-ui';
import { Avatar, Button, Logo, TeamCard, TimerBar, fmt, signed, useNow } from '../components/ui';
import { DARES } from '../game/catalog';
import { membersOf } from '../game/common';
import type { RoomState } from '../game/engine';
import { GAMES } from '../game/index';
import type { TeamInput } from '../game/types';
import { EMOJIS } from '../lib/avatar';
import { db } from '../lib/firebase';
import { useDb, useUid } from '../lib/hooks';
import { createTeam, ensureSoloTeam, goOnline, joinTeam, lookupRoom, roomPath, saveProfile } from '../lib/room';
import { teamGradient, teamSolid } from '../lib/teams';
import type { Avatar as AvatarT, DrinkMode, Meta, Player, Players, Settings, Teams } from '../lib/types';

const LAST_CODE = 'schickeria.lastCode';

export function Play({ code: routeCode }: { code?: string }) {
  const uid = useUid();
  const [code, setCode] = useState<string | null>(routeCode ?? null);
  useEffect(() => {
    if (routeCode) setCode(routeCode);
  }, [routeCode]);
  if (!uid) return <Loading />;
  if (!code) return <JoinCode onJoin={(c) => { localStorage.setItem(LAST_CODE, c); location.hash = `#/join/${c}`; setCode(c); }} />;
  return <InRoom code={code} uid={uid} onLeave={() => { location.hash = '#/play'; setCode(null); }} />;
}

function Loading() {
  return (
    <main class="screen">
      <Logo />
      <p class="hint">Verbinde …</p>
    </main>
  );
}

function JoinCode({ onJoin }: { onJoin: (code: string) => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const last = localStorage.getItem(LAST_CODE);
  const go = async (c: string) => {
    setBusy(true);
    setErr('');
    try {
      const r = await lookupRoom(c);
      if (r === 'missing') setErr('Spiel nicht gefunden. Code prüfen.');
      else onJoin(c);
    } catch {
      setErr('Keine Verbindung. Bitte nochmal versuchen.');
    }
    setBusy(false);
  };
  return (
    <main class="screen">
      <Logo />
      <h1>Mitspielen</h1>
      <p class="hint">Code vom großen Bildschirm eingeben oder den QR-Code mit der Kamera scannen.</p>
      <input
        class="code-input"
        inputMode="numeric"
        maxLength={4}
        value={code}
        placeholder="0000"
        onInput={(e) => {
          const v = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 4);
          setCode(v);
          if (v.length === 4) go(v);
        }}
      />
      {err && <p class="error">{err}</p>}
      <Button disabled={code.length !== 4 || busy} onClick={() => go(code)}>
        {busy ? 'Suche …' : 'Beitreten'}
      </Button>
      <a class="ds-link" href="#/datenschutz">Datenschutz</a>
      {last && last !== code && (
        <Button variant="grey" onClick={() => go(last)}>
          Zurück zu Spiel {last}
        </Button>
      )}
    </main>
  );
}

function InRoom({ code, uid, onLeave }: { code: string; uid: string; onLeave: () => void }) {
  const meta = useDb<Meta>(roomPath(code, 'meta'));
  const settings = useDb<Settings>(roomPath(code, 'settings'));
  const players = useDb<Players>(roomPath(code, 'players'));
  const teams = useDb<Teams>(roomPath(code, 'teams'));
  const state = useDb<RoomState>(roomPath(code, 'state'));
  const me = players?.[uid];
  const [editing, setEditing] = useState(false);
  const [wasIn, setWasIn] = useState(false);

  useEffect(() => {
    localStorage.setItem(LAST_CODE, code);
  }, [code]);
  useEffect(() => {
    if (me) {
      setWasIn(true);
      goOnline(code, uid);
    }
  }, [!!me]);

  if (meta === undefined || settings === undefined || players === undefined) return <Loading />;
  if (meta === null)
    return (
      <main class="screen">
        <Logo />
        <p class="error">Spiel {code} gibt es nicht (mehr).</p>
        <Button onClick={onLeave}>Anderen Code eingeben</Button>
      </main>
    );
  if (!me && wasIn)
    return (
      <main class="screen">
        <Logo />
        <p class="error">Du wurdest vom Host aus dem Spiel genommen.</p>
        <Button onClick={() => setWasIn(false)}>Neu beitreten</Button>
      </main>
    );
  if (!me || editing) {
    if (meta.status !== 'lobby' && !me)
      return (
        <main class="screen">
          <Logo />
          <p class="error">Das Spiel läuft schon. Neue Spieler können nur in der Lobby beitreten.</p>
          <Button onClick={onLeave}>Zurück</Button>
        </main>
      );
    return <Profile code={code} me={me} teamSize={settings?.teamSize ?? 1} onDone={() => setEditing(false)} />;
  }
  const teamId = me.teamId && teams?.[me.teamId] ? me.teamId : null;
  if (!teamId && meta.status === 'lobby' && settings?.teamSize === 2) return <TeamPicker code={code} teams={teams ?? {}} players={players ?? {}} />;
  if (!state || state.phase === 'lobby' || !teamId)
    return <Lobby code={code} uid={uid} me={me} teams={teams ?? {}} players={players ?? {}} teamId={teamId} teamSize={settings?.teamSize ?? 1} eventName={settings?.eventName} onEdit={meta.status === 'lobby' ? () => setEditing(true) : undefined} />;
  return <Game code={code} uid={uid} me={me} teamId={teamId} teams={teams ?? {}} players={players ?? {}} state={state} settings={settings!} />;
}

// ---------- Profil ----------

const DRINK_MODES: { id: DrinkMode; label: string; icon: string }[] = [
  { id: 'alkohol', label: 'Mit Alkohol', icon: '🍺' },
  { id: 'alkoholfrei', label: 'Alkoholfrei', icon: '🧃' },
  { id: 'ersatz', label: 'Ersatzaufgaben', icon: '💪' },
];

function Profile({ code, me, teamSize, onDone }: { code: string; me?: Player; teamSize: number; onDone: () => void }) {
  const [name, setName] = useState(me?.name ?? '');
  const [avatar, setAvatar] = useState<AvatarT>(me?.avatar ?? { kind: 'emoji', value: EMOJIS[Math.floor(Math.random() * EMOJIS.length)] });
  const [drink, setDrink] = useState<DrinkMode>(me?.drinkMode ?? 'alkohol');
  const [pickEmoji, setPickEmoji] = useState(false);
  const [cam, setCam] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      await saveProfile(code, { name, avatar, drinkMode: drink });
      if (teamSize === 1) await ensureSoloTeam(code, name.trim().slice(0, 16));
      onDone();
    } catch (e) {
      setErr('Speichern hat nicht geklappt. Bitte nochmal.');
      console.error(e);
    }
    setBusy(false);
  };
  return (
    <main class="page">
      <Logo />
      <h1>Dein Profil</h1>
      <button class="profile-avatar" onClick={() => setCam(true)} aria-label="Selfie aufnehmen">
        <Avatar avatar={avatar} size={112} />
      </button>
      {cam && <SelfieCamera onClose={() => setCam(false)} onShot={(v) => { setAvatar({ kind: 'selfie', value: v }); setCam(false); setPickEmoji(false); }} />}
      <div class="choice-row">
        <Button variant="grey" small onClick={() => setCam(true)}>
          📷 Selfie
        </Button>
        <Button variant="grey" small onClick={() => setPickEmoji(!pickEmoji)}>
          😎 Emoji
        </Button>
      </div>
      {pickEmoji && (
        <div class="emoji-grid">
          {EMOJIS.map((e) => (
            <button key={e} class={avatar.value === e ? 'on' : ''} onClick={() => { setAvatar({ kind: 'emoji', value: e }); setPickEmoji(false); }}>
              {e}
            </button>
          ))}
        </div>
      )}
      <input class="text-input" placeholder="Dein Spielername" maxLength={16} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
      <p class="label">Wie trinkst du heute?</p>
      <div class="tiles">
        {DRINK_MODES.map((m) => (
          <button key={m.id} class={drink === m.id ? 'on' : ''} onClick={() => setDrink(m.id)}>
            <span>{m.icon}</span>
            {m.label}
          </button>
        ))}
      </div>
      {err && <p class="error">{err}</p>}
      <Button disabled={!name.trim() || busy} onClick={save}>
        {busy ? 'Speichere …' : me ? 'Speichern' : 'Weiter'}
      </Button>
    </main>
  );
}

// ---------- Team wählen (2er-Teams) ----------

function TeamPicker({ code, teams, players }: { code: string; teams: Teams; players: Players }) {
  const [msg, setMsg] = useState('');
  const open = Object.entries(teams).filter(([id]) => membersOf(teams, players, id).length < 2);
  return (
    <main class="page">
      <Logo />
      <h1>Dein Team</h1>
      <p class="hint">Gründe ein Team oder tritt einem offenen Team bei. Der Host kann später noch mischen.</p>
      <Button onClick={() => createTeam(code)}>＋ Neues Team gründen</Button>
      {open.map(([id, t]) => (
        <button
          key={id}
          class="team-pick"
          onClick={async () => {
            const ok = await joinTeam(code, id, 2);
            if (!ok) setMsg('Das Team ist inzwischen voll.');
          }}
        >
          <TeamCard team={t} players={players} empty={2 - membersOf(teams, players, id).length} />
        </button>
      ))}
      {msg && <p class="error">{msg}</p>}
    </main>
  );
}

// ---------- Lobby ----------

function Lobby({ code, uid, me, teams, players, teamId, teamSize, onEdit, eventName }: { code: string; uid: string; me: Player; teams: Teams; players: Players; teamId: string | null; teamSize: number; onEdit?: () => void; eventName?: string }) {
  const team = teamId ? teams[teamId] : null;
  return (
    <main class="page" style={team ? { '--team': teamSolid(team.color) } : undefined}>
      <Logo />
      <div class="profile-avatar">
        <Avatar avatar={me.avatar} size={112} color={team?.color} />
      </div>
      <h1>{me.name}</h1>
      {team && <TeamCard team={team} players={players} empty={teamSize === 2 ? Math.max(0, 2 - membersOf(teams, players, teamId!).length) : 0} />}
      {eventName && <p class="eyebrow">{eventName}</p>}
      <p class="hint">Spiel {code} · Warte auf den Host …</p>
      {onEdit && (
        <Button variant="grey" small onClick={onEdit}>
          Profil ändern
        </Button>
      )}
      {teamId && teamId !== uid && onEdit && (
        <Button variant="grey" small onClick={() => createTeam(code)}>
          Team wechseln
        </Button>
      )}
    </main>
  );
}

// ---------- Spiel ----------

function drinkText(mode: DrinkMode, seed: number) {
  if (mode === 'alkohol') return 'Trink einen Schluck!';
  if (mode === 'alkoholfrei') return 'Ein Schluck von deinem alkoholfreien Drink!';
  return DARES[seed % DARES.length];
}

function DrinkCard({ me, seed }: { me: Player; seed: number }) {
  return (
    <div class="drink-card">
      <span>🥃</span>
      <strong>Du trinkst!</strong>
      <p>{drinkText(me.drinkMode, seed)}</p>
    </div>
  );
}

function Game({ code, uid, me, teamId, teams, players, state, settings }: { code: string; uid: string; me: Player; teamId: string; teams: Teams; players: Players; state: RoomState; settings: Settings }) {
  const team = teams[teamId];
  const def = state.gameId ? GAMES[state.gameId] : null;
  const results = useDb<any>(['reveal', 'ranking', 'wheel', 'wheelResolve', 'finalBet', 'finaleIntro', 'ceremony'].includes(state.phase) ? roomPath(code, `results/r${state.round}`) : null);
  const input = useDb<TeamInput>(state.inputKey ? roomPath(code, `inputs/${state.inputKey}/${teamId}`) : null);
  const wheel = useDb<any>(['wheel', 'wheelResolve'].includes(state.phase) ? roomPath(code, `wheel/r${state.round}/${teamId}`) : null);
  const bet = useDb<number>(state.phase === 'finalBet' ? roomPath(code, `bets/f${state.final}/${teamId}`) : null);
  const drinks = useDb<Record<string, number>>(state.phase === 'ceremony' ? roomPath(code, 'drinks') : null);

  const base = roomPath(code, `inputs/${state.inputKey}/${teamId}`);
  const setTeam = (v: any) => update(ref(db, base), { v, by: uid, at: serverTimestamp() }).catch(() => undefined);
  const lock = () => update(ref(db, base), { locked: true, at: serverTimestamp() }).catch(() => undefined);
  const setMine = (v: any, done?: boolean) => set(ref(db, `${base}/p/${uid}`), { v, done: !!done }).catch(() => undefined);

  const color = teamSolid(team.color);
  const body = (() => {
    switch (state.phase) {
      case 'intro':
        return (
          <div class="play-body center">
            {state.final != null && <p class="eyebrow">Finalspiel {state.final + 1} von 3</p>}
            {state.final == null && <p class="eyebrow">Runde {state.round} von {state.total}</p>}
            <div class="game-icon">{def?.icon}</div>
            <h1>{def?.name} {def && <GameInfo id={def.id} />}</h1>
            <p>{def?.rule}</p>
            {state.golden && <GoldenBadge />}
          </div>
        );
      case 'play':
        if (!def) return null;
        return (
          <>
            <TimerBar startedAt={state.startedAt} endsAt={state.endsAt} color={color} />
            <def.Player
              key={state.inputKey ?? 'x'}
              pub={state.pub}
              uid={uid}
              teamId={teamId}
              input={input ?? null}
              players={players}
              teams={teams}
              setTeam={setTeam}
              lock={lock}
              setMine={setMine}
              startedAt={state.startedAt ?? 0}
              endsAt={state.endsAt}
            />
          </>
        );
      case 'reveal': {
        if (!results) return <Waiting />;
        const pts = results.points?.[teamId] ?? 0;
        const gi = (results.order as string[][]).findIndex((g) => g.includes(teamId));
        const place = (results.order as string[][]).slice(0, Math.max(0, gi)).reduce((n, g) => n + g.length, 0) + 1;
        const totalTeams = (results.order as string[][]).flat().length;
        const drinking = (results.drinkers ?? []).filter((u: string) => u === uid).length;
        return (
          <div class="play-body center">
            <p class="eyebrow">{def?.name}</p>
            <div class="big-delta">{signed(pts)}</div>
            <p>Platz {place} von {totalTeams}</p>
            {results.bets && <p class="hint">Euer Einsatz: {fmt(results.bets[teamId] ?? 0)} Punkte</p>}
            {drinking > 0 && <DrinkCard me={me} seed={state.round + drinking} />}
            {def && <def.Reveal pub={state.pub} reveal={results.reveal} players={players} teams={teams} uid={uid} teamId={teamId} />}
          </div>
        );
      }
      case 'ranking':
        return (
          <div class="play-body">
            <h2>Rangliste</h2>
            <Leaderboard teams={teams} players={players} deltas={results?.points} highlight={teamId} compact />
          </div>
        );
      case 'wheel':
        return <WheelStake code={code} round={state.round} teamId={teamId} score={team.score ?? 0} wheel={wheel} settings={settings} me={me} uid={uid} color={team.color} />;
      case 'wheelResolve': {
        const order: string[] = state.pub?.order ?? [];
        const idx = order.indexOf(teamId);
        const o = wheel?.result;
        return (
          <div class="play-body center">
            <h2>Glücksrad</h2>
            <Reel outcome={o} drinkFields={settings.drinkFields} delayMs={Math.max(0, idx) * 3000} color={team.color} big />
            {o?.drinkers?.includes(uid) && <DelayedDrink me={me} delay={Math.max(0, idx) * 3000 + 2400} seed={state.round} />}
            <OtherDrinks uid={uid} code={code} round={state.round} myTeam={teamId} />
          </div>
        );
      }
      case 'finaleIntro':
        return (
          <div class="play-body center">
            <div class="game-icon">🏆</div>
            <h1 class="gold-text">Finale!</h1>
            <p>Drei Spiele. Vor jedem setzt ihr geheim einen Teil eurer Punkte.</p>
          </div>
        );
      case 'finalBet':
        return <BetInput code={code} final={state.final ?? 0} teamId={teamId} score={team.score ?? 0} bet={bet} />;
      case 'finalChoice': {
        const { options, chooser } = state.pub ?? {};
        if (chooser !== teamId)
          return (
            <div class="play-body center">
              <h2>{teams[chooser]?.name} wählt das letzte Spiel …</h2>
            </div>
          );
        return (
          <div class="play-body">
            <h2>Ihr wählt das letzte Finalspiel</h2>
            {(options ?? []).map((id: string) => (
              <button key={id} class={`game-option ${input?.v === id ? 'on' : ''}`} onClick={() => setTeam(id)}>
                <span>{GAMES[id]?.icon}</span>
                <div>
                  <strong>{GAMES[id]?.name} <GameInfo id={id} /></strong>
                  <small>{GAMES[id]?.rule}</small>
                </div>
              </button>
            ))}
          </div>
        );
      }
      case 'ceremony': {
        const ids = Object.keys(teams).filter((t) => membersOf(teams, players, t).length).sort((a, b) => teams[b].score - teams[a].score);
        const place = ids.indexOf(teamId) + 1;
        return (
          <div class="play-body center">
            <div class="game-icon">{place === 1 ? '🏆' : place === 2 ? '🥈' : place === 3 ? '🥉' : '🎩'}</div>
            <h1>Platz {place}</h1>
            <p>{fmt(team.score)} Punkte</p>
            {drinks && <p class="hint">Du hattest {drinks[uid] ?? 0} Mal „Du trinkst“.</p>}
            <Leaderboard teams={teams} players={players} highlight={teamId} compact />
          </div>
        );
      }
      default:
        return <Waiting />;
    }
  })();

  return (
    <main class="game" style={{ '--team': color }}>
      <header class="game-head" style={{ background: teamGradient(team.color) }}>
        <Avatar avatar={me.avatar} size={32} />
        <span class="game-team">{team.name}</span>
        {def && state.phase !== 'intro' && <GameInfo id={def.id} />}
        <strong>{fmt(team.score ?? 0)}</strong>
      </header>
      {body}
      {state.paused && <div class="pause-overlay">⏸ Pause</div>}
      <p class="phase-tag">{PHASE_LABEL[state.phase] ?? ''}</p>
    </main>
  );
}

function Waiting() {
  return (
    <div class="play-body center">
      <p class="hint">Schau auf den Screen …</p>
    </div>
  );
}

function DelayedDrink({ me, delay, seed }: { me: Player; delay: number; seed: number }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  return show ? <DrinkCard me={me} seed={seed} /> : null;
}

/** Felder anderer Teams können auch mich treffen (Runde für alle, Verteiler). */
function OtherDrinks({ uid, code, round, myTeam }: { uid: string; code: string; round: number; myTeam: string }) {
  const all = useDb<Record<string, any>>(roomPath(code, `wheel/r${round}`));
  const now = useNow(500);
  const visible = Object.entries(all ?? {}).filter(
    ([t, w]) => t !== myTeam && w?.result?.drinkers?.includes(uid) && w.result.at != null && now > w.result.at + spinMs(w.result, Number(w.spin) || 6),
  );
  if (!visible.length) return null;
  return (
    <div class="hint">
      {visible.map(([t, w]) => (
        <p key={t}>Glücksrad: {w.result.text}</p>
      ))}
    </div>
  );
}

function WheelStake({ code, round, teamId, score, wheel, settings, me, uid, color }: { code: string; round: number; teamId: string; score: number; wheel: any; settings: Settings; me: Player; uid: string; color: number }) {
  const max = Math.max(0, Math.min(200, score));
  const options = max === 0 ? [0] : [50, 100, 200].filter((x) => x <= max).concat(max < 50 ? [max] : []);
  const chosen: number = clampStake(wheel?.stake, score);
  const base = roomPath(code, `wheel/r${round}/${teamId}`);
  const spin = wheel?.spin;
  const o: WheelOutcome | undefined = wheel?.result;
  const [done, setDone] = useState(false);
  const flick = async (strength: number) => {
    if (wheel?.stake == null) await set(ref(db, `${base}/stake`), chosen).catch(() => undefined);
    await set(ref(db, `${base}/spin`), strength).catch(() => undefined);
  };
  return (
    <div class="play-body center">
      <h2>Glücksrad</h2>
      {!spin && (
        <>
          <p class="label">Einsatz</p>
          <div class="segmented stake-row">
            {options.map((x) => (
              <button key={x} class={chosen === x ? 'on' : ''} onClick={() => set(ref(db, `${base}/stake`), x)}>
                {x}
              </button>
            ))}
          </div>
          {max === 0 && <p class="hint">Ihr habt noch keine Punkte, deshalb dreht ihr ohne Einsatz.</p>}
        </>
      )}
      <Wheel drinkFields={settings.drinkFields} outcome={o} spin={spin} seed={`${round}:${teamId}`} color={color} size={320} onFlick={flick} onDone={() => setDone(true)} />
      {!spin && (
        <>
          <p class="hint">Wisch kräftig über das Rad, um es anzuschubsen.</p>
          <Button variant="grey" small onClick={() => flick(4 + Math.floor(Math.random() * 5))}>
            Einfach drehen
          </Button>
        </>
      )}
      {spin && !o && <p class="hint">Das Rad dreht … Einsatz {chosen}</p>}
      {done && o && <p class="wheel-text">{o.text}</p>}
      {done && o?.drinkers?.includes(uid) && <DrinkCard me={me} seed={round} />}
      <OtherDrinks uid={uid} code={code} round={round} myTeam={teamId} />
    </div>
  );
}

function BetInput({ code, final, teamId, score, bet }: { code: string; final: number; teamId: string; score: number; bet: number | null | undefined }) {
  const [pct, setPct] = useState<number>(bet ?? 50);
  useEffect(() => {
    if (typeof bet === 'number') setPct(bet);
  }, [bet]);
  const amount = Math.round((Math.max(0, score) * pct) / 100);
  return (
    <div class="play-body center">
      <p class="eyebrow">Finalspiel {final + 1} von 3</p>
      <h2>Geheimer Einsatz</h2>
      <div class="big-delta">{pct} %</div>
      <p>= {fmt(amount)} Punkte</p>
      <input class="slider" type="range" min={0} max={100} step={5} value={pct} onInput={(e) => setPct(Number((e.target as HTMLInputElement).value))} />
      <p class="hint">Bestes Team: Einsatz doppelt. Obere Hälfte: behalten. Untere Hälfte: weg.</p>
      <Button onClick={() => set(ref(db, roomPath(code, `bets/f${final}/${teamId}`)), pct)}>{typeof bet === 'number' ? `Gesetzt: ${bet} % (ändern)` : 'Einsatz setzen'}</Button>
    </div>
  );
}
