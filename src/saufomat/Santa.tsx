import { useId } from 'preact/hooks';

/** Kleiner, beschwipster Weihnachtsmann: sitzt oben auf dem Automaten, schwankt und nimmt immer wieder einen Schluck. */
export function Santa({ class: cls, prost }: { class?: string; prost?: boolean }) {
  const wange = `sfWange${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <div class={`${cls ?? ''}${prost ? ' prost' : ''}`} aria-hidden="true">
      <span class="sf-hicks">hicks!</span>
      <svg viewBox="0 0 110 120" class="sf-santa-svg">
        <defs>
          <radialGradient id={wange} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ff5a6e" stop-opacity="0.9" />
            <stop offset="100%" stop-color="#ff5a6e" stop-opacity="0" />
          </radialGradient>
        </defs>
        {/* Körper */}
        <path d="M22 118 C20 92 30 76 52 74 C74 76 84 92 82 118 Z" fill="#c8102e" />
        <rect x="21" y="100" width="62" height="8" rx="2" fill="#1b1b1b" />
        <rect x="46" y="98.5" width="12" height="11" rx="2" fill="#f2c94c" />
        <rect x="49" y="101.5" width="6" height="5" fill="#1b1b1b" />
        {/* Arm links, hängt schlaff */}
        <path d="M26 86 C14 92 12 104 18 112" stroke="#c8102e" stroke-width="10" fill="none" stroke-linecap="round" />
        <circle cx="18" cy="113" r="5.5" fill="#f4f4f4" />
        {/* Kopf */}
        <g class="sf-santa-head">
          <circle cx="52" cy="50" r="19" fill="#f6c9a4" />
          {/* Bart */}
          <path d="M31 50 C30 72 40 84 52 86 C64 84 74 72 73 50 C68 60 60 64 52 64 C44 64 36 60 31 50 Z" fill="#fafafa" />
          <path d="M40 61 C45 58 50 60 52 62 C54 60 59 58 64 61 C60 64 55 65 52 64 C49 65 44 64 40 61 Z" fill="#ececec" />
          {/* rote Bäckchen */}
          <circle cx="39" cy="53" r="7" fill={`url(#${wange})`} />
          <circle cx="65" cy="53" r="7" fill={`url(#${wange})`} />
          {/* glasige Augen: schielend, Lider halb zu */}
          <ellipse cx="44" cy="47" rx="4.6" ry="3.8" fill="#fff" />
          <ellipse cx="60" cy="47" rx="4.6" ry="3.8" fill="#fff" />
          <circle cx="46" cy="48.4" r="1.9" fill="#2a1a10" />
          <circle cx="58.4" cy="48.6" r="1.9" fill="#2a1a10" />
          <path d="M39.2 47.6 A4.8 4.8 0 0 1 48.8 46.4 Z" fill="#eab08c" />
          <path d="M55.2 46.4 A4.8 4.8 0 0 1 64.8 47.6 Z" fill="#eab08c" />
          <path d="M39.2 47.6 L48.8 46.4 M55.2 46.4 L64.8 47.6" stroke="#5a3422" stroke-width="1.3" stroke-linecap="round" />
          <path d="M39 41 q5 -3 10 1 M55 42 q5 -4 10 -1" stroke="#fafafa" stroke-width="2.4" fill="none" stroke-linecap="round" />
          {/* Schnapsnase */}
          <circle cx="52" cy="54" r="5.2" fill="#e8344e" />
          <circle cx="50.3" cy="52.3" r="1.5" fill="#ff9aa8" />
          {/* schiefes Grinsen */}
          <path d="M45 62 q8 5 14 -1" stroke="#7a2a2a" stroke-width="2" fill="none" stroke-linecap="round" />
          {/* verrutschte Mütze */}
          <g transform="rotate(-22 52 34)">
            <path d="M32 36 C34 14 54 6 74 18 C80 22 84 30 86 40 C76 30 66 30 70 36 Z" fill="#c8102e" />
            <rect x="29" y="31" width="46" height="9" rx="4.5" fill="#fafafa" />
            <circle cx="86" cy="41" r="6" fill="#fafafa" />
          </g>
        </g>
        {/* Arm rechts mit Krug */}
        <g class="sf-santa-arm">
          <path d="M78 86 C90 86 95 78 94 68" stroke="#c8102e" stroke-width="10" fill="none" stroke-linecap="round" />
          <g transform="translate(86 44) rotate(14)">
            {/* Bierkrug aus Glas */}
            <path d="M17 5 h4 a4 4 0 0 1 4 4 v4 a4 4 0 0 1 -4 4 h-4" fill="none" stroke="#dfe8ee" stroke-width="2.6" />
            <rect x="0" y="0" width="17" height="22" rx="2.5" fill="#f2a81d" />
            <rect x="0" y="0" width="17" height="22" rx="2.5" fill="none" stroke="#e8f1f6" stroke-width="1.6" />
            <rect x="2.5" y="3" width="2.2" height="16" rx="1" fill="#fff" opacity="0.45" />
            <path d="M-2 2 C0 -5 6 -4 8 -2 C10 -6 17 -5 19 1 Z" fill="#fff" />
            <circle cx="9" cy="12" r="1.1" fill="#ffe08a" />
            <circle cx="12.5" cy="16" r="0.9" fill="#ffe08a" />
            <circle cx="7.5" cy="17.5" r="0.7" fill="#ffe08a" />
          </g>
          <circle cx="94" cy="66" r="5.5" fill="#f4f4f4" />
        </g>
      </svg>
    </div>
  );
}
