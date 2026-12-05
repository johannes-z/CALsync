import { useQuery } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useLocation,
} from "@tanstack/react-router";
import { useLayoutEffect, useState } from "react";
import { CalendarPage } from "../features/calendar/components/calendar-page.tsx";
import { SignIn } from "../features/auth/components/sign-in.tsx";
import { SettingsPanel } from "../features/settings/components/settings-panel.tsx";
import { useApi, useSettings } from "../hooks/context.ts";
import { AccountsRoute } from "./routes/accounts.tsx";
import { FeedRoute } from "./routes/feed.tsx";
import { HistoryRoute } from "./routes/history.tsx";
import { HomePanel } from "./routes/home.tsx";
import { RuleRoute } from "./routes/rule.tsx";

/** Signed in, the calendar with a side panel for each address. Otherwise the sign-in page. */
function Root() {
  const api = useApi();
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.me() });
  const providers = useQuery({
    queryKey: ["login-providers"],
    queryFn: () => api.loginProviders(),
    enabled: me.data === null,
  });
  const search = useLocation({
    select: (location) => location.search as { error?: string },
  });
  // The calendar waits for the account's settings, which decide its first day of the week.
  const { load } = useSettings();
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    if (!me.data) return;
    load(me.data.settings);
    setReady(true);
  }, [me.data, load]);
  if (me.isPending || (me.data === null && providers.isPending)) return null;
  if (!me.data)
    return <SignIn providers={providers.data ?? []} error={search.error} />;
  if (!ready) return null;
  return (
    <CalendarPage>
      <Outlet />
    </CalendarPage>
  );
}

const root = createRootRoute({ component: Root });
const ruleRoute = createRoute({
  getParentRoute: () => root,
  path: "/rules/$ruleId",
  component: () => <RuleRoute ruleId={ruleRoute.useParams().ruleId} />,
});
const feedRoute = createRoute({
  getParentRoute: () => root,
  path: "/ical/$feedId",
  component: () => <FeedRoute feedId={feedRoute.useParams().feedId} />,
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
