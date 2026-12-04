# Agents with keys — runnable prototypes

An API that skips the audience check accepts a token forwarded by an agent's tool server, and logs the user as the
caller. Two runnable prototypes show that failure, the fix (token exchange), and a log that names both. Local, one
process, no accounts, no cloud.

```bash
npm install
npm run demo   # prints both stories, with the API's own log lines
npm test       # asserts every outcome the demo prints
```

Needs Node 20 or later. One dependency: [`jose`](https://github.com/panva/jose), for signing and verifying JWTs.

## What's inside

| File | What it is |
|---|---|
| `as.mjs` | A tiny demo authorization server: keys and JWKS, a labelled demo user sign-in, client credentials for the agent, and RFC 8693 token exchange. Every token's audience comes from the RFC 8707 `resource` parameter. Tokens live 5 minutes. |
| `invoices.mjs` | The downstream API (a resource server). Verifies every token with jose, **audience = its own URL**, checks scopes per route, publishes RFC 9728 protected-resource metadata, and logs `user=… via=… needs=… → status` for every request. A `naive` flag skips the audience check, only to show the danger. |
| `tools.mjs` | An MCP-style tool server between the agent and the API, acting as the agent's own client. Two modes: `passthrough` (forwards the user's token — forbidden) and `exchange` (gets a new token issued for the API, naming the agent). |
| `scenarios.mjs` | The two stories as functions. `demo.mjs` prints them, `test.mjs` asserts on them. |

## Prototype 1 · Carrying someone else's key (passthrough vs. the audience check)

The user signs in for the agent's tool server. The tool server then needs to call the invoices API.

- **(a) Passthrough, and the API skips the audience check.** The API accepts a token that was never issued for it.
  Its log says the user called it directly; nothing records that an agent or a tool server was involved.
- **(b) The same passthrough, but the API checks the audience.** `401 "token not issued for this server"`.
- **(c) Token exchange.** The tool server trades the user's token, plus the agent's own, for a new token issued for
  the API (`aud` = the API), naming both: `sub` = the user, `act.sub` = the agent. Accepted.

The MCP specification forbids (a)'s move: an MCP server is an OAuth resource server, must only accept tokens issued
for it, and must not pass a client's token on to another service.

## Prototype 2 · Who did that? (the agent and the person in the log)

- The exchanged token names both: `{ "sub": "priya@company.com", "act": { "sub": "agent:invoice-reconciler" }, … }`.
- Its scope is only what **both** may do: Priya has `invoices:read invoices:write`, the agent is allowed
  `invoices:read`, so the token carries `invoices:read`.
- The agent lists invoices: `200`, and the log line names the user **and** the agent.
- The agent tries to delete an invoice: `403 needs invoices:write`. Priya, with her own token, can delete one: `204`.
- Turn the agent off: its next call is refused before it reaches the API, and Priya's own access still works.

## The audience check

```js
// invoices.mjs — jose checks the audience; nothing reads `aud` by hand
await jwtVerify(token, jwks, { issuer, audience: self });
```

Never check the audience with a substring test (`if (myUrl in claims.aud)` in Python, `includes` on a string in JS):
`https://api.example.com.evil.io` contains `https://api.example.com`. A test in `test.mjs` keeps this code from ever
reading `aud` by hand.

## Limits

- `as.mjs` is a demo authorization server, not a production one: the user sign-in is a labelled stand-in, the agent's
  secret is a constant, keys live in memory, and it does not chain delegations.
- Turning an agent off stops **new** tokens. A JWT already issued stays valid until it expires — which is why these
  last 5 minutes. Real systems add short lifetimes, token introspection or revocation lists, depending on the
  authorization server.
- Token exchange (RFC 8693) and the `act` claim depend on the identity provider supporting them; not all do.

## References

- Model Context Protocol, specification 2025-06-18 — Authorization; Security Best Practices → Token Passthrough
- RFC 8707 — Resource Indicators for OAuth 2.0 (the `resource` parameter)
- RFC 8693 — OAuth 2.0 Token Exchange, including the `act` (actor) claim
- RFC 9728 — OAuth 2.0 Protected Resource Metadata

By Gurprit Singh, Ottawa. MIT licence (see `LICENSE`).
