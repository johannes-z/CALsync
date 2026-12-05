/** Texts made from data: names of rules and calendars, statuses, summaries and times. */
import type { Rule } from "../lib/api.ts";
import type { CalendarOption } from "../components/calendar-list.tsx";
import type { Texts } from "../lib/i18n.ts";

export function ruleStatus(
  rule: Rule,
  t: Texts,
): { text: string; tone?: "warning" | "danger" | "informative" } {
  if (rule.cleanup === "rule")
    return { text: t.rules.status.deletingRule, tone: "informative" };
  if (rule.cleanup === "copies")
    return { text: t.rules.status.deletingCopies, tone: "informative" };
  if (!rule.config.enabled)
    return { text: t.rules.status.paused, tone: "informative" };
  if (rule.lastRun?.status === "blocked")
    return { text: t.rules.status.blocked, tone: "warning" };
  if (rule.lastRun?.status === "failed")
    return { text: t.rules.status.failed, tone: "danger" };
  if (rule.lastRun?.status === "running")
    return { text: t.rules.status.running, tone: "informative" };
  return { text: t.common.copies(rule.copies) };
}

export const calendarNames = (ids: string[], calendars: CalendarOption[]) =>
  ids
    .map((id) => calendars.find((calendar) => calendar.id === id)?.name ?? "?")
    .join(", ");

export const direction = (
  config: Rule["config"],
  calendars: CalendarOption[],
) =>
  `${calendarNames(config.sources, calendars)} → ${calendarNames(config.destinations, calendars)}`;

/** A rule's name, or its direction for a rule without one. */
export const ruleName = (config: Rule["config"], calendars: CalendarOption[]) =>
  config.name.trim() || direction(config, calendars);

export function syncSummary(
  result: { created?: number; updated?: number; deleted?: number },
  t: Texts,
): string {
  const parts = [
    result.created ? t.history.created(result.created) : "",
    result.updated ? t.history.updated(result.updated) : "",
    result.deleted ? t.history.deleted(result.deleted) : "",
  ].filter(Boolean);
  return parts.join(", ") || t.history.noChanges;
}

export function relativeTime(at: number, now: number, t: Texts) {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return t.history.justNow;
  if (minutes < 60) return t.history.minutesAgo(minutes);
  if (minutes < 24 * 60) return t.history.hoursAgo(Math.floor(minutes / 60));
  return t.history.daysAgo(Math.floor(minutes / 1440));
}
