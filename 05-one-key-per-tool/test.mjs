// npm test — every outcome 05's demo prints, asserted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './scenario.mjs';

const r = await run();

test('5a · broad: the list tool runs with every scope, and its leaked token can pay', () => {
  assert.equal(r.broad.list.status, 200);
  assert.equal(r.broad.list.scope, 'invoices:read invoices:pay invoices:write');
  assert.equal(r.broad.leaked.status, 200);
  assert.match(r.broad.leaked.log, /POST \/invoices\/8811\/pay {2}user=priya@company\.com {2}via=agent:payables {2}needs=invoices:pay {2}→ 200/);
});

test('5b · per tool: the list token carries only invoices:read, and paying with it is refused', () => {
  assert.equal(r.perTool.list.status, 200);
  assert.equal(r.perTool.list.scope, 'invoices:read');
  assert.equal(r.perTool.leaked.status, 403);
  assert.equal(r.perTool.leaked.error, 'needs invoices:pay');
  assert.equal(r.perTool.pay.status, 200);
  assert.equal(r.perTool.pay.scope, 'invoices:pay');
});

test('5 · the tool server records the scope on every call', () => {
  assert.deepEqual(r.perTool.calls.map((c) => [c.tool, c.scope]), [['list_invoices', 'invoices:read'], ['pay_invoice', 'invoices:pay']]);
});
