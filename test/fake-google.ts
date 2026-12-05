/** Local stand-in for Google's login and Calendar API. */

interface StoredEvent {
  id: string;
  status: string;
  summary?: string;
  start: { date?: string; dateTime?: string };
  end: { date?: string; dateTime?: string };
  extendedProperties?: { private?: Record<string, string> };
  [key: string]: unknown;
}

export async function startFakeGoogle(port = 0) {
  const keys = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const base64 = (value: string | ArrayBuffer) =>
    Buffer.from(value as string).toString("base64url");

  const codes = new Map<
    string,
    { nonce: string; scope: string; client: string }
  >();
  const calendars = new Map<string, Map<string, StoredEvent>>([
    ["primary", new Map()],
    ["work", new Map()],
  ]);
  const state = {
    /** Who signs in next. */
    person: {
      sub: "1",
      email: "me@example.com",
      email_verified: true,
      name: "Me",
    },
    revoked: false,
    /** Called before each Calendar API request. Return a response to fail it. */
    intercept: null as
      null | ((method: string, path: string) => Response | null),
    /** Called after each change. Return a response to lose the real one. */
    loseAnswer: null as null | ((method: string) => Response | null),
    writes: 0,
  };

  const server = Bun.serve({
    port,
    async fetch(request) {
      const url = new URL(request.url);
      const issuer = url.origin;
      const { pathname: path, searchParams: query } = url;

      if (path === "/.well-known/openid-configuration") {
        return Response.json({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          userinfo_endpoint: `${issuer}/userinfo`,
          jwks_uri: `${issuer}/jwks`,
          response_types_supported: ["code"],
          subject_types_supported: ["public"],
          id_token_signing_alg_values_supported: ["RS256"],
        });
      }
      if (path === "/jwks") {
        const jwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
        return Response.json({
          keys: [{ ...jwk, kid: "1", use: "sig", alg: "RS256" }],
        });
      }
      if (path === "/authorize") {
        const code = crypto.randomUUID();
        codes.set(code, {
          nonce: query.get("nonce") ?? "",
          scope: query.get("scope") ?? "",
          client: query.get("client_id") ?? "",
        });
        const target = new URL(query.get("redirect_uri") ?? "");
        target.search = new URLSearchParams({
          code,
          state: query.get("state") ?? "",
        }).toString();
        return Response.redirect(target.href);
      }
      if (path === "/token") {
        // Credentials in a Basic header only, as Authelia wants them, and not percent-decoded, as
        // Google reads them. Real client IDs contain dots, which must not arrive as %2E.
        const [id, secret] = Buffer.from(
          request.headers.get("authorization")?.replace(/^Basic /, "") ?? "",
          "base64",
        )
          .toString()
          .split(":");
        if (
          !["login.example", "calendar.apps.example"].includes(id ?? "") ||
          secret !== "secret"
        )
          return Response.json({ error: "invalid_client" }, { status: 401 });
        const form = new URLSearchParams(await request.text());
        if (form.get("grant_type") === "refresh_token") {
          if (state.revoked)
            return Response.json({ error: "invalid_grant" }, { status: 400 });
          return Response.json({
            access_token: "access",
            token_type: "Bearer",
            expires_in: 3600,
          });
        }
        const login = codes.get(form.get("code") ?? "");
        if (!login)
          return Response.json({ error: "invalid_grant" }, { status: 400 });
        const now = Math.floor(Date.now() / 1000);
        const claims = {
          ...state.person,
          iss: issuer,
          aud: login.client,
          nonce: login.nonce,
          iat: now,
          exp: now + 600,
        };
        const body = `${base64(JSON.stringify({ alg: "RS256", kid: "1" }))}.${base64(JSON.stringify(claims))}`;
        const signature = await crypto.subtle.sign(
          "RSASSA-PKCS1-v1_5",
          keys.privateKey,
          new TextEncoder().encode(body),
        );
        return Response.json({
          access_token: "access",
          refresh_token: "refresh",
          token_type: "Bearer",
          expires_in: 3600,
          scope: login.scope,
          id_token: `${body}.${base64(signature)}`,
        });
      }
      if (path === "/userinfo") return Response.json(state.person);

      if (state.revoked) return new Response(null, { status: 401 });
      const refused = state.intercept?.(request.method, path);
      if (refused) return refused;
      if (path === "/users/me/calendarList") {
        return Response.json({
          items: [...calendars.keys()].map((id, index) => ({
            id,
            summary: id,
            accessRole: "owner",
            // Google's own calendar colors, in turn.
            backgroundColor: ["#9fc6e7", "#cd74e6", "#fad165", "#7bd148"][
              index % 4
            ],
          })),
        });
      }
      const [, calendarId, eventId] =
        path.match(/^\/calendars\/([^/]+)\/events(?:\/(.+))?$/) ?? [];
      const events = calendars.get(decodeURIComponent(calendarId ?? ""));
      if (!events) return new Response(null, { status: 404 });
      const time = (value: { date?: string; dateTime?: string }) =>
        Date.parse(value.dateTime ?? value.date ?? "");

      if (request.method === "GET" && !eventId) {
        const items = [...events.values()].filter(
          (event) =>
            event.status !== "cancelled" &&
            time(event.end) > Date.parse(query.get("timeMin") ?? "") &&
            time(event.start) < Date.parse(query.get("timeMax") ?? ""),
        );
        // Small pages, so that paging is always exercised.
        const offset = Number(query.get("pageToken") ?? 0);
        const next =
          offset + 3 < items.length
            ? { nextPageToken: String(offset + 3) }
            : {};
        return Response.json({
          items: items.slice(offset, offset + 3),
          ...next,
        });
      }
      const stored = events.get(eventId ?? "");
      if (request.method === "GET")
        return stored
          ? Response.json(stored)
          : new Response(null, { status: 404 });

      state.writes++;
      let response: Response;
      if (request.method === "DELETE") {
        if (!stored || stored.status === "cancelled")
          return new Response(null, { status: 410 });
        stored.status = "cancelled"; // Google keeps the ID of a deleted event.
        response = new Response(null, { status: 204 });
      } else {
        const body = (await request.json()) as StoredEvent;
        const id = eventId ?? body.id;
        if (!eventId && events.has(id))
          return new Response(null, { status: 409 });
        if (body.summary === "REJECT")
          return new Response(null, { status: 400 });
        events.set(id, { ...body, id, status: "confirmed" });
        response = Response.json(events.get(id));
      }
      return state.loseAnswer?.(request.method) ?? response;
    },
  });

  return {
    url: server.url.origin,
    state,
    stop: () => server.stop(true),
    add(
      calendar: string,
      id: string,
      event: Partial<StoredEvent> & { hours?: number },
    ) {
      const { hours = 24, ...rest } = event;
      const at = (offset: number) => ({
        dateTime: new Date(Date.now() + offset * 3_600_000).toISOString(),
      });
      calendars.get(calendar)?.set(id, {
        id,
        status: "confirmed",
        summary: id,
        start: at(hours),
        end: at(hours + 1),
        ...rest,
      });
    },
    addCalendar: (id: string) => calendars.set(id, new Map()),
    removeCalendar: (id: string) => calendars.delete(id),
    /** Starts over with empty calendars of these names. */
    reset(ids: string[]) {
      calendars.clear();
      for (const id of ids) calendars.set(id, new Map());
      Object.assign(state, {
        revoked: false,
        intercept: null,
        loseAnswer: null,
        writes: 0,
      });
    },
    delete: (calendar: string, id: string) =>
      calendars.get(calendar)?.delete(id),
    live: (calendar: string) =>
      [...(calendars.get(calendar)?.values() ?? [])].filter(
        ({ status }) => status !== "cancelled",
      ),
  };
}

export type FakeGoogle = Awaited<ReturnType<typeof startFakeGoogle>>;
