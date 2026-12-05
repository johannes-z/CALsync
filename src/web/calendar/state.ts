/** The calendar beside the side panel: its calendars, and what panels preview in it. */
import { createContext, useContext, useEffect, useState } from "react";
import type { Account, PreviewEvent } from "../api.ts";
import { GOOGLE_COLORS } from "../colors.ts";
import type { CalendarOption } from "./CalendarList.tsx";

export interface Preview {
  events: PreviewEvent[];
  kind: "rule" | "feed";
}

export interface CalendarState {
  calendars: CalendarOption[];
  hidden: string[];
  toggle: (id: string) => void;
  setPreview: (preview: Preview | null) => void;
}

export const CalendarContext = createContext<CalendarState>({
  calendars: [],
  hidden: [],
  toggle: () => {},
  setPreview: () => {},
});

export const useCalendars = () => useContext(CalendarContext);

/** Shows a panel's preview in the calendar while the panel is open. */
export function usePreview(preview: Preview | null) {
  const { setPreview } = useCalendars();
  useEffect(() => setPreview(preview), [preview, setPreview]);
  useEffect(() => () => setPreview(null), [setPreview]);
}

export function calendarOptions(accounts: Account[]): CalendarOption[] {
  return (
    accounts
      .flatMap((account) =>
        account.calendars.map((calendar) => ({
          id: calendar.id,
          name: calendar.name,
          account: account.name,
          writable: calendar.writable,
          color: calendar.color,
        })),
      )
      // A feed has no color until one is chosen.
      .map((calendar, index) => ({
        ...calendar,
        color: calendar.color ?? GOOGLE_COLORS[index % GOOGLE_COLORS.length]!,
      }))
  );
}

export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
