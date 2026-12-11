/**
 * Felder der Saufomat-Walze.
 *
 * Neues Feld: einfach einen Eintrag ergänzen. Ein Feld mit `aktiv: false` bleibt in der Liste,
 * landet aber nicht auf der Walze. `gewicht` (Standard 1) macht ein Feld häufiger (2) oder seltener (0.5).
 */
export interface SaufOption {
  id: string;
  /** Kurzer Titel auf der Walze */
  titel: string;
  /** Symbol auf der Walze */
  symbol: string;
  /** Anweisung im kleinen Bildschirm, als Imperativ */
  anweisung: string;
  aktiv?: boolean;
  gewicht?: number;
}

export const SAUF_OPTIONEN: SaufOption[] = [
  { id: 'shot', titel: 'Ein Shot', symbol: '🥃', anweisung: 'Trinke einen Shot!' },
  { id: 'ex', titel: 'Und Ex!', symbol: '🍺', anweisung: 'Trinke dein Getränk auf ex!' },
  { id: 'alle-ex', titel: 'Ham alle? Dann ex!', symbol: '🍻', anweisung: 'Alle trinken ihr Getränk aus!' },
  { id: 'shot-geschenk', titel: 'Shot Geschenk', symbol: '🎁', anweisung: 'Verteile einen Shot!' },
  { id: 'double-geschenk', titel: 'Double Shot Geschenk', symbol: '🎁🎁', anweisung: 'Verteile zwei Shots!' },
  {
    id: 'finger-duell',
    titel: 'Finger-Duell',
    symbol: '✋',
    anweisung: 'Fordere zwei Leute zum Fingerspiel heraus! Gespielt wird um ein Glas nach Wahl.',
  },

  { id: 'trinkpartner', titel: 'Trinkpartner', symbol: '🤝', anweisung: 'Wähle eine Person, die mit dir trinkt!' },
  { id: 'neue-regel', titel: 'Neue Regel', symbol: '📜', anweisung: 'Stelle eine Regel auf, die bis zum nächsten Dreh gilt!' },
  { id: 'pause', titel: 'Pause', symbol: '😎', anweisung: 'Lehn dich zurück, diesmal trinkt niemand!' },
  { id: 'linker-nachbar', titel: 'Linker Nachbar', symbol: '👈', anweisung: 'Lass deinen linken Nachbarn einen Shot trinken!' },
  { id: 'zwischenwasser', titel: 'Zwischenwasser', symbol: '💧', anweisung: 'Verteile ein Wasser an eine Person deiner Wahl!' },
  { id: 'schoener-charly', titel: 'Schöner Charly', symbol: '🥂', anweisung: 'Trinke einen Charly mit einer Person deiner Wahl!' },
  { id: 'kuemmer-dich', titel: 'Kümmer dich!', symbol: '🛒', anweisung: 'Besorge Getränke für alle, die noch etwas trinken wollen!' },
  { id: 'weihnaxtmann', titel: 'Du bist der Weihnaxtmann', symbol: '🎅', anweisung: 'Lass dich bis zur nächsten Runde von allen mit „Weihnaxtmann“ ansprechen!' },
];

export const aktiveOptionen = () => SAUF_OPTIONEN.filter((o) => o.aktiv !== false);

/** Zufällige Auswahl nach Gewicht, mit kryptographischem Zufall. */
export function ziehe(optionen: SaufOption[]): number {
  const gewichte = optionen.map((o) => Math.max(0, o.gewicht ?? 1));
  const summe = gewichte.reduce((a, b) => a + b, 0);
  const r = (crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * summe;
  let acc = 0;
  for (let i = 0; i < gewichte.length; i++) {
    acc += gewichte[i];
    if (r < acc) return i;
  }
  return optionen.length - 1;
}
