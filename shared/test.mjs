// npm test — guards on the shared servers, whatever prototype uses them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { startAuthServer } from './as.mjs';
import { startInvoicesApi } from './invoices.mjs';
import { closeAll } from './client.mjs';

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
    const asMeta = await (await fetch(`${auth.issuer}/.well-known/oauth-authorization-server`)).json();
    assert.equal(asMeta.issuer, auth.issuer);
    assert.equal(asMeta.token_endpoint, `${auth.issuer}/token`);
  } finally {
    await closeAll(auth, api);
  }
});

test('introspection callers must authenticate (RFC 7662)', async () => {
  const auth = await startAuthServer();
  try {
    const r = await fetch(`${auth.issuer}/introspect`, { method: 'POST', body: new URLSearchParams({ token: 'x' }) });
    assert.equal(r.status, 401);
  } finally {
    await closeAll(auth);
  }
});

test('the audience is checked by jose, or by exact match on an array — never by substring', async () => {
  const api = await readFile(new URL('api.mjs', import.meta.url), 'utf8');
  assert.match(api, /audience: self/, 'api.mjs passes its own URL as jose\'s audience');
  assert.match(api, /\[\]\.concat\(info\.aud \?\? \[\]\)/, 'introspected aud is compared as an array');
  assert.doesNotMatch(api, /aud\)?\.(includes|indexOf|startsWith|endsWith)\(|String\([^)]*aud/, 'no substring checks on aud');
  const tools = await readFile(new URL('tools.mjs', import.meta.url), 'utf8');
  assert.match(tools, /audience: self/, 'tools.mjs passes its own URL as jose\'s audience');
  assert.doesNotMatch(tools, /\.aud\b|\['aud'\]|\["aud"\]/, 'tools.mjs never reads aud by hand');
});

test('every log line quoted in a README was printed by that prototype\'s demo', async () => {
  const { readdir } = await import('node:fs/promises');
  const { execFile } = await import('node:child_process');
  const root = new URL('../', import.meta.url);
  const folders = (await readdir(root)).filter((f) => /^\d\d-/.test(f)).sort();
  assert.equal(folders.length, 8);
  for (const f of folders) {
    const readme = await readFile(new URL(`${f}/README.md`, root), 'utf8');
    const quoted = [...readme.matchAll(/```log\n([\s\S]*?)```/g)].flatMap((m) => m[1].split('\n')).filter(Boolean);
    assert.ok(quoted.length, `${f}/README.md quotes the log`);
    const out = await new Promise((ok, no) => execFile(process.execPath, [new URL(`${f}/demo.mjs`, root).pathname], (e, so) => (e ? no(e) : ok(so))));
    for (const line of quoted) assert.ok(out.includes(line), `${f}: "${line}" is not in the demo's output`);
  }
});
