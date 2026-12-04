// npm test — every outcome 01's demo prints, asserted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './scenario.mjs';
import { AGENT } from '../shared/as.mjs';

const p1 = await run();

test('1a · passthrough to an API that skips the audience check: accepted, and the log hides the agent', () => {
  assert.notEqual(p1.a.tokenAud, p1.a.apiUrl, 'the token was issued for the tool server, not the API');
  assert.equal(p1.a.status, 200);
  assert.match(p1.a.log, /GET \/invoices {2}user=priya@company\.com {2}via=- {2}needs=invoices:read {2}→ 200/);
});

test('1b · passthrough to an API that checks the audience: 401 "token not issued for this server"', () => {
  assert.notEqual(p1.b.tokenAud, p1.b.apiUrl);
  assert.equal(p1.b.status, 401);
  assert.equal(p1.b.error, 'token not issued for this server');
  assert.match(p1.b.log, /user=priya@company\.com \(unverified\) {2}via=- {2}needs=invoices:read {2}→ 401/);
});

test('1c · exchange: a new token issued for the API, naming the agent, accepted', () => {
  assert.equal(p1.c.issued.aud, p1.c.apiUrl);
  assert.equal(p1.c.issued.sub, 'priya@company.com');
  assert.deepEqual(p1.c.issued.act, { sub: AGENT.id });
  assert.equal(p1.c.status, 200);
  assert.match(p1.c.log, /via=agent:invoice-reconciler {2}needs=invoices:read {2}→ 200/);
});
