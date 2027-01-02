# Raketen-Roulette 🚀

Silvester-Partyspiel: Pubquiz mit Casino-Mechaniken, moderiert von Ronny Rakete. Läuft als Web-App im Heimnetz: Beamer zeigt das Spiel, jedes Team spielt mit einem Handy.

Game Design: siehe [`GAME_DESIGN.md`](GAME_DESIGN.md).

## Ansichten

| URL | Wer | Was |
|---|---|---|
| `/screen` | Beamer/Laptop | Spielanzeige mit QR-Code zum Beitreten. Auch aufs iPhone: Teilen → „Zum Home-Bildschirm“ gibt die Vollbild-App „R-Beamer“ (quer halten). |
| `/play` | ein Handy pro Team | Beitreten, später Wetten und Antworten |
| `/control` | Moderator (PIN) | Spiel starten, Teams verwalten, Bots, Zurücksetzen |

## Starten mit Docker (Server)

1. In `docker-compose.yml` eine eigene `CONTROL_PIN` wählen. Der Container nutzt das Netzwerk des Servers und erkennt seine LAN-IP für den QR-Code selbst. Nur falls die Adresse im QR-Code nicht stimmt, `PUBLIC_URL` setzen.
2. Starten (baut das Image automatisch aus dem Repo):
   ```
   git pull
   docker compose up -d --build
   ```
3. Beamer öffnet `http://<server>:3000/screen`, Moderation `http://<server>:3000/control`.

Der Spielstand liegt in `./data/state.json` und überlebt Neustarts.

## Ohne Docker

Geht genauso, wenn Node ≥ 20 installiert ist:
```
npm install
CONTROL_PIN=3040 node server.js
```

## Lokal entwickeln

```
npm install
CONTROL_PIN=3040 npm run dev
npm test
```

Ohne `PUBLIC_URL` rät der Server seine LAN-IP. In der Moderation lassen sich Bot-Teams hinzufügen, um ohne Handys zu testen.

**Mehrere Teams in einem Browser:** `/play?test` öffnen. Im Testmodus merkt sich jeder Tab sein eigenes Team (statt eins pro Browser), und die iPhone-App-Pflicht ist aus.

**Theme:** Figur, Texte und Look kommen aus `themes/<id>/`. Umschalten in der Moderation in der Lobby (Standard `rakete`, beim Start auch mit `THEME=<id>`). Neues Theme: Ordner `themes/rakete` kopieren und anpassen, `npm test` prüft, ob alle Texte da sind.

**Fragen:** Jede `.json` in `content/` ist ein Katalog, in der Lobby wählbar (Start: `content/leicht.json`). Die Proberunde `content/tutorial.json` läuft über „Probe starten“.

## Handys

- **Nur iPhone:** Die Seite muss als App installiert werden (Teilen → „Zum Home-Bildschirm“), dann läuft sie im Vollbild. Wichtig: in der App beitreten, nicht in Safari. Die Pflicht lässt sich in der Moderation abschalten.
- Das Gast-WLAN sperrt oft den Zugriff aufs Heimnetz. Die Gäste müssen im normalen WLAN sein.
