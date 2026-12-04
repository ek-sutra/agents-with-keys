// npm test — every outcome 07's demo prints, asserted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './scenario.mjs';

const r = await run();

test('7a · local JWT checks: the turned-off agent\'s held token still works until it expires', () => {
  assert.equal(r.jwt.before, 200);
  assert.equal(r.jwt.after.status, 200);
  assert.ok(r.jwt.secondsLeft > 0 && r.jwt.secondsLeft <= 300);
  assert.match(r.jwt.after.log, /via=agent:invoice-reconciler {2}needs=invoices:read {2}→ 200/);
  assert.equal(r.jwt.introspections, 0);
});

test('7b · introspection: the same held token is refused at once, and Priya still gets in', () => {
  assert.equal(r.introspect.before, 200);
  assert.equal(r.introspect.after.status, 401);
  assert.equal(r.introspect.after.error, 'token is not active');
  assert.equal(r.introspect.own.status, 200);
});

test('7b · the cost: one introspection call per request', () => {
  assert.equal(r.introspect.introspections, r.introspect.requests);
});
