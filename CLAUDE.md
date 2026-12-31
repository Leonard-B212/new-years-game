# Projektregeln: new-years-game (Raketen-Roulette)

Silvester-Partyspiel: Pubquiz mit Glücksspiel- und Secret-Mechaniken, moderiert von der Figur **Ronny Rakete**.
Das vollständige Game Design steht in `GAME_DESIGN.md`. Vor größeren Änderungen dort nachlesen und es bei Design-Entscheidungen aktuell halten.

## Sprache
- Kommunikation, UI-Texte, Kommentare und Commit-Messages auf **Deutsch**.

## Architektur
- **Node.js ≥ 20, kein Build-Schritt.** Abhängigkeiten nur `ws` und `qrcode`. Keine Frameworks, kein Bundler, kein TypeScript.
- **Server ist die einzige Wahrheit** (`game/engine.js`). Clients schicken nur Absichten (`join`, `action`, später `bet`, `answer` …), nie fertige Zustände.
- Nach jeder Änderung `engine.commit()` → speichert (`game/store.js`, `data/state.json`) und broadcastet.
- Jeder Client bekommt den **kompletten öffentlichen Zustand** plus seinen privaten Teil (`me`). Clients zeichnen immer komplett neu aus dem Zustand. Kein clientseitiger Spielzustand außer dem Team-Token.
- **Geheime Infos** (Antworten vor der Auflösung, Einsätze, Items, Aufträge) gehören nie in `publicState()`. Auch `/control` darf richtige Antworten erst nach der Auflösung zeigen, weil der Moderator mitspielt.
- Ansichten: `public/screen` (Beamer, nur Anzeige, feste Bühne 1600×900 skaliert), `public/play` (Team-Handys), `public/control` (Moderation, PIN).
- Gemeinsames: `public/shared/net.js` (WebSocket mit Reconnect), `public/shared/theme.css` (alle Farben/Schriften als CSS-Variablen).
- **Inhalte** (Fragen) kommen aus Katalogen `content/*.json` (z. B. `leicht.json`, Proberunde fest `tutorial.json`) mit festem Schema pro Fragetyp (siehe `GAME_DESIGN.md`, Abschnitt 6). Mechaniken nie an konkrete Fragen koppeln.

## Design
- Look: **Glamour-Casino** (Schwarz, Gold, Elfenbein, grüner Filz, Bordeaux, Art-Déco). Entwürfe: Designboards auf claude.ai.
- Alle Farben, Schriften und wiederkehrenden Bauteile (Doppelrahmen `.frame`/`.frame-in`, Knöpfe, Chips, Animationen) in `public/shared/theme.css`. Schriften liegen lokal in `public/fonts` (Limelight, Josefin Sans, OFL).
- `public/shared/ui.js`: Team-Pokerchips (`chip()`, Buchstaben aus dem Teamnamen), Ronny Rakete als SVG (`ronny()`), Ronnys Sprüche (`ronnyLine()`), Funken (`sparks()`), `once()` für Animationen, die beim Neuzeichnen nicht neu starten sollen.
- Teamfarben im Server (`TEAM_COLORS`) sind die Schlüssel der Chip-Designs.
- Animationen respektieren `prefers-reduced-motion`.

## Arbeitsweise
- **Feature-Branches + Pull Request**, nie direkt auf `main`. Branch-Namen: `feature/…`, `fix/…`, `docs/…`.
- Vor jedem PR: `npm test` muss grün sein. Neue Spiellogik bekommt Tests in `test/` (Integrationstests mit echten WebSocket-Clients).
- Bot-Teams (`addBot` in der Moderation) sind der Weg, alles ohne echte Handys zu testen. Neue Phasen müssen Bots unterstützen (automatisch wetten/antworten).

## Lokal starten
```
npm install
CONTROL_PIN=3040 npm run dev
```
Beamer: `/screen` · Handys: `/play` · Moderation: `/control`
