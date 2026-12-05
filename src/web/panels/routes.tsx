/** Each panel with the data it needs. The panels themselves only get values and callbacks. */
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { FeedConfig, RuleConfig } from "../rules/model.ts";
import { newFeed, newRule, previewable } from "../rules/model.ts";
import { ruleName } from "../format.ts";
import { RulePanel } from "../rules/RulePanel.tsx";
import { useCalendars, usePreview } from "../calendar/state.ts";
import { useApi, useText } from "../context.ts";
import { AccountsPanel } from "./AccountsPanel.tsx";
import { FeedPanel } from "./FeedPanel.tsx";
import { HistoryPanel } from "./HistoryPanel.tsx";
import { ProblemError } from "../api.ts";

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/** Previews a draft in the calendar, keeping the last preview while the draft is unfinished. */
function useDraftPreview<T extends RuleConfig | FeedConfig>(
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

export function AccountsRoute() {
  const api = useApi();
  const queries = useQueryClient();
  const accounts = useQuery({
    queryKey: ["accounts"],
    queryFn: () => api.accounts(),
  });
  const refresh = () => queries.invalidateQueries();
  return (
    <AccountsPanel
      accounts={accounts.data ?? []}
      onRemove={async (id) => {
        await api.removeAccount(id);
        await refresh();
      }}
      onRefresh={async (id) => {
        await api.refreshAccount(id);
        await refresh();
      }}
      onColor={async (id, color) => {
        await api.setCalendarColor(id, color);
        await refresh();
      }}
      onAddFeed={async (name, url) => {
        await api.addFeedAccount(name, url);
        await refresh();
      }}
    />
  );
}

export function RuleRoute({ ruleId }: { ruleId?: string }) {
  const api = useApi();
  const t = useText();
  const queries = useQueryClient();
  const navigate = useNavigate();
  const { calendars } = useCalendars();
  const rules = useQuery({
    queryKey: ["rules"],
    queryFn: () => api.rules(),
    refetchInterval: (query) =>
      query.state.data?.some(
        (rule) => rule.cleanup || rule.lastRun?.status === "running",
      )
        ? 1000
        : 15_000,
  });
  const { onDraft, preview } = useDraftPreview<RuleConfig>("rule", (config) =>
    api.previewRule(config),
  );
  const rule = rules.data?.find((item) => item.id === ruleId);
  const done = async () => {
    await queries.invalidateQueries({ queryKey: ["rules"] });
    await navigate({ to: "/" });
  };
  if (ruleId && !rule)
    return rules.isPending ? null : <p>{t.rules.status.failed}</p>;

  return (
    <RulePanel
      key={ruleId ?? "new"}
      initial={rule?.config ?? newRule(timeZone())}
      calendars={calendars}
      preview={preview}
      onDraft={onDraft}
      onSave={async (config) => {
        if (rule) await api.updateRule(rule.id, config);
        else await api.createRule(config);
        await done();
      }}
      existing={
        rule && {
          copies: rule.copies,
          cleanup: rule.cleanup,
          onSync: async () => {
            const result = await api.syncRule(rule.id);
            await queries.invalidateQueries();
            return result;
          },
          onDeleteCopies: async () => {
            await api.deleteCopies(rule.id);
            await queries.invalidateQueries({ queryKey: ["rules"] });
          },
          onDeleteRule: async () => {
            await api.deleteRule(rule.id);
            await done();
          },
        }
      }
    />
  );
}

export function FeedRoute({ feedId }: { feedId?: string }) {
  const api = useApi();
  const t = useText();
  const queries = useQueryClient();
  const navigate = useNavigate();
  const { calendars } = useCalendars();
  const feeds = useQuery({ queryKey: ["feeds"], queryFn: () => api.feeds() });
  const { onDraft, preview } = useDraftPreview<FeedConfig>("feed", (config) =>
    api.previewFeed(config),
  );
  const feed = feeds.data?.find((item) => item.id === feedId) ?? null;
  const done = async () => {
    await queries.invalidateQueries({ queryKey: ["feeds"] });
    await navigate({ to: "/" });
  };
  if (feedId && !feed)
    return feeds.isPending ? null : <p>{t.rules.status.failed}</p>;

  return (
    <FeedPanel
      key={feedId ?? "new"}
      feed={feed}
      initial={newFeed(timeZone())}
      calendars={calendars}
      preview={preview}
      onDraft={onDraft}
      onSave={async (config) => {
        if (feed) await api.updateFeed(feed.id, config);
        else await api.createFeed(config);
        await done();
      }}
      onNewLink={async () => {
        await api.newFeedLink(feed!.id);
        await queries.invalidateQueries({ queryKey: ["feeds"] });
      }}
      onDelete={async () => {
        await api.deleteFeed(feed!.id);
        await done();
      }}
    />
  );
}

export function HistoryRoute() {
  const api = useApi();
  const queries = useQueryClient();
  const { calendars } = useCalendars();
  const runs = useQuery({
    queryKey: ["runs"],
    queryFn: () => api.runs(),
    refetchInterval: 5000,
  });
  const rules = useQuery({ queryKey: ["rules"], queryFn: () => api.rules() });
  return (
    <HistoryPanel
      runs={runs.data ?? []}
      rules={(rules.data ?? []).map((rule) => ({
        id: rule.id,
        name: ruleName(rule.config, calendars),
      }))}
      onConfirm={async (ruleId, deletes) => {
        const result = await api.syncRule(ruleId, deletes);
        await queries.invalidateQueries();
        if (result.status !== "done" && result.problem)
          throw new ProblemError(result.problem);
      }}
    />
  );
}
