import type { Problem } from "../problems.ts";
import { connect, type Services } from "./accounts.ts";
import { sha256 } from "./crypto.ts";
import { type CalendarEvent, type EventCopy, SyncError } from "./event.ts";
import { compileFilters, toCopy } from "./filter.ts";
import {
  type Connect,
  connections,
  currentSecond,
  DAYS_BACK,
  daysFrom,
  readSources,
  sourceKeyOf,
} from "./read.ts";
import type { RuleConfig } from "./rule.ts";
import { eventCache } from "./cache.ts";

const MAX_COPIES = 5000;
const MAX_BACKOFF = 6 * 3_600_000;

export interface SyncOptions {
  /** The number of deletions the user agreed to after a blocked run. */
  confirmedDeletes?: number;
}

export interface SyncResult {
  status: "done" | "failed" | "blocked";
  created: number;
  updated: number;
  deleted: number;
  excluded: number;
  pendingDeletes: number;
  problem: Problem | null;
}

interface CopyRow {
  calendarId: string;
  sourceId: string;
  sourceKey: string;
  eventId: string;
  hash: string;
  endsAt: number;
}

interface Target {
  calendarId: string;
  sourceId: string;
  sourceKey: string;
  copy: EventCopy;
  hash: string;
}

/**
 * When a copy counts as past. Copies of past events are left alone, because events also
 * leave a feed when its published range moves on. All-day events end at a different
 * moment in every time zone, so the earliest one (UTC+14) is used.
 */
const endsAt = (event: Pick<CalendarEvent, "end" | "allDay">) =>
  Date.parse(event.end) - (event.allDay ? 14 * 3_600_000 : 0);

export function planSync(targets: Target[], copies: CopyRow[], now: number) {
  const id = (item: { calendarId: string; sourceKey: string }) =>
    `${item.calendarId} ${item.sourceKey}`;
  const existing = new Map(copies.map((copy) => [id(copy), copy]));
  const wanted = new Set(targets.map(id));
  return {
    write: targets
      .map((target) => ({ target, copy: existing.get(id(target)) }))
      .filter(({ target, copy }) => copy?.hash !== target.hash),
    remove: copies.filter((copy) => !wanted.has(id(copy)) && copy.endsAt > now),
  };
}

/** Stops a sync that would delete most of a calendar, as that is usually a fault at the source. */
export function isMassDeletion(deletes: number, total: number) {
  return deletes >= 5 && deletes > total / 2;
}

/** Which copies of a rule to delete, and whether the rule goes with them. */
type Cleanup = "removed" | "copies" | "rule";

/** Whether the copy's source or destination is no longer part of the rule. */
const isRemoved = (config: RuleConfig) => (copy: CopyRow) =>
  !config.sources.includes(copy.sourceId) ||
  !config.destinations.includes(copy.calendarId);

export class Synchronizer {
  private readonly running = new Map<string, Promise<unknown>>();

  constructor(
    private readonly services: Services,
    private readonly open: Connect = (account) => connect(services, account),
  ) {
    // Runs cut off by a restart. The next run picks up where they stopped.
    services.db
      .query(
        "UPDATE runs SET status = 'failed', problem = $problem WHERE status = 'running'",
      )
      .run({ problem: JSON.stringify({ code: "interrupted", params: {} }) });
  }

  sync(ruleId: string, options: SyncOptions = {}): Promise<SyncResult> {
    return this.exclusive(ruleId, () => this.run(ruleId, options));
  }

  /** Starts every rule that is due. */
  async tick(now = Date.now()): Promise<void> {
    const due = this.services.db
      .query<{ id: string }, { now: number }>(
        "SELECT id FROM rules WHERE next_run_at <= $now AND (config ->> 'enabled' = 1 OR cleanup IS NOT NULL)",
      )
      .all({ now });
    // Settled, as a rule can be deleted between the query and its run.
    await Promise.allSettled(
      due
        .filter(({ id }) => !this.running.has(id))
        .map(({ id }) => this.sync(id)),
    );
  }

  /**
   * Pauses a rule and deletes every event it ever copied, and then optionally the rule.
   * Works in the background, as this can take minutes.
   */
  startCleanup(ruleId: string, cleanup: "copies" | "rule"): void {
    this.services.db
      .query(
        `
        UPDATE rules SET cleanup = $cleanup, failures = 0, next_run_at = 0,
          config = json_set(config, '$.enabled', json('false'))
        WHERE id = $ruleId AND cleanup IS NOT 'rule'`,
      )
      .run({ ruleId, cleanup });
    this.sync(ruleId).catch(() => {}); // Failures are stored with the run.
  }

  /** Deletes a rule but leaves its copies. For calendars that can no longer be reached. */
  abandon(ruleId: string): Promise<void> {
    return this.exclusive(ruleId, async () => {
      this.services.db
        .query("DELETE FROM rules WHERE id = $ruleId")
        .run({ ruleId });
    });
  }

