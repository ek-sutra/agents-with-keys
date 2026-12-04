# 05 · One key per tool

A tool server that asks once for every scope and caches one token gives its read-only tool a key that can also pay.

```bash
npm run demo 05
```

## What you'll see

- (a) one broad token, cached: list_invoices runs with invoices:read invoices:pay invoices:write — its leaked token pays an invoice (200)
- (b) one token per tool: list_invoices runs with invoices:read only — paying with it is refused (403 needs invoices:pay)

The API's own log lines from the run:

```log
POST /invoices/8811/pay  user=priya@company.com  via=agent:payables  needs=invoices:pay  → 200
POST /invoices/8811/pay  user=priya@company.com  via=agent:payables  needs=invoices:pay  → 403
```

## Why

Each tool exchanges for only the scope it needs (RFC 8693 `scope` parameter), so a token that leaks — into a log, a
trace, a third-party call — carries one tool's power, not the agent's. The tool server records the scope on every
call.

## Limits

- Per-tool tokens cost one exchange per tool (or per tool and expiry, with a cache keyed on the scope).
- "Scopes per tool" is a design recommendation, not a requirement of the MCP specification.

## References

RFC 8693 (§2.1 `scope`) · RFC 6750 (`insufficient_scope`)

[← all eight](../README.md) · By Gurprit Singh, Ottawa.
