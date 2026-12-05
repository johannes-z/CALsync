# Calendar Sync

Self-hosted, one-way calendar sync. Reads Google calendars and ICS feeds, and writes to Google calendars.

The web interface shows your calendars and previews every rule and feed on them while you edit it.

## Try it without any accounts

`bun install`, then `bun run demo`. This starts the app on http://localhost:3000 with a stand-in for Google and the login. Everything is lost when it stops.

## Run

1. Copy `.env.example` to `.env` and fill it in.
2. In the Google Cloud console, enable the Google Calendar API and create an OAuth client of type "Web application". Set the audience to **External** and publish it. In "Testing", logins expire after 7 days.
3. Register `<PUBLIC_URL>/auth/callback` as redirect address, at Google and at every sign-in provider.
4. Run `bun install` and `bun start`.

## Tests

None of them need a Google account.

- `bun run test`: unit tests of the server and of the interface's components.
- `bun run test:e2e`: the main workflows in Chromium, against the real server with a stand-in for Google.
- `bun run test:visual`: compares every screen with the approved screenshots in `e2e/screenshots`. After an intended change of the look, run it with `--update-snapshots` and review the new images. They are made on Linux, so other systems render fonts differently.
- `bun run verify`: types, lint and formatting.

The browser tests need Playwright's Chromium once: `bunx playwright install chromium`.

## Block work time with private events

Outlook can include one personal account in your work availability, but only its primary calendar, and it cannot filter. So:

1. Create a separate Google account and connect it here as well.
2. Create a rule from your private calendar to that account's primary calendar. Filters decide which events count.
3. In Outlook on the web, choose Add calendar, then Add personal calendars, and connect the separate account.

Copy work events to a secondary Google calendar, never to the primary calendar of an account connected to Outlook. They would come back as busy time.

## How syncing behaves

- Filters are checked in order, and the first match decides.
- Each run reads the full range, from 30 days ago until the configured number of days ahead. If any source cannot be read completely, nothing changes.
- Recurring events are copied as single events.
- Copies are marked and are never used as a source, so rules cannot loop.
- Only events that carry the rule's mark and are recorded in the database are changed or deleted.
- A run that would delete at least 5 copies and more than half of them waits for confirmation.
- Every copied event is recorded until it is deleted. Deleting a rule deletes everything it copied, also past events. So does removing a calendar from a rule, for that calendar's events.
- "Delete copies" does the same at any time and pauses the rule. Cleanups retry after errors and continue after a restart.
- If a source event disappears after it has ended, its copy stays.
- Changes made to a copy by hand last until its source event changes.
- Attendees are never copied, so no invitations are sent.
- Event content is never stored. The database holds hashes, IDs and encrypted credentials.
- For a fast calendar, events are kept in memory, from 90 days back to 400 days ahead. Each sync brings its source calendars up to date, and every calendar is read again every 15 minutes and when you refresh its account. After a restart, they are read once more.

## iCal feeds

A feed combines any of your connected calendars behind one link, for use in other calendar apps. It covers the last 30 and the next 365 days, with the same filters and name placeholders as rules.

- Anyone with the link can read the feed. Create a new link to lock out everyone who has the old one.
- Feeds are cached for 5 minutes. Most calendar apps check for changes less often than that.
- If a calendar cannot be read, the feed shows its last complete read. If it was never read completely, the feed returns an error, so subscribers keep the events they have.

## Backup

Run `sqlite3 data/calendar-sync.sqlite ".backup backup.sqlite"`, and keep `SECRET_KEY` somewhere else.
