import { SortableList } from '../components/Sortable';
import { GameInfo } from '../components/GameInfo';
import { ref, set, update } from 'firebase/database';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Leaderboard, PHASE_LABEL } from '../components/game-ui';
import { Avatar, Button, Logo, Segmented, TeamCard, TimerBar, fmt, secondsLeft, useNow } from '../components/ui';
import { membersOf } from '../game/common';
import {
  type HostData,
  type RoomState,
  activeTeams,
  adjustScore,
  advance,
  allDone,
  ceremony,
  pause,
  progressOf,
  resume,
  skipRound,
  startFinaleNow,
  startIntro,
  resolveSpins,
} from '../game/engine';
import { GAMES, buildPlan } from '../game/index';
import { db, serverNow } from '../lib/firebase';
import { useDb, useUid, useWakeLock } from '../lib/hooks';
import { createRoom, forgetHostCode, kickPlayer, renameTeam, roomPath, savedHostCode, setRoomStatus, shuffleTeams } from '../lib/room';
import type { Meta, Players, RoundCount, Settings, Teams } from '../lib/types';

export function Host() {
  const uid = useUid();
  const [code, setCode] = useState<string | null>(savedHostCode());
  const meta = useDb<Meta>(code ? roomPath(code, 'meta') : null);
  useWakeLock();
  if (!uid) return <main class="screen"><Logo /><p class="hint">Verbinde …</p></main>;
  if (code && meta === undefined) return <main class="screen"><Logo /><p class="hint">Lade Spiel {code} …</p></main>;
  const mine = code && meta && meta.hostUid === uid && meta.status !== 'ended';
  if (!mine) return <Setup onCreated={setCode} previous={code && meta?.hostUid === uid ? code : null} />;
  return <HostRoom code={code!} meta={meta!} onClose={() => { forgetHostCode(); setCode(null); }} />;
}

// ---------- Setup ----------

function Setup({ onCreated, previous }: { onCreated: (c: string) => void; previous: string | null }) {
  const [teamSize, setTeamSize] = useState<1 | 2>(2);
  const [rounds, setRounds] = useState<RoundCount>(9);
  const [drinkFields, setDrinkFields] = useState(true);
  const [eventName, setEventName] = useState('');
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const create = async () => {
    setBusy(true);
    setErr('');
    try {
      const settings: Settings = { teamSize, roundsBeforeFinale: rounds, drinkFields, auto, eventName: eventName.trim().slice(0, 40) };
      const code = await createRoom(settings);
      await set(ref(db, roomPath(code, 'plan')), buildPlan(rounds));
      onCreated(code);
    } catch (e) {
      console.error(e);
      setErr('Anlegen hat nicht geklappt. Internet prüfen und nochmal versuchen.');
    }
    setBusy(false);
  };
  return (
    <main class="page host">
      <Logo />
      <h1>Neues Spiel</h1>
      {previous && <p class="hint">Das letzte Spiel ({previous}) ist beendet.</p>}
      <section class="group">
        <p class="label">Name des Abends</p>
        <input class="text-input" maxLength={40} placeholder="z. B. Lukas' Geburtstag (optional)" value={eventName} onInput={(e) => setEventName((e.target as HTMLInputElement).value)} />
      </section>
      <section class="group">
        <p class="label">Teamgröße</p>
        <Segmented value={teamSize} onChange={setTeamSize} options={[{ value: 1, label: 'Jeder für sich' }, { value: 2, label: '2er-Teams' }]} />
      </section>
      <section class="group">
        <p class="label">Runden vor dem Finale</p>
        <Segmented value={rounds} onChange={setRounds} options={[6, 9, 12, 15].map((n) => ({ value: n as RoundCount, label: String(n) }))} />
        <p class="hint">Etwa {Math.round(rounds * 4.5)} Minuten plus Finale. Das Finale kannst du jederzeit früher starten.</p>
      </section>
      <section class="group">
        <label class="switch-row">
          <span>Trinkfelder im Glücksrad</span>
          <input type="checkbox" checked={drinkFields} onChange={(e) => setDrinkFields((e.target as HTMLInputElement).checked)} />
        </label>
        <p class="hint">Aus = alkoholfreie Runde, Trinkfelder werden zu Punktefeldern.</p>
      </section>
      <section class="group">
        <label class="switch-row">
          <span>Automatisch weiterschalten</span>
          <input type="checkbox" checked={auto} onChange={(e) => setAuto((e.target as HTMLInputElement).checked)} />
        </label>
        <p class="hint">Aus = du bestimmst mit „Weiter“, wann es weitergeht. Nur die Spielzeit läuft von selbst ab.</p>
      </section>
      {err && <p class="error">{err}</p>}
      <Button disabled={busy} onClick={create}>
        {busy ? 'Lege an …' : 'Spiel freigeben'}
      </Button>
    </main>
  );
}

