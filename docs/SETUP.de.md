# Jinglebelt einrichten

Diese Anleitung bringt das Spiel mit Accounts, Ranglisten und Freunden online. Ohne diese Schritte läuft Jinglebelt nur im Gastmodus. Alles bleibt im kostenlosen Rahmen (GitHub Pages und Supabase Free Tier).

Dauer: etwa 20–30 Minuten. Du brauchst einen GitHub-Account, einen Supabase-Account und Node.js 20 oder neuer auf deinem Rechner.

> **Wichtig:** Der Secret Key bzw. Service-Role-Key gehört nie ins Repository, in eine Datei im Projekt oder in einen Chat. Er wird nur von Supabase selbst an die Edge Function übergeben. Ins Frontend kommen ausschließlich die Projekt-URL und der **Publishable Key**.

## 1. Supabase-Projekt anlegen

1. Auf https://supabase.com/dashboard anmelden und **New project** wählen.
2. Name: z. B. `jinglebelt`. Ein starkes Datenbank-Passwort vergeben und in deinem Passwortmanager speichern.
3. Region: **Central EU (Frankfurt)** (`eu-central-1`).
4. Tarif: **Free**.
5. Warten, bis das Projekt bereit ist (1–2 Minuten).
6. Die **Project Reference** (die Zeichenfolge in der Projekt-URL, z. B. `abcdefghijkl`) notieren. Du brauchst sie unten als `<PROJECT_REF>`.

## 2. Authentifizierung einstellen

Im Dashboard unter **Authentication**. Die Menüpunkte heißen je nach Dashboard-Version leicht anders; gemeint ist der Bereich für E-Mail-Anmeldung.

1. **Sign In / Providers → Email:**
   - **Email** (Provider) bleibt **an**, sonst funktioniert die Anmeldung mit Benutzername und Passwort nicht.
   - **Confirm email: aus.** Spieler haben keine echte E-Mail-Adresse.
   - **Minimum password length: 8.**
2. **Sign In / Providers → User Signups:** **Allow new users to sign up: aus.** Empfohlen: Neue Accounts entstehen nur über die Edge Function, die den Benutzernamen prüft und den Wiederherstellungs-Code anlegt. Das Anmelden bestehender Spieler ist davon nicht betroffen.
3. **URL Configuration:**
   - **Site URL:** `https://slide789.github.io/Jinglebelt/`
   - **Redirect URLs:** `https://slide789.github.io/Jinglebelt/**` und für lokales Testen `http://localhost:8080/**`

## 3. Supabase CLI verbinden

Im Projektordner (nach `git clone https://github.com/Slide789/Jinglebelt.git`):

```sh
npx supabase login
npx supabase link --project-ref <PROJECT_REF>
```

`link` fragt nach dem Datenbank-Passwort aus Schritt 1.

## 4. Datenbank-Migrationen einspielen

```sh
npx supabase db push
```

Das spielt die fünf Dateien aus `supabase/migrations/` in der richtigen Reihenfolge ein: Schema, Blocklist, Spielfunktionen, Freunde, Saisons.

**Alternative ohne CLI:** Im Dashboard den **SQL Editor** öffnen und den Inhalt jeder Datei aus `supabase/migrations/` nacheinander ausführen, genau in dieser Reihenfolge:

1. `20261210000001_schema.sql`
2. `20261210000002_blocklist.sql`
3. `20261210000003_game.sql`
4. `20261210000004_social.sql`
5. `20261210000005_seasons.sql`

Kontrolle: Unter **Table Editor** gibt es danach u. a. die Tabellen `profiles`, `leaderboard`, `seasons` und `groups`. Unter **Database → Publications → supabase_realtime** sind `leaderboard` und `notifications` eingetragen.

## 5. Edge Function deployen und Secrets setzen

Die Function `account` übernimmt Registrierung und Passwort-Zurücksetzen.

