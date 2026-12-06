import type { Language } from "../../problems.ts";
import { localeOf } from "../lib/i18n.ts";
import type { Settings } from "../lib/settings.ts";

export type View = "week" | "month";
export type WeekStart = Settings["weekStart"];

/** All-day events use dates with an exclusive end. */
export interface Timed {
  start: string;
  end: string;
  allDay: boolean;
}

const MINUTES_PER_DAY = 1440;

/** Adds calendar days, so that days across daylight saving still start at midnight. */
export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function startOfDay(date: Date): Date {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

export function startOfWeek(date: Date, weekStart: WeekStart = 1): Date {
  const day = startOfDay(date);
  return addDays(day, -((day.getDay() - weekStart + 7) % 7));
}

/** The local date as `YYYY-MM-DD`, as all-day events use it. */
export function dateKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** An all-day event's dates are taken as local midnight. */
const toDate = (value: string, allDay: boolean) =>
  allDay ? new Date(`${value}T00:00`) : new Date(value);
export const startOf = (event: Timed) => toDate(event.start, event.allDay);
export const endOf = (event: Timed) => toDate(event.end, event.allDay);

export function monthWeeks(anchor: Date, weekStart: WeekStart = 1): Date[][] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const weeks: Date[][] = [];
  for (
    let start = startOfWeek(first, weekStart);
    start.getMonth() === first.getMonth() || start < first;
    start = addDays(start, 7)
  ) {
    weeks.push([0, 1, 2, 3, 4, 5, 6].map((day) => addDays(start, day)));
  }
  return weeks;
}

export function visibleRange(
  view: View,
  anchor: Date,
  weekStart: WeekStart = 1,
): { from: Date; to: Date } {
  if (view === "week") {
    const from = startOfWeek(anchor, weekStart);
    return { from, to: addDays(from, 7) };
  }
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const from = startOfWeek(first, weekStart);
  return { from, to: addDays(from, monthWeeks(anchor, weekStart).length * 7) };
}

export function moveAnchor(view: View, anchor: Date, step: number): Date {
  if (view === "week") return addDays(anchor, 7 * step);
  const next = new Date(anchor);
  next.setDate(1);
  next.setMonth(next.getMonth() + step);
  const lastDay = new Date(
    next.getFullYear(),
    next.getMonth() + 1,
    0,
  ).getDate();
  next.setDate(Math.min(anchor.getDate(), lastDay));
  return next;
}

export function rangeTitle(
  view: View,
  anchor: Date,
  language: Language,
  weekStart: WeekStart = 1,
): string {
  const locale = localeOf(language);
  if (view === "month")
    return anchor.toLocaleDateString(locale, {
      month: "long",
      year: "numeric",
    });
  const { from, to } = visibleRange("week", anchor, weekStart);
  const last = addDays(to, -1);
  const format = (date: Date, parts: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString(locale, parts);
  const end = format(last, { day: "numeric", month: "short", year: "numeric" });
  const start =
    from.getFullYear() !== last.getFullYear()
      ? format(from, { day: "numeric", month: "short", year: "numeric" })
      : from.getMonth() !== last.getMonth()
        ? format(from, { day: "numeric", month: "short" })
        : format(from, { day: "numeric" });
  return `${start} ${language === "de" ? "bis" : "to"} ${end}`;
}

const wallMinutes = (date: Date) => date.getHours() * 60 + date.getMinutes();

export interface Segment<T> {
  event: T;
  /** Minutes since midnight, by the clock. */
  top: number;
  bottom: number;
  column: number;
  columns: number;
}

export function daySegments<T extends Timed>(
  events: T[],
  day: Date,
): Segment<T>[] {
  const dayStart = startOfDay(day);
  const dayEnd = addDays(dayStart, 1);
  const segments = events
    .filter(
      (event) =>
        !event.allDay &&
        Date.parse(event.start) < dayEnd.getTime() &&
        Date.parse(event.end) > dayStart.getTime(),
    )
    .map((event) => {
      const start = new Date(event.start);
      const end = new Date(event.end);
      const top = start <= dayStart ? 0 : wallMinutes(start);
      let bottom = end >= dayEnd ? MINUTES_PER_DAY : wallMinutes(end);
      // When clocks go back, the end can be earlier by the clock than the start.
      if (bottom <= top)
        bottom = Math.min(
          MINUTES_PER_DAY,
          top + Math.max(1, (end.getTime() - start.getTime()) / 60_000),
        );
      return { event, top, bottom, column: 0, columns: 1 };
    })
    .sort((a, b) => a.top - b.top || b.bottom - a.bottom);

  // Events that overlap, directly or through others, form a group that shares the columns.
  let group: typeof segments = [];
  let groupEnd = -1;
  const columnEnds: number[] = [];
  const close = () => {
    for (const segment of group) segment.columns = columnEnds.length;
    group = [];
    columnEnds.length = 0;
  };
  for (const segment of segments) {
    if (segment.top >= groupEnd) close();
    let column = columnEnds.findIndex((end) => end <= segment.top);
    if (column < 0) column = columnEnds.push(0) - 1;
    columnEnds[column] = segment.bottom;
    segment.column = column;
    group.push(segment);
    groupEnd = Math.max(groupEnd, segment.bottom);
  }
  close();
  return segments;
}

export function allDayOn<T extends Timed>(events: T[], day: Date): T[] {
  const key = dateKey(day);
  return events.filter(
    (event) => event.allDay && event.start <= key && key < event.end,
  );
}

export function eventsOn<T extends Timed>(events: T[], day: Date): T[] {
  return [
    ...allDayOn(events, day),
    ...daySegments(events, day).map((segment) => segment.event),
  ];
}

export function isPast<T extends Timed>(event: T, now: Date): boolean {
  return endOf(event) <= now;
}
