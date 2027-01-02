# Raketen-Roulette – Game Design

Silvester-Partyspiel: Pubquiz mit Glücksspiel- und Secret-Mechaniken. Moderiert von **Ronny Rakete**, einer nervösen Silvesterrakete im Smoking.
Status: Game Design steht. Details der Secret-Mechaniken sind mit **[TODO]** markiert, das Design wird separat geplant.

---

## 1. Rahmen

| Punkt | Entscheidung |
|---|---|
| Spieler | ca. 10 Personen, variabel |
| Teams | variabel 2–6, Layout optimiert für **4** |
| Geräte | **1 iPhone pro Team** (Kapitän, Web-App im Vollbild, Hochformat), Beamer + Laptop, Moderator-Steuerung auf eigenem Handy |
| Moderator | Leo liest vor, **spielt aber mit** → Steuerung zeigt Antworten erst nach der Auflösung |
| Dauer | 5 Runden + Finale, ca. 2 Stunden inkl. Pausen |
| Thema | Silvester/Casino, kein echter Countdown |
| Sprachausgabe | keine |

## 2. Technik (festgelegt)

- **Server:** Node.js, einzige Abhängigkeit `ws`, kein Build-Schritt, ein Docker-Container
- **Server ist die einzige Wahrheit:** Zustandsmaschine Runde → Slot → Phase
- **Ansichten:**
  - `/screen` – Beamer, zeigt nur an
  - `/play` – Team-Handys (Beitritt per QR-Code)
  - `/control` – Moderator (Weiter, Auflösen, Ereignis auslösen, Korrekturen)
- **Sync:** Nach jeder Änderung kompletter öffentlicher Zustand an alle, privater Zustand (Chips, Items, Auftrag, eigene Antwort) nur ans jeweilige Team → Reconnect = neu laden
- **Persistenz:** `data/state.json` bei jeder Änderung, wird beim Start geladen
- **Inhalte:** `content/leicht.json`, festes Schema pro Fragetyp. Neue Fragen = neue JSON, Mechaniken bleiben gleich
- **Themes (02.01.2027):** Figur, Texte, Farben, Schriften, Icons und thematische Bilder liegen in `themes/<id>/` (siehe 8f). Dasselbe Spiel kann so als Raketen-Roulette oder z. B. als Pizza-Party laufen.
- **Testmodus:** Bot-Teams, die automatisch wetten und antworten (zum Testen ohne Handys, z. B. über Tailscale)
- **Deployment:** Git-Repo → auf dem Server `git pull && docker compose up -d --build`

## 3. Währung

- Jedes Team startet mit **100 Chips**. Chips = Punkte.
- Alle verlorenen Einsätze wandern in **Ronnys Jackpot** (sichtbar auf dem Beamer).

## 4. Rundenstruktur

Jede Runde hat dieselben 8 Slots in fester Reihenfolge:

| # | Slot | Wetten? |
|---|---|---|
| 0 | **Ronnys Rundenregel** (Modifikator, siehe 7.3) | – |
| 1 | Speed-Trivia | ja |
| 2 | Zahlenstrahl | ja |
| 3 | Speed-Trivia | ja |
| 4 | Sortieren | ja |
| 5 | Zeitstrahl 2026 | ja |
| 6 | Speed-Trivia | ja |
| 7 | Höher oder tiefer (Kette) | eigene Topf-Logik |
| 8 | Zündschnur (Rundenfinale) | nein |

Danach **Pause:** Schwarzmarkt (fest, ca. 90 s) → Raketen-Roulette (open end, Moderator startet die nächste Runde).

Rhythmus: Speed-Trivia sind kurz und schnell (ca. 1 min), die Wett-Fragen langsamer (ca. 3 min). Das hält das Tempo hoch.

**Seit 31.12.:** Auch Speed-Trivia hat Ansage, Wette und Nachlegen (`settings.triviaBets`, Standard in Fragen-Dateien an), damit von der ersten Frage an gewettet wird. Die Quote für Wetten auf andere Teams wird für Speed-Trivia getrennt gezählt (richtige Antwort ist viel häufiger als Platz 1), Startschätzung 65 % für den Ersten bis 50 % für den Letzten. Fragen dürfen dafür nicht geschenkt sein.

## 5. Phasen einer Wett-Frage

1. **Ansage** – Beamer zeigt Fragetyp + Kategorie, noch nicht die Frage
2. **Wetten** (Timer 45 s, verdeckt am Handy; Einsatz nur über Chips antippen, Seitenwette aufklappbar)
   - **Entweder** Einsatz auf sich selbst: richtig → Einsatz × 2, falsch → Einsatz in den Jackpot
   - **oder** Seitenwette auf ein anderes Team: „Team X liegt richtig/falsch“, Quote nach Teamzahl und Spielstand (auf Schwächere zu setzen zahlt mehr)
3. **Frage** – alle antworten mit Timer
4. **Nachlegen oder Aussteigen** (Timer 25 s) – Beamer zeigt anonym die Verteilung der Antworten. Jedes Team kann den Einsatz verdoppeln oder aussteigen (Hälfte zurück)
5. **Auflösung + Auszahlung**, Spruch von Ronny

### 5.1 Auszahlungsregeln (umgesetzt)

| Typ | Grundgewinn (ohne Einsatz) | Einsatz-Faktor | „richtig“ für Seitenwetten |
|---|---|---|---|
| Speed-Trivia | 30 / 20 / 15 / 10 … nach Schnelligkeit der Richtigen | richtig ×2 | richtige Antwort |
| Zahlenstrahl | Platz 1: 20, Platz 2: 10 | Platz 1: ×2, Platz 2: ×1 (zurück), sonst ×0 | Platz 1 (Gleichstand teilt) |
| Sortieren | 5 pro richtiger Position | ×2 × Trefferquote | nur 4 von 4 |
| Zeitstrahl 2026 | Platz 1: 20, Platz 2: 10 | wie Zahlenstrahl | Platz 1 |

