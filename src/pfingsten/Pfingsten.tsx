import { Glockenspiel } from './Glockenspiel';
import { RASHO_MESSI } from './friseur';
import { Boxautomat } from './Boxautomat';
import { GildeuhrView } from './Gildeuhr';
import { useEffect, useRef, useState } from 'preact/hooks';
import { avatarSprite, FLOWERS, HAIRS, type Look, SKINS, SPR_H, SPR_W } from './art';
import { type Drink, Game, ITEM_INFO, MENUS, PRICES, RULES, score, type Station } from './engine';
import { DEFAULT_STADT, MAPS, NIETEN, setStadt } from './map';
import { FireNet, LocalNet, MAX_PLAYERS, type Net, type OpenWorld } from './net';
import { render, renderOverview, ZOOM_DEFAULT, ZOOM_MAX, ZOOM_MIN } from './render';
import { type Bubble, talkRoomAt, Voice } from './voice';
import { MiniGame } from './MiniGames';
import { March, RoomMusic } from './music';
import { filmSource } from './kino-config';
import { PARADE_RULES, paradeDistance } from './parade';
import './pfingsten.css';

interface Profile {
  name: string;
  look: Look;
}

const KEY = 'pfingsten.profile';
function loadProfile(): Profile {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (p?.name && p.look) return p;
  } catch {
    /* noch kein Profil */
  }
  return { name: '', look: { g: 'm', flower: 0, hair: 0, skin: 0 } };
}

type Mode = { kind: 'menu' } | { kind: 'game'; net: Net; bots: number };

