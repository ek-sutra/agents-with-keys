// The downstream API — an OAuth resource server holding invoices.
//
//   GET    /.well-known/oauth-protected-resource   RFC 9728 metadata: who I am, which authorization server I trust
//   GET    /invoices        needs invoices:read
//   DELETE /invoices/:id    needs invoices:write
//
// Every token is verified against the authorization server's keys, with the audience checked by jose itself
// (`audience: <my own URL>`): a token issued for any other server is refused. `naive: true` skips that one check —
// it exists only to show what goes wrong without it.
// One log line per request: who the token says the user is, which agent acted for them (if any), what was needed.
import { jwtVerify, createRemoteJWKSet, decodeJwt } from 'jose';
import { listen, send, bearer, scopes } from './lib.mjs';

export async function startInvoicesApi({ issuer, naive = false, quiet = true } = {}) {
  const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  const invoices = new Map([['8811', { id: '8811', total: 1200 }], ['8812', { id: '8812', total: 430 }], ['8813', { id: '8813', total: 75 }]]);
  const logs = [];
  let self = '';

  const log = (method, path, claims, needs, status) => {
    const line = `${new Date().toISOString()}  ${method} ${path}  user=${claims?.sub ?? '?'}  via=${claims?.act?.sub ?? '-'}  needs=${needs}  → ${status}`;
    logs.push(line);
    if (!quiet) console.log(`    ${line}`);
  };

  const srv = await listen(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    if (req.method === 'GET' && pathname === '/.well-known/oauth-protected-resource') {
      return send(res, 200, { resource: self, authorization_servers: [issuer], scopes_supported: ['invoices:read', 'invoices:write'], bearer_methods_supported: ['header'] });
    }
    const del = pathname.match(/^\/invoices\/([^/]+)$/);
    const route = req.method === 'GET' && pathname === '/invoices' ? 'invoices:read'
      : req.method === 'DELETE' && del ? 'invoices:write' : null;
    if (!route) return send(res, 404, { error: 'not_found' });

    const token = bearer(req);
    let claims;
    try {
      ({ payload: claims } = await jwtVerify(token || '', jwks, naive ? { issuer } : { issuer, audience: self }));
    } catch (e) {
      const notMine = e.code === 'ERR_JWT_CLAIM_VALIDATION_FAILED' && e.claim === 'aud';
      let seen;
      try { seen = token ? decodeJwt(token) : undefined; } catch { seen = undefined; }
      // the token was refused, so who it names is a claim, not a fact
      log(req.method, pathname, seen && { sub: seen.sub && `${seen.sub} (unverified)`, act: seen.act }, route, 401);
      return send(res, 401, { error: 'invalid_token', error_description: notMine ? 'token not issued for this server' : (e.code || e.message) },
        { 'www-authenticate': `Bearer resource_metadata="${self}/.well-known/oauth-protected-resource", error="invalid_token"` });
    }
    if (!scopes(claims.scope).has(route)) {
      log(req.method, pathname, claims, route, 403);
      return send(res, 403, { error: 'insufficient_scope', error_description: `needs ${route}` },
        { 'www-authenticate': `Bearer error="insufficient_scope", scope="${route}"` });
    }
    if (route === 'invoices:read') {
      log(req.method, pathname, claims, route, 200);
      return send(res, 200, { invoices: [...invoices.values()] });
    }
    const existed = invoices.delete(del[1]);
    log(req.method, pathname, claims, route, existed ? 204 : 404);
    return existed ? send(res, 204) : send(res, 404, { error: 'not_found' });
  });
  self = srv.url;

  return { url: srv.url, close: srv.close, logs, naive };
}
