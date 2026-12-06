// Components get the API through context, so tests can replace it.
import { treaty } from "@elysiajs/eden";
import type { App } from "../../server/app.ts";
import type { Problem } from "../../problems.ts";
import type { FeedConfig, RuleConfig } from "../utils/rule-config.ts";
import type { Settings } from "./settings.ts";

export class ProblemError extends Error {
  constructor(readonly problem: Problem) {
    super(problem.code);
  }
}

// Dates stay strings, as the types say. All-day events use dates without a time, compared as text.
const client = (origin: string) => treaty<App>(origin, { parseDate: false });
type Client = ReturnType<typeof client>["api"];
type Data<F extends (...args: never[]) => Promise<{ data: unknown }>> =
  NonNullable<Awaited<ReturnType<F>>["data"]>;

export type Account = Data<Client["accounts"]["get"]>[number];
export type Rule = Data<Client["rules"]["get"]>[number];
export type Run = Data<Client["runs"]["get"]>[number];
export type Feed = Data<Client["feeds"]["get"]>[number];
export type ViewEvents = Data<Client["events"]["get"]>;
export type ViewEvent = ViewEvents["events"][number];
export type PreviewEvent = Data<Client["rules"]["preview"]["post"]>[number];
export type SyncResult = Data<ReturnType<Client["rules"]>["sync"]["post"]>;
export type ExportFile = Data<Client["export"]["get"]>;
export interface User {
  id: string;
  email: string;
  name: string;
  settings: Settings;
}

export interface Api {
  /** Null if nobody is signed in. */
  me(): Promise<User | null>;
  loginProviders(): Promise<{ id: string; label: string }[]>;
  saveSettings(settings: Settings): Promise<void>;
  logout(): Promise<void>;
  events(from: Date, to: Date): Promise<ViewEvents>;
  accounts(): Promise<Account[]>;
  addFeedAccount(name: string, url: string): Promise<void>;
  refreshAccount(id: string): Promise<void>;
  removeAccount(id: string): Promise<void>;
  setCalendarColor(id: string, color: string): Promise<void>;
  rules(): Promise<Rule[]>;
  createRule(config: RuleConfig): Promise<{ id: string }>;
  updateRule(id: string, config: RuleConfig): Promise<void>;
  previewRule(config: RuleConfig): Promise<PreviewEvent[]>;
  syncRule(
    id: string,
    confirmedDeletes?: number,
  ): Promise<Pick<SyncResult, "status"> & Partial<SyncResult>>;
  deleteCopies(id: string): Promise<void>;
  deleteRule(id: string): Promise<void>;
  feeds(): Promise<Feed[]>;
  createFeed(config: FeedConfig): Promise<{ id: string }>;
  updateFeed(id: string, config: FeedConfig): Promise<void>;
  previewFeed(config: FeedConfig): Promise<PreviewEvent[]>;
  newFeedLink(id: string): Promise<void>;
  deleteFeed(id: string): Promise<void>;
  runs(): Promise<Run[]>;
  /** Contains logins. */
  exportData(): Promise<ExportFile>;
  /** Replaces everything the user has. */
  importData(file: unknown): Promise<void>;
}

const isProblem = (value: unknown): value is Problem =>
  typeof value === "object" &&
  value !== null &&
  "code" in value &&
  "params" in value;

type Response<T> =
  { data: T; error: null } | { data: null; error: { value: unknown } };

async function unwrap<T>(
  request: Response<T> | Promise<Response<T>>,
): Promise<T> {
  const response = await request;
  if (response.error) {
    const { value } = response.error;
    throw new ProblemError(
      isProblem(value) ? value : { code: "unexpected", params: {} },
    );
  }
  return response.data;
}

export function createApi(origin = location.origin): Api {
  const { api } = client(origin);
  const done = async (request: Promise<Response<unknown>>) => {
    await unwrap(request);
  };
  return {
    async me() {
      const response = await api.me.get();
      return response.status === 401 ? null : unwrap(response);
    },
    loginProviders: () => unwrap(api["login-providers"].get()),
    saveSettings: (settings) => done(api.settings.put(settings)),
    logout: async () => {
      await fetch(`${origin}/auth/logout`, { method: "POST" });
    },
    events: (from, to) => unwrap(api.events.get({ query: { from, to } })),
    accounts: () => unwrap(api.accounts.get()),
    addFeedAccount: (name, url) => done(api.accounts.feed.post({ name, url })),
    refreshAccount: (id) => done(api.accounts({ id }).refresh.post()),
    removeAccount: (id) => done(api.accounts({ id }).delete()),
    setCalendarColor: (id, color) =>
      done(api.calendars({ id }).color.put({ color })),
    rules: () => unwrap(api.rules.get()),
    createRule: (config) => unwrap(api.rules.post(config)),
    updateRule: (id, config) => done(api.rules({ id }).put(config)),
    previewRule: (config) => unwrap(api.rules.preview.post(config)),
    syncRule: (id, confirmedDeletes) =>
      unwrap(
        api
          .rules({ id })
          .sync.post(
            confirmedDeletes === undefined ? {} : { confirmedDeletes },
          ),
      ),
    deleteCopies: (id) => done(api.rules({ id })["delete-copies"].post()),
    deleteRule: (id) =>
      done(api.rules({ id }).delete(undefined, { query: {} })),
    feeds: () => unwrap(api.feeds.get()),
    createFeed: (config) => unwrap(api.feeds.post(config)),
    updateFeed: (id, config) => done(api.feeds({ id }).put(config)),
    previewFeed: (config) => unwrap(api.feeds.preview.post(config)),
    newFeedLink: (id) => done(api.feeds({ id })["new-link"].post()),
    deleteFeed: (id) => done(api.feeds({ id }).delete()),
    runs: () => unwrap(api.runs.get()),
    exportData: () => unwrap(api.export.get()),
    importData: (file) => done(api.import.post(file)),
  };
}