- Einsätze werden beim Schließen der Wettphase abgezogen. Alles, was nicht zurückkommt, wandert in den Jackpot.
- **Eine Wette pro Frage:** entweder Selbstwette oder Seitenwette, nie beides (seit dem Testabend am 30.12., zwei Wetten waren zu viel). Der Pflichteinsatz gilt für die eine Wette. Nachlegen/Aussteigen gilt für die eine Wette, auch für eine Seitenwette.
- Seitenwette: Quote nach **Trefferquote** p (wie oft das Team bei Wettfragen bisher „richtig“ lag), „richtig“ = 0,9/p (×1,2 bis ×5), „falsch“ = 0,9/(1−p) (×1,1 bis ×4). Vor den ersten Treffern gilt eine Schätzung aus dem Chipstand (p₀ = 1/(n·(0,7+0,3·f)), f = 0 Chip-Erster bis 1 Letzter), sie zählt wie 3 gedachte Fragen. 4 Teams am Start: richtig ×2,5 bis ×3,6, falsch ×1,4 bis ×1,2. Nach 8 Fragen: 6× richtig → ×1,4, 2× richtig → ×3,4. Gleichstände und leichte Fragen gleichen sich so von selbst aus (Testabend 30.12.: zu oft geteilter Platz 1). Im Schnitt ~0,9 zurück, etwas unter der Selbstwette.
- Aussteigen: Hälfte des Einsatzes zurück, der Rest in den Jackpot. Der Grundgewinn bleibt.
- Verdoppeln kostet den Einsatz noch einmal. Die Nachlegen-Phase entfällt, wenn niemand gesetzt hat.
- Timer (großzügig, Teams müssen sich absprechen): Wetten 45 s, Nachlegen 25 s, Fragen je Typ (Speed-Trivia 20 s, Zahlenstrahl 45 s, Sortieren 45 s, Zeitstrahl 40 s, pro Frage über `seconds` änderbar), Kette 25/4/20 s, Münzwurf und Ronnys Zahl 25 s. Haben alle eingeloggt, geht es sofort weiter.
- **Pause-Knopf** in der Moderation: alle Uhren stehen (Beamer zeigt ein Pausenschild, Handys einen Hinweis), Eingaben bleiben möglich, nichts geht von selbst weiter. „Pause beenden“ verschiebt alle Fristen um die Pausendauer, „Weiter“ beendet die Pause ebenfalls.

## 6. Fragetypen (JSON-Schemas)

### 6.1 Speed-Trivia (`trivia`)
Normale Multiple-Choice-Frage, wer schneller richtig antwortet, bekommt mehr (z. B. 30 → 10 Chips nach Reihenfolge).
```json
{ "type": "trivia", "category": "Allgemeinwissen", "text": "…", "options": ["A","B","C","D"], "correct": 2 }
```
**Freie Trivia:** Jede Speed-Trivia kann aus jedem Thema kommen. `category` ist reiner Anzeigetext, keine feste Zuordnung zu Slots.

### 6.2 Zahlenstrahl (`estimate`)
Jedes Team tippt eine Zahl. Alle Tipps fliegen animiert auf einen Strahl. Am nächsten dran gewinnt, gestaffelte Auszahlung.
```json
{ "type": "estimate", "category": "Geographie", "text": "Wie lang ist der Rhein?", "answer": 1233, "unit": "km", "min": 0, "max": 3000 }
```
Jahreszahlen („Wann war das?“): `"year": true` zeigt sie ohne Tausenderpunkt (2014 statt 2.014).

### 6.3 Sortieren (`sort`)
4 Elemente am Handy in die richtige Reihenfolge ziehen. Auflösung schiebt sie animiert an ihren Platz. **Prozentuale Wertung:** Auszahlung = Einsatz × 2 × Trefferquote (4/4 = 100 %, 3/4 = 75 % …). Bei 2/4 gibt es den Einsatz genau zurück, darunter geht der Rest in den Jackpot.
Seitenwetten: „richtig“ gilt **nur bei 4 von 4**. (Muss in die Spielanleitung!)
```json
{ "type": "sort", "category": "Geschichte", "text": "Sortiert nach Erscheinungsjahr", "items": ["…","…","…","…"], "labels": ["1994","2001","2008","2016"] }
```
(`items` in richtiger Reihenfolge gespeichert, wird für die Handys gemischt.)

### 6.4 Zeitstrahl 2026 (`timeline`)
Jahresrückblick: Ein Ereignis aus 2026 wird gezeigt, Teams schieben einen Regler auf den Monat (Jan–Dez). Nächstliegender Monat gewinnt.
```json
{ "type": "timeline", "category": "Jahresrückblick 2026", "text": "…", "month": 6, "fact": "Kurzer Erklärtext zur Auflösung" }
```

### 6.5 Höher oder tiefer (`chain`)
Alle spielen **dieselbe Kette gleichzeitig**. Startwert wird gezeigt, dann je ein neues Glied: höher oder tiefer?
- Animation: Karte klappt nach oben oder unten auf.
- Wer richtig liegt, entscheidet: **Kassieren** (raus mit Topf) oder **Weiter** (Topf × 1,5).
- Wer falsch liegt, verliert den Topf. Wer kassiert hat, schaut zu.
- Kette hat fest 5 Glieder, Starttopf z. B. 20 Chips.

