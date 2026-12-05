import { createApp, serve } from "./app.ts";
import { loadConfig } from "./config.ts";
import { Vault } from "./crypto.ts";
import { openDatabase } from "./db.ts";
import { eventCache } from "./cache.ts";
import { Synchronizer } from "./sync.ts";

const config = loadConfig(process.env);
for (const { id, reason } of config.skippedProviders)
  console.warn(
    JSON.stringify({ event: "login-provider-skipped", provider: id, reason }),
  );
if (config.loginProviders.length === 0)
  console.warn(
    JSON.stringify({
      event: "no-login-provider",
      hint: "Nobody can sign in. See .env.example.",
    }),
  );
const db = openDatabase(config.database);
const services = { config, db, vault: await Vault.create(config.secretKey) };
const synchronizer = new Synchronizer(services);
// In development, scripts/dev.ts serves the interface, so that editing it does not restart this.
const page =
  process.env.SERVE_INTERFACE === "false"
    ? null
    : (await import("../web/index.html")).default;
const server = serve(createApp(services, synchronizer), page, {
  port: config.port,
  idleTimeout: 255, // A first sync can take minutes.
});

const schedule = setInterval(() => void synchronizer.tick(), 10_000);
// Events for the calendar view: all at start, then each calendar again when its last read is old.
const cache = eventCache(services);
void cache.refreshAll();
const refresh = setInterval(() => void cache.refreshStale(), 60_000);
const cleanup = setInterval(() => {
  db.query("DELETE FROM runs WHERE started_at < $before").run({
    before: Date.now() - config.historyDays * 86_400_000,
  });
  db.query("DELETE FROM sessions WHERE expires_at < $now").run({
    now: Date.now(),
  });
}, 3_600_000);

async function stop() {
  clearInterval(schedule);
  clearInterval(refresh);
  clearInterval(cleanup);
  await server.stop();
  await synchronizer.idle();
  db.close();
  process.exit(0);
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);

console.log(JSON.stringify({ event: "started", port: config.port }));
