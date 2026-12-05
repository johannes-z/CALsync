/**
 * The real app with a stand-in for Google and the login, for browser tests.
 * A control server lets tests set up calendars, sign in as someone and look at what was written.
 * The clock starts at a fixed time, so that screenshots always show the same week.
 */
import { createApp, serve } from "../src/server/app.ts";
import { loadConfig } from "../src/server/config.ts";
import { Vault } from "../src/server/crypto.ts";
import { openDatabase } from "../src/server/db.ts";
import { eventCache } from "../src/server/cache.ts";
import { Synchronizer } from "../src/server/sync.ts";
import { startFakeGoogle } from "../test/fake-google.ts";
import { testConfig } from "../test/helpers.ts";
import { APP_PORT, CONTROL_PORT, GOOGLE_PORT, NOW } from "./ports.ts";
import page from "../src/web/index.html";

// Time keeps running, from a fixed start.
const shift = Date.parse(NOW) - Date.now();
const RealDate = Date;
class ShiftedDate extends RealDate {
  constructor(...args: unknown[]) {
    if (args.length === 0) super(RealDate.now() + shift);
    else super(...(args as [string]));
  }
  static override now() {
    return RealDate.now() + shift;
  }
}
globalThis.Date = ShiftedDate as DateConstructor;

const google = await startFakeGoogle(GOOGLE_PORT);
const config = loadConfig(
  testConfig(google.url, {
    PUBLIC_URL: `http://localhost:${APP_PORT}`,
    ALLOW_PRIVATE_FEEDS: "true",
    AUTH_TEST_LABEL: "Test",
    AUTH_TEST_ALLOWED_EMAILS: "me@example.com,other@example.com",
  }),
);
const db = openDatabase(":memory:");
const services = { config, db, vault: await Vault.create(config.secretKey) };
const synchronizer = new Synchronizer(services);
serve(createApp(services, synchronizer), page, { port: APP_PORT });
// Faster than in production, so that tests need not wait long for scheduled work such as cleanups.
setInterval(() => void synchronizer.tick(), 500);
setInterval(() => void eventCache(services).refreshStale(), 60_000);

let feed = "";

Bun.serve({
  port: CONTROL_PORT,
  routes: {
    "/reset": {
      async POST(request) {
        const { calendars } = (await request.json()) as { calendars: string[] };
        await synchronizer.idle();
        for (const table of [
          "copies",
          "runs",
          "rules",
          "feeds",
          "calendars",
          "accounts",
          "sessions",
          "users",
        ])
          db.run(`DELETE FROM ${table}`);
        google.reset(calendars);
        feed = "";
        return Response.json({ ok: true });
      },
    },
    "/person": {
      async POST(request) {
        google.state.person = {
          ...((await request.json()) as Omit<
            typeof google.state.person,
            "email_verified"
          >),
          email_verified: true,
        };
        return Response.json({ ok: true });
      },
    },
    "/google/:calendar": {
      GET: (request) => Response.json(google.live(request.params.calendar)),
      async POST(request) {
        const event = (await request.json()) as {
          id: string;
          summary: string;
        } & Record<string, unknown>;
        google.add(request.params.calendar, event.id, event);
        return Response.json({ ok: true });
      },
    },
    "/calendars/:calendar": {
      POST(request) {
        google.addCalendar(request.params.calendar);
        return Response.json({ ok: true });
      },
      DELETE(request) {
        google.removeCalendar(request.params.calendar);
        return Response.json({ ok: true });
      },
    },
    "/google/:calendar/:id": {
      DELETE(request) {
        google.delete(request.params.calendar, request.params.id);
        return Response.json({ ok: true });
      },
    },
    "/feed.ics": {
      GET: () =>
        new Response(feed, { headers: { "content-type": "text/calendar" } }),
      async PUT(request) {
        feed = await request.text();
        return Response.json({ ok: true });
      },
    },
    /** Makes an account's login look expired, as when someone revoked access at Google. */
    "/expire": {
      async POST(request) {
        const { name } = (await request.json()) as { name: string };
        db.query(
          "UPDATE accounts SET problem = $problem WHERE name = $name",
        ).run({
          name,
          problem: JSON.stringify({ code: "googleLogin", params: {} }),
        });
        return Response.json({ ok: true });
      },
    },
  },
});

console.log(JSON.stringify({ event: "e2e-ready", port: APP_PORT }));
