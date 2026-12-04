// npm test — every outcome the demo prints, asserted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prototype1, prototype2 } from './scenarios.mjs';
import { startAuthServer, AGENT } from './as.mjs';
import { startInvoicesApi } from './invoices.mjs';

const p1 = await prototype1();
const p2 = await prototype2();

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

test('the authorization server refuses a token without a resource (RFC 8707), and the API publishes RFC 9728 metadata', async () => {
  const auth = await startAuthServer();
  const api = await startInvoicesApi({ issuer: auth.issuer });
  try {
    const r = await fetch(`${auth.issuer}/token`, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:demo:user-login' }) });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error, 'invalid_target');
    const meta = await (await fetch(`${api.url}/.well-known/oauth-protected-resource`)).json();
    assert.equal(meta.resource, api.url);
    assert.deepEqual(meta.authorization_servers, [auth.issuer]);
  } finally {
    await Promise.all([auth.close(), api.close()]);
  }
});

test('the API checks the audience only through jose (no substring checks)', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const f of ['invoices.mjs', 'tools.mjs']) {
    const src = await readFile(new URL(f, import.meta.url), 'utf8');
    assert.match(src, /audience: self/, `${f} passes its own URL as jose's audience`);
    assert.doesNotMatch(src, /\.aud\b|\['aud'\]|\["aud"\]/, `${f} never reads aud by hand`);
  }
});
