# Jinglebelt architecture

This document explains how Jinglebelt is built and why. It is written so that you can walk someone through the code in about fifteen minutes: start with the overview, then pick the sections that interest the listener.

## 1. The big picture

```
 Browser (GitHub Pages, static files)                  Supabase (Frankfurt, free tier)
 ┌─────────────────────────────────────┐              ┌──────────────────────────────────┐
 │ js/ui      screens, sprites, sound  │              │ Postgres                         │
 │    │ renders state, sends actions   │              │  public: tables, RLS, RPCs       │
 │ js/core    game rules, pure JS      │   RPC calls  │  private: progress, rate limits, │
 │    │ step(state, dt, now)           │ ───────────▶ │           recovery-code hashes   │
 │ js/net     OfflineBackend ─ guest   │              │ Auth (username → fake email)     │
 │            SupabaseBackend ─ online │ ◀─────────── │ Realtime (leaderboard, notes)    │
 │ localStorage save                   │   realtime   │ Edge Function "account"          │
 └─────────────────────────────────────┘              └──────────────────────────────────┘
```

- **No framework and no build step.** The browser loads ES modules directly. That keeps the project small, makes every file readable as it is served, and removes a whole class of tooling problems. The trade-off is that I wrote a few small helpers myself (`js/ui/dom.js`, a tiny i18n module and a `<dialog>`-based modal).
- **The client is the game; the server is the referee.** All game logic runs in the browser so the game works offline and feels instant. The server never trusts the client: it stores saves, but it decides which score counts.
- **Static hosting plus a managed database** costs nothing at this scale: GitHub Pages for files, Supabase's free tier for Postgres, Auth, Realtime and one Edge Function.

## 2. The game core (`js/core`)

The core has no DOM and no clock of its own. Everything is a function of the state and the time you pass in.

- `state.js` creates and migrates the save object. The save is plain JSON, so it can go to `localStorage`, to the server and into tests without conversion.
- `sim.js` holds `step(state, dt, now, opts)`. It advances the factory by `dt` seconds:
  1. compute the rate of each station from elves, machine level, research, star elves and active boosts (`modifiers.js`);
  2. move work along: make → belt A → wrap → belt B → sleigh;
  3. stop a station when the belt after it is full (the jam), and record that the jam happened so the UI can warn;
  4. pay out gingerbread and stars when a sleigh leaves, and credit matching wish lists.
- `game.js` wraps `step` with player actions (hire, assign, upgrade, research, open a door) and with **catch-up**: when the tab was closed, `catchUp` replays the missing time in 2-second steps at 50 % efficiency, capped at 8 hours.

**Why one deterministic `step`?** Because the same function is used in three places:

| Use | Caller | dt |
|---|---|---|
| live game | `js/ui/app.js` loop | 0.1 s (10 Hz) |
| offline progress | `game.catchUp` | 2 s steps, up to 8 h |
| balancing | `tools/simulate.js` bot | 1–10 s, over a whole season |

If the balancing bot says "a medium player unlocks suitcases on day 4", that is the real game code saying it, not a spreadsheet.

Randomness (wish lists, applicants, events) uses a seeded PRNG (`rng.js`, mulberry32 with a string hash), so results are reproducible in tests. Trends are the same for every player: they are derived from the time window, not from the save.

**Time.** Season boundaries, the weekly reset (Monday 00:00) and the final sprint are defined in Berlin time. `season.js` converts Berlin wall-clock times to UTC with `Intl` so daylight-saving changes are handled without a date library. The server's `seasons` table is the source of truth; the client loads it and only falls back to the built-in list when offline.

## 3. The user interface (`js/ui`)

- `app.js` is the controller: it owns the state, runs the loop, routes between the five screens (factory, lab, letters, friends, more) and talks to the backend.
- Each screen is a small view object with `mount`, `show` and `update(out, full)`. `update` is called every tick with the output of `step`; views only touch the DOM nodes that changed. A full re-render happens on navigation or after an action.
- Belts are drawn from the simulation's item serial numbers, so a gift you see on the belt is the same gift a moment later and can be animated smoothly. Sleighs take off with a CSS animation.
- Sprites are inline SVGs written by hand (`sprites.js`); there are no image downloads except the app icons.
- Sound is synthesised with Web Audio (`audio.js`): no audio files, quiet by default, one mute switch.
- **Accessibility:** native buttons and `<dialog>`s, visible focus rings, `aria-live` regions for toasts and jams, labels on every icon button, `prefers-reduced-motion` turns animations off, and colours checked against WCAG AA.
- **i18n:** `js/i18n/en.js` and `de.js` share the same keys (a unit test checks this). The language comes from the browser and can be changed in the settings.
- **PWA:** `manifest.webmanifest` and a network-first service worker (`sw.js`), so the game installs on a phone and opens without a connection.

## 4. The backend

### Accounts without email

Players sign up with a username and password only. Supabase Auth needs an email, so the name is mapped to `<name>@players.jinglebelt.invalid`. The `.invalid` top-level domain is reserved and can never receive mail.

Sign-up goes through the Edge Function `account` (`supabase/functions/account/index.ts`), which creates the user with the admin API and marks the address as confirmed. The function also creates the **recovery code** (format `SNOW-4821-ELF-73`). Only a hash of it is stored, in the `private` schema; the player sees the code once.

**Password reset** without email: the player sends username, recovery code and new password to the same function. It is rate-limited per IP and per username (stored as salted hashes, so no raw IPs are kept), verifies the code against the hash, sets the new password and issues a fresh code.

A database trigger (`handle_new_user`) validates the username: 3–20 characters `[A-Za-z0-9_]`, unique regardless of case, and not on the blocklist. The blocklist check normalises look-alike characters (`0→o`, `1→i`, `3→e`, `@→a`, and so on).

