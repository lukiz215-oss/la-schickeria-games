import { useEffect, useState } from 'preact/hooks';

/** Gildefest 2027: Pfingstsonntag, 16. Mai 2027 (deutsche Zeit). */
const FEST = { y: 2027, m: 5, d: 16 };

/** Heutiges Datum in Deutschland, unabhängig von der Zeitzone des Geräts. */
function berlinToday(now: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { y: get('year'), m: get('month'), d: get('day') };
}

/** Tage bis Pfingsten: springt in der Nacht vom 15. auf den 16. Mai 2027 auf 0. */
export function daysToFest(now = new Date()) {
  const b = berlinToday(now);
  const diff = (Date.UTC(FEST.y, FEST.m - 1, FEST.d) - Date.UTC(b.y, b.m - 1, b.d)) / 86400000;
  return Math.max(0, Math.round(diff));
}

/** Restzeit bis Mitternacht vor Pfingsten (16.05.2027 00:00 deutscher Zeit = 15.05. 22:00 UTC). */
function restMs(now: Date) {
  return Math.max(0, Date.UTC(2027, 4, 15, 22, 0, 0) - now.getTime());
}

export function GildeuhrView({ onClose }: { onClose: () => void }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 250);
    return () => clearInterval(id);
  }, []);
  const days = daysToFest(now);
  const ms = restMs(now);
  const h = Math.floor(ms / 3600000);
  const min = Math.floor((ms % 3600000) / 60000);
  const sec = Math.floor((ms % 60000) / 1000);
  // Das Zifferblatt läuft rückwärts: die Zeiger zeigen die verbleibenden Stunden und Minuten
  const minAng = -((ms / 60000) % 60) * 6;
  const hourAng = -((ms / 3600000) % 12) * 30;
  const secAng = -((ms / 1000) % 60) * 6;
  const granite = 'url(#granit)';
  return (
    <div class="pf-mini" onClick={onClose}>
      <div class="pf-uhr" onClick={(e) => e.stopPropagation()}>
        <svg viewBox="0 0 300 520" role="img" aria-label={`Gildeuhr: noch ${days} Tage bis Pfingsten`}>
          <defs>
            <pattern id="granit" width="18" height="18" patternUnits="userSpaceOnUse">
              <rect width="18" height="18" fill="#a8968c" />
              <circle cx="3" cy="4" r="1" fill="#7d6c64" />
              <circle cx="12" cy="9" r="1.2" fill="#c4b3a8" />
              <circle cx="7" cy="14" r="0.8" fill="#6e5f58" />
              <circle cx="15" cy="2" r="0.7" fill="#d3c4ba" />
              <path d="M0 16 L18 6" stroke="#b9a89d" stroke-width="0.6" />
            </pattern>
            <linearGradient id="schatten" x1="0" x2="1">
              <stop offset="0" stop-color="#000" stop-opacity="0" />
              <stop offset="1" stop-color="#000" stop-opacity="0.25" />
            </linearGradient>
          </defs>
          {/* Pflaster */}
          <rect x="0" y="470" width="300" height="50" fill="#8a3e30" />
          <rect x="40" y="478" width="220" height="34" fill="#5c5a58" />
          {/* Turm */}
          <rect x="125" y="20" width="50" height="40" fill={granite} />
          <rect x="95" y="60" width="110" height="70" fill={granite} />
          <rect x="70" y="105" width="160" height="300" fill={granite} />
          <rect x="70" y="105" width="160" height="300" fill="url(#schatten)" />
          <rect x="70" y="105" width="160" height="2" fill="#7d6c64" />
          <rect x="70" y="180" width="160" height="2" fill="#7d6c64" />
          <rect x="70" y="250" width="160" height="2" fill="#7d6c64" />
          {/* drei Rundbogenfenster */}
          {/* drei Rundbogenfenster: darin steht der Countdown, eine Ziffer pro Fenster */}
          {String(Math.min(days, 999)).padStart(3, '0').split('').map((z, i) => {
            const x = 117 + i * 24;
            return (
              <g key={i}>
                <path d={`M${x} 178 v-20 a9 10 0 0 1 18 0 v20 z`} fill="#2a2420" />
                <path d={`M${x + 2} 176 v-18 a7 8 0 0 1 14 0 v18 z`} fill="#f4efe6" />
                <text x={x + 9} y={172} text-anchor="middle" font-family="Georgia, serif" font-size="15" font-weight="700" fill="#1a1208">
                  {z}
                </text>
              </g>
            );
          })}
          {/* Uhr */}
          <circle cx="150" cy="105" r="46" fill="#2a2420" />
          <circle cx="150" cy="105" r="40" fill="#f4efe6" />
          {Array.from({ length: 12 }, (_, i) => {
            const k = i === 0 ? 12 : 12 - i; // rückwärts: 12, 11, 10 … im Uhrzeigersinn
            const a = (i * 30 * Math.PI) / 180;
            return (
              <text key={i} x={150 + Math.sin(a) * 31} y={105 - Math.cos(a) * 31 + 5} text-anchor="middle" font-family="Georgia, serif" font-size="12" font-weight="700" fill="#222">
                {k}
              </text>
            );
          })}
          <g stroke-linecap="round">
            <line x1="150" y1="105" x2="150" y2="83" stroke="#222" stroke-width="4" transform={`rotate(${hourAng} 150 105)`} />
            <line x1="150" y1="105" x2="150" y2="73" stroke="#222" stroke-width="2.6" transform={`rotate(${minAng} 150 105)`} />
            <line x1="150" y1="112" x2="150" y2="72" stroke="#b03a2e" stroke-width="1" transform={`rotate(${secAng} 150 105)`} />
          </g>
          <circle cx="150" cy="105" r="3" fill="#b08d3a" />
          {/* Spitzbogen mit Trommler */}
          <path d="M112 380 V250 Q150 190 188 250 V380 Z" fill="#3a3230" />
          <path d="M112 380 V250 Q150 190 188 250 V380 Z" fill="#c7d3d8" opacity="0.25" />
          <g fill="#3d3833">
            <rect x="138" y="236" width="24" height="5" rx="1" />
            <rect x="142" y="214" width="16" height="23" />
            <path d="M156 214 l6 -9 l2 4 z" fill="#4d6b3a" />
            <circle cx="150" cy="250" r="9" fill="#4a423c" />
            <rect x="139" y="258" width="22" height="48" rx="4" />
            <ellipse cx="146" cy="300" rx="16" ry="9" fill="#5a4a3a" />
            <ellipse cx="146" cy="296" rx="16" ry="5" fill="#7a6a58" />
            <rect x="141" y="306" width="7" height="40" />
            <rect x="152" y="306" width="7" height="40" />
            <rect x="138" y="344" width="11" height="5" rx="2" />
            <rect x="151" y="344" width="11" height="5" rx="2" />
          </g>
          {/* Sockel mit Tafel */}
          <rect x="55" y="380" width="190" height="95" fill={granite} />
          <rect x="55" y="380" width="190" height="95" fill="url(#schatten)" />
          <path d="M100 378 L200 372 L205 420 L95 428 Z" fill="#8a786f" />
          <text x="150" y="394" text-anchor="middle" font-family="'UnifrakturMaguntia', 'Old English Text MT', Georgia, serif" font-size="13" fill="#2a2222" transform="rotate(-3 150 400)">
            Wildeshauser
          </text>
          <text x="150" y="408" text-anchor="middle" font-family="'UnifrakturMaguntia', 'Old English Text MT', Georgia, serif" font-size="13" fill="#2a2222" transform="rotate(-3 150 400)">
            Schützengilde
          </text>
          <text x="150" y="421" text-anchor="middle" font-family="Georgia, serif" font-size="10" fill="#2a2222" transform="rotate(-3 150 400)">
            von 1403
          </text>
          {/* Bronzetafel an der Seite */}
          <rect x="232" y="200" width="16" height="70" fill="#3a2e22" />
        </svg>
        <div class="pf-uhr-count">
          {days > 0 ? (
            <>
              <b>{days}</b>
              <span>{days === 1 ? 'Tag' : 'Tage'} bis zum Gildefest 2027</span>
              <small>
                Pfingsten, 16. Mai 2027 · noch {h} Std {String(min).padStart(2, '0')} Min {String(sec).padStart(2, '0')} Sek
              </small>
            </>
          ) : (
            <>
              <b>0</b>
              <span>Es ist Pfingsten! Auf zum Gildefest 🎉</span>
            </>
          )}
        </div>
        <button class="pf-menu-close" onClick={onClose}>
          Schließen
        </button>
      </div>
    </div>
  );
}
