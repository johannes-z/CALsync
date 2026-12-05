import { keepPreviousData, skipToken, useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { useApi } from "../../hooks/context.ts";
import { useCalendars, usePreview } from "../../stores/calendars.ts";
import type { FeedConfig, RuleConfig } from "../../utils/rule-config.ts";
import { previewable } from "../../utils/rule-config.ts";

export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Keeps the last preview while the draft is unfinished. */
export function useDraftPreview<T extends RuleConfig | FeedConfig>(
  kind: "rule" | "feed",
  initial: T | null,
  preview: (
    config: T,
  ) => Promise<Awaited<ReturnType<ReturnType<typeof useApi>["previewRule"]>>>,
) {
  const { calendars } = useCalendars();
  const [edited, setEdited] = useState<T | null>(null);
  const [settled, setSettled] = useState<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const draft = edited ?? initial;
  const toPreview = settled ?? initial;
  const writable = calendars.filter((c) => c.writable).map((c) => c.id);
  const request = toPreview && previewable(toPreview, writable);
  const result = useQuery({
    queryKey: ["preview", kind, request],
    queryFn: request ? () => preview(request) : skipToken,
    placeholderData: keepPreviousData,
  });
  // Stable, as usePreview hands every new value to the calendar, which renders this again.
  const shown = useMemo(
    () =>
      draft && draft.sources.length > 0 && result.data
        ? { events: result.data, kind }
        : null,
    [draft, result.data, kind],
  );
  usePreview(shown);
  return {
    onDraft: (config: T) => {
      setEdited(config);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setSettled(config), 300);
    },
    preview: shown?.events ?? null,
  };
}
