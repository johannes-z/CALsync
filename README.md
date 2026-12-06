<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo.svg" alt="CALsync" width="320">
  </picture>
</h1>

Self-hosted, one-way calendar sync. It reads Google calendars and ICS feeds, filters their events with rules, and copies them into Google calendars. It can also publish any combination of your calendars as an iCal feed.

![Week view](e2e/screenshots/week.png)

## Features

- Rules that copy events from any number of calendars into a Google calendar, with ordered filters and name placeholders.
- A web interface that shows your calendars and previews the effect of a rule or feed while you edit it.
- iCal feeds that combine connected calendars behind a private link.
- Safe by design: copies are marked and recognized by their UID, so they are never used as a source, not even when they come back through an iCal feed. Only the app's own copies are changed or deleted, and large deletions wait for confirmation.
- No event content is stored. The database holds only hashes, IDs and encrypted credentials.
- Sign-in through any OpenID Connect provider. Multiple users, nothing shared between them.
- English and German, light and dark theme.

Built with Bun, Elysia, React, Fluent UI and SQLite.

## Try it

```sh
bun install
bun run demo
```

This starts the app on http://localhost:3000 with a stand-in for Google and the login. No accounts are needed, and everything is lost when it stops.

## Run it

1. Copy `.env.example` to `.env` and fill it in.
2. In the Google Cloud console, enable the Google Calendar API and create an OAuth client of type "Web application". Set the audience to External and publish it (in "Testing", logins expire after 7 days).
3. Register `<PUBLIC_URL>/auth/callback` as redirect address at Google and at every sign-in provider.
4. Run `bun install` and `bun start`.

To back up, run `sqlite3 data/calendar-sync.sqlite ".backup backup.sqlite"` and keep `SECRET_KEY` somewhere else.

To move to another server, use Export under Settings, then Import on the new server, signed in. Import replaces everything that account has there. The file contains your logins unencrypted, so keep it as safe as a password. Feed links keep working if the new server has the same `PUBLIC_URL`. Google logins keep working if it uses the same Google OAuth client.

## Block work time with private events

Outlook can include one personal account in your work availability, but only its primary calendar and without filters. Connect a separate Google account, create a rule from your private calendars to its primary calendar, and add that account in Outlook on the web under Add calendar, Add personal calendars.

Copy work events only to a secondary Google calendar, never to the primary calendar of an account connected to Outlook, or they come back as busy time.

## How syncing behaves

- Filters are checked in order, and the first match decides.
- Each run covers 30 days back to the configured number of days ahead. If any source cannot be read completely, nothing changes.
- Recurring events are copied as single events. Attendees are never copied, so no invitations are sent.
- Changes made to a copy by hand last until its source event changes. Copies of past events stay when their source disappears.
- Deleting a rule, or "Delete copies", removes everything the rule copied, including past events.
- Feeds cover the last 30 and the next 365 days and are cached for 5 minutes. Create a new link to lock out everyone who has the old one.

## Development

None of the tests need a Google account.

- `bun run dev`: start with live reload.
- `bun run test`: unit tests of the server and the interface components.
- `bun run test:e2e`: main workflows in Chromium against the real server.
- `bun run test:visual`: compares every screen with the screenshots in `e2e/screenshots`. Run with `--update-snapshots` after an intended change of the look. Screenshots are made on Linux.
- `bun run verify`: types, lint and formatting.

The browser tests need Playwright's Chromium once: `bunx playwright install chromium`.

### Project structure

- `src`: what server and interface share, such as problem texts, default settings and event name placeholders.
- `src/server`: the API, sync and feeds.
- `src/web`: the interface, laid out after [bulletproof-react](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md):
  - `app`: providers, router, and one file per route that composes features.
  - `features`: accounts, auth, calendar, feeds, history, rules, settings.
  - `components`, `hooks`, `lib`, `stores`, `utils`: shared code.
  - `testing`: helpers for the tests, which sit beside the code they test.

Imports flow one way, from shared code to features to the app, and features do not import each other. `test/web/structure.test.ts` checks this.
