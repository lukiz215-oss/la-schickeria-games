# La Schickeria Games

Browser-Partyspiel: Host legt ein Spiel an, Gäste treten per QR-Code oder 4-stelligem Code mit dem Handy bei, ein Big Screen zeigt das Geschehen.

- Host: `#/host` · Spieler: `#/play` bzw. `#/join/<code>` · Big Screen: `#/screen/<code>`
- Frontend: Vite + TypeScript + Preact, statisch auf GitHub Pages
- Echtzeit: Firebase Realtime Database + Anonymous Auth (Gratis-Tarif Spark)

## Einrichten

1. **Firebase-Projekt** auf https://console.firebase.google.com anlegen (Google Analytics nicht nötig).
2. **Build > Authentication > Anmeldemethode:** „Anonym“ aktivieren.
3. **Build > Realtime Database:** Datenbank erstellen (Standort `europe-west1`), im gesperrten Modus starten. Unter „Regeln“ den Inhalt von `database.rules.json` einfügen und veröffentlichen.
4. **Projekteinstellungen > Deine Apps:** Web-App hinzufügen, die Konfigurationswerte notieren.
5. **Authentication > Einstellungen > Autorisierte Domains:** `lukiz215-oss.github.io` hinzufügen.
6. **GitHub-Repo:** Inhalt dieses Ordners hochladen. Unter *Settings > Secrets and variables > Actions* die fünf Werte aus `.env.example` als Repository-Secrets anlegen.
7. **Settings > Pages:** Source auf „GitHub Actions“ stellen. Jeder Push auf `main` baut und veröffentlicht die Seite.

## Lokal starten

```bash
cp .env.example .env   # Werte eintragen
npm install
npm run dev            # Handy im selben WLAN: die angezeigte Network-Adresse öffnen
```