**Umgesetzt:**
- Der Starttopf (20, pro Frage über `pot` änderbar) kommt von der Bank, kein eigener Einsatz.
- Pro Glied: **Tippen** (15 s) → **Aufdecken** (4 s, Karte klappt nach oben/unten) → **Kassieren oder weiter** (10 s).
- Tippen und Entscheiden wie überall: auswählen, einloggen, bis Ablauf wieder lösen. Bei Zeitablauf zählt die Auswahl.
- Ohne Tipp ist man raus. Ohne Entscheidung wird kassiert.
- Gleicher Wert wie die Karte davor zählt als richtig.
- Verlorene Töpfe wandern in den Jackpot.
- Nach dem letzten Glied kassieren alle, die noch drin sind, automatisch.
- Rechenbeispiel: 20 → 30 → 45 → 68 → 102 → 153.
- Timer: `chainGuessSeconds`, `chainFlipSeconds`, `chainDecideSeconds` in `settings`.
```json
{ "type": "chain", "category": "Einwohner", "text": "Hat die Stadt mehr oder weniger Einwohner?",
  "start": { "label": "Berlin", "value": 3700000 },
  "steps": [ { "label": "Hamburg", "value": 1900000 }, … ], "unit": "Einwohner" }
```

### 6.6 Zündschnur (`fuse`)
Party-Runde: Kategorie wird gezeigt, der Böller liegt auf dem Handy eines Teams. Team nennt laut einen Begriff, Moderator bestätigt, Böller wandert weiter. Lunte brennt zufällig 30–60 s. Wer sie hält, wenn es knallt, zahlt in den Jackpot.
```json
{ "type": "fuse", "category": "Automarken", "minSeconds": 30, "maxSeconds": 60, "penalty": 30 }
```
**Umgesetzt:**
- Startteam zufällig, weitergegeben wird in Teamreihenfolge im Kreis.
- Weitergeben: Das Team mit dem Böller tippt „Gesagt · weiter“ am Handy, oder der Moderator drückt „Gültig · weitergeben“.
- Ungültiger Begriff: Der Moderator holt den Böller mit „Ungültig · Böller zurück“ zum vorigen Team zurück.
- Die Brenndauer kennt nur der Server. Weder Beamer noch Handys noch die Moderation zeigen einen Timer.
- Die Lunte brennt sichtbar herunter, und der Böller pulsiert in vier Stufen schneller. Sie brennt bis zu einem Zeitpunkt, der zufällig 4–12 % der Brenndauer nach dem Knall liegt. Kurz vor dem Knall ist sie also fast am Böller, der genaue Zeitpunkt lässt sich aber nicht ablesen. Beim Knall gibt es Feuerwerk.
- Knall: Das Team mit dem Böller zahlt `penalty` Chips (Standard 30, höchstens alles, was es hat) in den Jackpot.
- Notfalls lässt der Moderator den Böller mit „Sofort knallen lassen“ hochgehen.
- Bots geben nach kurzer Zeit weiter.

## 7. Secret-Mechaniken

### 7.1 Geheimaufträge (umgesetzt)
Jedes Team bekommt **zum Spielstart einen Partyauftrag für den ganzen Abend** als versiegelte Akte aufs Handy. Sie öffnet sich beim ersten Rundenstart (und bei jeder ruhigen Phase, solange sie zu ist); die Moderation zeigt beim ersten Rundenstart, wer seine Akte noch nicht geöffnet hat. „Spiel zurücksetzen“ lost neu aus (Siegel antippen zum Öffnen, danach jederzeit über „Akte“ oben). Erledigt wird in echt, es reicht, wenn einer aus dem Team es schafft. Aufträge sind in Ihr-Form formuliert („Bringt jemanden aus einem anderen Team dazu, …“).

- **Erfüllt:** Das Team ruft laut „Mission erfüllt!“, der Moderator tippt „Erfüllt“ → Beamer zeigt die Akte mit Stempel „Mission erfüllt“, +60.
- **Enttarnt:** Ein Team sagt laut, was es für den Auftrag eines anderen Teams hält. Stimmt es und gibt das Team es zu, tippt der Moderator „Enttarnt“ und wählt die Enttarner → Stempel „Enttarnt“, +30 für sie, der Auftrag ist verbrannt. Falsch raten kostet nichts. Kein Ersatzauftrag.
- Der Moderator sieht den Text erst nach dem Aufdecken (er spielt mit). Vertippt: „Zurücknehmen“ macht Chips und Status rückgängig.
- Bei der Siegerehrung werden alle Aufträge aufgedeckt, auch die nicht geschafften.
- Liste in `game/missions.js`, eigene über `missions` (Liste von Texten) in `content/leicht.json`, abschaltbar mit `settings.missions: false`.

### 7.2 Schwarzmarkt (umgesetzt)
Name des Dealers überall: **Nicht-Ronny**.

Der Dealer **Nicht-Ronny** (Ronny mit Hut, Scherzbrille, Nase und Riesenschnauzer) öffnet in jeder Pause **vor dem Roulette** sein Jackett. Abschaltbar mit `"market": false` in `settings`, Dauer `marketSeconds` (Standard 90 s). Handy: nur Symbol, Name und Preis als Kacheln (antippen, dann kaufen), die Erklärungen stehen auf dem Beamer.

