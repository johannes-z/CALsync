import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { RulePanel } from "../../features/rules/components/rule-panel.tsx";
import { useApi, useText } from "../../hooks/context.ts";
import { useCalendars } from "../../stores/calendars.ts";
import { newRule, type RuleConfig } from "../../utils/rule-config.ts";
import { timeZone, useDraftPreview } from "./draft-preview.ts";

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
  const [blank] = useState(() => newRule(timeZone()));
  const rule = rules.data?.find((item) => item.id === ruleId);
  const initial = ruleId ? (rule?.config ?? null) : blank;
  const { onDraft, preview } = useDraftPreview<RuleConfig>(
    "rule",
    initial,
    (config) => api.previewRule(config),
  );
  const done = async () => {
    await queries.invalidateQueries({ queryKey: ["rules"] });
    await navigate({ to: "/" });
  };
  if (ruleId && !rule)
    return rules.isPending ? null : <p>{t.rules.status.failed}</p>;

  return (
    <RulePanel
      initial={initial!}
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
