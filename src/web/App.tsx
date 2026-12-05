import { useQuery } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useLocation,
} from "@tanstack/react-router";
import { useLayoutEffect, useState } from "react";
import type { Language } from "../problems.ts";
import type { Api } from "./api.ts";
import { CalendarPage } from "./CalendarPage.tsx";
import { HomePanel } from "./panels/HomePanel.tsx";
import {
  AccountsRoute,
  FeedRoute,
  HistoryRoute,
  RuleRoute,
} from "./panels/routes.tsx";
import { Providers } from "./Providers.tsx";
import { useApi, useSettings } from "./context.ts";
import { SettingsPanel } from "./panels/SettingsPanel.tsx";
import { SignIn } from "./SignIn.tsx";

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

const makeRouter = () => createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof makeRouter>;
  }
}

export function App({ api, language }: { api: Api; language: Language }) {
  const [router] = useState(makeRouter);
  return (
    <Providers api={api} language={language}>
      <RouterProvider router={router} />
    </Providers>
  );
}