// ---------- Raum ----------

function useHostData(code: string) {
  const state = useDb<RoomState>(roomPath(code, 'state'));
  const settings = useDb<Settings>(roomPath(code, 'settings'));
  const plan = useDb<string[]>(roomPath(code, 'plan'));
  const players = useDb<Players>(roomPath(code, 'players'));
  const teams = useDb<Teams>(roomPath(code, 'teams'));
  const secret = useDb<any>(roomPath(code, 'secret'));
  const drinks = useDb<Record<string, number>>(roomPath(code, 'drinks'));
  const inputs = useDb<any>(state?.inputKey ? roomPath(code, `inputs/${state.inputKey}`) : null);
  const wheelRaw = useDb<any>(state && ['wheel', 'wheelResolve'].includes(state.phase) ? roomPath(code, `wheel/r${state.round}`) : null);
  const bets = useDb<any>(state?.phase === 'finalBet' ? roomPath(code, `bets/f${state.final}`) : null);
  if (!state || !settings || !plan) return null;
  const d: HostData = {
    code,
    state,
    settings,
    plan,
    players: players ?? {},
    teams: teams ?? {},
    secret: secret ?? {},
    inputs: inputs ?? {},
    wheel: wheelRaw ?? {},
    bets: bets ?? {},
    drinks: drinks ?? {},
  };
  return d;
}

/** Gemeinsame Sperre, damit Timer und Knöpfe nie zweimal denselben Schritt weiterschalten. */
let busy = false;
let lastStep = '';
const stepKeyOf = (d: HostData) => `${d.state.phase}|${d.state.inputKey}|${d.state.startedAt}`;

async function runStep(d: HostData, fn: (d: HostData) => Promise<unknown>, once = true) {
  const key = stepKeyOf(d);
  if (busy || (once && key === lastStep)) return;
  busy = true;
  if (once) lastStep = key;
  try {
    await fn(d);
  } catch (e) {
    console.error('Schritt fehlgeschlagen', e);
    lastStep = '';
  } finally {
    busy = false;
  }
}

/** Der Host-Browser treibt das Spiel: Timer ablaufen lassen, vorzeitig weiter, wenn alle fertig sind. */
function useEngine(d: HostData | null) {
  const latest = useRef(d);
  latest.current = d;
  const lastProgress = useRef('');
  useEffect(() => {
    const tick = () => {
      const cur = latest.current;
      if (!cur) return;
      const s = cur.state;
      if (['lobby', 'ceremony'].includes(s.phase) || s.paused) return;
      const prog = progressOf(cur);
      const progKey = JSON.stringify(prog);
      if (progKey !== lastProgress.current) {
        lastProgress.current = progKey;
        set(ref(db, roomPath(cur.code, 'progress')), prog).catch(() => undefined);
      }
      // Kleine Gnadenfrist nach Zeitablauf, damit letzte Eingaben noch ankommen.
      const due = s.endsAt != null ? serverNow() >= s.endsAt + (s.phase === 'play' ? 900 : 0) : false;
      if (s.phase === 'wheel' && Object.values(cur.wheel ?? {}).some((w) => w?.spin && !w?.result)) runStep(cur, (x) => resolveSpins(x), false);
      else if (due || allDone(cur)) runStep(cur, advance);
    };
    const t = setInterval(tick, 300);
    return () => clearInterval(t);
  }, []);
}

function HostRoom({ code, meta, onClose }: { code: string; meta: Meta; onClose: () => void }) {
  const d = useHostData(code);
  useEngine(d);
  if (!d) return <main class="screen"><Logo /><p class="hint">Lade …</p></main>;
  if (meta.status === 'lobby') return <HostLobby d={d} onClose={onClose} />;
  return <ControlPanel d={d} onClose={onClose} />;
}

async function copyText(t: string) {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* Fallback unten */ }
  const ta = document.createElement('textarea');
  ta.value = t; document.body.appendChild(ta); ta.select();
  const ok = document.execCommand('copy'); ta.remove(); return ok;
}

