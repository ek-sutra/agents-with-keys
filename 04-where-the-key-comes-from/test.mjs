// npm test — every outcome 04's demo prints, asserted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './scenario.mjs';

const r = await run();
const [s1, s2, s3, s4] = r.steps;

test('4.1 · no token: 401 with a WWW-Authenticate header pointing to the protected-resource metadata', () => {
  assert.equal(s1.status, 401);
  assert.equal(s1.header, `Bearer resource_metadata="${r.apiUrl}/.well-known/oauth-protected-resource"`);
});

test('4.2–4.3 · the metadata names the API and its authorization server; that server\'s metadata gives the token endpoint', () => {
  assert.equal(s2.resource, r.apiUrl);
  assert.deepEqual(s2.authorization_servers, [r.issuer]);
  assert.equal(s3.issuer, r.issuer);
  assert.equal(s3.token_endpoint, `${r.issuer}/token`);
});

test('4.4 · a token asked for this API by name is accepted, and names the agent', () => {
  assert.equal(s4.status, 200);
  assert.match(s4.log, /via=agent:invoice-reconciler {2}needs=invoices:read {2}→ 200/);
});

test('4a · a token from a hard-coded authorization server is refused', () => {
  assert.notEqual(r.oldIssuer, r.issuer);
  assert.equal(r.hardCoded.status, 401);
});

test('4b · a token asked for the wrong resource is refused: not issued for this server', () => {
  assert.equal(r.wrongResource.status, 401);
  assert.equal(r.wrongResource.error, 'token not issued for this server');
});
