// A tiny DEMO authorization server — enough OAuth to show the shapes, not a production server.
//
//   GET  /.well-known/oauth-authorization-server   RFC 8414 metadata: issuer, token and introspection endpoints, keys
//   GET  /.well-known/jwks.json                    the public key resource servers verify against
//   POST /token
//     grant_type=urn:demo:user-login      a labelled demo stand-in for a real user sign-in (no password, no browser)
//     grant_type=client_credentials       a client signs in as itself
//     grant_type=urn:ietf:params:oauth:grant-type:token-exchange   RFC 8693:
//         with an actor_token    → delegation:    sub = user, act = { sub: agent }
//         without one (the client authenticates instead) → impersonation: sub = user, nothing names the agent
//   POST /introspect                      RFC 7662: is this token active right now? (callers authenticate)
//
// Every token's audience comes from the RFC 8707 `resource` parameter: a token is issued FOR one server. A client
// can be limited to a list of resources; asking for any other is refused with `invalid_target`.
// Tokens live 5 minutes. Turning a client off stops new tokens for it, and introspection reports its tokens inactive;
// a JWT already issued still verifies locally until it expires — which is why they are short.
import { generateKeyPair, exportJWK, SignJWT, jwtVerify, createLocalJWKSet } from 'jose';
import { listen, readBody, send, scopes } from './lib.mjs';

export const USER = { sub: 'priya@company.com', scopes: ['invoices:read', 'invoices:write'] };
export const AGENT = { id: 'agent:invoice-reconciler', secret: 'demo-secret', scopes: ['invoices:read'] };
const TTL_SECONDS = 300;
const EXCHANGE = 'urn:ietf:params:oauth:grant-type:token-exchange';
const ACCESS_TOKEN = 'urn:ietf:params:oauth:token-type:access_token';

// users: { sub: [scopes] } · clients: { id: { secret, scopes, resources? } } (resources: null = any)
export async function startAuthServer({ users = { [USER.sub]: USER.scopes }, clients = { [AGENT.id]: { secret: AGENT.secret, scopes: AGENT.scopes } } } = {}) {
  const { publicKey, privateKey } = await generateKeyPair('ES256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'demo-1', alg: 'ES256', use: 'sig' };
  const jwks = createLocalJWKSet({ keys: [jwk] });
  const registry = new Map(Object.entries(clients).map(([id, c]) => [id, { resources: null, ...c }]));
  const disabled = new Set();
  const stats = { introspections: 0 };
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
  const authenticate = (p) => {
    const c = registry.get(p.client_id);
    return c && c.secret === p.client_secret ? c : null;
  };
  const mayReach = (id, resource) => {
    const c = registry.get(id);
    return resource === issuer || !c || !c.resources || c.resources.includes(resource);
  };
  const isOff = (claims) => disabled.has(claims.client_id) || disabled.has(claims.act?.sub);

  const srv = await listen(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (req.method === 'GET' && path === '/.well-known/jwks.json') return send(res, 200, { keys: [jwk] });
    if (req.method === 'GET' && path === '/.well-known/oauth-authorization-server') {
      return send(res, 200, {
        issuer, token_endpoint: `${issuer}/token`, introspection_endpoint: `${issuer}/introspect`,
        jwks_uri: `${issuer}/.well-known/jwks.json`,
        grant_types_supported: ['client_credentials', EXCHANGE],
      });
    }
    if (req.method !== 'POST' || !['/token', '/introspect'].includes(path)) return fail(res, 'not_found', path, 404);
    const p = await readBody(req);

    if (path === '/introspect') {
      if (!authenticate(p)) return fail(res, 'invalid_client', 'introspection callers must authenticate', 401);
      stats.introspections++;
      try {
        const { payload } = await jwtVerify(p.token || '', jwks, { issuer });
        if (isOff(payload)) return send(res, 200, { active: false });
        return send(res, 200, { active: true, ...payload });
      } catch {
        return send(res, 200, { active: false });
      }
    }

    if (!p.resource) return fail(res, 'invalid_target', 'name the server this token is for (RFC 8707 resource)');

    if (p.grant_type === 'urn:demo:user-login') {
      const sub = p.user || Object.keys(users)[0];
      if (!users[sub]) return fail(res, 'invalid_grant', 'unknown demo user');
      return send(res, 200, await tokenResponse({ sub }, p.resource, grant(users[sub], p.scope)));
    }

    if (p.grant_type === 'client_credentials') {
      const c = authenticate(p);
      if (!c) return fail(res, 'invalid_client', 'unknown client', 401);
      if (disabled.has(p.client_id)) return fail(res, 'unauthorized_client', `${p.client_id} is turned off`, 403);
      if (!mayReach(p.client_id, p.resource)) return fail(res, 'invalid_target', `${p.client_id} may not get tokens for ${p.resource}`);
      return send(res, 200, await tokenResponse({ sub: p.client_id, client_id: p.client_id }, p.resource, grant(c.scopes, p.scope)));
    }

    if (p.grant_type === EXCHANGE) {
      let subject, actor;
      try {
        ({ payload: subject } = await jwtVerify(p.subject_token || '', jwks, { issuer }));
        if (p.actor_token) ({ payload: actor } = await jwtVerify(p.actor_token, jwks, { issuer, audience: issuer }));
      } catch (e) {
        return fail(res, 'invalid_grant', `subject or actor token rejected: ${e.code || e.message}`);
      }
      if (subject.act) return fail(res, 'invalid_grant', 'this demo does not chain delegations');

      // impersonation: no actor token, the client authenticates itself, and the new token names only the user
      if (!actor) {
        if (!authenticate(p)) return fail(res, 'invalid_client', 'impersonation needs an authenticated client', 401);
        if (disabled.has(p.client_id)) return fail(res, 'unauthorized_client', `${p.client_id} is turned off`, 403);
        if (!mayReach(p.client_id, p.resource)) return fail(res, 'invalid_target', `${p.client_id} may not get tokens for ${p.resource}`);
        const scope = grant(scopes(subject.scope), p.scope);
        return send(res, 200, await tokenResponse({ sub: subject.sub, client_id: p.client_id }, p.resource, scope));
      }

      if (disabled.has(actor.sub)) return fail(res, 'unauthorized_client', `${actor.sub} is turned off`, 403);
      if (!mayReach(actor.sub, p.resource)) return fail(res, 'invalid_target', `${actor.sub} may not get tokens for ${p.resource}`);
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
    stats,
    turnOff: (id) => disabled.add(id),
    turnOn: (id) => disabled.delete(id),
    register: (id, client) => registry.set(id, { resources: null, ...client }),
    limitResources: (id, resources) => { registry.get(id).resources = resources; },
  };
}
