import * as oidc from "openid-client";

interface Client {
  issuer: string;
  clientId: string;
  clientSecret: string;
}

const discovered = new Map<string, Promise<oidc.Configuration>>();

// openid-client's own version also encodes a client ID's dots, which Google does not decode.
const basicAuth =
  (clientId: string, clientSecret: string): oidc.ClientAuth =>
  (_server, _client, _body, headers) => {
    const credentials = `${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`;
    headers.set("authorization", `Basic ${btoa(credentials)}`);
  };

/** A failed attempt is not remembered. */
export function discover({
  issuer,
  clientId,
  clientSecret,
}: Client): Promise<oidc.Configuration> {
  const key = `${issuer} ${clientId}`;
  let configuration = discovered.get(key);
  if (!configuration) {
    const url = new URL(issuer);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    configuration = oidc.discovery(
      url,
      clientId,
      undefined,
      basicAuth(clientId, clientSecret),
      {
        execute: local ? [oidc.allowInsecureRequests] : [],
      },
    );
    configuration.catch(() => discovered.delete(key));
    discovered.set(key, configuration);
  }
  return configuration;
}
