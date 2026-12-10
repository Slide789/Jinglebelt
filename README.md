# Jinglebelt

*[Deutsche Version](README.de.md)*

A cosy Christmas factory game for the browser. Elves make gifts, wrap them and load them onto sleighs, and the whole thing runs on three conveyor belts that jam if one station falls behind. Play as a guest or create an account to join the leaderboards and team up with friends.

**Play:** https://slide789.github.io/Jinglebelt/

![Three phone screens: the factory with its belts, the wish lists and the lab](docs/screenshot.png)

## How to play

1. **Make → Wrap → Deliver.** Each station has elves and a machine. Gifts travel along the belts between them. If a belt fills up, the station before it stops: watch for the red jam warning and move elves with **+** and **−**.
2. **Tap to help.** Tapping a workbench gives a short boost by hand.
3. **Earn gingerbread and stars.** Delivered gifts pay gingerbread (to spend) and stars (your score). Upgrade machines (levels 1–10, each level costs more) and hire more elves.
4. **Unlock workshops.** There are six gifts, from teddies to suitcases. Swipe between workshops; bigger gifts take longer but are worth far more.
5. **Wish lists.** Children send wish lists with a deadline (5–20 minutes). Fill them for bonus rewards. Rush orders and rare golden letters pay extra; missed letters simply fly away.
6. **Trends.** Every few hours one gift is worth double for everyone. You get a 10-minute warning.
7. **Lab.** Research inventions (5 minutes to 8 hours). Research keeps running while you are away.
8. **Star elves.** Interview three applicants and hire one. Each has a trait, a rarity and outfit slots. Dress them up in the wardrobe (cosmetic only).
9. **Advent calendar.** One door a day from 1 to 24 December. A missed door can be caught up once.
10. **Season finale.** The season ends on 24 December at 18:00 Berlin time, with a final sprint in the last hour. The top players land on the podium and in the hall of fame, everyone gets stardust for the next season, and a new season starts right away.

While you are away the factory keeps running at half speed for up to 8 hours, and you get a summary when you come back.

## Features

- Three linked stations with visible belts, jams and departing sleighs
- Six gifts, ten machine levels, elf hiring and assignment, hand tapping
- Wish lists, trends, random events, 20 inventions, 20 achievements, advent calendar
- Star elves with interviews, traits, rarities and a cosmetic wardrobe
- Offline progress (capped at 8 hours) and a welcome-back summary
- Seasons with a final sprint, podium, hall of fame and stardust carried over
- **Accounts** with username and password only: no email address. A recovery code lets you reset a forgotten password.
- Guest mode, with an import of the guest save when you create an account
- Cloud save every 60 seconds and when the tab is hidden; the game keeps working offline
- **Leaderboards:** total stars, fastest factory (stars per second), weekly and per group, updating live
- **Friends:** groups with invite codes and a shared goal, hot chocolate (+50 % for 10 minutes), snowballs (slow down a friend's wrapping until they shovel the snow away) and factory visits
- English and German, picked from your browser and switchable
- Installable as an app (PWA), mobile first, works on desktop
- Keyboard operable, screen-reader labels, respects reduced motion, colours meet WCAG AA
- Sound effects made with Web Audio, optional Jingle Bells, quiet by default, with a mute button

## Privacy

Jinglebelt collects as little as possible. There is no email address, no real name, no tracking, no analytics and no advertising. Fonts and libraries are served from this site, so your browser does not contact third parties.

Guests' data stays in the browser. With an account, the server stores your username, a password hash (handled by Supabase), a hash of your recovery code and your game data. Only your username and leaderboard values are public; members of your groups can see your factory. You can delete your account in the game at any time. The full text is on the [privacy page](https://slide789.github.io/Jinglebelt/privacy.html).

## Tech and architecture

- **Frontend:** plain HTML, CSS and JavaScript ES modules. No framework and no build step. Hosted on GitHub Pages.
- **Backend:** Supabase (Postgres, Auth, Realtime, one Edge Function) on the free tier in Frankfurt.
- **Game core** (`js/core`): a pure, deterministic simulation. The same `step()` function runs the live game, calculates offline progress and powers the balancing bot.
- **Security:** Row Level Security everywhere and no direct writes from the browser. Every change goes through a database function that checks it. Progress reports pass a server-side plausibility check.

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Setting up your own copy: [docs/SETUP.de.md](docs/SETUP.de.md) (German).

```
index.html, privacy.html   pages
css/main.css               all styles
js/core/                   game rules (no DOM)
js/ui/                     screens, sprites, sound
js/net/backend.js          offline and Supabase backends
js/i18n/                   English and German texts
supabase/migrations/       database schema and functions
supabase/functions/        Edge Function for sign-up and password reset
tests/                     unit, database and end-to-end tests
tools/                     dev server, balancing bot, icon renderer
```

## Local development

You need Node.js 20 or newer.

```sh
npm install
npm start               # http://localhost:8080 (guest mode)
npm test                # unit tests and balancing checks
npm run simulate        # balancing bot for light, medium and heavy players
npm run test:e2e        # Playwright end-to-end tests (mock backend)
npm run test:db         # database tests, needs PostgreSQL 16 binaries (PG_BIN) or DATABASE_URL
```

To connect a Supabase project, fill in `js/supabase-config.js` with the project URL and the **publishable** key. Never put a secret or service-role key in the repository.

GitHub Actions runs all tests on every push and pull request and deploys `main` to GitHub Pages.

## License

[MIT](LICENSE) © 2026 Slide789. Fredoka and Nunito are under the SIL Open Font License; supabase-js is under the MIT license.
