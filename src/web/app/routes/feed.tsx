import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { FeedPanel } from "../../features/feeds/components/feed-panel.tsx";
import { useApi, useText } from "../../hooks/context.ts";
import { useCalendars } from "../../stores/calendars.ts";
import { type FeedConfig, newFeed } from "../../utils/rule-config.ts";
import { timeZone, useDraftPreview } from "./draft-preview.ts";

export function FeedRoute({ feedId }: { feedId?: string }) {
  const api = useApi();
  const t = useText();
  const queries = useQueryClient();
  const navigate = useNavigate();
  const { calendars } = useCalendars();
  const feeds = useQuery({ queryKey: ["feeds"], queryFn: () => api.feeds() });
  const [blank] = useState(() => newFeed(timeZone()));
  const feed = feeds.data?.find((item) => item.id === feedId) ?? null;
  const initial = feedId ? (feed?.config ?? null) : blank;
  const { onDraft, preview } = useDraftPreview<FeedConfig>(
    "feed",
    initial,
    (config) => api.previewFeed(config),
  );
  const done = async () => {
    await queries.invalidateQueries({ queryKey: ["feeds"] });
    await navigate({ to: "/" });
  };
  if (!initial) return feeds.isPending ? null : <p>{t.rules.status.failed}</p>;

  return (
    <FeedPanel
      feed={feed}
      initial={initial}
      calendars={calendars}
      preview={preview}
      onDraft={onDraft}
      onSave={async (config) => {
        if (feed) await api.updateFeed(feed.id, config);
        else await api.createFeed(config);
        await done();
      }}
      onNewLink={async (id) => {
        await api.newFeedLink(id);
        await queries.invalidateQueries({ queryKey: ["feeds"] });
      }}
      onDelete={async (id) => {
        await api.deleteFeed(id);
        await done();
      }}
    />
  );
}
