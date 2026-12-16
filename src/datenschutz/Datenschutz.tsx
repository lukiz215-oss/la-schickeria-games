import { useState } from 'preact/hooks';

/**
 * Datenschutzhinweis (#/datenschutz).
 * KONTAKT unten ausfüllen, bevor die Seite geteilt wird.
 */
const KONTAKT = '[Name und E-Mail-Adresse des Betreibers eintragen]';

/** Präfixe der Einträge, die das Spiel im Gerätespeicher anlegt. Andere Seiten unter github.io bleiben unberührt. */
const PREFIXES = ['schickeria.', 'pfingsten.', 'gildehausen', 'saufomat'];

function clearDevice(): number {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && PREFIXES.some((p) => k.startsWith(p))) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
  return keys.length;
}

export function Datenschutz() {
  const [done, setDone] = useState<number | null>(null);
  return (
    <main class="screen datenschutz">
      <a class="ds-back" href="#/">‹ Zurück</a>
      <h1>Datenschutz</h1>
      <p class="hint">Kurz und ehrlich: was mit deinen Daten passiert, wenn du hier spielst.</p>

      <section class="card ds-card">
        <h2>Wer steckt dahinter?</h2>
        <p>
          La Schickeria Games ist ein privates, kostenloses Hobbyprojekt für Freunde. Es gibt keine Werbung, kein Tracking, keine Analyse-Tools und keine
          Cookies. Verantwortlich und Ansprechpartner: {KONTAKT}.
        </p>
      </section>

      <section class="card ds-card">
        <h2>Was gespeichert wird</h2>
        <p>
          <b>Spielname und Bild.</b> Den Namen, das Selfie oder Emoji und deine Spielstände (Punkte, Taler, Biere, in Gildehausen auch deine Position) speichern
          wir in einer Firebase Realtime Database von Google mit Standort in Belgien (europe-west1). Sehen können sie nur die Leute im selben Spielraum. Das
          Selfie ist ein kleines Bild (128 Pixel) und freiwillig, ein Emoji tut es auch.
        </p>
        <p>
          <b>Anmeldung ohne Konto.</b> Damit die Datenbank weiß, welcher Eintrag zu wem gehört, vergibt Firebase deinem Browser eine zufällige anonyme ID. Es
          gibt keine E-Mail, kein Passwort und kein Konto.
        </p>
        <p>
          <b>Auf deinem Gerät.</b> Name, Figur, Ton- und Zoom-Einstellungen und der letzte Spielcode liegen im Speicher deines Browsers (localStorage), damit du
          sie nicht jedes Mal neu eingeben musst. Du kannst sie unten löschen.
        </p>
      </section>

      <section class="card ds-card">
        <h2>Wer technisch mitliest</h2>
        <p>
          <b>GitHub Pages</b> (GitHub Inc., USA) liefert die Seite aus. Dabei wird wie bei jeder Webseite deine IP-Adresse kurz in Server-Protokollen
          verarbeitet.
        </p>
        <p>
          <b>Google Firebase</b> (Google Ireland Ltd.) betreibt Datenbank und anonyme Anmeldung, siehe oben.
        </p>
        <p>
          <b>Video und Sprache in Gildehausen</b> laufen über LiveKit Cloud (LiveKit Inc., USA), aber nur, wenn du Kamera oder Mikrofon freigibst und anderen
          Spielern nahe kommst. Es wird nichts aufgezeichnet. Die Zugangsberechtigung dafür holt das Spiel über einen kleinen Dienst bei Cloudflare, der dabei
          deine IP-Adresse sieht.
        </p>
        <p>
          <b>Lili-Kino in Gildehausen:</b> Der Film kommt von YouTube (Google) im datensparsamen Modus „youtube-nocookie“. Erst wenn du das Kino betrittst,
          wird er geladen.
        </p>
        <p class="ds-small">
          Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (das Spiel soll funktionieren), für Selfie, Kamera und Mikrofon deine Einwilligung nach Art. 6 Abs.
          1 lit. a DSGVO. Bei Anbietern in den USA erfolgt die Übermittlung auf Grundlage des EU-US Data Privacy Framework bzw. der
          EU-Standardvertragsklauseln.
        </p>
      </section>

      <section class="card ds-card">
        <h2>Löschen</h2>
        <p>
          In Gildehausen verschwindet dein Spieler aus der Datenbank, sobald du die Welt verlässt. Räume vom Partyspiel bleiben gespeichert, bis wir sie
          löschen. Schreib uns einfach, dann löschen wir deinen Namen, dein Bild und deine Spielstände sofort. Du hast außerdem das Recht auf Auskunft,
          Berichtigung, Einschränkung und Widerspruch sowie auf Beschwerde bei einer Datenschutz-Aufsichtsbehörde.
        </p>
        <button
          class="btn grey"
          onClick={() => setDone(clearDevice())}
        >
          Meine Daten auf diesem Gerät löschen
        </button>
        {done !== null && <p class="hint">{done > 0 ? 'Erledigt. Name, Figur und Einstellungen sind von diesem Gerät gelöscht.' : 'Auf diesem Gerät war nichts gespeichert.'}</p>}
      </section>

      <p class="ds-small">Stand: Dezember 2026</p>
    </main>
  );
}
