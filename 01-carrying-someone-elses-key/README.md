# 01 · Your agent is carrying someone else's key

A tool server forwards the user's token to the next API. If that API skips the audience check, it accepts a token that was never issued for it, and its log blames the user.

```bash
npm run demo 01
```

## What you'll see

- (a) passthrough, and the API skips the audience check — accepted, and nothing names the agent
- (b) the same passthrough, and the API checks the audience — refused: "token not issued for this server"
- (c) token exchange — a new token issued for the API, naming the agent

The API's own log lines from the run:

```log
GET /invoices  user=priya@company.com  via=-  needs=invoices:read  → 200
GET /invoices  user=priya@company.com (unverified)  via=-  needs=invoices:read  → 401
GET /invoices  user=priya@company.com  via=agent:invoice-reconciler  needs=invoices:read  → 200
```

## Why

The MCP specification (2025-06-18, Authorization → Access Token Privilege Restriction) says an MCP server must only
accept tokens issued for it, and must not pass the client's token on to another service. Security Best Practices →
Token Passthrough calls the move forbidden. The fix has two halves: the API checks the audience, and the tool server
gets a token issued for the API (RFC 8693 token exchange; the client names the API with RFC 8707 `resource`).

## Limits

- The naive API is naive on purpose (`naive: true`), to show the danger. Real APIs that skip the check usually do it by
  accident: a JWT library called without an expected audience.

## References

MCP 2025-06-18 — Authorization; Security Best Practices → Token Passthrough · RFC 8707 · RFC 8693

[← all eight](../README.md) · By Gurprit Singh, Ottawa.