- 6 Items aus dem Pool, jedes nur **einmal** (wer zuerst kauft). Käufe sind **geheim**: Beamer und Moderation zeigen nur „verkauft“, nicht an wen. Im Markt sind die Kontostände auf dem Beamer verdeckt.
- Höchstens **2 Käufe pro Team und Pause**, höchstens **3 Items** in den Taschen.
- Preise steigen pro Runde um **20 %**. Die Chips gehen an den Dealer, nicht in den Jackpot.
- Handy: Shop im Jackett, „Taschen“-Knopf oben zum Einsetzen. Sabotagen wählen ein Ziel.
- Sabotagen kündigt der Dealer auf dem Beamer an („Nebelbombe auf Beta!“), ohne Absender. Prallt eine am **Spiegel** ab, trifft sie den Absender, und der wird genannt.

| Item | Art | Wirkung | Grundpreis |
|---|---|---|---|
| Spion | Info | Eingeloggte Antwort bzw. Einsatz eines Teams sehen (während Wetten/Frage/Nachlegen) | 25 |
| 50:50 | Hilfe | Zwei falsche Antworten weg (Multiple Choice) | 30 |
| Zeitplus | Hilfe | +10 s für euch (während einer Frage) | 20 |
| Zweite Chance | Hilfe | Speed-Trivia-Antwort nach der Abgabe neu abgeben (zählt mit neuer Zeit) | 30 |
| Schutzengel | Abwehr, passiv | Nächster verlorener Einsatz kommt zurück | 35 |
| Spiegel | Abwehr, passiv | Nächste Sabotage trifft den Absender, der wird enttarnt | 35 |
| Zeitdieb | Sabotage | Ziel hat bei der nächsten Frage 10 s weniger (eigene Frist, Beamer zeigt die normale) | 35 |
| Nebelbombe | Sabotage | Nächste Frage beim Ziel 5 s verschwommen | 35 |
| Wackelpudding | Sabotage | Antwortknöpfe springen herum (nächste Frage mit Knöpfen: Multiple Choice, Zeitstrahl) | 30 |
| Rubbellos | Sabotage | Nächste Frage beim Ziel zugedeckt, muss freigerubbelt werden | 30 |
| Taschendieb | Sabotage | Sofort 10 % der Chips eines Teams klauen | 50 |

Verworfen: Extra-Rakete fürs Finale (würde das Finale verraten).

### 7.3 Ronnys Rundenregel (Rundenstart)
Ronny zieht eine Regel für die Runde, z. B.: „Doppelte Einsätze“, „Seitenwetten zahlen dreifach“, „Kein Aussteigen erlaubt“.

**Umgesetzt:** Beim Rundenstart zieht Ronny zufällig eine Regel. Jede kommt einmal dran, bevor sich etwas wiederholt.

| Regel | Wirkung |
|---|---|
| Doppelte Gewinne | Alle Grundgewinne ×2, auch der Starttopf bei Höher oder tiefer |
| Seitenwetten-Rausch | Seitenwetten-Quoten +1 |
| Versicherung | Verlorene Einsätze (Selbst- und Seitenwette) kommen zur Hälfte zurück, nur die andere Hälfte geht in den Jackpot |
| High Roller | Selbstwetten zahlen ×1,5 mehr: Platz 1 ×3 statt ×2, Platz 2 ×1,5 statt ×1 |
| Kein Zurück | Aussteigen in der Nachlegen-Phase verboten |
| Pflichteinsatz | Bei Wettfragen mindestens 10 Chips auf sich selbst |
| Aufs Haus | 10 Gratis-Chips pro Wettfrage, landen automatisch auf der einen Wette (Chipbox zeigt „+10“) |

- Feste Regel pro Runde: `"rule": "tax"` in der Runde in `content/leicht.json` (oder `"none"`).
- Alle Regeln aus: `"rules": false` in `settings`.
- Anzeige: Regelkarte beim Rundenstart auf Beamer und Handy, danach als Hinweis oben. Steuerrunde und Robin Hood sind nach dem Testabend (30.12.) rausgeflogen: Den Führenden einfach zu bestrafen fanden alle blöd.

### 7.4 Zufallsereignisse (umgesetzt)
Der echte Ronny ruft nach der Auflösung einer Frage ein Ereignis aus: „Ereignis!“, eine verdeckte Karte fällt auf den Tisch und dreht sich um (Name und Regel, Handys zeigen nur die Kartenrückseite). Nach 7,5 s geht es von selbst zum eigentlichen Ereignis-Schirm (Sofort-Ereignisse direkt zum Ergebnis), der Moderator kann früher weiterklicken. Chance pro Frage `eventChance` (Standard 15 %), höchstens eins pro Runde, nie nach der letzten Frage einer Runde, nie im Finale oder in einer Pause. Der Moderator kann bei jeder Auflösung manuell auslösen (Entwicklerwerkzeuge: bestimmtes Ereignis). Abschalten mit `settings.events: false`. Beträge steigen pro Runde um 20 %. Verluste gehen in den Jackpot.

**Sofort** (Beamer zeigt Ergebnis, Moderator klickt weiter):
- **Glückskeks:** Zufälliges Team +30
- **Spendierlaune:** Alle Teams +15
- **Jackpot-Leck:** Letzter Platz bekommt 10 % des Jackpots

**Am Handy:**
- **Raketenstart:** Reaktionstest. „JETZT!“ kommt nach 2–6 s zur Serverzeit, gemessen wird lokal am Handy (fair trotz WLAN). Schnellster +40, Frühstart zahlt 20 in den Jackpot.
- **Münzwurf:** Bis zu 20 auf Kopf oder Zahl setzen, richtig verdoppelt den Einsatz (15 s).
- **Ronnys Zahl:** Zahl 1–10 tippen, genau getroffen +30, am nächsten dran +10 (15 s).