function ShareRow({ join, qr, code }: { join: string; qr: string; code: string }) {
  const [msg, setMsg] = useState('');
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 2000); };
  const text = `Spiel mit bei La Schickeria Games! Code ${code}`;
  const shareLink = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'La Schickeria Games', text, url: join }); return; } catch (e: any) { if (e?.name === 'AbortError') return; }
    }
    flash((await copyText(join)) ? 'Link kopiert' : 'Kopieren nicht möglich');
  };
  const shareQr = async () => {
    if (!qr) return;
    const blob = await (await fetch(qr)).blob();
    const file = new File([blob], `schickeria-${code}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'La Schickeria Games', text: `${text} · ${join}` }); return; } catch (e: any) { if (e?.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = qr; a.download = file.name; a.click();
    flash('QR-Code gespeichert');
  };
  return (
    <div class="share-row">
      <button class="btn gold small" onClick={shareLink}>Link teilen</button>
      <button class="btn grey small" onClick={async () => flash((await copyText(join)) ? 'Link kopiert' : 'Kopieren nicht möglich')}>Kopieren</button>
      <button class="btn grey small" onClick={shareQr}>QR teilen</button>
      {msg && <span class="share-msg">{msg}</span>}
    </div>
  );
}

function JoinInfo({ code }: { code: string }) {
  const [qr, setQr] = useState('');
  const base = `${location.origin}${location.pathname}`;
  const join = `${base}#/join/${code}`;
  useEffect(() => {
    QRCode.toDataURL(join, { margin: 1, width: 320 }).then(setQr);
  }, [join]);
  return (
    <div class="join-info">
      {qr && <img class="qr small" src={qr} alt="QR-Code zum Beitreten" />}
      <div>
        <p class="label">Code</p>
        <div class="code small">{code}</div>
        <ShareRow join={join} qr={qr} code={code} />
        <p class="hint">
          Big Screen: <a href={`#/screen/${code}`} target="_blank" rel="noopener">{`…#/screen/${code}`}</a>
        </p>
      </div>
    </div>
  );
}

function HostLobby({ d, onClose }: { d: HostData; onClose: () => void }) {
  const { code, players, teams, settings, plan } = d;
  const teamIds = activeTeams(teams, players);
  const noTeam = Object.keys(players).filter((u) => !players[u].teamId || !teams[players[u].teamId!]);
  const [renaming, setRenaming] = useState<string | null>(null);
  const start = async () => {
    await update(ref(db, roomPath(code, 'state')), { total: plan.length, finaleRequested: false });
    await setRoomStatus(code, 'running');
    await startIntro({ ...d, state: { ...d.state, total: plan.length } }, 1);
  };
  const swap = async (i: number) => {
    const ids = Object.keys(GAMES).filter((g) => g !== 'drei' && !plan.includes(g));
    if (!ids.length) return;
    const next = [...plan];
    next[i] = ids[Math.floor(Math.random() * ids.length)];
    await set(ref(db, roomPath(code, 'plan')), next);
  };
  return (
    <main class="page host">
      <Logo />
      <input
        class="text-input event-name-input"
        maxLength={40}
        placeholder="Name des Abends (optional)"
        value={settings?.eventName ?? ''}
        onInput={(e) => set(ref(db, roomPath(code, 'settings/eventName')), (e.target as HTMLInputElement).value.slice(0, 40))}
      />
      <JoinInfo code={code} />
      <section class="group">
        <div class="group-head">
          <p class="label">
            {teamIds.length} {settings.teamSize === 2 ? 'Teams' : 'Spieler'} · {Object.keys(players).length} Personen
          </p>
          {settings.teamSize === 2 && Object.keys(players).length > 1 && (
            <Button variant="grey" small onClick={() => shuffleTeams(code, 2)}>
              🔀 Teams mischen
            </Button>
          )}
        </div>
        {teamIds.map((t) => (
          <TeamCard key={t} team={teams[t]} players={players} empty={settings.teamSize === 2 ? 2 - membersOf(teams, players, t).length : 0}>
            <div class="team-actions">
              {settings.teamSize === 2 && (
                <button class="icon-btn" onClick={() => setRenaming(renaming === t ? null : t)}>
                  ✎
                </button>
              )}
              {membersOf(teams, players, t).map((u) => (
                <button key={u} class="icon-btn" title={`${players[u].name} entfernen`} onClick={() => kickPlayer(code, u)}>
                  ✕ {players[u].name}
                </button>
              ))}
            </div>
            {renaming === t && (
              <input
                class="text-input"
                value={teams[t].name}
                onChange={(e) => {
                  renameTeam(code, t, (e.target as HTMLInputElement).value);
                  setRenaming(null);
                }}
              />
            )}
          </TeamCard>
        ))}
        {noTeam.length > 0 && (
          <p class="hint">
            Noch ohne Team:{' '}
            {noTeam.map((u) => (
              <span key={u} class="chip">
                <Avatar avatar={players[u].avatar} size={20} /> {players[u].name}{' '}
                <button class="icon-btn" onClick={() => kickPlayer(code, u)}>
                  ✕
                </button>
              </span>
            ))}
          </p>
        )}
      </section>
      <section class="group">
        <div class="group-head">
          <p class="label">Rundenplan ({plan.length} Runden + Finale)</p>
          <Button variant="grey" small onClick={() => set(ref(db, roomPath(code, 'plan')), buildPlan(plan.length))}>
            🎲 Neu würfeln
          </Button>
        </div>
        <SortableList
          class="plan"
          items={plan}
          onChange={(next) => set(ref(db, roomPath(code, 'plan')), next)}
          render={(g, i, handle) => (
            <>
              {handle}
              <span class="plan-no">{i + 1}.</span>
              <span>{GAMES[g]?.icon}</span> {GAMES[g]?.name} <GameInfo id={g} />
              {g !== 'drei' && (
                <button class="icon-btn" onClick={() => swap(i)} title="Anderes Spiel">
                  ↻
                </button>
              )}
            </>
          )}
        />
        <p class="hint small-hint">Am Griff ⠿ ziehen, um die Reihenfolge zu ändern.</p>
      </section>
      <Button disabled={teamIds.length < 2} onClick={start}>
        {teamIds.length < 2 ? 'Mindestens 2 Teams nötig' : "Los geht's!"}
      </Button>
      <Button variant="grey" small onClick={async () => { await setRoomStatus(code, 'ended'); onClose(); }}>
        Spiel verwerfen
      </Button>
    </main>
  );
}

// ---------- Steuerpult ----------

/** Beschriftung des Weiter-Knopfs je nach Phase. */
function nextLabel(d: HostData): string {
  const s = d.state;
  const lastRound = s.finaleRequested || s.round >= s.total;
  switch (s.phase) {
    case 'intro':
      return 'Spiel starten';
    case 'play':
      return s.gameId === 'drei' ? 'Ansage beenden' : 'Runde schließen';
    case 'reveal':
      return s.final != null ? (s.final < 2 ? 'Nächster Einsatz' : 'Zur Siegerehrung') : 'Zum Zwischenstand';
    case 'ranking':
      return 'Zum Glücksrad';
    case 'wheel':
    case 'wheelResolve':
      return lastRound ? 'Zum Finale' : 'Nächste Runde';
    case 'finaleIntro':
      return 'Einsätze starten';
    case 'finalBet':
      return 'Einsätze schließen';
    default:
      return 'Weiter';
  }
}

function ControlPanel({ d, onClose }: { d: HostData; onClose: () => void }) {
  const { state, teams, players, code } = d;
  const now = useNow(250);
  const def = state.gameId ? GAMES[state.gameId] : null;
  const [askFinale, setAskFinale] = useState(false);
  const [edit, setEdit] = useState(false);
  const prog = progressOf(d);
  const left = secondsLeft(state.endsAt, now);
  const info = (() => {
    if (state.phase === 'play' && d.secret?.game) {
      const s = d.secret.game;
      if (s.a !== undefined) return `Lösung: ${typeof s.a === 'number' ? fmt(s.a) : s.a}${s.unit ? ' ' + s.unit : ''}`;
      if (s.answers && state.pub?.items) return `Lösung: ${s.answers.map((a: any, i: number) => (Array.isArray(a) ? a[0] : state.pub.items[i]?.options?.[a] ?? a)).join(' · ')}`;
      if (s.correct && s.years) return `Lösung: ${s.correct.map((i: number) => s.years[i]).join(' → ')}`;
    }
    if (state.phase === 'play' && state.gameId === 'drei' && state.pub) return `Ansage: ${teams[state.pub.turn]?.name ?? '–'} · noch ${state.pub.active?.length} Teams im Glas`;
    return null;
  })();
  return (
    <main class="page host">
      <header class="host-head">
        <div>
          <p class="eyebrow">
            {d.settings?.eventName ? `${d.settings.eventName} · ` : ''}Spiel {code} ·{' '}
            {state.final != null ? `Finale ${state.final + 1}/3` : state.round ? `Runde ${state.round}/${state.total}` : ''}
            {state.finaleRequested && state.final == null && ' · Finale nach dieser Runde'}
          </p>
          <h1>{PHASE_LABEL[state.phase] ?? state.phase}</h1>
          {def && (
            <p>
              {def.icon} {def.name} <GameInfo id={def.id} />
              {state.golden && ' · ★ Goldene Runde'}
            </p>
          )}
        </div>
        <div class="host-timer">{state.paused ? '⏸' : left ?? '–'}</div>
      </header>
      <TimerBar startedAt={state.startedAt} endsAt={state.endsAt} />
      {info && <div class="card solution-card">{info}</div>}

      <div class="controls">
        {state.phase !== 'ceremony' && (
          <>
            {(() => {
              const missing = state.phase === 'wheel' && activeTeams(teams, players).some((t) => !d.wheel?.[t]?.result);
              if (missing) return <Button onClick={() => runStep(d, (x) => resolveSpins(x, true), false)}>Restliche Räder drehen</Button>;
              return <Button onClick={() => runStep(d, advance)}>{nextLabel(d)} ▶</Button>;
            })()}
            {state.paused ? (
              <Button variant="grey" onClick={() => resume(d)}>
                Fortsetzen
              </Button>
            ) : (
              <Button variant="grey" onClick={() => pause(d)} disabled={!state.endsAt}>
                Pause
              </Button>
            )}
            {['intro', 'play'].includes(state.phase) && (
              <Button variant="grey" onClick={() => runStep(d, skipRound)}>
                Runde überspringen
              </Button>
            )}
            {state.final == null && (
              <Button variant="red" onClick={() => setAskFinale(true)}>
                Finale starten
              </Button>
            )}
          </>
        )}
        {state.phase === 'ceremony' && (
          <Button
            variant="grey"
            onClick={async () => {
              await setRoomStatus(code, 'ended');
              onClose();
            }}
          >
            Spiel beenden und neues anlegen
          </Button>
        )}
      </div>

      {askFinale && (
        <div class="dialog">
          <p>Wann soll das Finale starten?</p>
          <Button
            onClick={async () => {
              await update(ref(db, roomPath(code, 'state')), { finaleRequested: true });
              setAskFinale(false);
            }}
          >
            Nach dieser Runde
          </Button>
          <Button
            variant="red"
            onClick={async () => {
              await runStep(d, startFinaleNow);
              setAskFinale(false);
            }}
          >
            Sofort (Runde ohne Punkte)
          </Button>
          <Button variant="grey" small onClick={() => setAskFinale(false)}>
            Abbrechen
          </Button>
        </div>
      )}

      <section class="group">
        <div class="group-head">
          <p class="label">Teams</p>
          <Button variant="grey" small onClick={() => setEdit(!edit)}>
            {edit ? 'Fertig' : 'Punkte korrigieren'}
          </Button>
        </div>
        <div class="host-teams">
          {activeTeams(teams, players)
            .sort((a, b) => teams[b].score - teams[a].score)
            .map((t) => (
              <div key={t} class="host-team">
                <span class={`dot ${prog[t] ? 'done' : ''}`}>{prog[t] ? '✓' : ''}</span>
                <span class="row-avatars">
                  {membersOf(teams, players, t).map((u) => (
                    <Avatar key={u} avatar={players[u].avatar} size={28} color={teams[t].color} dim={!players[u].online} />
                  ))}
                </span>
                <span class="row-name">{teams[t].name}</span>
                <strong>{fmt(teams[t].score)}</strong>
                {edit && (
                  <span class="adjust">
                    <button onClick={() => adjustScore(d, t, -50)}>−50</button>
                    <button onClick={() => adjustScore(d, t, +50)}>+50</button>
                  </span>
                )}
              </div>
            ))}
        </div>
      </section>
      {state.phase !== 'ceremony' && (
        <Button variant="grey" small onClick={() => runStep(d, ceremony)}>
          Spiel jetzt beenden (Siegerehrung)
        </Button>
      )}
      {state.phase === 'ceremony' && <Leaderboard teams={teams} players={players} compact />}
    </main>
  );
}