1. Secrets setzen (eigene, lange Zufallszeichenfolge für den Salt, z. B. mit einem Passwortmanager erzeugt):

   ```sh
   npx supabase secrets set \
     RATE_LIMIT_SALT=<lange-zufallszeichenfolge> \
     ALLOWED_ORIGIN=https://slide789.github.io \
     PLAYER_EMAIL_DOMAIN=players.jinglebelt.invalid
   ```

   - `RATE_LIMIT_SALT`: damit werden IP-Adressen und Benutzernamen fürs Rate-Limiting gehasht. Nie ändern, solange das Spiel läuft, und nirgends veröffentlichen.
   - `ALLOWED_ORIGIN`: nur die Origin, **ohne** `/Jinglebelt/` am Ende.
   - `PLAYER_EMAIL_DOMAIN`: muss mit `playerEmailDomain` in `js/supabase-config.js` übereinstimmen.
   - `SUPABASE_URL` und den Service-Key stellt Supabase der Function automatisch bereit. Die setzt du **nicht** selbst.

2. Function deployen:

   ```sh
   npx supabase functions deploy account --no-verify-jwt
   ```

   `--no-verify-jwt` ist richtig so: Wer sich registriert oder sein Passwort vergessen hat, ist noch nicht angemeldet. Die Function schützt sich selbst mit Rate-Limits.

## 6. Frontend-Konfiguration eintragen

Unter **Project Settings → API Keys** den **Publishable key** (beginnt mit `sb_publishable_`) kopieren, unter **Project Settings → Data API** bzw. **API** die **Project URL** (`https://<PROJECT_REF>.supabase.co`).

Dann `js/supabase-config.js` ausfüllen:

```js
export default {
  url: 'https://<PROJECT_REF>.supabase.co',
  publishableKey: 'sb_publishable_...',
  playerEmailDomain: 'players.jinglebelt.invalid',
};
```

Diese beiden Werte sind öffentlich und dürfen ins Repository. Alternativ schickst du sie mir, dann trage ich sie ein.

Committen und auf `main` pushen.

## 7. GitHub Pages aktivieren

1. Im Repository **Settings → Pages**.
2. **Build and deployment → Source: GitHub Actions.**
3. Unter **Actions** den letzten Lauf des Workflows **CI** ansehen, bei Bedarf **Re-run all jobs**. Nach den Tests veröffentlicht der Job **Deploy to GitHub Pages** das Spiel.
4. Nach ein bis zwei Minuten ist es unter https://slide789.github.io/Jinglebelt/ erreichbar.

## 8. Kurzer Funktionstest

1. Spiel öffnen, ein paar Geschenke als Gast produzieren.
2. **Mehr → Konto → Account erstellen** mit neuem Benutzernamen. Der Wiederherstellungs-Code wird angezeigt; der Gast-Spielstand wird übernommen.
3. In einem zweiten Browser (oder privatem Fenster) einen zweiten Account anlegen.
4. Mit Account 1 unter **Freunde** eine Gruppe gründen, mit Account 2 per Einladungscode beitreten.
5. Heiße Schokolade schicken und einen Schneeball werfen. Der andere Browser zeigt sofort eine Benachrichtigung.
6. **Mehr → Konto → Abmelden**, dann **Passwort zurücksetzen** mit dem Wiederherstellungs-Code testen. Danach wird ein neuer Code angezeigt.
7. Ranglisten prüfen: Beide Spieler erscheinen nach spätestens einer Minute.

Wenn etwas nicht klappt: Im Dashboard unter **Edge Functions → account → Logs** und **Logs → Postgres** nachsehen.

## Gut zu wissen

- **Pausieren im Free Tier:** Supabase pausiert kostenlose Projekte nach etwa einer Woche ohne Aktivität. Dann im Dashboard auf **Restore** klicken. Während Spieler aktiv sind, passiert das nicht.
- **Saisons:** Die Saison 1 endet am 24.12. um 18:00 Uhr. Die nächste Saison bis 31.01. legt der Server von selbst an. Das Ende einer Saison lässt sich in der Tabelle `seasons` (Spalte `ends_at`) ändern.
- **Benutzernamen sperren:** weitere Wörter in die Tabelle `private.blocked_words` eintragen (SQL Editor).
- **Spieler löschen:** Spieler können ihren Account selbst im Spiel löschen. Im Notfall unter **Authentication → Users** löschen; alle Spieldaten werden mitgelöscht.
