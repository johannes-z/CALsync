import { cleanup, render } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { Api } from "../lib/api.ts";
import { Providers } from "../app/provider.tsx";
import { createQueryClient } from "../lib/react-query.ts";
import type { Language } from "../../problems.ts";
import { DEFAULT_SETTINGS, type Settings } from "../lib/settings.ts";

// Without it Fluent skips animations; Happy DOM's version rejects unhandled when a dialog closes.
Reflect.deleteProperty(Element.prototype, "animate");

/** Collected from the start, as React and Griffel warn only once per problem. */
export const consoleProblems: unknown[] = [];
for (const level of ["error", "warn"] as const) {
  const original = console[level];
  console[level] = (...args: unknown[]) => {
    consoleProblems.push(args[0]);
    original(...args);
  };
}

/** Renders a component the way the app does, inside a router so that links work. */
export async function show(
  ui: ReactNode,
  language: Language = "en",
  settings?: Partial<Settings>,
  api: Api = stubApi(),
) {
  // Here rather than after each test, as Bun registers hooks of a shared module only for the first file.
  cleanup();
  const router = createRouter({
    routeTree: createRootRoute({ component: () => ui }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  const user = await api.me();
  const queries = createQueryClient();
  queries.setQueryData(
    ["me"],
    user && { ...user, settings: { ...user.settings, ...settings } },
  );
  return render(
    <Providers language={language} api={api} queries={queries}>
      <RouterProvider router={router} />
    </Providers>,
  );
}

/** An API that knows one signed-in user with nothing set up. Override what a test needs. */
export function stubApi(overrides: Partial<Api> = {}): Api {
  const nothing = async () => {};
  return {
    me: async () => ({
      id: "u",
      email: "me@example.com",
      name: "Me",
      settings: DEFAULT_SETTINGS,
    }),
    saveSettings: nothing,
    loginProviders: async () => [{ id: "test", label: "Test" }],
    logout: nothing,
    events: async () => ({ events: [], problems: [] }),
    accounts: async () => [],
    addFeedAccount: nothing,
    refreshAccount: nothing,
    removeAccount: nothing,
    setCalendarColor: nothing,
    rules: async () => [],
    createRule: async () => ({ id: "new" }),
    updateRule: nothing,
    previewRule: async () => [],
    syncRule: async () => ({ status: "done" }),
    deleteCopies: nothing,
    deleteRule: nothing,
    feeds: async () => [],
    createFeed: async () => ({ id: "new" }),
    updateFeed: nothing,
    previewFeed: async () => [],
    newFeedLink: nothing,
    deleteFeed: nothing,
    runs: async () => [],
    exportData: async () => ({
      format: "calsync",
      version: 1,
      settings: DEFAULT_SETTINGS,
      accounts: [],
      rules: [],
      feeds: [],
    }),
    importData: nothing,
    ...overrides,
  };
}

export function spy<A extends unknown[], R = void>(result?: (...args: A) => R) {
  const calls: A[] = [];
  const fn = (...args: A) => {
    calls.push(args);
    return result?.(...args) as R;
  };
  return Object.assign(fn, { calls });
}
