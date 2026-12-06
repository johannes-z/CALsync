import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

/** Applied in order, once each. Never edit an entry that has been released: append a new one. */
const migrations = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    issuer TEXT NOT NULL, -- the login provider
    subject TEXT NOT NULL, -- the person's ID there
    email TEXT NOT NULL, -- empty if the provider has not verified it
    name TEXT NOT NULL,
    UNIQUE (issuer, subject)
  ) STRICT;
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE accounts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    provider TEXT NOT NULL CHECK (provider IN ('google', 'ics')),
    external_id TEXT NOT NULL,
    name TEXT NOT NULL,
    credentials TEXT NOT NULL, -- encrypted
    problem TEXT, -- JSON, see problems.ts
    UNIQUE (user_id, provider, external_id)
  ) STRICT;
  CREATE TABLE calendars (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts ON DELETE CASCADE,
    external_id TEXT NOT NULL,
    name TEXT NOT NULL,
    color TEXT,
    writable INTEGER NOT NULL,
    UNIQUE (account_id, external_id)
  ) STRICT;
  CREATE TABLE rules (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    config TEXT NOT NULL,
    failures INTEGER NOT NULL DEFAULT 0,
    next_run_at INTEGER NOT NULL,
    -- Copies still to be deleted: those of removed calendars, all, or all and then the rule itself.
    cleanup TEXT CHECK (cleanup IN ('removed', 'copies', 'rule'))
  ) STRICT;
  -- Every event this app created and has not deleted yet. Holds no event content.
  CREATE TABLE copies (
    rule_id TEXT NOT NULL REFERENCES rules ON DELETE CASCADE,
    calendar_id TEXT NOT NULL REFERENCES calendars ON DELETE CASCADE,
    source_id TEXT NOT NULL, -- the calendar it was copied from
    source_key TEXT NOT NULL,
    event_id TEXT NOT NULL,
    hash TEXT NOT NULL, -- empty until the write is confirmed
    ends_at INTEGER NOT NULL,
    PRIMARY KEY (rule_id, calendar_id, source_key)
  ) STRICT;
  CREATE TABLE runs (
    id INTEGER PRIMARY KEY,
    rule_id TEXT NOT NULL REFERENCES rules ON DELETE CASCADE,
    started_at INTEGER NOT NULL,
    finished_at INTEGER,
    status TEXT NOT NULL CHECK (status IN ('running', 'done', 'failed', 'blocked')),
    created INTEGER NOT NULL DEFAULT 0,
    updated INTEGER NOT NULL DEFAULT 0,
    deleted INTEGER NOT NULL DEFAULT 0,
    excluded INTEGER NOT NULL DEFAULT 0,
    pending_deletes INTEGER NOT NULL DEFAULT 0,
    problem TEXT -- JSON, see problems.ts
  ) STRICT;
  CREATE INDEX runs_by_rule ON runs (rule_id, started_at);
  `,
  `
  CREATE TABLE feeds (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    config TEXT NOT NULL,
    token TEXT NOT NULL, -- encrypted, to show the link again
    token_hash TEXT NOT NULL UNIQUE
  ) STRICT;
  `,
  // Settings follow the account to every device.
  `ALTER TABLE users ADD COLUMN settings TEXT NOT NULL DEFAULT '{}'`,
  // The UID a copy has in exports of its calendar, which drop the mark. Google uses the event ID with its domain.
  `
  ALTER TABLE copies ADD COLUMN uid TEXT NOT NULL DEFAULT '';
  UPDATE copies SET uid = event_id || '@google.com';
  CREATE INDEX copies_by_uid ON copies (uid);
  `,
];

export function openDatabase(path: string): Database {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true, strict: true });
  db.run("PRAGMA journal_mode = WAL");
  db.run("PRAGMA foreign_keys = ON");
  db.run("PRAGMA busy_timeout = 5000");
  const version =
    db.query<{ user_version: number }, []>("PRAGMA user_version").get()
      ?.user_version ?? 0;
  for (const [index, sql] of migrations.entries()) {
    if (index < version) continue;
    db.transaction(() => {
      db.run(sql);
      db.run(`PRAGMA user_version = ${index + 1}`);
    })();
  }
  return db;
}