  /** Waits until nothing is running. */
  async idle(): Promise<void> {
    await Promise.allSettled(this.running.values());
  }

  /** Only one operation per rule at a time. Later ones wait. */
  private async exclusive<T>(
    ruleId: string,
    action: () => Promise<T>,
  ): Promise<T> {
    while (this.running.has(ruleId))
      await this.running.get(ruleId)?.catch(() => {});
    const run = action().finally(() => this.running.delete(ruleId));
    this.running.set(ruleId, run);
    return run;
  }

  private async run(ruleId: string, options: SyncOptions): Promise<SyncResult> {
    const { db } = this.services;
    const rule = db
      .query<
        { config: string; failures: number; cleanup: Cleanup | null },
        { ruleId: string }
      >("SELECT config, failures, cleanup FROM rules WHERE id = $ruleId")
      .get({ ruleId });
    if (!rule) throw new SyncError("failed", "notFound");
    const config: RuleConfig = JSON.parse(rule.config);
    const startedAt = Date.now();
    const run = db
      .query<{ id: number }, { ruleId: string; startedAt: number }>(
        "INSERT INTO runs (rule_id, started_at, status) VALUES ($ruleId, $startedAt, 'running') RETURNING id",
      )
      .get({ ruleId, startedAt });

    const result: SyncResult = {
      status: "done",
      created: 0,
      updated: 0,
      deleted: 0,
      excluded: 0,
      pendingDeletes: 0,
      problem: null,
    };
    try {
      if (rule.cleanup)
        await this.cleanUp(ruleId, config, rule.cleanup, result);
      else await this.apply(ruleId, config, options, result);
    } catch (error) {
      result.status = "failed";
      result.problem =
        error instanceof SyncError
          ? error.problem
          : { code: "unexpected", params: {} };
      // Only the type: messages of unexpected errors could contain calendar content.
      if (!(error instanceof SyncError))
        console.error(
          JSON.stringify({
            event: "sync-error",
            ruleId,
            type: String((error as Error)?.name),
          }),
        );
    }

    const failures = result.status === "failed" ? rule.failures + 1 : 0;
    const interval = config.intervalMinutes * 60_000;
    const wait = failures
      ? Math.max(interval, Math.min(interval * 2 ** failures, MAX_BACKOFF))
      : interval;
    db.query(
      "UPDATE rules SET failures = $failures, next_run_at = $next WHERE id = $ruleId",
    ).run({
      ruleId,
      failures,
      next: Date.now() + wait,
    });
    db.query(
      `
      UPDATE runs SET finished_at = $finishedAt, status = $status, created = $created, updated = $updated,
        deleted = $deleted, excluded = $excluded, pending_deletes = $pendingDeletes, problem = $problem
      WHERE id = $id`,
    ).run({
      ...result,
      problem: result.problem && JSON.stringify(result.problem),
      id: run?.id ?? null,
      finishedAt: Date.now(),
    });
    console.log(
      JSON.stringify({
        event: "sync",
        ruleId,
        ms: Date.now() - startedAt,
        ...result,
      }),
    );
    return result;
  }

  /** Deletes what was asked for. If this fails, the task stays on the rule and is tried again. */
  private async cleanUp(
    ruleId: string,
    config: RuleConfig,
    cleanup: Cleanup,
    result: SyncResult,
  ) {
    const accounts = connections(this.services, this.open);
    const chosen = cleanup === "removed" ? isRemoved(config) : () => true;
    await this.removeAll(accounts, ruleId, chosen, result);
    // Compared again, as a larger cleanup may have been requested in the meantime.
    this.services.db
      .query(
        cleanup === "rule"
          ? "DELETE FROM rules WHERE id = $ruleId AND cleanup = $cleanup"
          : "UPDATE rules SET cleanup = NULL WHERE id = $ruleId AND cleanup = $cleanup",
      )
      .run({ ruleId, cleanup });
  }

  private async removeAll(
    accounts: ReturnType<typeof connections>,
    ruleId: string,
    chosen: (copy: CopyRow) => boolean,
    result: SyncResult,
  ) {
    for (const copy of this.copies(ruleId).filter(chosen)) {
      await this.remove(accounts, ruleId, copy);
      result.deleted++;
    }
  }

