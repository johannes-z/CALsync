import { Elysia, t } from "elysia";
import ICAL from "ical.js";
import type { Services } from "./accounts.ts";
import { findUser, isAllowed } from "./auth.ts";
import { problemBody } from "../problems.ts";
import { sha256 } from "./crypto.ts";
import { SyncError } from "./event.ts";
import { FeedConfig } from "./rule.ts";
import { DAYS_BACK, preview, readEvents } from "./read.ts";

const RANGE = { back: DAYS_BACK, ahead: 365 };
const CACHE_MS = 5 * 60_000;

/** Calendar apps poll often, so finished feeds are kept in memory for a few minutes. */
const cache = new Map<string, { text: Promise<string>; expires: number }>();

export const forgetRenderedFeed = (id: string) => cache.delete(id);

function render(services: Services, id: string, config: FeedConfig) {
  const cached = cache.get(id);
  if (cached && cached.expires > Date.now()) return cached.text;
  const text = renderFeed(services, config);
  cache.set(id, { text, expires: Date.now() + CACHE_MS });
  text.catch(() => cache.delete(id));
  return text;
}

async function renderFeed(services: Services, config: FeedConfig) {
  const calendar = new ICAL.Component("vcalendar");
  calendar.updatePropertyWithValue("version", "2.0");
  calendar.updatePropertyWithValue("prodid", "-//calendar-sync//EN");
  calendar.updatePropertyWithValue("x-wr-calname", config.name);
  const stamp = ICAL.Time.fromJSDate(new Date(), true);
  for (const entry of await readEvents(services, config, RANGE)) {
    if (!entry.included) continue;
    const { event } = entry;
    const time = (value: string) =>
      event.allDay
        ? ICAL.Time.fromDateString(value)
        : ICAL.Time.fromJSDate(new Date(value), true);
    const item = new ICAL.Component("vevent");
    // Hashed, as original IDs can contain addresses.
    const uid = sha256(`${entry.calendar.id} ${event.key}`);
    item.updatePropertyWithValue("uid", uid);
    item.updatePropertyWithValue("dtstamp", stamp);
    item.updatePropertyWithValue("dtstart", time(event.start));
    item.updatePropertyWithValue("dtend", time(event.end));
    item.updatePropertyWithValue("summary", entry.copyTitle);
    if (config.appearance.description && event.description)
      item.updatePropertyWithValue("description", event.description);
    if (config.appearance.location && event.location)
      item.updatePropertyWithValue("location", event.location);
    item.updatePropertyWithValue(
      "transp",
      event.showAs === "free" ? "TRANSPARENT" : "OPAQUE",
    );
    calendar.addSubcomponent(item);
  }
  return `${calendar.toString()}\r\n`;
}

/** Its secret token is the only protection. */
export const publicFeedRoute = (services: Services) =>
  new Elysia().get("/feeds/:file", async ({ params, status }) => {
    const feed = services.db
      .query<
        { id: string; config: string; issuer: string; email: string },
        { hash: string }
      >(
        `
        SELECT feeds.id, config, issuer, email FROM feeds JOIN users ON users.id = user_id
        WHERE token_hash = $hash`,
      )
      .get({ hash: sha256(params.file.replace(/\.ics$/, "")) });
    if (!feed || !isAllowed(services, feed))
      return status(404, problemBody("notFound"));
    try {
      const text = await render(services, feed.id, JSON.parse(feed.config));
      return new Response(text, {
        headers: {
          "content-type": "text/calendar; charset=utf-8",
          "cache-control": "private, max-age=300",
        },
      });
    } catch (error) {
      if (!(error instanceof SyncError)) throw error;
      // With a partial feed, subscribers would delete the missing events. An error makes them keep all.
      return status(503, problemBody("sharedFeed"));
    }
  });

/** Must be used behind the sign-in check. */
export function feedRoutes(
  services: Services,
  check: (userId: string, config: FeedConfig) => void,
) {
  const { config, db, vault } = services;

  async function newToken() {
    const token = Buffer.from(
      crypto.getRandomValues(new Uint8Array(32)),
    ).toString("base64url");
    return { token: await vault.seal(token), hash: sha256(token) };
  }
  const found = ({ changes }: { changes: number }) => {
    if (!changes) throw new SyncError("failed", "notFound");
    return { ok: true };
  };

  return (
    new Elysia({ prefix: "/feeds" })
      .resolve(({ cookie, status }) => {
        const user = findUser(services, cookie.session?.value);
        return user ? { user } : status(401, problemBody("signIn"));
      })
      .get("/", ({ user }) =>
        Promise.all(
          db
            .query<
              { id: string; config: string; token: string },
              { userId: string }
            >("SELECT id, config, token FROM feeds WHERE user_id = $userId")
            .all({ userId: user.id })
            .map(async (feed) => ({
              id: feed.id,
              config: JSON.parse(feed.config) as FeedConfig,
              url: `${config.publicUrl}/feeds/${await vault.open(feed.token)}.ics`,
            })),
        ),
      )
      .post(
        "/",
        async ({ user, body }) => {
          check(user.id, body);
          const id = crypto.randomUUID();
          db.query(
            "INSERT INTO feeds VALUES ($id, $userId, $config, $token, $hash)",
          ).run({
            id,
            userId: user.id,
            config: JSON.stringify(body),
            ...(await newToken()),
          });
          return { id };
        },
        { body: FeedConfig },
      )
      .post(
        "/preview",
        ({ user, body }) => {
          check(user.id, body);
          return preview(services, body, 90);
        },
        { body: FeedConfig },
      )
      .put(
        "/:id",
        ({ user, params, body }) => {
          check(user.id, body);
          cache.delete(params.id);
          return found(
            db
              .query(
                "UPDATE feeds SET config = $config WHERE id = $id AND user_id = $userId",
              )
              .run({
                id: params.id,
                userId: user.id,
                config: JSON.stringify(body),
              }),
          );
        },
        { body: FeedConfig },
      )
      /** Replaces the link, so that everyone who has the old one loses access. */
      .post(
        "/:id/new-link",
        async ({ user, params }) =>
          found(
            db
              .query(
                "UPDATE feeds SET token = $token, token_hash = $hash WHERE id = $id AND user_id = $userId",
              )
              .run({ id: params.id, userId: user.id, ...(await newToken()) }),
          ),
        { params: t.Object({ id: t.String() }) },
      )
      .delete("/:id", ({ user, params }) => {
        cache.delete(params.id);
        return found(
          db
            .query("DELETE FROM feeds WHERE id = $id AND user_id = $userId")
            .run({ id: params.id, userId: user.id }),
        );
      })
  );
}
