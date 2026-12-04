# Agents with keys — runnable prototypes

An API that skips the audience check accepts a token forwarded by an agent's tool server, and logs the user as the
caller. These eight prototypes show that failure and seven more like it — each with the fix, and the API's own log
lines as the evidence. Local, one process per demo, no accounts, no cloud.

```bash
npm install
npm run demo 01   # one prototype's story, with the API's own log lines (01–08; no number runs all eight)
npm test          # asserts every outcome the demos print
```

Needs Node 20 or later. One dependency: [`jose`](https://github.com/panva/jose), for signing and verifying JWTs.

## The eight

| # | Prototype | What the demo shows |
|---|---|---|
| [01](01-carrying-someone-elses-key/) | **Your agent is carrying someone else's key** | A tool server forwards the user's token. An API that skips the audience check accepts it and its log hides the agent; an API that checks refuses (401); token exchange gets a token issued for the API, naming the agent. |
| [02](02-who-did-that/) | **Who did that — the agent or the person?** | The token names both. It carries only what both may do: the agent can't delete, Priya can. Turning the agent off leaves Priya's access alone. |
| [03](03-whose-invoices/) | **Whose invoices can your agent see?** | The same call three ways. As a service: every customer's invoices. Impersonating the user: the right invoices, but the log says Priya did it. Delegation: Priya's invoices only, and the agent named. |
| [04](04-where-the-key-comes-from/) | **Where does your agent get its key?** | From the API's 401 to its protected-resource metadata, to the authorization server's metadata, to a token asked for that API by name. Then two shortcuts that fail. |
| [05](05-one-key-per-tool/) | **One key per tool** | One broad, cached token: the token behind "list invoices" can pay. One token per tool: it can't. |
| [06](06-rooms-your-agent-cant-enter/) | **Rooms your agent can't enter** | An instruction hidden in an invoice tells the agent to fetch payroll. Registered for the invoices API only, the agent is refused by the authorization server, and payroll never sees a request. |
| [07](07-the-five-minute-gap/) | **The five-minute gap** | Turn the agent off: the token it holds still works until it expires. With introspection, it's refused at once — at one extra call per request. |
| [08](08-what-did-the-agent-do/) | **What did the agent do for Priya?** | The same morning, logged twice. Three questions a security team asks, as one query each: the exchange log answers them; the passthrough log can't. |

## The cast

`shared/` holds the servers every prototype uses:

| File | What it is |
|---|---|
| `as.mjs` | A tiny demo authorization server: keys and JWKS, RFC 8414 metadata, a labelled demo user sign-in, client credentials, RFC 8693 token exchange (delegation with an actor token; impersonation without one), RFC 7662 introspection. Every token's audience comes from the RFC 8707 `resource` parameter. A client can be limited to a list of resources. Tokens live 5 minutes. |
| `api.mjs` | The shape of every downstream API (a resource server): verifies each token with jose, **audience = its own URL** (or by introspection), checks one scope per route, publishes RFC 9728 metadata, answers a missing token with a `WWW-Authenticate` header, and logs every request twice — one line, and the same fields as a record. |
| `invoices.mjs` · `payroll.mjs` | The two APIs. Invoices belong to customers; a user sees their own company's. |
| `tools.mjs` | An MCP-style tool server between the agent and the APIs, acting as the agent's own client. `passthrough` (forwards the user's token — forbidden) or `exchange` (a new token issued for the API, naming the agent), with one broad token or one per tool. |

## The audience check

```js
// shared/api.mjs — jose checks the audience; nothing compares `aud` as a string
await jwtVerify(token, jwks, { issuer, audience: self });
```

Never check the audience with a substring test (`if (myUrl in claims.aud)` in Python, `includes` on a string in JS):
`https://api.example.com.evil.io` contains `https://api.example.com`. A test in `shared/test.mjs` keeps this code from
ever doing so.

## Limits

- `as.mjs` is a demo authorization server, not a production one: the user sign-in is a labelled stand-in, client
  secrets are constants, keys live in memory, and it does not chain delegations.
- Token exchange (RFC 8693), the `act` claim and introspection depend on the identity provider supporting them; not
  all do.
- The scope and resource policies here (what both the user and the agent may do; which APIs an agent may reach) are
  this demo's choices. RFC 8693 leaves such policy to the authorization server.

## References

- Model Context Protocol, specification 2025-06-18 — Authorization; Security Best Practices → Token Passthrough
- RFC 8707 — Resource Indicators for OAuth 2.0 (the `resource` parameter)
- RFC 8693 — OAuth 2.0 Token Exchange, including the `act` (actor) claim
- RFC 9728 — OAuth 2.0 Protected Resource Metadata
- RFC 8414 — OAuth 2.0 Authorization Server Metadata
- RFC 7662 — OAuth 2.0 Token Introspection
- RFC 6750 — Bearer Token Usage (`insufficient_scope`)

By Gurprit Singh, Ottawa. MIT licence (see `LICENSE`).
