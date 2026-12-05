/** Each route gives its panel the data it needs. The panels themselves only get values and callbacks. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AccountsPanel } from "../../features/accounts/components/accounts-panel.tsx";
import { useApi } from "../../hooks/context.ts";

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
