# Raketen-Roulette 🚀

Silvester-Partyspiel: Pubquiz mit Casino-Mechaniken, moderiert von Ronny Rakete. Läuft als Web-App im Heimnetz: Beamer zeigt das Spiel, jedes Team spielt mit einem Handy.

Game Design: siehe [`GAME_DESIGN.md`](GAME_DESIGN.md).

## Ansichten

| URL | Wer | Was |
|---|---|---|
| `/screen` | Beamer/Laptop | Spielanzeige mit QR-Code zum Beitreten |
| `/play` | ein Handy pro Team | Beitreten, später Wetten und Antworten |
| `/control` | Moderator (PIN) | Spiel starten, Teams verwalten, Bots, Zurücksetzen |

## Starten mit Docker (Server)

1. In `docker-compose.yml` `PUBLIC_URL` auf die LAN-Adresse des Servers setzen (z. B. `http://192.168.178.2:3000`) und eine eigene `CONTROL_PIN` wählen.
2. Starten:
   ```
   git pull
   docker compose up -d --build
   ```
3. Beamer öffnet `http://<server>:3000/screen`, Moderation `http://<server>:3000/control`.

Der Spielstand liegt in `./data/state.json` und überlebt Neustarts.

## Lokal entwickeln

```
npm install
CONTROL_PIN=1234 npm run dev
npm test
```

Ohne `PUBLIC_URL` rät der Server seine LAN-IP. In der Moderation lassen sich Bot-Teams hinzufügen, um ohne Handys zu testen.

## Handys

- **iPhone:** Die Seite muss als App installiert werden (Teilen → „Zum Home-Bildschirm“), dann läuft sie im Vollbild. Wichtig: in der App beitreten, nicht in Safari. Die Pflicht lässt sich in der Moderation abschalten.
- **Android:** Beim Beitreten schaltet die Seite in den Vollbildmodus des Browsers.
- Das Gast-WLAN sperrt oft den Zugriff aufs Heimnetz. Die Gäste müssen im normalen WLAN sein.
