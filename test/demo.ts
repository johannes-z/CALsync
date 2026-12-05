/** Runs the real server with a stand-in for Google and the login. Needs no settings. */
import { startFakeGoogle } from "./fake-google.ts";
import { testConfig } from "./helpers.ts";

const PORT = process.env.PORT ?? "3000";
const google = await startFakeGoogle(4000);
google.state.person = {
  sub: "demo",
  email: "demo@example.com",
  email_verified: true,
  name: "Demo",
};

const titles = ["Dentist", "Climbing", "Birthday Anna", "Car service", "Choir"];
for (let day = -14; day < 28; day++) {
  const start = new Date();
  start.setHours(9 + ((day + 14) % 9), 0, 0, 0);
  start.setDate(start.getDate() + day);
  const end = new Date(start.getTime() + 90 * 60_000);
  google.add("primary", `event${day + 14}`, {
    summary: titles[(day + 14) % titles.length],
    start: { dateTime: start.toISOString() },
    end: { dateTime: end.toISOString() },
  });
}

const settings = testConfig(google.url, {
  // scripts/dev.ts serves the interface on its own address and passes the rest on to here.
  PUBLIC_URL: process.env.PUBLIC_URL ?? `http://localhost:${PORT}`,
  PORT,
  DATABASE: ":memory:",
  ALLOW_PRIVATE_FEEDS: "true",
  AUTH_TEST_LABEL: "Demo login",
  AUTH_TEST_ALLOWED_EMAILS: "demo@example.com",
});
Object.assign(process.env, settings);
await import("../src/server/main.ts");
console.log(`Sign in at ${settings.PUBLIC_URL}/auth/login/test`);
