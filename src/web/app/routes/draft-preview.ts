/** Shared by the rule and feed routes: a draft's preview in the calendar. */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useApi } from "../../hooks/context.ts";
import { useCalendars, usePreview } from "../../stores/calendars.ts";
import type { FeedConfig, RuleConfig } from "../../utils/rule-config.ts";
import { previewable } from "../../utils/rule-config.ts";

export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/** Previews a draft in the calendar, keeping the last preview while the draft is unfinished. */
export function useDraftPreview<T extends RuleConfig | FeedConfig>(
  kind: "rule" | "feed",
  preview: (
    config: T,
  ) => Promise<Awaited<ReturnType<ReturnType<typeof useApi>["previewRule"]>>>,
) {
  const { calendars } = useCalendars();
  const [draft, setDraft] = useState<T | null>(null);
  const writable = useMemo(
    () => calendars.filter((c) => c.writable).map((c) => c.id),
    [calendars],
  );
  const request = useDebounced(draft && previewable(draft, writable), 300);
  const result = useQuery({
    queryKey: ["preview", kind, request],
    queryFn: () => preview(request!),
    enabled: request !== null,
    placeholderData: keepPreviousData,
  });
  const shown = useMemo(
    () =>
      draft && draft.sources.length > 0 && result.data
        ? { events: result.data, kind }
        : null,
    [draft, result.data, kind],
  );
  usePreview(shown);
  return {
    onDraft: useCallback((config: T) => setDraft(config), []),
    preview: shown?.events ?? null,
  };
}
