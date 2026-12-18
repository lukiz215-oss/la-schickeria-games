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
- `net.ts`: Probewelt lokal mit Bots (`LocalNet`) und der alte Firebase-Weg (`FireNet`).
- `net-cf.ts` + `worker/welt/`: die gemeinsame Welt (max. 25) über einen eigenen Cloudflare-Server (Worker mit Durable Object, kostenloser Tarif). Adresse in `welt-config.ts`. `world.ts` wählt: erst Cloudflare, bei Ausfall (z. B. Tageslimit erreicht) automatisch Firebase. Lokal testen: `cd worker/welt && npm i && npm run dev`, dann `VITE_WELT_URL=http://127.0.0.1:8787 npm run dev`.
- Deployment der Worker: `.github/workflows/cloudflare.yml` bei jedem Push auf `main`, der `worker/` ändert. Braucht die Repository-Secrets `CLOUDFLARE_API_TOKEN` und `CLOUDFLARE_ACCOUNT_ID`.
- `stadt.json`: die Stadtkarte als Daten (Boden, Gebäude, Türen, Getränke, Streife, Startpunkt). Änderungen an der Karte macht Claude direkt in dieser Datei.
- Eigene Innenräume: `interiors` in der Kartendatei (`CustomInterior` in `map.ts`, Zeichenraster mit Legende, Grafikstil eines festen Innenraums, eigene Farben und Getränke). Ein Gebäude verweist per `interior` auf die ID.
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
