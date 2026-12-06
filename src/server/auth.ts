import { Elysia } from "elysia";
import * as oidc from "openid-client";
import { type Account, refreshCalendars, type Services } from "./accounts.ts";
import { forgetAccessToken } from "./connections.ts";
import { problemBody } from "../problems.ts";
import { errorType } from "./event.ts";
import { sha256 } from "./crypto.ts";
import { discover } from "./oidc.ts";

const SESSION_SECONDS = 30 * 86_400;
const LOGIN_SECONDS = 600;
const CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
];

export interface User {
  id: string;
  issuer: string;
  email: string;
  name: string;
}

/** Kept encrypted in a cookie during the trip to the identity provider. */
interface Login {
  /** A login provider, or null when connecting a Google calendar account. */
  provider: string | null;
  state: string;
  nonce: string;
  verifier: string;
  expires: number;
}

export function isAllowed(
  { config }: Services,
  { issuer, email }: { issuer: string; email: string },
): boolean {
  const provider = config.loginProviders.find((item) => item.issuer === issuer);
  if (!provider) return false;
  return (
    provider.allowedEmails === null ||
    (email !== "" && provider.allowedEmails.includes(email))
  );
}

export function findUser(services: Services, token: unknown): User | null {
  if (typeof token !== "string") return null;
  const user = services.db
    .query<User, { hash: string; now: number }>(
      `
      SELECT users.* FROM sessions JOIN users ON users.id = user_id
      WHERE token_hash = $hash AND expires_at > $now`,
    )
    .get({ hash: sha256(token), now: Date.now() });
  // Checked on every request, so removing someone from the allowlist takes effect at once.
  return user && isAllowed(services, user) ? user : null;
}

/** Gives the routes of the instance that uses it the signed-in `user`, or answers 401. */
export const signedIn = (services: Services) =>
  new Elysia().resolve({ as: "scoped" }, ({ cookie, status }) => {
    const user = findUser(services, cookie.session?.value);
    return user ? { user } : status(401, problemBody("signIn"));
  });

/** Provider errors carry a code and a description, never tokens, so they are safe to log. */
function logLoginError(step: string, error: unknown) {
  const field = (key: string): unknown =>
    error instanceof Object ? Reflect.get(error, key) : undefined;
  console.error(
    JSON.stringify({
      event: "login-error",
      step,
      type: errorType(error),
      message: field("message"),
      code: field("code"),
      error: field("error"),
      description: field("error_description"),
      status: field("status"),
    }),
  );
}

