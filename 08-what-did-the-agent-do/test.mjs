// npm test — every outcome 08's demo prints, asserted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './scenario.mjs';

const r = await run();
const counts = (m) => Object.values(m.answers).map((rows) => rows.length);
const paths = (rows) => rows.map((x) => `${x.method} ${x.path} ${x.status}`);
const [q1, q2, q3] = Object.keys(r.exchange.answers);

test('8a · exchange: each question has a true answer', () => {
  assert.deepEqual(paths(r.exchange.answers[q1]), ['GET /invoices 200', 'DELETE /invoices/8812 403']);
  assert.deepEqual(paths(r.exchange.answers[q2]), ['POST /invoices/8811/pay 200']);
  assert.deepEqual(paths(r.exchange.answers[q3]), ['GET /invoices 200', 'DELETE /invoices/8813 204']);
});

test('8b · passthrough: no agent can be found, and every call looks like Priya alone', () => {
  assert.deepEqual(counts(r.passthrough), [0, 0, 5]);
  assert.ok(r.passthrough.records.every((x) => x.act === null));
  assert.equal(r.passthrough.records[1].status, 204, 'the reconciler\'s delete went through with Priya\'s own key');
});

test('8 · every record keeps the fields a query needs', () => {
  for (const x of r.exchange.records) for (const k of ['sub', 'act', 'client_id', 'scope', 'aud', 'method', 'path', 'status']) assert.ok(k in x, k);
});
