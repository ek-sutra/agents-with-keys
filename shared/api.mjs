// A resource server: the shape every downstream API in these prototypes shares.
//
//   GET /.well-known/oauth-protected-resource   RFC 9728 metadata: who I am, which authorization server I trust
//   …your routes, each needing one scope
//
// Every token is checked in one of two ways:
//   verify: 'jwt'         (default) the signature, issuer, expiry and AUDIENCE, locally, by jose (`audience: self`)
//   verify: 'introspect'  ask the authorization server on every request (RFC 7662) — sees a turned-off agent at once,
//                         at the cost of one extra call per request
// `naive: true` skips the audience check — it exists only to show what goes wrong without it.
//
// Two logs, written for every request:
//   logs     one line (the time is in records): `METHOD /path  user=<sub>  via=<act.sub or ->  needs=<scope>  → <status>`
//   records  the same request as fields (sub, act, client_id, scope, aud, needs, status) — what a query can ask
import { jwtVerify, createRemoteJWKSet, decodeJwt } from 'jose';
import { listen, readBody, send, bearer, scopes } from './lib.mjs';

// routes: [{ method, path: RegExp, needs: 'scope', handle: async ({ claims, match, body }) => ({ status, body }) }]
export async function startResourceServer({ issuer, routes, scopesSupported, naive = false, verify = 'jwt', introspector, quiet = true }) {
  const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  const logs = [];
  const records = [];
  let self = '';

  const log = (method, path, claims, needs, status, verified) => {
    const line = `${method} ${path}  user=${claims?.sub ?? '?'}  via=${claims?.act?.sub ?? '-'}  needs=${needs}  → ${status}`;
    logs.push(line);
    records.push({
      time: new Date().toISOString(), method, path, needs, status, verified,
      sub: claims?.sub ?? null, act: claims?.act?.sub ?? null, client_id: claims?.client_id ?? null,
      scope: claims?.scope ?? null, aud: claims?.aud ?? null,
    });
    if (!quiet) console.log(`    ${line}`);
  };

  const check = async (token) => {
    if (verify === 'introspect') {
      const r = await fetch(`${issuer}/introspect`, {
        method: 'POST',
        body: new URLSearchParams({ token: token || '', client_id: introspector.id, client_secret: introspector.secret }),
      });
      const info = await r.json();
      if (!info.active) throw Object.assign(new Error('token is not active'), { code: 'inactive' });
      // introspection says the token is live; the audience still has to be mine
      const auds = [].concat(info.aud ?? []);
      if (!auds.includes(self)) throw Object.assign(new Error('token not issued for this server'), { code: 'ERR_JWT_CLAIM_VALIDATION_FAILED', claim: 'aud' });
      return info;
    }
    const { payload } = await jwtVerify(token || '', jwks, naive ? { issuer } : { issuer, audience: self });
    return payload;
  };

  const srv = await listen(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    if (req.method === 'GET' && pathname === '/.well-known/oauth-protected-resource') {
      return send(res, 200, { resource: self, authorization_servers: [issuer], scopes_supported: scopesSupported, bearer_methods_supported: ['header'] });
    }
    let route, match;
    for (const r of routes) {
      const m = req.method === r.method && pathname.match(r.path);
      if (m) { route = r; match = m; break; }
    }
    if (!route) return send(res, 404, { error: 'not_found' });

    const token = bearer(req);
    const challenge = `Bearer resource_metadata="${self}/.well-known/oauth-protected-resource"`;
    if (!token) {
      log(req.method, pathname, null, route.needs, 401, false);
      return send(res, 401, { error: 'invalid_request', error_description: 'no token' }, { 'www-authenticate': challenge });
    }
    let claims;
    try {
      claims = await check(token);
    } catch (e) {
      const notMine = e.code === 'ERR_JWT_CLAIM_VALIDATION_FAILED' && e.claim === 'aud';
      let seen;
      try { seen = decodeJwt(token); } catch { seen = undefined; }
      // the token was refused, so who it names is a claim, not a fact
      log(req.method, pathname, seen && { sub: seen.sub && `${seen.sub} (unverified)`, act: seen.act }, route.needs, 401, false);
      return send(res, 401, { error: 'invalid_token', error_description: notMine ? 'token not issued for this server' : (e.code === 'inactive' ? 'token is not active' : (e.code || e.message)) },
        { 'www-authenticate': `${challenge}, error="invalid_token"` });
    }
    if (!scopes(claims.scope).has(route.needs)) {
      log(req.method, pathname, claims, route.needs, 403, true);
      return send(res, 403, { error: 'insufficient_scope', error_description: `needs ${route.needs}` },
        { 'www-authenticate': `Bearer error="insufficient_scope", scope="${route.needs}"` });
    }
    const out = await route.handle({ claims, match, body: await readBody(req) });
    log(req.method, pathname, claims, route.needs, out.status, true);
    return send(res, out.status, out.body);
  });
  self = srv.url;

  return { url: srv.url, close: srv.close, logs, records, naive, verify };
}

// Who the token acts for: a user (with or without an agent), or a service acting as itself.
export const isService = (claims) => !claims.act && claims.client_id && claims.sub === claims.client_id;