**In echt (Ronnys Challenge):** Zufällige Aufgabe, der Moderator tippt den Sieger an (+40). Standardaufgaben: „Bring mir was“ (zufälliger Gegenstand), „Alle auf einem Bein“, „Alle müssen mit beiden Händen den Boden berühren“. Eigene Aufgaben über `challenges` in `content/leicht.json`.

Bots machen bei allen Ereignissen automatisch mit.

### 7.4b Hinterzimmer-Angebote (Idee von Leo, noch nicht ausgearbeitet)
Derselbe Dealer wie beim Schwarzmarkt (Nicht-Ronny mit Scherzbrille und Schnauzer) taucht ab und zu auf und macht **einem einzelnen Team heimlich ein Angebot**. So sieht man den zweiten Ronny auch außerhalb der Pause.

**Ablauf:**
- Vor einer Frage, mit kleiner Chance, z. B. 5 % in Runde 1, steigend bis 15 % in Runde 5. Höchstens einmal pro Runde.
- Beamer: „Psst … ein Team hat ein Angebot bekommen.“ Der Dealer öffnet kurz das Jackett. Wer es ist, steht nicht da.
- Handy des Teams: Das Angebot mit Risiko und Nutzen, annehmen oder ablehnen in ca. 20 s.
- Was passiert ist, kommt erst später raus, bei der Auflösung oder beim Zwischenstand („Der Dealer hat zugeschlagen …“).

**Ideen für Angebote** (sie dürfen positiv oder negativ sein und andere Teams betreffen):
- **Heißer Tipp:** 20 Chips zahlen, die nächste Frage hat eine falsche Antwort weniger. Der Tipp ist nur zu 80 % echt.
- **Gefälschte Chips:** Sofort +50. Mit 40 % Wahrscheinlichkeit fliegt es beim Zwischenstand auf, dann −100.
- **Tauschgeschäft:** Die Chips mit einem zufälligen Team tauschen. Man weiß vorher nicht, mit welchem.
- **Schmiergeld:** 30 Chips zahlen, dafür hat ein gewähltes Team bei der nächsten Frage 5 s weniger Zeit.
- **Doppelagent:** Geheim auf ein anderes Team setzen. Liegt es bei der nächsten Frage falsch, gibt es ×3.
- **Glücksbringer:** Gratis. Der nächste verlorene Einsatz kommt zurück, aber ein zufälliges anderes Team bekommt dasselbe.
- **Ronnys Schulden:** Der Dealer leiht 50 Chips. Am Ende der nächsten Runde müssen 75 zurück, oder der Jackpot bekommt alles, was fehlt.

**Abgrenzung:**
- Schwarzmarkt: fest in der Pause, für alle offen.
- Zufallsereignisse: offen auf dem Beamer, betreffen alle sichtbar.
- Hinterzimmer-Angebote: selten, geheim, nur ein Team entscheidet, und andere spüren es oft erst später.

### 7.5 Raketen-Roulette (Pause)
Echtes Roulette mit Raketen-Design: Rot/Schwarz, Gerade/Ungerade, Zahl. Freiwillige Einsätze, Kugel rollt animiert auf dem Beamer. Open end.

**Umgesetzt (Raketen-Roulette):**
- Kommt nach jeder Runde außer der letzten, direkt nach dem Zwischenstand. Abschaltbar mit `"roulette": false` in `settings`.
- Europäisches Rad 0–36. Statt einer Kugel zeigt eine Rakete oben die Zahl.
- Felder und Auszahlung (inklusive Einsatz):
  - Zahl ×36
  - Dutzend (1–12, 13–24, 25–36) ×3
  - Rot/Schwarz, Gerade/Ungerade, 1–18/19–36 ×2
  - Bei 0 gewinnt nur die Zahl 0.
- Handy: Chip wählen (5/10/25/50) und auf Felder tippen. Mehrmals tippen legt mehr drauf, „Zurücknehmen“ nimmt alles zurück. Die Einsätze sind offen und stehen auf dem Beamer.
- Der Moderator sagt „Rien ne va plus“, das Rad dreht 7 s, dann wird ausgezahlt. Danach „Nochmal drehen“ oder „Pause beenden“.
- Verlorene Einsätze wandern in den Jackpot.
- Bots setzen zufällig.

## 8. Finale – entschieden: Variante B

~~Variante A – reines All-In~~ (verworfen): Letzte Frage, jedes Team setzt verdeckt einen beliebigen Teil seiner Chips. Richtig = Einsatz × 2. Wer mehr hat, kann mehr setzen, also bleibt Erspieltes wertvoll, aber die Verfolger können überholen.

**Variante B – Endgegner „Ronny hebt ab“ + All-In (gewählt):**
- Ronny wird zum Boss mit einem Lebensbalken. Sein Schatz ist der **Jackpot** (alle verlorenen Einsätze des Abends).
- 4 Boss-Fragen: Vor jeder Frage feuert jedes Team Chips als Raketen ab.
  - Richtig → Raketen treffen (Schaden = eingesetzte Chips), Chips kommen zurück
  - Falsch → Ronny weicht aus, die Chips landen im Jackpot
- Fällt Ronny, wird der Jackpot **nach verursachtem Schaden** verteilt.
- Die 5. und letzte Frage ist das **All-In**.

Beispiel: Jackpot 400. Team 1 macht 60 % des Schadens → bekommt 240, Team 2 mit 40 % → 160.

