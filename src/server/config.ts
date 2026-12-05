export interface LoginProvider {
  id: string;
  label: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  /** Accept emails this provider does not mark as verified. Only for providers you control. */
  trustEmail: boolean;
  /** Lowercase. Null lets in everyone the provider accepts. */
  allowedEmails: string[] | null;
}

/** Providers where anyone in the world can get an account. */
function isPublic(issuer: URL) {
  if (issuer.hostname === "accounts.google.com") return true;
  return (
    issuer.hostname === "login.microsoftonline.com" &&
    /^\/(common|organizations|consumers|9188040d-6c67-4c5b-b112-36a304b66dad)\//.test(
      issuer.pathname,
    )
  );
}

export type Config = ReturnType<typeof loadConfig>;

export function loadConfig(env: Record<string, string | undefined>) {
  const required = (name: string) => {
    const value = env[name];
    if (!value) throw new Error(`${name} is not set`);
    return value;
  };
  function loginProvider(id: string): LoginProvider {
    const prefix = `AUTH_${id.toUpperCase()}`;
    const address = required(`${prefix}_ISSUER`);
    if (!URL.canParse(address))
      throw new Error(`${prefix}_ISSUER is not a web address`);
    const issuer = new URL(address);
    const emails = env[`${prefix}_ALLOWED_EMAILS`];
    if (isPublic(issuer) && !emails) {
      throw new Error(
        `Set ${prefix}_ALLOWED_EMAILS, as anyone can get an account at ${issuer.hostname}`,
      );
    }
    return {
      id,
      label: env[`${prefix}_LABEL`] ?? id[0]?.toUpperCase() + id.slice(1),
      issuer: issuer.href,
      clientId: required(`${prefix}_CLIENT_ID`),
      clientSecret: required(`${prefix}_CLIENT_SECRET`),
      trustEmail: env[`${prefix}_TRUST_EMAIL`] === "true",
      allowedEmails:
        emails
          ?.toLowerCase()
          .split(",")
          .map((email) => email.trim()) ?? null,
    };
  }

  // A provider that is not fully set up is left out, so that the others still work.
  const loginProviders: LoginProvider[] = [];
  const skippedProviders: { id: string; reason: string }[] = [];
  const ids = (env.AUTH_PROVIDERS ?? "")
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
  for (const id of ids) {
    try {
      loginProviders.push(loginProvider(id));
    } catch (error) {
      skippedProviders.push({
        id,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return {
    publicUrl: new URL(required("PUBLIC_URL")).origin,
    port: Number(env.PORT ?? 3000),
    database: env.DATABASE ?? "data/calendar-sync.sqlite",
    secretKey: required("SECRET_KEY"),
    loginProviders,
    skippedProviders,
    google: {
      clientId: required("GOOGLE_CLIENT_ID"),
      clientSecret: required("GOOGLE_CLIENT_SECRET"),
      // Only changed by tests, which run against a local stand-in.
      issuer: env.GOOGLE_ISSUER ?? "https://accounts.google.com",
      api: env.GOOGLE_API ?? "https://www.googleapis.com/calendar/v3",
    },
    allowPrivateFeeds: env.ALLOW_PRIVATE_FEEDS === "true",
    historyDays: Number(env.HISTORY_DAYS ?? 30),
  };
}
