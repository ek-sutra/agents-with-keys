# 04 · Where does your agent get its key?

An agent should find out who issues tokens for an API by asking the API, then ask for a token for that API by name — not carry an authorization server's address in its config.

```bash
npm run demo 04
```

## What you'll see

- 1. call with no token → 401, and a WWW-Authenticate header with resource_metadata
- 2. the API's protected-resource metadata names its authorization server (RFC 9728)
- 3. that server's metadata gives the token endpoint (RFC 8414)
- 4. a token asked for with resource = the API (RFC 8707) → 200
- then: a hard-coded authorization server → 401; the right server but the wrong resource → 401

The API's own log lines from the run:

```log
GET /invoices  user=priya@company.com  via=agent:invoice-reconciler  needs=invoices:read  → 200
GET /invoices  user=priya@company.com (unverified)  via=agent:invoice-reconciler  needs=invoices:read  → 401
```

## Why

The MCP specification (2025-06-18, Authorization) has MCP servers publish protected-resource metadata (RFC 9728),
has clients use it to discover the authorization server and parse the `WWW-Authenticate` header on a 401, has
authorization servers publish RFC 8414 metadata, and has clients include the `resource` parameter in token requests.

## Limits

- This demo skips the user's sign-in (a labelled stand-in) and client registration; it shows only the discovery path.
- The MCP authorization requirements apply when an MCP implementation supports authorization, which is optional.

## References

MCP 2025-06-18 — Authorization · RFC 9728 · RFC 8414 · RFC 8707

[← all eight](../README.md) · By Gurprit Singh, Ottawa.
