import { useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { GAMES } from '../game';

const KIND: Record<string, string> = {
  estimate: 'Schätzspiel · 300 / 200 / 100 / 50 Punkte',
  mini: 'Mini-Game · 200 / 150 / 100 / 50 Punkte',
  drei: 'Kernspiel · 500 Punkte minus 100 pro Platz',
};
const MODE: Record<string, string> = {
  team: 'Ihr gebt als Team eine gemeinsame Antwort ab.',
  person: 'Jede Person spielt selbst, eure Ergebnisse werden zusammengezählt.',
  mixed: 'Ihr spielt einzeln und als Team.',
  none: 'Alle spielen gleichzeitig.',
};

/** Kleines ⓘ hinter einem Spielnamen; öffnet ein Blatt mit Regeln und Wertung. */
export function GameInfo({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const def = GAMES[id];
  if (!def) return null;
  return (
    <>
      <button
        type="button"
        class="info-btn"
        aria-label={`Infos zu ${def.name}`}
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
      >
        i
      </button>
      {open && createPortal(
        <div class="info-backdrop" onClick={() => setOpen(false)}>
          <div class="dialog info-sheet" onClick={(e) => e.stopPropagation()}>
            <div class="game-icon">{def.icon}</div>
            <h2>{def.name}</h2>
            <p class="info-rule">{def.rule}</p>
            <ul class="info-facts">
              <li>{KIND[def.kind]}</li>
              <li>{MODE[def.mode]}</li>
              {def.earlyEnd && <li>Die Runde endet früher, sobald alle fertig sind.</li>}
              <li>Letzter Platz bekommt 0 Punkte und trinkt. In goldenen Runden zählen die Punkte doppelt.</li>
            </ul>
            <button class="btn grey" onClick={() => setOpen(false)}>Verstanden</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
