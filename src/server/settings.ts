import { errorType } from "./event.ts";
import { Value } from "@sinclair/typebox/value";
import { type Static, t } from "elysia";

/** Kept with the account, so that they follow it to every device. */
export const Settings = t.Object({
  /** The first day of a week, as JavaScript numbers days: 0 is Sunday. */
  weekStart: t.Union([t.Literal(0), t.Literal(1), t.Literal(6)]),
  theme: t.Union([t.Literal("system"), t.Literal("light"), t.Literal("dark")]),
  /** Null follows the browser. */
  language: t.Nullable(t.Union([t.Literal("en"), t.Literal("de")])),
});
export type Settings = Static<typeof Settings>;

export const DEFAULT_SETTINGS: Settings = {
  weekStart: 1,
  theme: "system",
  language: null,
};

/** Stored settings, with defaults for anything missing or no longer valid. */
export function readSettings(json: string): Settings {
  let stored: Record<string, unknown> = {};
  try {
    stored = JSON.parse(json);
  } catch (error) {
    // Defaults until the next change replaces it.
    console.error(
      JSON.stringify({ event: "settings-unreadable", type: errorType(error) }),
    );
  }
  const settings = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(settings) as (keyof Settings)[]) {
    const candidate = { ...settings, [key]: stored[key] };
    if (Value.Check(Settings, candidate)) Object.assign(settings, candidate);
  }
  return settings;
}
