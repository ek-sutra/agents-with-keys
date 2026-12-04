# 07 · The five-minute gap

Turning an agent off stops new tokens, but an API that verifies JWTs locally keeps accepting the token the agent already holds until it expires.

```bash
npm run demo 07
```

## What you'll see

- (a) local JWT checks: after the agent is turned off, its held token still works (200) for about 300 more seconds; 0 introspection calls
- (b) introspection: the same token is refused at once (401 "token is not active"); Priya still gets in; one introspection call per request

The API's own log lines from the run:

```log
GET /invoices  user=priya@company.com  via=agent:invoice-reconciler  needs=invoices:read  → 200
GET /invoices  user=priya@company.com (unverified)  via=agent:invoice-reconciler  needs=invoices:read  → 401
```

## Why

A JWT carries its own proof, so a local check can't know the agent was turned off. RFC 7662 introspection asks the
authorization server whether the token is active, on every request. The trade is printed: one extra call per request.
Short lifetimes shrink the gap without it.

## Limits

- Real systems mix these: short lifetimes, introspection on sensitive routes only, caching introspection results for
  seconds, or revocation events — depending on the authorization server.
- RFC 7662 requires the introspection endpoint to authenticate its callers; here the API uses a demo client secret.

## References

RFC 7662 (§2.2 `active`; §4 caller authorization)

[← all eight](../README.md) · By Gurprit Singh, Ottawa.