**Umgesetzt:**
- Kommt nach dem Zwischenstand der letzten Runde, wenn `content/leicht.json` einen Block `finale` hat: `{ "boss": [4× trivia], "allIn": trivia }`.
- Ronnys Leben = **75 % aller Team-Chips** beim Start des Finales, mindestens der Jackpot und mindestens 150. Falsche Antworten machen den Schatz größer, aber nicht das Leben. Vorher war das Leben nur der Jackpot: Bei reichen Teams fiel Ronny fast immer in Frage 1–2.
- Moderation, Einstellungen: **Boss Leicht / Mittel / Schwer** = 60 / 75 / 90 %. Wird beim Start des Finales einmal festgelegt, im Finale gesperrt.
- Messung (31.12.): 23 Bot-Spiele bis zum Finale (Summe Chips ~2.200, Jackpot ~850), dann je 400 Bosskämpfe mit der echten Logik. Bei 75 %: gemischtes Laden und 65 % richtig → fällt in Frage 2–4 verteilt, überlebt 29 %. Zum Ende mutiger, 65 % richtig → meist Frage 3, überlebt 9 %. Nur 20 % laden → überlebt fast immer. 100 % war zu schwer (überlebt 25–55 %), die alte Regel zu leicht (fällt 75–94 % bis Frage 2).
- Pro Boss-Frage: Raketen laden (Timer wie beim Wetten, einloggen und lösen) → Frage (Multiple Choice, erste Abgabe zählt) → Abschuss.
- Treffer: Schaden = geladene Chips, die Chips kommen zurück. Das schnellste richtige Team macht ×1,5 (★).
- Daneben: Die Chips landen in Ronnys Schatz.
- Fällt Ronny (Leben 0), geht es sofort zum Ergebnis, auch vor der 4. Frage. Der Schatz wird nach Schadensanteil verteilt, Rundungsrest an das Team mit dem meisten Schaden.
- Überlebt Ronny alle Boss-Fragen, haut er ab und der Schatz ist weg.
- All-In: beliebiger Teil der Chips, richtig ×2, falsch weg.
- Danach Siegerehrung mit Podest.
- Rundenregeln gelten im Finale nicht.

## 8b. Finale-Inszenierung (umgesetzt)
Das Finale soll sich deutlich vom normalen Spiel abheben.

**Zwischensequenz „Ich muss euch was gestehen“** (nach dem letzten Zwischenstand, jeder Schritt per Knopfdruck):
1. Der Dealer taucht am Casino-Tisch auf: „Ich muss euch was gestehen …“
2. Er reißt die Brille ab, darunter ist Ronny: „Ich war es. Die ganze Zeit. Und der Jackpot … gehört MIR.“
3. Der Schnauzer rutscht nach oben und wird zu bösen Augenbrauen (Idee von Leo). Die Augen werden rot, das Licht flackert, die Chips fliegen aus der Jackpot-Anzeige in einen Sack auf seinem Rücken.
4. Der goldene Rahmen des Spieltischs bekommt Risse und zerspringt. Dahinter Nachthimmel, Ronny auf einer Startrampe: „3 … 2 … 1“, er hebt ab.

**Eigene Bühne:**
- Nachthimmel mit Sternen, Stadt-Silhouette, Feuerwerk in der Ferne, Rauch unten.
- Arcade-Lebensbalken über die ganze Breite: „RONNY RAKETE – DER BOSS“.
- Teams als Mörser in Teamfarbe unten, die Raketen steigen von dort auf.
- Treffer: Explosion, Schadenszahl, Chips fallen aus dem Sack. Daneben: Ronny weicht aus und fängt die Chips.
- Ronny geht kaputt: unter 60 % Rauch und schiefe Fliege, unter 30 % Schweiß, stotternde Flamme, „Okay, okay, wir können reden!“.
- Absturz: Er trudelt runter, der Sack platzt, die Chips regnen in die Mörser. Abhauen: Er schießt nach oben, am Himmel steht „TSCHÜSS“ als Feuerwerk.
- All-In als „Letzte Runde vor Mitternacht“ mit großer Uhr. Bei der Auflösung schlägt es 12, der Himmel explodiert. Ronny kommt mit Pflaster zur Siegerehrung.
- Handys im Nachthimmel-Look, beim Laden füllt sich der eigene Mörser.

Voraussetzung: Der Schwarzmarkt läuft vorher, damit alle den Dealer kennen.

**Nachgebessert:** Ronny sprengt die Wand mit einer Rakete (Blitz, große Explosion, Splitter) und steht dabei schon dort, wo er später als Boss schwebt. Nach dem letzten Abschuss und nach dem Ergebnis geht es von selbst weiter (`finaleAutoShotSeconds` 4,5 s, `finaleAutoEndSeconds` 9 s). Der Übergang zum All-In heißt „Der Boss ist besiegt! … Eine letzte Chance: All-In!“. Mörser aus Metall mit Holzbock und Teamband. Schwarzmarkt: Nicht-Ronny steht erst da, dann kommt die Sprechblase, dann hebt er die Flügel und das Jackett schwingt auf (Bauchladen mit drei Balken pro Seite), danach faden die Angebote ein. Nach der Sprengung geht es automatisch zu den Regeln (`finaleAutoBlastSeconds`, 4,8 s).

**Umgesetzt:** Phasen `cut1`–`cut4` vor dem Intro (abschaltbar mit `"finaleCutscene": false`). Ab `cut4` eigene Nachtbühne ohne Spieltisch, Mörser mit Teamfarbe und Chip unten, Arcade-Lebensbalken oben, Fragen und Texte in einem Kasten rechts. Bei der Siegerehrung nach dem Finale: Nachthimmel mit Feuerwerk, Ronny mit Pflaster.

## 8b2. Startbild vor der Lobby