export function authRoutes(services: Services) {
  const { config, db, vault } = services;
  const callbackUrl = `${config.publicUrl}/auth/callback`;
  const cookieOptions = {
    httpOnly: true,
    secure: config.publicUrl.startsWith("https:"),
    sameSite: "lax",
    path: "/",
  } as const;

  function client(provider: string | null) {
    if (provider === null) return config.google;
    return config.loginProviders.find(({ id }) => id === provider);
  }

  async function begin(
    provider: string | null,
    scope: string,
    extra: Record<string, string> = {},
  ) {
    const found = client(provider);
    if (!found) return null;
    const login: Login = {
      provider,
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      verifier: oidc.randomPKCECodeVerifier(),
      expires: Date.now() + LOGIN_SECONDS * 1000,
    };
    let issuer: oidc.Configuration;
    try {
      issuer = await discover(found);
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "login-provider-unreachable",
          provider: provider ?? "google",
          type: errorType(error),
        }),
      );
      return "unreachable" as const;
    }
    const url = oidc.buildAuthorizationUrl(issuer, {
      redirect_uri: callbackUrl,
      scope,
      state: login.state,
      nonce: login.nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(login.verifier),
      code_challenge_method: "S256",
      ...extra,
    });
    return { url: url.href, cookie: await vault.seal(JSON.stringify(login)) };
  }

  function signIn(
    issuer: string,
    subject: string,
    email: string,
    name: string,
  ): string {
    const token = oidc.randomState();
    db.transaction(() => {
      // Accounts are never merged by email, as that would let one provider take over another's users.
      const user = db
        .query<{ id: string }, Record<string, string>>(
          `
          INSERT INTO users (id, issuer, subject, email, name) VALUES ($id, $issuer, $subject, $email, $name)
          ON CONFLICT (issuer, subject) DO UPDATE SET email = excluded.email, name = excluded.name
          RETURNING id`,
        )
        .get({ id: crypto.randomUUID(), issuer, subject, email, name });
      if (!user) throw new Error("The user was not saved");
      db.query(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($hash, $id, $expires)",
      ).run({
        hash: sha256(token),
        id: user.id,
        expires: Date.now() + SESSION_SECONDS * 1000,
      });
    })();
    return token;
  }

  async function connectAccount(
    user: User,
    subject: string,
    email: string,
    refreshToken: string,
  ) {
    const account = db
      .query<Account, Record<string, string>>(
        `
        INSERT INTO accounts (id, user_id, provider, external_id, name, credentials)
        VALUES ($id, $userId, 'google', $subject, $email, $credentials)
        ON CONFLICT (user_id, provider, external_id)
        DO UPDATE SET credentials = excluded.credentials, name = excluded.name, problem = NULL
        RETURNING *`,
      )
      .get({
        id: crypto.randomUUID(),
        userId: user.id,
        subject,
        email,
        credentials: await vault.seal(refreshToken),
      });
    if (!account) throw new Error("The account was not saved");
    forgetAccessToken(account.id);
    // Syncs and cleanups that waited for this login continue now.
    db.query(
      "UPDATE rules SET failures = 0, next_run_at = 0 WHERE user_id = $id",
    ).run({ id: user.id });
    await refreshCalendars(services, account);
  }

  return new Elysia({ prefix: "/auth" })
    .get("/login/:provider", async ({ params, cookie, redirect, status }) => {
      const login = await begin(params.provider, "openid email profile");
      if (!login) return status(404, problemBody("notFound"));
      if (login === "unreachable")
        return redirect(`${config.publicUrl}/?error=provider-unreachable`);
      cookie.login?.set({
        ...cookieOptions,
        value: login.cookie,
        maxAge: LOGIN_SECONDS,
      });
      return redirect(login.url);
    })
    .get("/google", async ({ cookie, redirect, status }) => {
      if (!findUser(services, cookie.session?.value))
        return status(401, problemBody("signIn"));
      // Google only returns a refresh token when consent is requested explicitly.
      const login = await begin(
        null,
        ["openid", "email", ...CALENDAR_SCOPES].join(" "),
        {
          access_type: "offline",
          prompt: "consent select_account",
        },
      );
      if (!login) return status(404, problemBody("notFound"));
      if (login === "unreachable")
        return redirect(`${config.publicUrl}/?error=provider-unreachable`);
      cookie.login?.set({
        ...cookieOptions,
        value: login.cookie,
        maxAge: LOGIN_SECONDS,
      });
      return redirect(login.url);
    })
    .get("/callback", async ({ request, cookie, redirect }) => {
      const fail = (code: string) =>
        redirect(`${config.publicUrl}/?error=${code}`);
      const sealed = cookie.login?.value;
      cookie.login?.set({ ...cookieOptions, value: "", maxAge: 0 });
      // Browsers only send it back to the address the sign-in started at.
      if (typeof sealed !== "string" || !sealed) {
        logLoginError(
          "cookie",
          new Error(`No login cookie. Is the app open at ${config.publicUrl}?`),
        );
        return fail("login-cookie");
      }
      let step = "cookie";
      try {
        const login: Login = JSON.parse(await vault.open(sealed));
        step = "token";
        const found = client(login.provider);
        if (!found || login.expires < Date.now()) return fail("login-expired");
        const issuer = await discover(found);
        // Behind a proxy the request's own address is not the one the provider redirected to.
        const url = new URL(callbackUrl);
        url.search = new URL(request.url).search;
        const tokens = await oidc.authorizationCodeGrant(issuer, url, {
          pkceCodeVerifier: login.verifier,
          expectedState: login.state,
          expectedNonce: login.nonce,
          idTokenExpected: true,
        });
        const claims = tokens.claims();
        if (!claims) {
          logLoginError(step, new Error("The provider sent no ID token"));
          return fail("login-failed");
        }
        step = "userinfo";

        if (login.provider === null) {
          const user = findUser(services, cookie.session?.value);
          if (!user) return fail("login-expired");
          // Google lets people untick single permissions.
          const granted = tokens.scope?.split(" ") ?? [];
          if (
            !tokens.refresh_token ||
            !CALENDAR_SCOPES.every((scope) => granted.includes(scope))
          )
            return fail("missing-permission");
          await connectAccount(
            user,
            claims.sub,
            String(claims.email ?? "Google"),
            tokens.refresh_token,
          );
          return redirect(`${config.publicUrl}/accounts`);
        }

        // Some providers, such as Authelia, only send the email through this endpoint.
        const info = issuer.serverMetadata().userinfo_endpoint
          ? {
              ...claims,
              ...(await oidc.fetchUserInfo(
                issuer,
                tokens.access_token,
                claims.sub,
              )),
            }
          : claims;
        const trusted =
          info.email_verified === true ||
          ("trustEmail" in found && found.trustEmail);
        const email = trusted ? String(info.email ?? "").toLowerCase() : "";
        if (!isAllowed(services, { issuer: found.issuer, email }))
          return fail("not-allowed");
        const token = signIn(
          found.issuer,
          claims.sub,
          email,
          String(info.name ?? info.email ?? "User"),
        );
        cookie.session?.set({
          ...cookieOptions,
          value: token,
          maxAge: SESSION_SECONDS,
        });
        return redirect(config.publicUrl);
      } catch (error) {
        logLoginError(step, error);
        return fail("login-failed");
      }
    })
    .post("/logout", ({ cookie }) => {
      db.query("DELETE FROM sessions WHERE token_hash = $hash").run({
        hash: sha256(String(cookie.session?.value)),
      });
      cookie.session?.set({ ...cookieOptions, value: "", maxAge: 0 });
      return { ok: true };
    });
}
