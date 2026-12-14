# La Schickeria Games

Browser-Partyspiel: Host legt ein Spiel an, Gäste treten per QR-Code oder 4-stelligem Code mit dem Handy bei, ein Big Screen zeigt das Geschehen.

- Host: `#/host` · Spieler: `#/play` bzw. `#/join/<code>` · Big Screen: `#/screen/<code>`
- Frontend: Vite + TypeScript + Preact, statisch auf GitHub Pages
- Echtzeit: Firebase Realtime Database + Anonymous Auth (Gratis-Tarif Spark)

## Gildehausen (`#/gildehausen`, früher `#/pfingsten`)

Top-down-Stadtspiel zum Wildeshauser Gildefest. Code in `src/pfingsten/`:

- `map.ts`: Stadtkarte (nach Skizze), Innenräume als Text-Raster, Item-Plätze, Ordnungsamt-Route. Hier wird die Karte angepasst.
- `art.ts`: komplette Pixelgrafik im Code (Stadt 16 px je Kachel, Innenräume 32 px), Avatare im Gilde-Look.
- `engine.ts`: Spiellogik, alle Zahlen zum Feintunen in `RULES`.
- `net.ts`: Probewelt lokal mit Bots oder gemeinsame Welt über Firebase (`pfingsten/<code>`), höchstens 5 Leute pro Welt.
- `stadt.json`: Standardkarte. Eigene Karten baut man im Karteneditor unter `#/gildehausen/editor` (Satellitenbild als Vorlage einlegen, Boden malen, Gebäude aufziehen, Türen, Getränke, Streife, Startpunkt). „Datei exportieren“ erzeugt eine JSON-Datei, die `stadt.json` ersetzen kann.
- Eigene Innenräume: `interiors` in der Kartendatei (`CustomInterior` in `map.ts`, Zeichenraster mit Legende, Grafikstil eines festen Innenraums, eigene Farben und Getränke). Ein Gebäude verweist per `interior` auf die ID.
- `photo.ts` + `PhotoDesigner.tsx`: Gebäude-Aussehen aus Fotos. Im Editor ein Gebäude wählen, Fassadenfoto laden; der Browser liest Farben, Fensterachsen und Markise aus und baut eine Pixel-Fassade (`look` am Gebäude, gezeichnet in `art.ts` › `drawLook`). Die Fotos selbst werden nicht gespeichert.
- Einhaken (`engine.ts`, Abschnitt „Einhaken“): Zwei Spieler in der Nähe können sich einhaken. Wer zuletzt selbst steuert, führt, der andere läuft hinterher, auch durch Türen. Eingehakte bleiben im Video-Chat verbunden, egal wie weit oder in welchem Raum. Abgestimmt wird über die Felder `q`/`c`/`no`/`li` am eigenen Spielereintrag.
- Jahrmarkt: Buden sind Gebäude mit Stil `bude` und `game` (`dosen`/`schiessen`); vorn an der Tür-Kachel erscheint der Spielen-Knopf, die Mini-Spiele stehen in `MiniGames.tsx`. Der Spielmannszug (`parade.ts`) zieht nach der Spielzeit über den Weg `parade` aus `stadt.json`, auf allen Handys gleich; die Marschmusik erzeugt `music.ts` im Browser.
- Musik in Lokalen: `ROOM_SONGS` in `music.ts` legt fest, welche Lieder (aus `public/musik/`) in welchem Innenraum nacheinander laufen; der 🔊-Knopf schaltet sie mit aus. Wer an einem Vape-Automaten zieht, steht 45 s im Nebel (für alle sichtbar) und hört außerhalb der Lokale mit eigener Musik den Vapinator.
- Schickeria-Taler: Preise in `PRICES` (`engine.ts`), Verkaufsstellen sind Slots mit `shop` (Innenräume, Fisch-/Pommesbude, Gyros, Automaten) und werden per Knopf gekauft; alles andere draußen ist seltenes Freibier. Geld: V-Bank (`game: 'bank'`, Glücksrad + Quiz aus `quiz.ts`), Job Bier zapfen in der Brasserie, Jahrmarktsbuden mit Einsatz. Wartezeiten in `RULES`.
- Lili-Kino: Innenraum `kino` in `map.ts`, der Film steht in `kino-config.ts` (`KINO_FILM`: YouTube-Link oder Datei aus `public/kino/`).
- Zoom (＋/－, Mausrad) und Übersichtskarte (🗺️) in `render.ts`.
- `voice.ts` + `worker/livekit-token.js`: Video-Chat bei Nähe über LiveKit. Ausgeblendet, solange in `livekit-config.ts` keine Worker-Adresse steht. Einrichtung: siehe Anleitung im Projekt.

## Einrichten

1. **Firebase-Projekt** auf https://console.firebase.google.com anlegen (Google Analytics nicht nötig).
2. **Build > Authentication > Anmeldemethode:** „Anonym“ aktivieren.
3. **Build > Realtime Database:** Datenbank erstellen (Standort `europe-west1`), im gesperrten Modus starten. Unter „Regeln“ den Inhalt von `database.rules.json` einfügen und veröffentlichen.
4. **Projekteinstellungen > Deine Apps:** Web-App hinzufügen und die Werte aus `firebaseConfig` in `src/lib/firebase-config.ts` eintragen (bereits erledigt).
5. **GitHub-Repo:** Inhalt dieses Ordners hochladen.
6. **Settings > Pages:** Source auf „GitHub Actions“ stellen. Jeder Push auf `main` baut und veröffentlicht die Seite.

## Lokal starten

```bash
npm install
npm run dev            # Handy im selben WLAN: die angezeigte Network-Adresse öffnen
```