  private async apply(
    ruleId: string,
    config: RuleConfig,
    { confirmedDeletes = 0 }: SyncOptions,
    result: SyncResult,
  ) {
    const now = currentSecond();
    const accounts = connections(this.services, this.open);
    await this.removeAll(accounts, ruleId, isRemoved(config), result);
    const decide = compileFilters(config);
    const from = daysFrom(now, -DAYS_BACK);
    const to = daysFrom(now, config.daysAhead);
    const entries = await readSources(accounts, config.sources, from, to);
    // A complete read, so the calendar view can show it too.
    for (const source of config.sources) {
      const events = entries
        .filter(({ calendar }) => calendar.id === source)
        .map(({ event }) => event);
      eventCache(this.services).update(source, from, to, events);
    }
    const included = entries.filter(({ event }) => decide(event).included);
    result.excluded = entries.length - included.length;

    const targets = included.flatMap(({ event, calendar }) => {
      const copy = toCopy(event, calendar.name, config);
      const hash = sha256(JSON.stringify(copy));
      const sourceKey = sourceKeyOf(calendar.id, event);
      return config.destinations.map((calendarId) => ({
        calendarId,
        sourceId: calendar.id,
        sourceKey,
        copy,
        hash,
      }));
    });
    if (targets.length > MAX_COPIES) {
      throw new SyncError("failed", "tooManyCopies", {
        count: targets.length,
        limit: MAX_COPIES,
      });
    }

    const copies = this.copies(ruleId);
    const plan = planSync(targets, copies, now.getTime());
    const current = copies.filter((copy) => copy.endsAt > now.getTime()).length;
    const deletes = plan.remove.length;
    if (isMassDeletion(deletes, current) && deletes > confirmedDeletes) {
      result.status = "blocked";
      result.pendingDeletes = deletes;
      result.problem = {
        code: "massDeletion",
        params: { count: deletes, total: current },
      };
      return;
    }

    let rejected = 0;
    for (const { target, copy } of plan.write) {
      try {
        const created = await this.write(accounts, ruleId, target, copy);
        if (created) result.created++;
        else result.updated++;
      } catch (error) {
        // One event the provider does not accept must not stop the others.
        if (!(error instanceof SyncError) || error.kind !== "rejected")
          throw error;
        rejected++;
      }
    }
    for (const copy of plan.remove) {
      await this.remove(accounts, ruleId, copy);
      result.deleted++;
    }
    if (rejected)
      throw new SyncError("failed", "rejectedEvents", { count: rejected });
  }

  /** Returns true if a new event was created. */
  private async write(
    accounts: ReturnType<typeof connections>,
    ruleId: string,
    target: Target,
    existing: CopyRow | undefined,
  ) {
    const { calendarId, sourceId, sourceKey, copy, hash } = target;
    const save = (eventId: string, savedHash: string) =>
      this.services.db
        .query(
          `
          INSERT INTO copies (rule_id, calendar_id, source_id, source_key, event_id, hash, ends_at)
          VALUES ($ruleId, $calendarId, $sourceId, $sourceKey, $eventId, $hash, $endsAt)
          ON CONFLICT DO UPDATE SET event_id = excluded.event_id, hash = excluded.hash, ends_at = excluded.ends_at`,
        )
        .run({
          ruleId,
          calendarId,
          sourceId,
          sourceKey,
          eventId,
          hash: savedHash,
          endsAt: endsAt(copy),
        });

    return accounts.use(calendarId, async ({ writer }, { externalId }) => {
      if (!writer) throw new SyncError("failed", "calendarReadOnly");
      if (
        existing &&
        (await writer.update(externalId, existing.eventId, ruleId, copy))
      ) {
        save(existing.eventId, hash);
        return false;
      }
      // The ID depends only on the rule and the source event. Repeating an interrupted
      // attempt therefore finds the first event instead of creating a duplicate.
      for (let attempt = 0; attempt < 20; attempt++) {
        const eventId = sha256(
          `${ruleId} ${calendarId} ${sourceKey} ${attempt}`,
        );
        save(eventId, "");
        if (await writer.create(externalId, eventId, ruleId, copy)) {
          save(eventId, hash);
          return true;
        }
        if (await writer.update(externalId, eventId, ruleId, copy)) {
          save(eventId, hash);
          return false;
        }
        // The ID belongs to a copy that was deleted earlier. Providers never free IDs.
      }
      throw new SyncError("rejected", "unexpected");
    });
  }

  private async remove(
    accounts: ReturnType<typeof connections>,
    ruleId: string,
    { calendarId, sourceKey, eventId }: CopyRow,
  ) {
    await accounts.use(calendarId, async ({ writer }, { externalId }) =>
      writer?.remove(externalId, eventId, ruleId),
    );
    this.services.db
      .query(
        "DELETE FROM copies WHERE rule_id = $ruleId AND calendar_id = $calendarId AND source_key = $sourceKey",
      )
      .run({ ruleId, calendarId, sourceKey });
  }

  private copies(ruleId: string): CopyRow[] {
    return this.services.db
      .query<CopyRow, { ruleId: string }>(
        `
        SELECT calendar_id AS calendarId, source_id AS sourceId, source_key AS sourceKey, event_id AS eventId, hash, ends_at AS endsAt
        FROM copies WHERE rule_id = $ruleId`,
      )
      .all({ ruleId });
  }
}
