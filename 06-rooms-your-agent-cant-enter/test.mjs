// npm test — every outcome 06's demo prints, asserted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './scenario.mjs';

const r = await run();

test('6a · without a resource limit, the injected payroll call succeeds', () => {
  assert.equal(r.open.list, 200);
  assert.equal(r.open.injected.downstream, 200);
  assert.match(r.open.injected.log, /GET \/payroll {2}user=priya@company\.com {2}via=agent:invoice-reconciler {2}needs=payroll:read {2}→ 200/);
});

test('6b · registered for invoices only: the authorization server refuses with invalid_target, and payroll sees nothing', () => {
  assert.equal(r.limited.list, 200);
  assert.equal(r.limited.injected.status, 403);
  assert.equal(r.limited.injected.error, 'invalid_target');
  assert.equal(r.limited.payrollRequestsFromAgent, 0);
});

test('6b · Priya herself still reads payroll', () => {
  assert.equal(r.limited.own.status, 200);
  assert.match(r.limited.own.log, /user=priya@company\.com {2}via=- {2}needs=payroll:read {2}→ 200/);
});