Damit der Beamer schon an sein kann, bevor es losgeht: Nachthimmel wie im Finale (Sterne, Mond, Stadt), goldener Doppelrahmen, „Raketen-Roulette“ groß mit Schimmer, „Silvester 2026“, Ronny in der Mitte (blinzelt, alle ~25 s ein Looping). Alle 2–4 s steigt eine Rakete und platzt links oder rechts neben Ronny, manchmal eine kleine Salve, selten klein über dem Titel. Kein Ton, kein QR-Code. Moderation, Lobby: „Beamer: Startbild | QR-Code“. Nach Serverstart und „Alles löschen“ steht das Startbild, „Spiel zurücksetzen“ behält die Wahl.

## 8c. Handy-Menüs: Grundsatz
Das Handy ist Fernbedienung, der Beamer erklärt. Auf dem Handy nur, was man zum Handeln braucht: Überschrift in einem Wort („Selbstwette“, „Seitenwette“), große Zahl, Chips, ein Knopf, der sagt, was passiert („15 Chips einloggen“). Keine Kategorien, keine Erklärsätze, keine Regelhinweise in der Kopfzeile. Kopfzeile: Team, Chips, Akte/Taschen, Uhr.

Auch der Beamer bleibt schlank: Kopfzeile nur „Runde x/y · Frage a/b“, Jackpot und Uhr (die Rundenregel steht nur beim Rundenstart). Rundenstart: „Runde 1“ und „8 Fragen“. Ansage: Fragetyp groß, Kategorie darunter (sie ist das Einzige, worauf man vor der Frage wetten kann). Wetten: nur „Machen Sie Ihre Einsätze!“ und die Quoten. Keine Erklärsätze unter den Überschriften, kein Kategorie-Kicker über Fragen.

## 8d. Wett-Menü „Chipbox“ (Standard)
Standard seit dem iPhone-Test; das klassische Menü ist in der Moderation unter Einstellungen weiter wählbar. Oben ein Filzfach mit zwei Reihen Jetons: 5 · 10 · 25 / 50 · 100 · All-in (alle freien Chips), rechts ↺. Darüber „Eure Chips · 75 frei“, über den Zeilen „Setzen auf“. Jetons, für die nicht genug Chips frei sind, sind grau. Darunter eine Zeile pro Team: unter „Setzen auf euch selbst“ die eigene, unter „Setzen auf andere“ alle anderen, jeweils mit Teamnamen. Die Begriffe Selbst-/Seitenwette stehen nur noch in Erklärungen, nicht mehr am Handy. Chips aus dem Fach auf eine Zeile ziehen oder Chip antippen und dann die Zeile antippen. Es gibt nur eine Wette: Legt man einen Chip auf eine andere Zeile, wandert die ganze Wette dorthin (auch von der eigenen Zeile weg). Liegen Chips auf einer Seitenwette, erscheint ein Schalter richtig/falsch mit Quote.

## 8e. Fragen-Dateien
Alle `.json` im Ordner `content/` sind in der Lobby unter „Fragen“ als Katalog wählbar (z. B. `leicht.json`, früher `game.json`). Neue Datei reinlegen genügt, kein Neustart. Die Wahl wird gespeichert und überlebt Neustarts. **`tutorial.json` ist fest verdrahtet:** Sie steht nicht in der Liste, sondern läuft über den eigenen Knopf „Probe starten“. Nach der Probe („Zur Lobby · echtes Spiel“ oder „Spiel zurücksetzen“) ist automatisch wieder der gewählte Katalog aktiv. Die Rechenaufgaben `test.json` sind am 31.12. rausgeflogen. Kataloge in fünf Stufen, in der Lobby nach Schwierigkeit sortiert: `leicht.json` (sehr leicht, Proberunde stammt daraus), `mittel-leicht.json`, `mittel-schwer.json`, `schwer.json` und `mittel.json` (31.12., mittlere Schwierigkeit: Geografie, Essen, Sport, Film & Musik, Silvester & Welt; Zeitstrahl nur mit 2026-Terminen, die fest standen).

## 8f. Themes
Entscheidung 02.01.2027: Ein Repo, mehrere Themes statt Kopie oder Fork. Verbesserungen an der Mechanik gelten damit für alle Partys.

- `themes/<id>/theme.json`: `name`, `shortName` (Home-Bildschirm), `screenName` (Beamer-App), `appColor`, `texts` (alle Texte mit Bezug zum Thema, Schlüssel wie `finale.introTitle`, `{platzhalter}` für Zahlen und Namen, auch Listen wie `bots`)
- `theme.css`: Schriften, Farben als CSS-Variablen, Animationen der Figur (`.host-bob`, `.host-eyes`, Momente `rblink`, `rlookl`, `rloop`, `rscare` …)
- `host.js`: `host()` (Figur mit Varianten boss, dealer, morph, damage, sack, plaster, shop), `LINES` (Sprüche je Moment), `fuseItem()` (Gegenstand der Zündschnur), `wheelPointer()` (Zeiger am Roulette-Rad), `launcher()` und `projectile()` (Finale), `backdrop()` (Hintergrund für Vorhang, Finale, Siegerehrung)
- `icons/` (180, 192, 512 px) und `fonts/`
- Umschalten in der Moderation (Lobby, „Theme“ unter „Fragen“). Die Wahl wird gespeichert (`settings.theme`) und überlebt Neustarts, Standard ist `THEME` bzw. `rakete`. Beamer, Handys und Moderation laden nach dem Wechsel von selbst neu (`publicState.theme`). Auf dem Handy bereits installierte Apps behalten Name und Icon von der Installation.
- `themes/pizza/`: Entwurf für die Pizza-Party, vorerst eine Kopie von Rakete mit eigenem Namen. Idee (02.01.): Salamis statt Raketen im Finale, Boss z. B. eine Riesenpizza, die aus dem Ofen entkommen will.
- Schritt 1 (PR „Themes“): Rakete herausgelöst, ohne sichtbare Änderung. Die Abläufe von Finale und Zwischensequenz bleiben im Code, ihre Texte und Bilder kommen aus dem Theme.
- Schritt 2 (PR „Theme-Wahl“): Umschalten in der Moderation, Pizza-Entwurf.
- Offen: Pizza-Design; Währung umbenennbar (z. B. „Salamis“ statt „Chips“, betrifft sehr viele Texte).

