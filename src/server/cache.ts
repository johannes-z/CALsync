/**
 * Every calendar's events, so that the calendar view, previews and published feeds need not
 * wait for Google or a feed server. Kept in memory only: event content is never written to the
 * database. Syncs keep the part they read up to date, and a full read every few minutes the rest.
 */
import type { Problem } from "../problems.ts";
import { connect, type Services } from "./accounts.ts";
import { type CalendarEvent, SyncError } from "./event.ts";
import { connections, readSources } from "./read.ts";

const DAY = 86_400_000;
/** From before the oldest past a rule copies to after the furthest future it can. */
const WINDOW = { back: 90, ahead: 400 };
/** How old a full read may get before the next one. */
export const REFRESH_MINUTES = 15;

interface Entry {
  from: number;
  to: number;
  events: CalendarEvent[];
  /** Set when the last read failed. The events are then those of an earlier read. */
  problem: Problem | null;
  /** When the whole window was last read successfully, or 0 if never. */
  readAt: number;
  /** The read in progress, so that requests at the same time share it. */
  reading?: Promise<void>;
}

const overlaps = (event: CalendarEvent, from: number, to: number) =>
  Date.parse(event.end) > from && Date.parse(event.start) < to;

/** One cache per database, so that tests with their own databases do not share one. */
const caches = new WeakMap<object, ReturnType<typeof createCache>>();
export function eventCache(services: Services) {
  let cache = caches.get(services.db);
  if (!cache) caches.set(services.db, (cache = createCache(services)));
  return cache;
}

function createCache(services: Services) {
  const entries = new Map<string, Entry>();

  /** Reads a calendar's whole window. A failure keeps the events read before. */
  function refresh(calendarId: string): Promise<void> {
    const current = entries.get(calendarId);
    if (current?.reading) return current.reading;
    const now = Date.now();
    const from = new Date(now - WINDOW.back * DAY);
    const to = new Date(now + WINDOW.ahead * DAY);
    const accounts = connections(services, (account) =>
      connect(services, account),
    );
    const reading = readSources(accounts, [calendarId], from, to)
      .then((read) => {
        entries.set(calendarId, {
          from: from.getTime(),
          to: to.getTime(),
          events: read.map(({ event }) => event),
          problem: null,
          readAt: now,
        });
      })
      .catch((error: unknown) => {
        if (!(error instanceof SyncError)) throw error;
        const entry = entries.get(calendarId);
        entries.set(calendarId, {
          from: entry?.from ?? from.getTime(),
          to: entry?.to ?? to.getTime(),
          events: entry?.events ?? [],
          problem: error.problem,
          readAt: entry?.readAt ?? 0,
        });
      });
    entries.set(calendarId, {
      ...(current ?? { from: 0, to: 0, events: [], problem: null, readAt: 0 }),
      reading,
    });
    return reading.finally(() => {
      const entry = entries.get(calendarId);
      if (entry?.reading === reading) delete entry.reading;
    });
  }

  return {
    /**
     * A calendar's events in a range, with the problem of its last read, if any.
     * Ranges beyond the window are read directly, without keeping them.
     */
    async read(
      calendarId: string,
      from: Date,
      to: Date,
    ): Promise<{
      events: CalendarEvent[];
      problem: Problem | null;
      complete: boolean;
    }> {
      let entry = entries.get(calendarId);
      if (!entry?.readAt && !entry?.problem) {
        await refresh(calendarId);
        entry = entries.get(calendarId);
      }
      if (entry && from.getTime() >= entry.from && to.getTime() <= entry.to) {
        return {
          events: entry.events.filter((event) =>
            overlaps(event, from.getTime(), to.getTime()),
          ),
          problem: entry.problem,
          complete: entry.readAt > 0,
        };
      }
      const accounts = connections(services, (account) =>
        connect(services, account),
      );
      try {
        const read = await readSources(accounts, [calendarId], from, to);
        return {
          events: read.map(({ event }) => event),
          problem: null,
          complete: true,
        };
      } catch (error) {
        if (!(error instanceof SyncError)) throw error;
        return { events: [], problem: error.problem, complete: false };
      }
    },

    /** Takes what a sync read completely, in place of the cached events of that range. */
    update(calendarId: string, from: Date, to: Date, events: CalendarEvent[]) {
      const entry = entries.get(calendarId);
      if (
        !entry?.readAt ||
        from.getTime() < entry.from ||
        to.getTime() > entry.to
      )
        return;
      entry.events = [
        ...entry.events.filter(
          (event) => !overlaps(event, from.getTime(), to.getTime()),
        ),
        ...events,
      ];
      entry.problem = null;
    },

    refresh,

    /** Reads every calendar again. */
    refreshAll: () => Promise.all(allCalendars().map(refresh)).then(() => {}),

    /** Reads again the calendars whose last full read is older than REFRESH_MINUTES. */
    refreshStale(now = Date.now()) {
      const due = allCalendars().filter(
        (id) => (entries.get(id)?.readAt ?? 0) < now - REFRESH_MINUTES * 60_000,
      );
      return Promise.all(due.map(refresh)).then(() => {});
    },

    forget: (calendarId: string) => entries.delete(calendarId),
  };

  function allCalendars() {
    return services.db
      .query<{ id: string }, []>("SELECT id FROM calendars")
      .all()
      .map(({ id }) => id);
  }
}
