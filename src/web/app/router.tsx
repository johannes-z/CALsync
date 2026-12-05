import { useQuery } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { CalendarPage } from "../features/calendar/components/calendar-page.tsx";
import { SignIn } from "../features/auth/components/sign-in.tsx";
import { SettingsPanel } from "../features/settings/components/settings-panel.tsx";
import { useApi, useMe } from "../hooks/context.ts";
import { AccountsRoute } from "./routes/accounts.tsx";
import { FeedRoute } from "./routes/feed.tsx";
import { HistoryRoute } from "./routes/history.tsx";
import { HomePanel } from "./routes/home.tsx";
import { RuleRoute } from "./routes/rule.tsx";

function Root() {
  const api = useApi();
  const me = useMe();
  const providers = useQuery({
    queryKey: ["login-providers"],
    queryFn: () => api.loginProviders(),
    enabled: me.data === null,
  });
  const { error } = root.useSearch();
  if (me.isPending || (me.data === null && providers.isPending)) return null;
  if (!me.data)
    return <SignIn providers={providers.data ?? []} error={error} />;
  return (
    <CalendarPage>
      <Outlet />
    </CalendarPage>
  );
}

const root = createRootRoute({
  component: Root,
  // The server reports why a sign-in failed in the address.
  validateSearch: (search: Record<string, unknown>): { error?: string } =>
    typeof search.error === "string" ? { error: search.error } : {},
});
const ruleRoute = createRoute({
  getParentRoute: () => root,
  path: "/rules/$ruleId",
  component: function Rule() {
    const { ruleId } = ruleRoute.useParams();
    return <RuleRoute key={ruleId} ruleId={ruleId} />;
  },
});
const feedRoute = createRoute({
  getParentRoute: () => root,
  path: "/ical/$feedId",
  component: function Feed() {
    const { feedId } = feedRoute.useParams();
    return <FeedRoute key={feedId} feedId={feedId} />;
  },
});
const routeTree = root.addChildren([
  createRoute({ getParentRoute: () => root, path: "/", component: HomePanel }),
  createRoute({
    getParentRoute: () => root,
    path: "/accounts",
    component: AccountsRoute,
  }),
  createRoute({
    getParentRoute: () => root,
    path: "/rules/new",
    component: () => <RuleRoute />,
  }),
  ruleRoute,
  createRoute({
    getParentRoute: () => root,
    path: "/ical/new",
    component: () => <FeedRoute />,
  }),
  feedRoute,
  createRoute({
    getParentRoute: () => root,
    path: "/history",
    component: HistoryRoute,
  }),
  createRoute({
    getParentRoute: () => root,
    path: "/settings",
    component: SettingsPanel,
  }),
]);

export const makeRouter = () => createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof makeRouter>;
  }
}
