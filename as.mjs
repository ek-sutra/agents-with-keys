// A tiny DEMO authorization server — enough OAuth to show the shapes, not a production server.
//
//   GET  /.well-known/jwks.json   the public key resource servers verify against
//   POST /token
//     grant_type=urn:demo:user-login      a labelled demo stand-in for a real user sign-in (no password, no browser):
//                                         issues a token for user priya@company.com
//     grant_type=client_credentials       the agent signs in as itself (agent:invoice-reconciler)
//     grant_type=urn:ietf:params:oauth:grant-type:token-exchange   RFC 8693: the user's token (subject) + the agent's
//                                         token (actor) → one token naming both: sub = user, act = { sub: agent }
//
// Every token's audience comes from the RFC 8707 `resource` parameter: a token is issued FOR one server.
// Tokens live 5 minutes. Turning an agent off stops new tokens for it; a JWT already issued lives until it expires —
// which is why they are short.
import { generateKeyPair, exportJWK, SignJWT, jwtVerify, createLocalJWKSet } from 'jose';
import { listen, readBody, send, scopes } from './lib.mjs';

export const USER = { sub: 'priya@company.com', scopes: ['invoices:read', 'invoices:write'] };
export const AGENT = { id: 'agent:invoice-reconciler', secret: 'demo-secret', scopes: ['invoices:read'] };
const TTL_SECONDS = 300;
const EXCHANGE = 'urn:ietf:params:oauth:grant-type:token-exchange';
const ACCESS_TOKEN = 'urn:ietf:params:oauth:token-type:access_token';

export async function startAuthServer() {
  const { publicKey, privateKey } = await generateKeyPair('ES256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'demo-1', alg: 'ES256', use: 'sig' };
  const jwks = createLocalJWKSet({ keys: [jwk] });
  const disabled = new Set();
  let issuer = '';

  const sign = (claims, aud) => new SignJWT(claims)
    .setProtectedHeader({ alg: 'ES256', kid: 'demo-1' })
    .setIssuer(issuer).setAudience(aud).setIssuedAt().setExpirationTime(`${TTL_SECONDS}s`)
    .sign(privateKey);
  const tokenResponse = async (claims, aud, scope) => ({
    access_token: await sign({ ...claims, scope }, aud),
    issued_token_type: ACCESS_TOKEN, token_type: 'Bearer', expires_in: TTL_SECONDS, scope,
  });
  // what was asked for, cut down to what is allowed (no request = everything allowed)
  const grant = (allowed, requested) => {
    const want = scopes(requested);
    return [...allowed].filter((s) => !want.size || want.has(s)).join(' ');
  };
  const fail = (res, error, error_description, status = 400) => send(res, status, { error, error_description });

  const srv = await listen(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (req.method === 'GET' && path === '/.well-known/jwks.json') return send(res, 200, { keys: [jwk] });
    if (req.method !== 'POST' || path !== '/token') return fail(res, 'not_found', path, 404);

    const p = await readBody(req);
    if (!p.resource) return fail(res, 'invalid_target', 'name the server this token is for (RFC 8707 resource)');

    if (p.grant_type === 'urn:demo:user-login') {
      const scope = grant(USER.scopes, p.scope);
      return send(res, 200, await tokenResponse({ sub: USER.sub }, p.resource, scope));
    }

    if (p.grant_type === 'client_credentials') {
      if (p.client_id !== AGENT.id || p.client_secret !== AGENT.secret) return fail(res, 'invalid_client', 'unknown client', 401);
      if (disabled.has(AGENT.id)) return fail(res, 'unauthorized_client', `${AGENT.id} is turned off`, 403);
      return send(res, 200, await tokenResponse({ sub: AGENT.id, client_id: AGENT.id }, p.resource, grant(AGENT.scopes, p.scope)));
    }

    if (p.grant_type === EXCHANGE) {
      let subject, actor;
      try {
        ({ payload: subject } = await jwtVerify(p.subject_token || '', jwks, { issuer }));
        ({ payload: actor } = await jwtVerify(p.actor_token || '', jwks, { issuer, audience: issuer }));
      } catch (e) {
        return fail(res, 'invalid_grant', `subject or actor token rejected: ${e.code || e.message}`);
      }
      if (subject.act) return fail(res, 'invalid_grant', 'this demo does not chain delegations');
      if (disabled.has(actor.sub)) return fail(res, 'unauthorized_client', `${actor.sub} is turned off`, 403);
      // the new token can do only what BOTH the user and the agent may do, and only what was asked
      const both = [...scopes(subject.scope)].filter((s) => scopes(actor.scope).has(s));
      const scope = grant(both, p.scope);
      if (!scope) return fail(res, 'invalid_scope', 'nothing left that both the user and the agent may do');
      return send(res, 200, await tokenResponse({ sub: subject.sub, act: { sub: actor.sub }, client_id: actor.sub }, p.resource, scope));
    }

    return fail(res, 'unsupported_grant_type', String(p.grant_type));
  });
  issuer = srv.url;

  return {
    url: srv.url,
    issuer,
    close: srv.close,
    turnOff: (id) => disabled.add(id),
    turnOn: (id) => disabled.delete(id),
  };
}
