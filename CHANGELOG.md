# Changelog

## v1.0.0 – 2026-12-10

The first release of Jinglebelt, a Christmas factory game for the browser.

**Play:** https://slide789.github.io/Jinglebelt/

### Highlights

- Three linked stations (make, wrap, deliver) with visible belts, jams and departing sleighs
- Six gifts, machine levels 1–10, elf hiring and assignment, hand tapping
- Wish lists with rush orders and golden letters, trends, events, 20 inventions, 20 achievements
- Star elves with interviews, traits, rarities and a cosmetic wardrobe
- Advent calendar (1–24 December) with one catch-up per missed door
- Offline progress up to 8 hours with a welcome-back summary
- Season finale on 24 December at 18:00 Berlin time with a final sprint, podium, hall of fame and stardust for the next season
- Accounts with username and password only (no email), recovery codes, guest save import, cloud sync
- Leaderboards: total, fastest factory, weekly and per group, updating live
- Friends: groups with invite codes and shared goals, hot chocolate, snowballs and factory visits
- English and German, installable PWA, keyboard and screen-reader friendly, reduced motion
- Privacy first: no email, no tracking, no third-party requests

### Under the hood

- Plain HTML, CSS and JavaScript modules, no build step, hosted on GitHub Pages
- Supabase (Postgres, Auth, Realtime, one Edge Function) in Frankfurt on the free tier
- Row Level Security with all writes through checked database functions
- Server-side plausibility check for every progress report

### Tests

51 unit tests, 22 database tests on PostgreSQL 16 and 8 Playwright end-to-end flows, all running in GitHub Actions.

See the [README](https://github.com/Slide789/Jinglebelt#readme), the [architecture overview](https://github.com/Slide789/Jinglebelt/blob/main/docs/ARCHITECTURE.md) and the [setup guide](https://github.com/Slide789/Jinglebelt/blob/main/docs/SETUP.de.md).