### No direct writes: Row Level Security plus RPCs

Every table has RLS switched on and **no insert, update or delete policies**. The browser can read only what policies allow:

- usernames and leaderboard values are public;
- your own save, notifications and actions are readable only by you;
- members of a group can read each other's factory view.

Every change goes through a `SECURITY DEFINER` function with `search_path = ''`. Each function checks `auth.uid()`, validates input and enforces limits. Function execute rights are revoked from everyone and granted back one by one, so a new function is private until it is explicitly opened.

Secrets live only in Supabase (the service key is injected into the Edge Function by Supabase). The browser only ever sees the project URL and the publishable key, which is safe to publish because RLS and the RPCs decide what it can do.

### Anti-cheat: the plausibility check

A client-side game can always be edited in the browser's dev tools. The goal is therefore not to make cheating impossible, but to make sure **an edited save cannot put an impossible score on the leaderboard**.

Progress is only reported through `sync_progress(save, view)`, at most once every 10 seconds. The server uses its own clock and remembers, per player and season, the last accepted score and the time of the last report (`private.progress`). On each report:

1. **Season check.** A save from another season is answered with `season_mismatch`.
2. **Affordability.** The gingerbread needed to build what the save claims (machines, elves, workshops) must be affordable with the stars earned so far: `invested ≤ stars × 6 + 100 000`. Otherwise the report is `rejected`.
3. **Rate cap.** From the save the server computes an upper bound for stars per second: with `E` elves and per-elf rates `a` (make) and `b` (wrap), the best possible split gives `E·a·b/(a+b)`. The rates assume the best unlocked gift and the maximum research, star-elf and stardust bonuses. The bound is then multiplied by every boost the player *might* have had: trend ×2, wish lists ×2, advent ×2, events ×2 for short intervals (×1.3 for long ones), and a 1.25 safety margin. Hot chocolate and the final sprint are added only when the server knows they were active.
4. **Season cap.** A global ceiling of three times the curve of the strongest simulated player.
5. **Clamp, don't punish.** Accepted stars are `max(previous, min(claimed, allowed))`. Stars never go down. If the claim was too high, the status is `clamped` and the client adopts the server's value.

The buffer is deliberately generous: an honest player with every lucky boost at once should never be clamped, while an edited save that claims millions of stars a minute is capped at what its own factory could produce.

**Guest import.** When a guest creates an account, the first report starts the clock at the later of season start and the save's creation time, so a guest save is checked against the time it actually had.

**Fastest factory** is measured by the server: `(accepted − previous) / elapsed`, only over report intervals between 50 and 600 seconds. A client cannot claim a speed; it can only produce one.

What this does *not* stop: a bot that plays honestly and perfectly, or someone who keeps the tab open all season. Those players are bounded by the same rules as everyone else.

### Friends and daily limits

Hot chocolate, snowballs and shovelling are RPCs (`send_cocoa`, `throw_snowball`, `shovel_snow`). Each checks that both players share a group and enforces the daily limits on the server (one cocoa and one snowball per day, at most three hits per target per day, counted per Berlin day). `throw_snowball` takes an advisory lock so two simultaneous throws cannot both pass the limit check. Effects are rows with an expiry time; `my_effects()` returns the active ones and the client applies them in `modifiers.js`.

Notifications are rows in a table that is part of the Realtime publication, so the target sees "you were hit by a snowball" instantly.

### Seasons without a scheduler

The free tier has no guaranteed cron, so seasons are finalised lazily: the first RPC call after a season ends runs `finalize_due_seasons()`. It writes the podium and hall of fame, awards stardust for stars and rank and creates the next season (24 Dec 18:00 → 31 Jan, then 30-day seasons). It locks the season row and marks it finalised, so it runs only once.

## 5. Testing

| Layer | Tool | What it covers |
|---|---|---|
| Unit | `node --test` (`tests/unit`) | costs, simulation, jams, offline catch-up, time zones and DST, trends, wish lists, research, names and blocklist, balancing targets, JS↔SQL constant parity, i18n key parity |
| Database | real PostgreSQL 16 + a Supabase stub (`tests/db`) | RLS, username rules, sync and the plausibility check, leaderboards, groups, daily limits, recovery codes, season finalisation, account deletion |
| End to end | Playwright on a Pixel 7 profile (`tests/e2e`) | guest play, register and import, password reset, group create and join, leaderboard, snowball and shovel |

The database tests start a throw-away Postgres, load a small stub of what Supabase provides (`auth.users`, `auth.uid()`, the roles and the Realtime publication) and then run the real migrations. Each test calls the RPCs as a given user, exactly as PostgREST would.

The end-to-end tests run the real game in Chromium against an in-browser mock backend (`tests/e2e/mock-backend.js`) that mimics the RPC contract. This keeps them fast and independent of a live project.

**Not covered automatically:** the real Supabase services (GoTrue, PostgREST, Realtime delivery) and the Edge Function in the Deno runtime. These are checked by hand after setting up a project (see [SETUP.de.md](SETUP.de.md)).

## 6. Decisions worth talking about

- **Pure core, thin UI.** Separating rules from rendering made offline progress, balancing and testing nearly free.
- **Server as referee, not simulator.** Re-running the simulation on the server would be exact but expensive and would need the same code in two languages. An upper-bound check is cheap, written in SQL, and good enough for a leaderboard.
- **Clamping instead of banning.** False positives only cost a cheater's surplus, never an honest player's account.
- **Writes only through functions.** RLS with no write policies is easy to audit: the list of things a player can change is the list of granted functions.
- **Lazy season end.** It avoids a scheduler and still produces exactly one result, because the work is locked and idempotent.
