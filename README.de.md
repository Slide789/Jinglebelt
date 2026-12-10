# Jinglebelt

*[English version](README.md)*

Ein gemütliches Weihnachtsfabrik-Spiel für den Browser. Wichtel stellen Geschenke her, packen sie ein und laden sie auf Schlitten. Dazwischen laufen drei Förderbänder, die sich stauen, wenn eine Station nicht hinterherkommt. Spiel als Gast oder leg einen Account an, um in die Ranglisten zu kommen und mit Freunden zu spielen.

**Spielen:** https://slide789.github.io/Jinglebelt/

![Drei Handy-Bildschirme: die Fabrik mit ihren Bändern, die Wunschzettel und das Labor](docs/screenshot.png)

## So wird gespielt

1. **Herstellen → Verpacken → Ausliefern.** Jede Station hat Wichtel und eine Maschine. Die Geschenke laufen über die Bänder von Station zu Station. Ist ein Band voll, bleibt die Station davor stehen: Achte auf die rote Stau-Warnung und verteile die Wichtel mit **+** und **−** um.
2. **Mit anpacken.** Tippst du auf eine Werkbank, hilfst du kurz von Hand.
3. **Lebkuchen und Sterne verdienen.** Ausgelieferte Geschenke bringen Lebkuchen (zum Ausgeben) und Sterne (deine Punkte). Bau Maschinen aus (Stufe 1–10, jede Stufe kostet mehr) und stell mehr Wichtel ein.
4. **Werkstätten freischalten.** Es gibt sechs Geschenke, vom Teddy bis zum Reisekoffer. Wisch zwischen den Werkstätten hin und her; größere Geschenke dauern länger, sind aber viel mehr wert.
5. **Wunschzettel.** Kinder schicken Wunschzettel mit Frist (5–20 Minuten). Erfüllst du sie, gibt es Extra-Belohnungen. Eilaufträge und seltene goldene Briefe bringen mehr; verpasste Briefe fliegen einfach weg.
6. **Trends.** Alle paar Stunden ist ein Geschenk für alle doppelt so viel wert. Du wirst 10 Minuten vorher gewarnt.
7. **Labor.** Erforsche Erfindungen (5 Minuten bis 8 Stunden). Die Forschung läuft weiter, während du weg bist.
8. **Star-Wichtel.** Führe Bewerbungsgespräche mit drei Bewerbern und stell einen ein. Jeder hat eine Eigenschaft, eine Seltenheit und Plätze für Outfits. In der Garderobe kleidest du sie ein (nur Optik).
9. **Adventskalender.** Vom 1. bis 24. Dezember ein Türchen pro Tag. Ein verpasstes Türchen kannst du einmal nachholen.
10. **Saisonfinale.** Die Saison endet am 24. Dezember um 18:00 Uhr (Berliner Zeit), mit einem Endspurt in der letzten Stunde. Die Besten kommen aufs Siegertreppchen und in die Ruhmeshalle, alle bekommen Sternenstaub für die nächste Saison, und die neue Saison startet sofort.

Während du weg bist, läuft die Fabrik mit halber Geschwindigkeit bis zu 8 Stunden weiter. Bei der Rückkehr bekommst du eine Zusammenfassung.

## Funktionen

