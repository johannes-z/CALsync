import { cleanup, render } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { Api } from "../../src/web/lib/api.ts";
import { Providers } from "../../src/web/app/provider.tsx";
import type { Language } from "../../src/problems.ts";
import { DEFAULT_SETTINGS, type Settings } from "../../src/web/lib/settings.ts";

// Fluent skips its animations without the Web Animations API. Happy DOM's version rejects
// unhandled when an animation is cut short, as when a dialog closes.
Reflect.deleteProperty(Element.prototype, "animate");

/**
 * Everything components logged as errors or warnings, from the start, as React and Griffel
 * warn only once per problem. Still printed, for finding the cause.
 */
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
  return render(
    <Providers
      language={language}
      api={api}
      initialSettings={{ ...DEFAULT_SETTINGS, ...settings }}
    >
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
    ...overrides,
  };
}

/** Records the calls of a callback. */
export function spy<A extends unknown[], R = void>(result?: (...args: A) => R) {
  const calls: A[] = [];
  const fn = (...args: A) => {
    calls.push(args);
    return result?.(...args) as R;
  };
  return Object.assign(fn, { calls });
}
