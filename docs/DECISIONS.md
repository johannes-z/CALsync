# Decisions

Agreed on 4 December 2026.

## Scope of the first version

- Google calendars can be read and written. ICS feeds, such as Outlook's, can only be read.
- The calendar shows events but does not edit them. It hides copies made by this app.
- Clicking an event shows its details and which rules copy it or which filter leaves it out.
- Not included: event search, settings export, CalDAV and iCloud, travel time, alerts by email or push message.

## Work calendar

- Corporate Microsoft 365 accounts cannot be written to without an administrator. Private events block work time through Outlook's "Add personal calendars" and a separate Google account. See the README.

## Users

- Anyone with an account at the instance's own login provider can sign in. Nothing is shared between users.
- Google and Microsoft sign-in need a list of allowed emails, as anyone can get an account there.
- An unverified Google app can connect at most 100 Google accounts in its lifetime.

## Rules

- Conditions in a filter are joined by "and" or by "or". Mixed conditions need several filters.
- All copies of a rule look the same. Different looks need several rules.
- New rules start with a visible filter that leaves out events that were declined or are shown as free.
- Copies are shown as busy, as free, or like their original. New rules use "like original", so free events stay free.
- A rule covers the last 30 days as well as the future.
- Copies have the same times as their originals.
- Deleting a rule deletes everything it copied.

## Interface

- React, Fluent UI and FullCalendar. Light or dark, following the system.
- English and German, following the browser. The server sends problem codes, and `src/problems.ts` holds the texts.
- Problems are shown in the app. `/health` only reports whether the server works.

## Operation

- It must run on a development machine without real accounts: `bun run demo`.
- Docker and systemd setups follow when the app is ready for production.