- Drei verbundene Stationen mit sichtbaren Bändern, Staus und abhebenden Schlitten
- Sechs Geschenke, zehn Maschinenstufen, Wichtel einstellen und verteilen, Tippen von Hand
- Wunschzettel, Trends, zufällige Ereignisse, 20 Erfindungen, 20 Erfolge, Adventskalender
- Star-Wichtel mit Bewerbungsgesprächen, Eigenschaften, Seltenheiten und einer Garderobe (nur Optik)
- Offline-Fortschritt (höchstens 8 Stunden) mit Willkommen-zurück-Übersicht
- Saisons mit Endspurt, Siegertreppchen, Ruhmeshalle und Sternenstaub für die nächste Saison
- **Accounts** nur mit Benutzername und Passwort, ohne E-Mail-Adresse. Mit einem Wiederherstellungs-Code setzt du ein vergessenes Passwort zurück.
- Gastmodus, und beim Anlegen eines Accounts wird der Gast-Spielstand übernommen
- Speichern in der Cloud alle 60 Sekunden und beim Wechsel des Tabs; offline läuft das Spiel weiter
- **Ranglisten:** Sterne gesamt, schnellste Fabrik (Sterne pro Sekunde), Woche und Gruppe, live aktualisiert
- **Freunde:** Gruppen mit Einladungscode und gemeinsamem Ziel, heiße Schokolade (+50 % für 10 Minuten), Schneebälle (bremsen das Verpacken, bis der Schnee weggeschaufelt ist) und Fabrikbesuche
- Englisch und Deutsch, passend zur Browsersprache und umschaltbar
- Als App installierbar (PWA), fürs Handy gemacht, läuft auch am Desktop
- Mit Tastatur bedienbar, Beschriftungen für Screenreader, reduzierte Bewegung wird beachtet, Farbkontraste nach WCAG AA
- Soundeffekte per Web Audio, optional Jingle Bells, standardmäßig leise, mit Stummschalter

## Datenschutz

Jinglebelt sammelt so wenig wie möglich: keine E-Mail-Adresse, kein Klarname, kein Tracking, keine Analyse-Tools, keine Werbung. Schriften und Bibliotheken kommen von dieser Seite selbst, dein Browser kontaktiert dafür keine Dritten.

Als Gast bleiben deine Daten im Browser. Mit Account speichert der Server deinen Benutzernamen, einen Passwort-Hash (verwaltet von Supabase), einen Hash deines Wiederherstellungs-Codes und deine Spieldaten. Öffentlich sind nur dein Benutzername und deine Ranglistenwerte; Mitglieder deiner Gruppen sehen deine Fabrik. Du kannst deinen Account jederzeit im Spiel löschen. Alles Weitere steht auf der [Datenschutzseite](https://slide789.github.io/Jinglebelt/privacy.html).

## Technik und Aufbau

- **Frontend:** reines HTML, CSS und JavaScript (ES-Module). Kein Framework, kein Build-Schritt. Gehostet auf GitHub Pages.
- **Backend:** Supabase (Postgres, Auth, Realtime, eine Edge Function) im kostenlosen Tarif in Frankfurt.
- **Spielkern** (`js/core`): eine reine, deterministische Simulation. Dieselbe `step()`-Funktion treibt das laufende Spiel an, berechnet den Offline-Fortschritt und steckt im Balancing-Bot.
- **Sicherheit:** Row Level Security überall und keine direkten Schreibzugriffe aus dem Browser. Jede Änderung läuft über eine Datenbankfunktion, die sie prüft. Fortschrittsmeldungen durchlaufen eine Plausibilitätsprüfung auf dem Server.

Mehr dazu: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (Englisch). Eigene Installation einrichten: [docs/SETUP.de.md](docs/SETUP.de.md).

## Lokale Entwicklung

Du brauchst Node.js 20 oder neuer.

```sh
npm install
npm start               # http://localhost:8080 (Gastmodus)
npm test                # Unit-Tests und Balancing-Checks
npm run simulate        # Balancing-Bot für wenig, mittel und viel Spielzeit
npm run test:e2e        # Playwright-End-to-End-Tests (mit Mock-Backend)
npm run test:db         # Datenbank-Tests, braucht PostgreSQL 16 (PG_BIN) oder DATABASE_URL
```

Um ein Supabase-Projekt anzubinden, trag in `js/supabase-config.js` die Projekt-URL und den **Publishable Key** ein. Ein Secret Key oder Service-Role-Key gehört nie ins Repository.

GitHub Actions führt bei jedem Push und Pull Request alle Tests aus und veröffentlicht `main` auf GitHub Pages.

## Lizenz

[MIT](LICENSE) © 2026 Slide789. Fredoka und Nunito stehen unter der SIL Open Font License, supabase-js unter der MIT-Lizenz.