## 9. To-do

**Stufe 1 – Kernspiel**
- [x] Gerüst: Server, `/screen`, `/play`, `/control`, Docker, Bot-Testmodus
- [x] Beitritt per QR-Code, Teams, Reconnect
- [x] Phasen-Engine
- [x] Fragetypen: Speed-Trivia, Zahlenstrahl, Sortieren, Zeitstrahl 2026
- [x] Einsatz, Seitenwetten mit Quoten, Nachlegen/Aussteigen
- [x] Jackpot

**Stufe 2 – Specials**
- [x] Höher oder tiefer (Kette)
- [x] Zündschnur
- [x] Raketen-Roulette (Pause)
- [x] Ronnys Rundenregel
- [x] Finale: Endgegner „Ronny hebt ab“ + All-In

**Stufe 3 – Secret-Mechaniken** (jede einzeln ausarbeiten)
- [x] Schwarzmarkt (Items, Preise, Sabotage/Abwehr-Balance)
- [x] Finale-Inszenierung: Zwischensequenz mit Dealer-Twist und eigene Bühne (8b)
- [x] Zufallsereignisse
- [x] Geheimaufträge (Partyauftrag pro Team)
- [ ] Hinterzimmer-Angebote vom Dealer (7.4b, optional)

**Stufe 4 – Design & Feinschliff**
- [x] Design: Glamour-Casino, Team-Pokerchips, Ronny als Croupier, Animationen
- [x] Einloggen per Knopf: Einsatz und Antworten (außer Speed-Trivia) lassen sich bis Ablauf wieder lösen und neu einloggen
- [x] Siegerehrung aufwerten: Podest für die ersten drei
- [x] Töne vom Beamer (im Browser erzeugt, keine Dateien): Rundengong, Chip-Klack beim Einloggen, Tusch bei der Auflösung, Böller-Knall, Zischen der Lunte, Ereignis-Ding und Kartenumdrehen, Countdown-Piepen (letzte 5 s), Roulette-Rattern am Zeiger, Kassenklingeln beim Schwarzmarkt, Stempel + Jingle/Wah-wah beim Geheimauftrag, Mörserschuss, Looping-Jingle, Boing beim Erschrecken, Fanfare zur Siegerehrung. Lautstärke (auch Aus) nur in der Moderation
- [ ] Spielanleitung (Beamer-Kurzfassung + Druckversion), u. a.: Seitenwette beim Sortieren zählt nur bei 4/4 als richtig
- [x] Fragenkatalog v1 (sehr einfach, zum Testen): 5 Runden × 8 + Finale, gemischt mit Jahresrückblick 2026
- [ ] Fragenkatalog v2: Schwierigkeit nach dem Test anpassen
- [x] Kompletter Testlauf mit Bots (5 Runden + Finale, alle Ereignisarten, Markt, Roulette): läuft ohne Absturz durch
- [ ] Testabend mit echten Handys
- [ ] Nice to have: Töne aufwerten (leichter Raumhall, vollere Klänge statt Spielkonsolen-Piepsen), erst nach dem Ausprobieren entscheiden
- [x] Proberunde: Fragen-Datei „tutorial“ (Plus-Aufgaben bis 20, alle Fragetypen, Zündschnur „Zahlen von 1 bis 100“). Auf dem Beamer stehen Erklärkarten an Ronnys Platz (Akte, Wetten, jeder Fragetyp), am Zwischenstand eine Karte mit allen Items (ohne zu verraten, woher sie kommen). Lange Timer, keine Regeln, Ereignisse, Schwarzmarkt oder Roulette, kein Nicht-Ronny. Danach „Spiel zurücksetzen“ und „game“ wählen
- [x] Proberunde mit echten Fragen statt Rechenaufgaben (Testabend 30.12.: Rechnen fanden alle doof). Die sechs Typen aus der ersten leichten Runde in derselben Reihenfolge wie im Spiel, jeder Typ einmal.
- [x] Proberunde am Handy: Beim ersten Mal auf jedem Bildschirm (Akte, Wetten, jeder Fragetyp, Nachlegen, Höher/Tiefer, Zündschnur) dunkelt das Handy ab, ein Spotlight hebt das Bedienelement hervor, daneben eine Blase mit 1–2 Sätzen und „Weiter“/„Ausprobieren“. Jede Blase pro Team nur einmal (Server merkt es sich, `tipSeen`), die Uhr läuft weiter. Beamer erklärt was und warum, Handy zeigt wo man drückt.
- [x] Sortieren am Handy per Ziehen: Karte folgt dem Finger, die anderen rutschen auf den freien Platz
- [x] Ronny lebt (Beamer): blinzelt und schaut sich zufällig um; Looping, wenn alle eine Frage richtig haben, bei einem Roulette-Volltreffer und bei der Siegerehrung; erschrickt beim Böller-Knall und beim Jackpot-Leck
- [ ] Optional: andere Fragetypen im Finale (z. B. Zahlenstrahl als Boss-Frage, Treffer = Platz 1)
- [ ] Vor Silvester: Entwickler-Werkzeuge (Springen, +100 Chips) in der Moderation ausschalten
