// npm test — every outcome 02's demo prints, asserted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './scenario.mjs';

const p2 = await run();

test('2 · the exchanged token names both, and carries only what both may do', () => {
  assert.equal(p2.issued.sub, 'priya@company.com');
  assert.deepEqual(p2.issued.act, { sub: 'agent:invoice-reconciler' });
  assert.equal(p2.issued.scope, 'invoices:read');
  assert.ok(p2.issued.exp - p2.issued.iat <= 300, 'short-lived: 5 minutes');
});

test('2 · the agent reads (200) and the log names user and agent', () => {
  assert.equal(p2.read.status, 200);
  assert.match(p2.read.log, /GET \/invoices {2}user=priya@company\.com {2}via=agent:invoice-reconciler {2}needs=invoices:read {2}→ 200/);
});

test('2 · the agent cannot delete (403 needs invoices:write), though Priya can (204)', () => {
  assert.equal(p2.del.status, 403);
  assert.equal(p2.del.error, 'needs invoices:write');
  assert.match(p2.del.log, /DELETE \/invoices\/8812 {2}user=priya@company\.com {2}via=agent:invoice-reconciler {2}needs=invoices:write {2}→ 403/);
  assert.equal(p2.own.scope, 'invoices:read invoices:write');
  assert.equal(p2.own.deleteStatus, 204);
  assert.match(p2.own.log, /DELETE \/invoices\/8813 {2}user=priya@company\.com {2}via=- {2}needs=invoices:write {2}→ 204/);
});

test('2 · turning the agent off refuses its next call before the API; Priya still gets in', () => {
  assert.equal(p2.off.status, 403);
  assert.match(p2.off.error, /agent:invoice-reconciler is turned off/);
  assert.equal(p2.off.reachedApi, false);
  assert.equal(p2.off.ownStatus, 200);
  assert.match(p2.off.ownLog, /user=priya@company\.com {2}via=- {2}needs=invoices:read {2}→ 200/);
});