export function Pfingsten() {
  const [profile, setProfile] = useState(loadProfile);
  const [mode, setMode] = useState<Mode>({ kind: 'menu' });

  useEffect(() => {
    const title = document.title;
    document.title = 'Gildehausen · La Schickeria';
    return () => {
      document.title = title;
    };
  }, []);

  if (mode.kind === 'game')
    return (
      <GameView
        net={mode.net}
        bots={mode.bots}
        profile={profile}
        onExit={() => {
          mode.net.close();
          setMode({ kind: 'menu' });
        }}
      />
    );
  return (
    <Menu
      profile={profile}
      onChange={(p) => {
        setProfile(p);
        localStorage.setItem(KEY, JSON.stringify(p));
      }}
      onStart={(net, bots) => {
        // Online-Welten bringen ihre Karte mit, sonst gilt die Standardkarte
        const map = net.online ? (net as FireNet).map : null;
        setStadt(map ?? DEFAULT_STADT);
        setMode({ kind: 'game', net, bots });
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Startbildschirm                                                     */
/* ------------------------------------------------------------------ */

function Sprite({ look, dir, frame = 0, scale = 5, drinking = false }: { look: Look; dir: number; frame?: number; scale?: number; drinking?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(avatarSprite(look, dir, frame, drinking), 0, 0, c.width, c.height);
  }, [look.g, look.flower, look.hair, look.skin, dir, frame, drinking]);
  // Scharf auf jedem Display: Canvas in Gerätepixeln, Anzeige in CSS-Pixeln
  const n = Math.max(1, Math.round((scale * (window.devicePixelRatio || 1)) / 2));
  return <canvas ref={ref} width={SPR_W * n} height={SPR_H * n} style={{ width: (SPR_W / 2) * scale + 'px', height: (SPR_H / 2) * scale + 'px' }} class="pf-sprite" />;
}

function Menu({ profile, onChange, onStart }: { profile: Profile; onChange: (p: Profile) => void; onStart: (net: Net, bots: number) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const [worlds, setWorlds] = useState<OpenWorld[]>([]);
  const [asking, setAsking] = useState<{ code: string; n: string } | null>(null);
  const cancelAsk = useRef<(() => void) | null>(null);
  useEffect(() => {
    const off = FireNet.watchOpen(setWorlds);
    return () => {
      off();
      cancelAsk.current?.();
    };
  }, []);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 220);
    return () => clearInterval(id);
  }, []);
  const look = profile.look;
  const setLook = (l: Partial<Look>) => onChange({ ...profile, look: { ...look, ...l } });
  const ok = profile.name.trim().length > 0;

  const online = async (fn: () => Promise<FireNet>) => {
    setBusy(true);
    setErr('');
    try {
      onStart(await fn(), 0);
    } catch (e) {
      console.error(e);
      setErr(e instanceof Error && /gibt es nicht|voll/.test(e.message) ? e.message : 'Verbindung klappt nicht. Sind die neuen Datenbank-Regeln schon eingetragen?');
    } finally {
      setBusy(false);
    }
  };

  const dirs = [0, 1, 3, 2];
  return (
    <main class="pf-menu">
      <a class="pf-back" href="#/">‹ La Schickeria</a>
      <img class="pf-wappen" src="./gildehausen-wappen.svg" alt="Wappen von Gildehausen" />
      <h1 class="pf-title">Gildehausen</h1>
      <p class="eyebrow">Das Gildefest-Stadtspiel</p>
      <p class="hint">Lauf durch die Innenstadt und trink so viele Biere wie möglich.</p>

      <div class="pf-preview">
        <Sprite look={look} dir={dirs[Math.floor(tick / 8) % 4]} frame={tick % 2 ? 1 : 2} scale={6} />
      </div>

      <div class="card pf-form">
        <input class="pf-input" placeholder="Dein Name" maxLength={14} value={profile.name} onInput={(e) => onChange({ ...profile, name: (e.target as HTMLInputElement).value })} />
        <div class="pf-row pf-figur">
          <span class="label">Figur</span>
          <div class="pf-seg">
            <button class={look.g === 'm' ? 'on' : ''} onClick={() => setLook({ g: 'm' })}>Gildebruder</button>
            <button class={look.g === 'w' ? 'on' : ''} onClick={() => setLook({ g: 'w' })}>Festdame</button>
            <button class={look.g === 'o' ? 'on' : ''} onClick={() => setLook({ g: 'o' })}>Offizier</button>
            <button class={look.g === 's' ? 'on' : ''} onClick={() => setLook({ g: 's' })}>Spielmann</button>
          </div>
        </div>
        {look.g !== 's' && <Swatches label={look.g === 'o' ? 'Blume an der Mütze' : 'Blumen am Zylinder'} colors={FLOWERS} value={look.flower} onPick={(i) => setLook({ flower: i })} />}
        <Swatches label="Haare" colors={HAIRS} value={look.hair} onPick={(i) => setLook({ hair: i })} />
        <Swatches label="Haut" colors={SKINS} value={look.skin} onPick={(i) => setLook({ skin: i })} />
      </div>

      <div class="pf-actions">
        <button class="btn gold" disabled={!ok || busy} onClick={() => onStart(new LocalNet(), 4)}>
          Probewelt mit Bots
        </button>
        <button class="btn grey" disabled={!ok || busy} onClick={() => online(() => FireNet.create(null, profile.name.trim()))}>
          Welt eröffnen (mit Freunden)
        </button>
        <div class="pf-join">
          <input class="pf-input" inputMode="numeric" placeholder="Code" maxLength={4} value={code} onInput={(e) => setCode((e.target as HTMLInputElement).value.replace(/\D/g, ''))} />
          <button class="btn grey small" disabled={!ok || busy || code.length !== 4} onClick={() => online(() => FireNet.join(code))}>
            Beitreten
          </button>
        </div>
        {err && <p class="error">{err}</p>}
        <a class="ds-link" href="#/datenschutz">Datenschutz</a>
      </div>

      {worlds.length > 0 && (
        <div class="card pf-worlds">
          <span class="label">Offene Welten</span>
          {worlds.map((w) => (
            <div key={w.code} class="pf-world">
              <span>
                <b>{welt(w.n)}</b>
                <small>
                  {w.c} von {MAX_PLAYERS} dabei
                </small>
              </span>
              {asking?.code === w.code ? (
                <button
                  class="btn grey small"
                  onClick={() => {
                    cancelAsk.current?.();
                    cancelAsk.current = null;
                    setAsking(null);
                  }}
                >
                  Warte … Abbrechen
                </button>
              ) : (
                <button
                  class="btn gold small"
                  disabled={!ok || busy || !!asking || w.c >= MAX_PLAYERS}
                  onClick={async () => {
                    setErr('');
                    setAsking({ code: w.code, n: w.n });
                    try {
                      cancelAsk.current = await FireNet.requestJoin(w.code, profile.name.trim(), (s, by) => {
                        cancelAsk.current = null;
                        setAsking(null);
                        if (s === 'ok') online(() => FireNet.join(w.code));
                        else setErr(s === 'no' ? `${by ?? 'Jemand'} hat die Anfrage abgelehnt.` : 'Keiner hat geantwortet. Versuch es nochmal.');
                      });
                    } catch (e) {
                      console.error(e);
                      setAsking(null);
                      setErr('Anfrage klappt nicht. Sind die neuen Datenbank-Regeln schon eingetragen?');
                    }
                  }}
                >
                  {w.c >= MAX_PLAYERS ? 'Voll' : 'Mitmachen anfragen'}
                </button>
              )}
            </div>
          ))}
          {asking && <p class="hint">Anfrage an {welt(asking.n)} ist raus. Sobald jemand drinnen annimmt, bist du dabei.</p>}
        </div>
      )}

      <div class="card pf-help">
        <span class="label">So geht's</span>
        <HowTo />
      </div>

      <div class="card pf-help">
        <span class="label">Spezials</span>
        <p>
          <b>🪙 Schickeria-Taler</b> Jeder startet mit {RULES.startTaler} Talern. Am Tresen, an den Buden und am Automaten wird bezahlt. Neues Geld gibt es an der V-Bank (Glücksrad und Quiz, je alle 2 Minuten), bei den Jobs (💼 Bier zapfen in der Brasserie, Gläser spülen im Festzelt, Fischbrötchen verkaufen an der Fischbude) und an den Jahrmarktsbuden ({RULES.boothCost} Taler Einsatz, {RULES.boothWin[0]} bis {RULES.boothWin[1]} Taler Gewinn). Ab und zu steht ein Freibier herum oder ein Gildebruder gibt eins aus.
        </p>
        {(Object.keys(ITEM_INFO) as (keyof typeof ITEM_INFO)[]).filter((k) => !NIETEN.includes(k)).map((k) => (
          <p key={k}>
            <b>
              {ITEM_INFO[k].emoji} {ITEM_INFO[k].name} · {PRICES[k]} 🪙
            </b>{' '}
            {where[k]} {ITEM_INFO[k].text}.
          </p>
        ))}
        <p>
          <b>💧🥤🍊🍋 Nieten</b> Wasser, Cola und Fanta gibt es am Tresen oder als Freigetränk. Draußen steht außerdem Alster herum, das fast wie Bier aussieht. Austrinken kostet Zeit und füllt die Blase, zählt aber nicht.
        </p>
        <p>
          <b>🚻 Pinkelpause</b> Nach {RULES.bladder} Getränken ist die Blase voll. Am Klo kannst du auch vorher schon per Knopf gehen. Mit voller Blase gibt es erst nach dem Klo (Dixi am Gildeplatz oder WC drinnen) wieder Bier.
        </p>
        <p>
          <b>🍻 Runde schmeißen</b> Mit dem 🍻-Knopf links zahlst du {RULES.rundePerHead} Taler pro Kopf, und alle im selben Raum (draußen alle in der Nähe) bekommen ein Bier. Danach eine Minute Pause.
        </p>
        <p>
          <b>🥴 Pegel</b> Ab {RULES.pegelFrom} Bieren schwankt die Steuerung leicht, mit jedem weiteren Bier etwas mehr.
        </p>
        <p>
          <b>💃 Tanzen</b> Vor der Bühne im Festzelt kannst du mittanzen. Alle anderen sehen dich tanzen.
        </p>
        <p>
          <b>🍸 Cocktail- und Weinbar</b> Im Festzelt bestellst du oben an der Cocktailbar und unten links an der Weinbar von der Karte. Der Long Island (ohne Cola) haut sofort für 20 Sekunden voll rein.
        </p>
        <p>
          <b>💈 Buenos Haires</b> Der Friseur links an der Straße zwischen Fischbude und Eisdiele. Rasho läuft durch den Laden und erzählt dir alles über Messi. Haare schneiden kostet {RULES.friseurPrice} Taler und bringt {RULES.ptFriseur} Bonuspunkte.
        </p>
        <p>
          <b>🍦 Eisdiele</b> Unten an der Straße, am alten Rathaus vorbei auf der linken Seite. Du wählst 1 bis {RULES.eisMax} Kugeln, jede kostet {RULES.eisPerKugel} Taler. Pro Kugel trägst du das Eis 5 Sekunden, und so lange schwankt nichts.
        </p>
        <p>
          <b>⭐ Gildepunkte</b> Gewonnen wird nach Punkten. Jedes Bier bringt {RULES.ptBier}, dazu gibt es {RULES.ptMinigame} für jedes gewonnene Spiel, jeden Job und Automaten, 1 je {RULES.ptWalkTiles} Kacheln Laufen, {RULES.ptRundePerHead} je Mittrinker beim Spendieren, 1 je {RULES.ptDanceMs / 1000} Sekunden Tanzen, {RULES.ptParade} fürs Mitlaufen beim Spielmannszug und {RULES.ptUhr} für den Besuch der Gildeuhr. Eine Niete kostet {-RULES.ptNiete}, das Ordnungsamt {-RULES.ptOrdnungsamt}. Wer am Ende die meisten hat, wird Gildekönig.
        </p>
        <p>
          <b>🥊 Boxautomat</b> Einer steht vor der Brasserie, einer zwischen Dosenwerfen und Schießbude. 3 Taler Einsatz, ab 700 Punkten gibt es 5 bis 10 Taler. Die Bestenliste sammelt die besten Schläge aller Spieler in der Runde.
        </p>
        <p>
          <b>🍝🍟🐟 Wieder nüchtern</b> Penne-Gyros, Pommes und Fischbrötchen setzen den Pegel zurück.
        </p>
        <p>
          <b>🍾 Wurfecke</b> Neben der Weinbar wirfst du leere Gläser und Flaschen in den Altglascontainer. 3 Taler Einsatz, bei 3 von 5 Treffern gibt es 5 bis 10 Taler.
        </p>
        <p>
          <b>🎙️ Gesprächsraum</b> Im Nebenraum der Brasserie hören sich beim Video-Chat alle, die drin sind, egal wie weit weg.
        </p>
        <p>
          <b>🚨 Ordnungsamt</b> Die Streife dreht ihre Runde durch die Stadt. Wer ihr in die Arme läuft, verliert ein Bier.
        </p>
        <p>
          <b>⚖️ Gilderichter</b> Der Richter zieht mit zwei Beisitzern durch die Stadt und beschuldigt jeden, dem er begegnet, irgendeiner Kleinigkeit. Entweder du zahlst {RULES.richterFine[0]} bis {RULES.richterFine[1]} Taler Strafe, oder du kommst für {RULES.richterCage / 1000} Sekunden in den Käfig. Wer nicht antwortet, landet auch im Käfig.
        </p>
      </div>
    </main>
  );
}

const where: Record<keyof typeof ITEM_INFO, string> = {
  bier: 'An jedem Tresen, ab und zu auch als Freibier in der Stadt.',
  kurzer: 'Am Tresen.',
  fisch: 'An der Fischbude auf dem Markt.',
  gyros: 'Bei Zorbas.',
  charly: 'Selten, nur bei Wirt Thuns in der Brasserie.',
  mett: 'Im Festzelt und im Ratskeller.',
  pommes: 'An der Pommesbude auf dem Markt.',
  runde: 'Am Tresen im Festzelt und im Ratskeller.',
  wasser: 'Am Tresen oder als Freigetränk.',
  alster: 'Steht draußen in der Stadt herum.',
  cola: 'Am Tresen oder als Freigetränk.',
  fanta: 'Am Tresen oder als Freigetränk.',
  vape: 'Am Automaten in der Brasserie, auf dem Markt und im Festzelt.',
};

/** „Lukas' Welt“, „Hinnis Welt“ */
const welt = (n: string) => (/[sßxz]$/i.test(n) ? `${n}' Welt` : `${n}s Welt`);

/** Kurzanleitung: im Menü und als Infobox im Spiel. */
function HowTo() {
  return (
    <>
      <p>
        <b>👆 Laufen</b> Finger irgendwo auf die Karte legen und in die Richtung ziehen, in die du willst. Der Punkt, an dem du aufsetzt, ist die Mitte des Steuerknüppels: je weiter du ziehst, desto schneller. Loslassen heißt stehen bleiben. Am Laptop geht es mit den Pfeiltasten oder W A S D.
      </p>
      <p>
        <b>🚪 Rein und raus</b> Einfach durch eine Tür laufen. Aus einem Lokal kommst du durch dieselbe Tür wieder hinaus.
      </p>
      <p>
        <b>🍺 Sachen nehmen</b> Getränke und Essen nimmst du, indem du darüberläufst und unten auf den Knopf tippst. An Tresen, Buden, Jobs und Automaten erscheint unten ein Knopf, sobald du davorstehst.
      </p>
      <p>
        <b>🔍 Knöpfe links</b> ＋ und － zoomen, 🍻 schmeißt eine Runde, 🗺️ zeigt die ganze Stadt, 🔊 schaltet die Musik, ❔ öffnet diese Hilfe.
      </p>
      <p>
        <b>🎥 Video</b> In einer Online-Welt siehst und hörst du die anderen, sobald ihr nah beieinander steht. Die Musik wird dann leiser. Im Nebenraum der Brasserie hören sich alle im Raum.
      </p>
      <p>
        <b>⭐ Ziel</b> Oben siehst du Biere, Taler und Gildepunkte. Jedes Bier bringt {RULES.ptBier} Punkte. Wer am Ende die meisten Punkte hat, gewinnt die Runde und wird Gildekönig.
      </p>
    </>
  );
}

function Swatches({ label, colors, value, onPick }: { label: string; colors: string[]; value: number; onPick: (i: number) => void }) {
  return (
    <div class="pf-row">
      <span class="label">{label}</span>
      <div class="pf-swatches">
        {colors.map((c, i) => (
          <button key={c} class={i === value ? 'on' : ''} style={{ background: c }} onClick={() => onPick(i)} aria-label={label + ' ' + (i + 1)} />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Spiel                                                               */
/* ------------------------------------------------------------------ */

interface Hud {
  beers: number;
  bladder: number;
  fx: { emoji: string; left: number }[];
  phase: Game['phase'];
  clock: string;
  toasts: Game['toasts'];
  place: string;
  kino: boolean;
  players: { name: string; beers: number; points: number; me: boolean }[];
  points: number;
  pointsFlash: number;
  verdict: Game['verdict'];
  standings: Game['standings'];
  drinking: boolean;
  couple: { with: { id: string; name: string } | null; req: { id: string; name: string } | null; incoming: { id: string; name: string }[]; nearby: { id: string; name: string }[] };
  stations: Station[];
  shop: ReturnType<Game['shopNear']>;
  taler: number;
  canPee: boolean;
  round: { mates: number; cost: number; why: string };
  pegel: number;
  floor: boolean;
  dancing: boolean;
}

const ZOOM_KEY = 'gildehausen.zoom';
const loadZoom = () => {
  const z = parseFloat(localStorage.getItem(ZOOM_KEY) ?? '');
  return z >= ZOOM_MIN && z <= ZOOM_MAX ? z : ZOOM_DEFAULT;
};

function GameView({ net, bots, profile, onExit }: { net: Net; bots: number; profile: Profile; onExit: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game>();
  const [hud, setHud] = useState<Hud | null>(null);
  const [hideResults, setHideResults] = useState(false);
  const voiceRef = useRef<Voice | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[] | null>(null);
  const [voiceErr, setVoiceErr] = useState('');
  const isHost = !net.online || net.meta.host === net.uid;
  const [requests, setRequests] = useState<FireNet['requests']>([]);
  useEffect(() => {
    if (!net.online) return;
    const fn = net as FireNet;
    const id = setInterval(() => setRequests((cur) => (cur.map((r) => r.id).join() === fn.requests.map((r) => r.id).join() ? cur : [...fn.requests])), 500);
    return () => clearInterval(id);
  }, [net]);
  const zoomRef = useRef(loadZoom());
  const [zoom, setZoomState] = useState(zoomRef.current);
  const overviewRef = useRef(false);
  const [overview, setOverviewState] = useState(false);
  const playingRef = useRef<Station | null>(null);
  const [playing, setPlayingState] = useState<Station | null>(null);
  const [film, setFilm] = useState(false);
  const setPlaying = (b: Station | null) => {
    playingRef.current = b;
    setPlayingState(b);
  };
  const marchRef = useRef<March>(new March());
  const songRef = useRef<RoomMusic>(new RoomMusic());
  const [muted, setMuted] = useState(marchRef.current.muted);
  const [howto, setHowto] = useState(() => localStorage.getItem('gildehausen-howto') !== '1');
  const setZoom = (z: number) => {
    const v = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(z * 100) / 100));
    zoomRef.current = v;
    setZoomState(v);
    localStorage.setItem(ZOOM_KEY, String(v));
  };
  const setOverview = (on: boolean) => {
    overviewRef.current = on;
    setOverviewState(on);
  };

  useEffect(() => {
    const game = new Game(net, { name: profile.name.trim(), look: profile.look }, { bots });
    gameRef.current = game;
    if (import.meta.env.DEV) (window as unknown as { pf: Game }).pf = game;
    if (!net.online) net.startRound(RULES.roundMs);
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const keys = new Set<string>();
    let joy: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
    let raf = 0;
    let last = performance.now();
    let hudAt = 0;
    let lastPlace = '';

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
    };
    resize();
    addEventListener('resize', resize);

    const kd = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      keys.add(e.key.toLowerCase());
      if (e.key.startsWith('Arrow')) e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    addEventListener('keydown', kd);
    addEventListener('keyup', ku);
    const blur = () => keys.clear();
    addEventListener('blur', blur);

    const dpr = () => canvas.width / canvas.clientWidth;
    const down = (e: PointerEvent) => {
      // Mobilgeräte geben Ton erst nach einer Berührung frei
      marchRef.current.unlock();
      songRef.current.unlock();
      const room = voiceRef.current?.room;
      if (room && !room.canPlaybackAudio) room.startAudio().catch(() => undefined);
      if (overviewRef.current) {
        setOverview(false);
        return;
      }
      if (joy) return;
      canvas.setPointerCapture(e.pointerId);
      const r = canvas.getBoundingClientRect();
      joy = { id: e.pointerId, ox: (e.clientX - r.left) * dpr(), oy: (e.clientY - r.top) * dpr(), x: 0, y: 0 };
    };
    const move = (e: PointerEvent) => {
      if (!joy || e.pointerId !== joy.id) return;
      const r = canvas.getBoundingClientRect();
      const R = 48 * dpr();
      let dx = ((e.clientX - r.left) * dpr() - joy.ox) / R;
      let dy = ((e.clientY - r.top) * dpr() - joy.oy) / R;
      const l = Math.hypot(dx, dy);
      if (l > 1) {
        dx /= l;
        dy /= l;
      }
      joy.x = dx;
      joy.y = dy;
    };
    const up = (e: PointerEvent) => {
      if (joy && e.pointerId === joy.id) joy = null;
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom(zoomRef.current * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    };
    canvas.addEventListener('wheel', wheel, { passive: false });

    const loop = (t: number) => {
      const dt = Math.min(50, t - last);
      last = t;
      let ix = 0;
      let iy = 0;
      if (keys.has('arrowleft') || keys.has('a')) ix -= 1;
      if (keys.has('arrowright') || keys.has('d')) ix += 1;
      if (keys.has('arrowup') || keys.has('w')) iy -= 1;
      if (keys.has('arrowdown') || keys.has('s')) iy += 1;
      if (joy) {
        ix = joy.x;
        iy = joy.y;
      }
      // An der Bude steht man still, solange das Mini-Spiel läuft
      if (playingRef.current) ix = iy = 0;
      game.update(dt, { x: ix, y: iy });
      if (overviewRef.current) renderOverview(ctx, game, canvas.width, canvas.height, dpr());
      else render(ctx, game, { W: canvas.width, H: canvas.height, dpr: dpr(), joy, zoom: zoomRef.current });

      const place = MAPS[game.self.map].name;
      if (place !== lastPlace) {
        if (lastPlace) game.toast(place, undefined, game.self.map === 'stadt' ? '🏘️' : '🚪');
        lastPlace = place;
      }
      if (t - hudAt > 150) {
        hudAt = t;
        setHud(makeHud(game));
        // Marschmusik: lauter, je näher der Zug ist; drinnen nur gedämpft
        const pd = paradeDistance(game.now(), game.self.x, game.self.y);
        const near = Math.max(0, 1 - pd / PARADE_RULES.hearRadius);
        marchRef.current.setVolume(game.self.map === 'stadt' ? near * near : 0);
        songRef.current.set(game.self.map, marchRef.current.muted, (game.self.fx.vape ?? 0) > game.now());
        // Im Video-Gespräch Musik leiser drehen, damit man sich versteht
        const duck = voiceRef.current?.inCall ? RULES.musicInCall : 1;
        marchRef.current.duck(duck);
        songRef.current.duck(duck);
        // Video-Chat: Abstände zu den anderen im selben Raum
        const v = voiceRef.current;
        if (v?.room) {
          const me = game.self;
          const dist = new Map<string, number>();
          const myRoom = talkRoomAt(me.map, me.x, me.y);
          for (const o of game.remoteActors()) {
            if (o.map !== me.map) continue;
            // Gesprächsraum: alle darin sind miteinander verbunden
            const same = myRoom && talkRoomAt(o.map, o.x, o.y) === myRoom;
            dist.set(o.id, same ? 0 : Math.hypot(o.x - me.x, o.y - me.y));
          }
          // Eingehakt: immer verbunden und voll zu hören, auch in verschiedenen Räumen
          if (game.couple.with) dist.set(game.couple.with, 0);
          v.update(dist);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    // Bildschirm wach halten
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => undefined);

    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      removeEventListener('keydown', kd);
      removeEventListener('keyup', ku);
      removeEventListener('blur', blur);
      lock?.release();
      voiceRef.current?.stop();
      marchRef.current.stop();
      songRef.current.stop();
    };
  }, []);

  const startVoice = async () => {
    setVoiceErr('');
    const v = new Voice();
    voiceRef.current = v;
    v.onChange = () => setBubbles(v.room ? v.bubbles() : null);
    try {
      await v.start(net.code!, net.uid, profile.name.trim());
    } catch (e) {
      console.error(e);
      v.stop();
      voiceRef.current = null;
      setBubbles(null);
      setVoiceErr(e instanceof Error && e.name === 'NotAllowedError' ? 'Kamera oder Mikro wurde nicht erlaubt.' : 'Video-Chat klappt gerade nicht.');
    }
  };
  const stopVoice = () => {
    voiceRef.current?.stop();
    voiceRef.current = null;
    setBubbles(null);
  };

  useEffect(() => {
    if (hud?.phase === 'running') setHideResults(false);
  }, [hud?.phase]);

  const startRound = () => {
    net.startRound(RULES.roundMs);
    setHideResults(true);
  };

  return (
    <main class="pf-game">
      <canvas ref={canvasRef} class="pf-canvas" />
      {hud && (
        <>
          <div class="pf-hud-top">
            <button class="pf-x" onClick={onExit} aria-label="Verlassen">
              ✕
            </button>
            <div class="pf-score">
              <span>🍺</span>
              <b>{hud.beers}</b>
              {hud.pegel > 0 && <span title="Pegel: die Steuerung schwankt">{hud.pegel >= 0.3 ? '🥴' : '🙂'}</span>}
            </div>
            <div class="pf-score pf-points" title="Gildepunkte dieser Runde">
              <span>⭐</span>
              <b>{hud.points}</b>
              {hud.pointsFlash !== 0 && <em class={hud.pointsFlash < 0 ? 'minus' : ''}>{hud.pointsFlash > 0 ? `+${hud.pointsFlash}` : hud.pointsFlash}</em>}
            </div>
            <div class="pf-score pf-taler" title="Schickeria-Taler">
              <span>🪙</span>
              <b>{hud.taler}</b>
            </div>
            <div class={`pf-clock ${hud.phase}`}>{hud.clock}</div>
            {net.code && <div class="pf-code">Code {net.code}</div>}
          </div>
          <div class="pf-hud-left">
            <div class="pf-bladder" title="Blase">
              {Array.from({ length: RULES.bladder }, (_, i) => (
                <i key={i} class={i < hud.bladder ? 'full' : ''} />
              ))}
            </div>
            {hud.fx.map((f) => (
              <span key={f.emoji} class="pf-fx">
                {f.emoji} {f.left}s
              </span>
            ))}
          </div>
          <div class="pf-board">
            {hud.players.slice(0, 5).map((p, i) => (
              <div key={p.name + i} class={p.me ? 'me' : ''}>
                <span>{i + 1}.</span> {p.name} <b>{p.points}⭐</b>
                <small>{p.beers}🍺</small>
              </div>
            ))}
          </div>
          <div class="pf-toasts">
            {hud.toasts.map((t) => (
              <div key={t.id} class={`pf-toast ${t.bad ? 'bad' : ''}`}>
                <span class="pf-toast-emoji">{t.emoji}</span>
                <div>
                  <b>{t.text}</b>
                  {t.sub && <small>{t.sub}</small>}
                </div>
              </div>
            ))}
          </div>
          <div class="pf-zoom">
            <button onClick={() => setZoom(zoom * 1.2)} aria-label="Näher ran" disabled={overview || zoom >= ZOOM_MAX}>
              ＋
            </button>
            <button onClick={() => setZoom(zoom / 1.2)} aria-label="Weiter weg" disabled={overview || zoom <= ZOOM_MIN}>
              －
            </button>
            <button
              class={`pf-runde ${hud.round.why ? 'dim' : ''}`}
              onClick={() => gameRef.current!.throwRound()}
              aria-label="Runde schmeißen"
              title={hud.round.why || `Runde für ${hud.round.mates + 1} · ${hud.round.cost} Taler`}
            >
              🍻{!hud.round.why && <small>{hud.round.cost}</small>}
            </button>
            <button class={overview ? 'on' : ''} onClick={() => setOverview(!overview)} aria-label="Übersichtskarte">
              🗺️
            </button>
            <button class={howto ? 'on' : ''} onClick={() => setHowto(!howto)} aria-label="Hilfe">
              ❔
            </button>
            <button
              onClick={() => {
                marchRef.current.unlock();
                songRef.current.unlock();
                marchRef.current.setMuted(!muted);
                setMuted(!muted);
              }}
              aria-label={muted ? 'Musik an' : 'Musik aus'}
            >
              {muted ? '🔇' : '🔊'}
            </button>
          </div>
          {overview && <div class="pf-overview-hint">Übersicht · Tippen schließt</div>}
          {howto && (
            <div class="pf-howto" onPointerDown={(e) => e.stopPropagation()}>
              <div class="pf-howto-box">
                <span class="label">So geht's</span>
                <HowTo />
                <button
                  class="btn gold"
                  onClick={() => {
                    localStorage.setItem('gildehausen-howto', '1');
                    setHowto(false);
                  }}
                >
                  Los geht's
                </button>
              </div>
            </div>
          )}
          {!playing && hud.stations.length > 0 && (
            <div class="pf-booth">
              {hud.stations.map((st) =>
                st.wait ? (
                  <span key={st.id}>
                    {STATION_LABEL[st.game]}: wieder in {st.wait} s
                  </span>
                ) : (
                  <button
                    key={st.id}
                    onClick={() => {
                      marchRef.current.unlock();
                      songRef.current.unlock();
                      if (gameRef.current!.startStation(st)) setPlaying(st);
                    }}
                  >
                    {STATION_LABEL[st.game]}
                    {st.cost ? ` · ${st.cost} 🪙` : ''}
                  </button>
                ),
              )}
            </div>
          )}
          {!playing && hud.floor && !hud.canPee && (
            <div class="pf-booth">
              {hud.dancing ? (
                <button onClick={() => gameRef.current!.setDancing(false)}>🛑 Aufhören zu tanzen</button>
              ) : (
                <button onClick={() => gameRef.current!.setDancing(true)} disabled={hud.drinking}>
                  💃 Mittanzen
                </button>
              )}
            </div>
          )}
          {!playing && hud.canPee && (
            <div class="pf-booth">
              <button onClick={() => gameRef.current!.pee()}>🚻 Aufs Klo</button>
            </div>
          )}
          {!playing && !hud.canPee && !hud.floor && !hud.stations.length && hud.shop && (
            <div class="pf-booth">
              {hud.shop.why ? (
                <span>
                  {ITEM_INFO[hud.shop.slot.kind].emoji} {ITEM_INFO[hud.shop.slot.kind].name} · {hud.shop.price} 🪙 · {hud.shop.why}
                </span>
              ) : (
                <button onClick={() => gameRef.current!.buy(hud.shop!.slot)}>
                  {ITEM_INFO[hud.shop.slot.kind].emoji} {ITEM_INFO[hud.shop.slot.kind].name} kaufen · {hud.shop.price} 🪙
                </button>
              )}
            </div>
          )}
          {playing && (playing.game === 'cocktail' || playing.game === 'wein') && (
            <DrinkMenu menu={playing.game} taler={hud.taler} onOrder={(d) => gameRef.current!.order(d)} onClose={() => setPlaying(null)} />
          )}
          {playing && playing.game === 'box' && (
            <Boxautomat
              game={gameRef.current!}
              onDone={(won) => {
                gameRef.current!.stationResult(playing, won, 0);
                setPlaying(null);
              }}
              onClose={() => setPlaying(null)}
            />
          )}
          {playing && playing.game === 'glocken' && <Glockenspiel onClose={() => setPlaying(null)} />}
          {playing && playing.game === 'friseur' && (
            <FriseurView
              onDone={() => gameRef.current!.stationResult(playing, false, 0)}
              onClose={() => setPlaying(null)}
            />
          )}
          {playing && playing.game === 'gildeuhr' && <GildeuhrView onClose={() => setPlaying(null)} />}
          {playing && playing.game === 'eis' && <EisMenu taler={hud.taler} onBuy={(f) => gameRef.current!.buyIce(f)} onClose={() => setPlaying(null)} />}
          {playing && playing.game !== 'cocktail' && playing.game !== 'wein' && playing.game !== 'eis' && playing.game !== 'gildeuhr' && playing.game !== 'box' && playing.game !== 'glocken' && playing.game !== 'friseur' && (
            <MiniGame
              game={playing.game}
              onDone={(won, amount) => {
                gameRef.current!.stationResult(playing, won, amount);
                setPlaying(null);
              }}
            />
          )}
          {hud.kino && !film && !playing && !hud.shop && (
            <div class="pf-booth">
              <button onClick={() => setFilm(true)}>🎬 Film ansehen</button>
            </div>
          )}
          {film && hud.kino && <KinoFilm onClose={() => setFilm(false)} />}
          <CoupleBar c={hud.couple} game={gameRef.current!} online={net.online} />
          {hud.verdict && (
            <div class="pf-verdict">
              <p class="eyebrow">⚖️ Der Gilderichter spricht</p>
              <p class="pf-verdict-charge">„{hud.verdict.charge}“</p>
              <p class="hint">
                Strafe: {hud.verdict.fine} Taler. Wer nicht zahlt, kommt {RULES.richterCage / 1000} Sekunden in den Käfig. Noch {Math.max(0, Math.ceil((hud.verdict.until - Date.now()) / 1000))} s.
              </p>
              <div class="pf-verdict-btns">
                <button class="btn gold small" disabled={hud.taler < hud.verdict.fine} onClick={() => gameRef.current!.answerVerdict(true)}>
                  {hud.taler < hud.verdict.fine ? 'Zu wenig Taler' : `Zahlen · ${hud.verdict.fine} 🪙`}
                </button>
                <button class="btn grey small" onClick={() => gameRef.current!.answerVerdict(false)}>
                  🔒 Lieber in den Käfig
                </button>
              </div>
            </div>
          )}
          {requests[0] && (
            <div class="pf-joinreq">
              <span>
                🙋 <b>{requests[0].n}</b> möchte mitmachen
              </span>
              <button class="btn gold small" onClick={() => (net as FireNet).answer(requests[0].id, true, profile.name.trim())}>
                Annehmen
              </button>
              <button class="btn grey small" onClick={() => (net as FireNet).answer(requests[0].id, false, profile.name.trim())}>
                Ablehnen
              </button>
            </div>
          )}
          {net.online && Voice.available() && (
            <div class="pf-voice">
              {bubbles && (
                <div class="pf-bubbles">
                  {bubbles.map((b) => (
                    <VideoBubble key={b.id} b={b} />
                  ))}
                </div>
              )}
              <div class="pf-voice-btns">
                {!bubbles && (
                  <button class="pf-vbtn" onClick={startVoice} title="Video-Chat bei Nähe">
                    🎥
                  </button>
                )}
                {bubbles && (
                  <>
                    <button class={`pf-vbtn ${voiceRef.current?.mic ? '' : 'off'}`} onClick={() => voiceRef.current?.setMic(!voiceRef.current.mic)}>
                      {voiceRef.current?.mic ? '🎤' : '🔇'}
                    </button>
                    <button class={`pf-vbtn ${voiceRef.current?.cam ? '' : 'off'}`} onClick={() => voiceRef.current?.setCam(!voiceRef.current.cam)}>
                      {voiceRef.current?.cam ? '📷' : '🚫'}
                    </button>
                    <button class="pf-vbtn off" onClick={stopVoice} title="Video-Chat verlassen">
                      ✕
                    </button>
                  </>
                )}
              </div>
              {voiceErr && <p class="pf-voice-err">{voiceErr}</p>}
            </div>
          )}
          {(hud.phase === 'free' || (hud.phase === 'ended' && hideResults)) && isHost && (
            <button class="btn gold pf-start" onClick={startRound}>
              Runde starten ({RULES.roundMs / 60000} Min)
            </button>
          )}
          {hud.phase === 'free' && !isHost && <div class="pf-wait">Freies Rumlaufen, der Gastgeber startet die Runde</div>}
          {hud.phase === 'ended' && hud.standings && !hideResults && <Results standings={hud.standings} isHost={isHost} onAgain={startRound} onClose={() => setHideResults(true)} />}
        </>
      )}
    </main>
  );
}

function VideoBubble({ b }: { b: Bubble }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !b.video) return;
    b.video.attach(el);
    el.play().catch(() => undefined);
    return () => {
      b.video?.detach(el);
    };
  }, [b.video]);
  return (
    <div class={`pf-bubble ${b.speaking ? 'speaking' : ''} ${b.me ? 'me' : ''}`}>
      {b.video ? <video ref={ref} autoPlay playsInline muted /> : <span class="pf-bubble-empty">{b.name.slice(0, 1)}</span>}
      <small>{b.name}</small>
    </div>
  );
}

function CoupleBar({ c, game, online }: { c: Hud['couple']; game: Game; online: boolean }) {
  if (c.incoming.length) {
    const p = c.incoming[0];
    return (
      <div class="pf-couple ask">
        <span>
          🔗 <b>{p.name}</b> möchte sich bei dir einhaken
        </span>
        <button class="btn gold small" onClick={() => game.acceptCouple(p.id)}>
          Einhaken
        </button>
        <button class="btn grey small" onClick={() => game.declineCouple(p.id)}>
          Nein
        </button>
      </div>
    );
  }
  if (c.with)
    return (
      <div class="pf-couple">
        <span>
          🔗 Eingehakt mit <b>{c.with.name}</b>
        </span>
        <button class="btn grey small" onClick={() => game.releaseCouple()}>
          Lösen
        </button>
      </div>
    );
  if (c.req)
    return (
      <div class="pf-couple">
        <span>Warte auf {c.req.name} …</span>
        <button class="btn grey small" onClick={() => game.cancelCouple()}>
          Abbrechen
        </button>
      </div>
    );
  const near = c.nearby[0];
  if (!near) return null;
  return (
    <div class="pf-couple">
      <button class="btn gold small" onClick={() => game.requestCouple(near.id)} title={online ? 'Zusammen laufen und euch überall hören' : 'Zusammen laufen'}>
        🔗 Bei {near.name} einhaken
      </button>
    </div>
  );
}

function makeHud(g: Game): Hud {
  const now = g.now();
  const m = g.net.meta;
  let clock = 'Freies Spiel';
  if (g.phase === 'countdown') clock = `Start in ${Math.ceil(((m.roundStart ?? now) - now) / 1000)}`;
  if (g.phase === 'running') {
    const s = Math.max(0, Math.ceil(((m.roundEnd ?? now) - now) / 1000));
    clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  if (g.phase === 'ended') clock = 'Runde vorbei';
  const fx: Hud['fx'] = [];
  const emo = { fisch: '🐟', gyros: '🍝', charly: '✨', mett: '🥖', rose: '🌹', vape: '💨', cage: '🔒' } as const;
  for (const k of Object.keys(emo) as (keyof typeof emo)[]) {
    const until = g.self.fx[k];
    if (until && until > now) fx.push({ emoji: emo[k], left: Math.ceil((until - now) / 1000) });
  }
  const players = [g.self, ...g.bots, ...g.remoteActors()].map((a) => ({ name: a.name, beers: a.beers, points: score(a), me: a === g.self })).sort((a, b) => b.points - a.points || b.beers - a.beers);
  const name = (id: string | null) => (id ? { id, name: g.net.others.get(id)?.n ?? g.bots.find((b) => b.id === id)?.name ?? '?' } : null);
  const couple = { with: name(g.couple.with), req: name(g.couple.req), incoming: g.incomingCouple(), nearby: g.couple.with ? [] : g.nearbyForCouple() };
  return { beers: g.self.beers, bladder: g.self.bladder, fx, phase: g.phase, clock, toasts: [...g.toasts], place: MAPS[g.self.map].name, kino: g.self.map === 'kino', players, standings: g.standings, drinking: g.self.drinking > 0, couple, stations: g.stationsNear(), shop: g.shopNear(), taler: g.self.taler, canPee: g.canPee(), round: g.roundInfo(), pegel: g.pegelLevel(), floor: g.onDanceFloor(), dancing: !!g.self.fx.dance, points: score(g.self), pointsFlash: g.pointsFlash && g.pointsFlash.until > Date.now() ? g.pointsFlash.n : 0, verdict: g.verdict };
}

function Results({ standings, isHost, onAgain, onClose }: { standings: NonNullable<Game['standings']>; isHost: boolean; onAgain: () => void; onClose: () => void }) {
  const king = standings[0];
  return (
    <div class="pf-results">
      <div class="pf-results-card">
        <p class="eyebrow">Gildekönig von Gildehausen</p>
        <div class="pf-king">
          <Sprite look={king.look} dir={0} scale={5} drinking />
          <span class="pf-crown">👑</span>
        </div>
        <h2>{king.name}</h2>
        <p class="hint">
          {king.points} ⭐ · {king.beers} Biere
        </p>
        <ol class="pf-ranking">
          {standings.map((s) => (
            <li key={s.id} class={s.me ? 'me' : ''}>
              <span>{s.name}</span>
              <small>{s.beers} 🍺</small>
              <b>{s.points} ⭐</b>
            </li>
          ))}
        </ol>
        {isHost && (
          <button class="btn gold" onClick={onAgain}>
            Nochmal
          </button>
        )}
        <button class="btn grey" onClick={onClose}>
          Weiter rumlaufen
        </button>
      </div>
    </div>
  );
}

/** Film im Lili-Kino: YouTube oder eigene Videodatei, siehe kino-config.ts. */
function KinoFilm({ onClose }: { onClose: () => void }) {
  const f = filmSource();
  return (
    <div class="pf-mini" onClick={onClose}>
      <div class="pf-film" onClick={(e) => e.stopPropagation()}>
        {f?.kind === 'youtube' && <iframe src={f.src} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen title="Film im Lili-Kino" />}
        {f?.kind === 'file' && <video src={f.src} controls autoPlay playsInline />}
        {!f && <p>🎬 Der Film folgt bald.</p>}
        <button onClick={onClose}>Schließen</button>
      </div>
    </div>
  );
}

const STATION_LABEL: Record<Station['game'], string> = {
  dosen: '🥫 Dosenwerfen',
  schiessen: '🎯 Schießbude',
  rad: '🎡 Glücksrad',
  quiz: '❓ Quiz',
  zapfen: '🍺 Job: Bier zapfen',
  spuelen: '🫧 Job: Gläser spülen',
  fischjob: '🐟 Job: Fischbrötchen verkaufen',
  werfen: '🍾 Wurfecke',
  cocktail: '🍸 Cocktails bestellen',
  wein: '🍷 Wein bestellen',
  eis: '🍦 Eis kaufen',
  gildeuhr: '⏰ Gildeuhr angucken',
  box: '🥊 Boxautomat',
  glocken: '🔔 Glockenspiel ansehen',
  friseur: `✂️ Haare schneiden · ${RULES.friseurPrice} 🪙`,
};

const EIS_SORTEN = [
  { id: 'vanille', name: 'Vanille', col: '#f6e7b4' },
  { id: 'schoko', name: 'Schoko', col: '#6b3e26' },
  { id: 'erdbeer', name: 'Erdbeer', col: '#f28aa0' },
  { id: 'stracciatella', name: 'Stracciatella', col: '#f4f1ea' },
  { id: 'zitrone', name: 'Zitrone', col: '#f7e463' },
  { id: 'pistazie', name: 'Pistazie', col: '#a8c66c' },
  { id: 'malaga', name: 'Malaga', col: '#c9a27a' },
];

/** Buenos Haires: Rasho schneidet, erzählt dabei von Messi, danach gibt es Bonuspunkte. */
function FriseurView({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const [p, setP] = useState(0);
  const [line] = useState(() => RASHO_MESSI[Math.floor(Math.random() * RASHO_MESSI.length)]);
  const paid = useRef(false);
  const finish = () => {
    if (paid.current) return;
    paid.current = true;
    onDone();
  };
  useEffect(() => {
    const t0 = performance.now();
    const id = setInterval(() => {
      const f = Math.min(1, (performance.now() - t0) / 4000);
      setP(f);
      if (f >= 1) {
        clearInterval(id);
        finish();
      }
    }, 80);
    return () => {
      clearInterval(id);
      finish();
    };
  }, []);
  const done = p >= 1;
  return (
    <div class="pf-mini" onClick={() => done && onClose()}>
      <div class="pf-menu friseur" onClick={(e) => e.stopPropagation()}>
        <header>
          <b>💈 Buenos Haires</b>
          <span>Rasho</span>
        </header>
        <p class="pf-friseur-talk">„{line}“</p>
        <div class="pf-friseur-snip" aria-hidden="true">
          <span style={{ transform: `rotate(${Math.sin(p * 40) * 25}deg)` }}>✂️</span>
        </div>
        <div class="pf-friseur-bar">
          <i style={{ width: `${p * 100}%` }} />
        </div>
        {done ? (
          <>
            <p class="pf-friseur-done">Frisch geschnitten! +{RULES.ptFriseur} ⭐</p>
            <button onClick={onClose}>Danke, Rasho</button>
          </>
        ) : (
          <p class="pf-friseur-done">Schnipp, schnapp …</p>
        )}
      </div>
    </div>
  );
}

/** Eisdiele: Anzahl Kugeln wählen (1 bis 8), Sorten antippen; ab der sechsten fragt der Eismacher nach. */
function EisMenu({ taler, onBuy, onClose }: { taler: number; onBuy: (farben: string[]) => string; onClose: () => void }) {
  const [kugeln, setKugeln] = useState<string[]>(['vanille']);
  const [msg, setMsg] = useState('');
  const n = kugeln.length;
  const price = n * RULES.eisPerKugel;
  const col = (id: string) => EIS_SORTEN.find((s) => s.id === id)!.col;
  const setAnzahl = (k: number) => {
    const next = kugeln.slice(0, k);
    while (next.length < k) next.push(EIS_SORTEN[next.length % EIS_SORTEN.length].id);
    setKugeln(next);
  };
  return (
    <div class="pf-mini" onClick={onClose}>
      <div class="pf-menu eis" onClick={(e) => e.stopPropagation()}>
        <header>
          <b>Eisdiele</b>
          <span>{taler} 🪙</span>
        </header>
        <div class="pf-eis-cone">
          <div class="pf-eis-stack">
            {kugeln.map((k, i) => (
              <i key={i} style={{ background: col(k) }} />
            ))}
          </div>
          <div class="pf-eis-waffel" />
        </div>
        {n > 5 && <p class="pf-eis-frage">🧑‍🍳 „Junge, bist du Thomas?“</p>}
        <div class="pf-eis-anzahl" role="group" aria-label="Anzahl Kugeln">
          <span>Kugeln</span>
          {Array.from({ length: RULES.eisMax }, (_, i) => i + 1).map((k) => (
            <button key={k} class={k === n ? 'on' : ''} disabled={taler < k * RULES.eisPerKugel} onClick={() => setAnzahl(k)}>
              {k}
            </button>
          ))}
        </div>
        <p class="pf-eis-hint">Sorte antippen: ändert die oberste Kugel</p>
        <div class="pf-eis-sorten">
          {EIS_SORTEN.map((s) => (
            <button key={s.id} onClick={() => setKugeln([...kugeln.slice(0, -1), s.id])}>
              <i style={{ background: s.col }} />
              {s.name}
            </button>
          ))}
        </div>
        <div class="pf-eis-actions">
          <button
            class="pf-menu-close"
            onClick={() => {
              const why = onBuy(kugeln.map(col));
              if (why) setMsg(why);
              else onClose();
            }}
          >
            {`${n} ${n === 1 ? 'Kugel' : 'Kugeln'} kaufen · ${price} 🪙`}
          </button>
        </div>
        {msg && <p class="pf-menu-msg">{msg}</p>}
      </div>
    </div>
  );
}

/** Getränkekarte der Cocktail- oder Weinbar. */
function DrinkMenu({ menu, taler, onOrder, onClose }: { menu: 'cocktail' | 'wein'; taler: number; onOrder: (d: Drink) => string; onClose: () => void }) {
  const [msg, setMsg] = useState('');
  const m = MENUS[menu];
  return (
    <div class="pf-mini" onClick={onClose}>
      <div class={`pf-menu ${menu}`} onClick={(e) => e.stopPropagation()}>
        <header>
          <b>{m.title}</b>
          <span>{taler} 🪙</span>
        </header>
        <ul>
          {m.drinks.map((d) => (
            <li key={d.id}>
              <button
                disabled={taler < d.price}
                onClick={() => {
                  const why = onOrder(d);
                  if (why) setMsg(why);
                  else onClose();
                }}
              >
                <span class="pf-menu-emoji">{d.emoji}</span>
                <span class="pf-menu-name">
                  <b>{d.name}</b>
                  <small>{d.text}</small>
                </span>
                <span class="pf-menu-price">{d.price} 🪙</span>
              </button>
            </li>
          ))}
        </ul>
        {msg && <p class="pf-menu-msg">{msg}</p>}
        <button class="pf-menu-close" onClick={onClose}>
          Schließen
        </button>
      </div>
    </div>
  );
}
