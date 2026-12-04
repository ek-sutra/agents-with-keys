// npm test — every outcome 03's demo prints, asserted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './scenario.mjs';

const r = await run();

test('3a · as a service the agent sees every customer\'s invoices, and the log names no user', () => {
  assert.equal(r.service.status, 200);
  assert.equal(r.service.count, 5);
  assert.deepEqual(r.service.customers, ['another-customer.com', 'company.com']);
  assert.equal(r.service.claims.sub, r.agent);
  assert.match(r.service.log, /user=agent:invoice-reconciler {2}via=- /);
});

test('3b · impersonation: Priya\'s invoices only, but the token and the log name only Priya', () => {
  assert.equal(r.impersonation.status, 200);
  assert.deepEqual(r.impersonation.customers, ['company.com']);
  assert.equal(r.impersonation.claims.sub, r.user);
  assert.equal(r.impersonation.claims.act, undefined);
  assert.match(r.impersonation.log, /user=priya@company\.com {2}via=- /);
});

test('3c · delegation: Priya\'s invoices only, and the log names the agent', () => {
  assert.equal(r.delegation.status, 200);
  assert.equal(r.delegation.count, 3);
  assert.deepEqual(r.delegation.customers, ['company.com']);
  assert.deepEqual(r.delegation.claims.act, { sub: r.agent });
  assert.match(r.delegation.log, /user=priya@company\.com {2}via=agent:invoice-reconciler /);
});
