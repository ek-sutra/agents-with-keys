# 03 · Whose invoices can your agent see?

Who the agent acts as decides what it sees and what the log records: as a service it sees every customer; impersonating the user it sees the right data but leaves no trace of itself.

```bash
npm run demo 03
```

## What you'll see

- (a) as a service (client credentials): 5 invoices from two customers — every customer's
- (b) as the user (token exchange, no actor): Priya's 3 — but the log says Priya did it
- (c) as both (token exchange, the agent as actor): Priya's 3, and the log names the agent

The API's own log lines from the run:

```log
GET /invoices  user=agent:invoice-reconciler  via=-  needs=invoices:read  → 200
GET /invoices  user=priya@company.com  via=-  needs=invoices:read  → 200
GET /invoices  user=priya@company.com  via=agent:invoice-reconciler  needs=invoices:read  → 200
```

## Why

RFC 8693 (§1.1) names the two shapes. In impersonation the acting party "is indistinguishable from" the user. In
delegation the acting party keeps its own identity, and the token can say so with the `act` claim. An agent that acts
for one person should be the second.

## Limits

- In (b) the token still carries `client_id` = the agent, so a log that records `client_id` could find it. Most audit
  logs record the user; `act` is the claim made for "who acted".
- Whether impersonation is allowed at all is the authorization server's policy; many forbid it.

## References

RFC 8693 (§1.1 delegation vs. impersonation; §2.1 `actor_token` is optional; §4.1 `act`) · RFC 6749 client credentials

[← all eight](../README.md) · By Gurprit Singh, Ottawa.
