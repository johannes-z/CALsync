import { useQuery, useQueryClient } from "@tanstack/react-query";
import { HistoryPanel } from "../../features/history/components/history-panel.tsx";
import { useApi } from "../../hooks/context.ts";
import { ProblemError } from "../../lib/api.ts";
import { useCalendars } from "../../stores/calendars.ts";
import { ruleName } from "../../utils/format.ts";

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
