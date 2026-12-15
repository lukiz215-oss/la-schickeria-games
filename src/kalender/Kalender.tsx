import { useState } from 'preact/hooks';
import { QUELLE, type Termin, TERMINE } from './termine';

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const TAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/** Heutiges Datum in Wildeshausen als JJJJ-MM-TT. */
const heute = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());

const tag = (t: Termin) => {
  const [y, m, d] = t.datum.split('-').map(Number);
  return { y, m, d, wt: TAGE[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] };
};

export function Kalender() {
  const [nurAlle, setNurAlle] = useState(false);
  const h = heute();
  const liste = TERMINE.filter((t) => !nurAlle || t.fuer === 'Für alle');
  const naechster = liste.find((t) => t.datum >= h);
  const monate = new Map<string, Termin[]>();
  for (const t of liste) {
    const k = t.datum.slice(0, 7);
    monate.set(k, [...(monate.get(k) ?? []), t]);
  }
  return (
    <div class="kal">
      <div class="segmented kal-filter">
        <button class={!nurAlle ? 'on' : ''} onClick={() => setNurAlle(false)}>
          Alle Termine
        </button>
        <button class={nurAlle ? 'on' : ''} onClick={() => setNurAlle(true)}>
          Nur „Für alle“
        </button>
      </div>
      {[...monate].map(([k, ts]) => {
        const [y, m] = k.split('-').map(Number);
        return (
          <section key={k} class="kal-monat">
            <h2>
              {MONATE[m - 1]} {y}
            </h2>
            {ts.map((t) => {
              const d = tag(t);
              const vorbei = t.datum < h;
              return (
                <div key={t.datum + t.titel} class={`kal-termin ${t.fest ? 'fest' : ''} ${vorbei ? 'vorbei' : ''} ${t === naechster ? 'next' : ''}`}>
                  <div class="kal-datum">
                    <small>{d.wt}</small>
                    <strong>{d.d}.</strong>
                  </div>
                  <div class="kal-text">
                    {t === naechster && <span class="kal-badge">Als Nächstes</span>}
                    <strong>{t.titel}</strong>
                    <small>
                      {[t.zeit && `${t.zeit} Uhr`, t.fuer].filter(Boolean).join(' · ')}
                    </small>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
      <p class="hint kal-quelle">
        Quelle: <a href={QUELLE} target="_blank" rel="noopener">wildeshauser-schuetzengilde.de/termine</a>. Ohne Gewähr, Änderungen dort.
      </p>
    </div>
  );
}
