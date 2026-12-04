# 08 · What did the agent do for Priya?

A security team asks three questions about an agent. A log written from passthrough tokens can't answer any of them.

```bash
npm run demo 08
```

## What you'll see

- one morning: the reconciler reads and tries a delete, the payables agent pays one invoice, Priya deletes one herself
- three questions, each one filter over the API's records:

  | Question | Exchange log | Passthrough log |
  |---|---|---|
  | What did agent:invoice-reconciler do for Priya? | 2 calls | 0 |
  | Did any agent change anything? | 1 call | 0 |
  | Which calls were Priya alone? | 2 calls | 5 (all of them) |

- and in the passthrough morning, the reconciler's delete went through: it carried Priya's own key

The API's own log lines from the run:

```log
DELETE /invoices/8812  user=priya@company.com  via=agent:invoice-reconciler  needs=invoices:write  → 403
POST /invoices/8811/pay  user=priya@company.com  via=agent:payables  needs=invoices:pay  → 200
DELETE /invoices/8812  user=priya@company.com  via=-  needs=invoices:write  → 204
```

## Why

The questions are in `scenario.mjs` as three one-line filters over records with `sub`, `act`, `client_id`, `scope`,
`aud`, method, path and status. They work only because the token named the actor (RFC 8693 `act`), and the API
logged it.

## Limits

- The records live in memory; a real API writes them to its audit store. The fields are what matter.

## References

RFC 8693 (§4.1 `act`)

[← all eight](../README.md) · By Gurprit Singh, Ottawa.
