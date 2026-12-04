# 02 · Who did that — the agent or the person?

When the token names only the user, the log can't tell what the agent did from what the person did, and the agent can do everything the person can.

```bash
npm run demo 02
```

## What you'll see

- the exchanged token names both: sub = priya@company.com, act.sub = agent:invoice-reconciler
- it carries only what both may do: invoices:read — so the agent's delete is refused, and Priya's own is not
- turn the agent off: its next call is refused before the API; Priya still gets in

The API's own log lines from the run:

```log
GET /invoices  user=priya@company.com  via=agent:invoice-reconciler  needs=invoices:read  → 200
DELETE /invoices/8812  user=priya@company.com  via=agent:invoice-reconciler  needs=invoices:write  → 403
DELETE /invoices/8813  user=priya@company.com  via=-  needs=invoices:write  → 204
```

## Why

RFC 8693 token exchange, with the agent's own token as the actor, gives one token naming both: the user as the
subject, the agent in the `act` (actor) claim. The API can decide on both, and its log can say both.

## Limits

- "Only what both may do" is this demo's policy. RFC 8693 leaves it to the authorization server.
- Turning the agent off stops new tokens. A token already issued still works until it expires — see 07.

## References

RFC 8693 (§4.1, the `act` claim) · RFC 6750 (`insufficient_scope`)

[← all eight](../README.md) · By Gurprit Singh, Ottawa.
