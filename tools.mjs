// An MCP-style tool server: the agent's tools, sitting between the agent and the invoices API.
// It acts as the agent's own client (agent:invoice-reconciler).
//
//   POST /tools/list_invoices
//   POST /tools/delete_invoice   { "id": "8812" }
//
// The caller sends the user's token, issued for THIS server (audience checked by jose). Then, two modes:
//
//   passthrough  forwards the SAME user token to the invoices API. The MCP specification forbids this
//                (2025-06-18, Authorization; Security Best Practices → "Token Passthrough"): a token issued for one
//                server must not be handed on to another.
//   exchange     trades the user's token, plus the agent's own token, for a NEW token issued for the invoices API
//                that names both of them (RFC 8693 token exchange; sub = user, act = agent).
import { jwtVerify, createRemoteJWKSet, decodeJwt } from 'jose';
import { listen, readBody, send, bearer } from './lib.mjs';
import { AGENT } from './as.mjs';

const EXCHANGE = 'urn:ietf:params:oauth:grant-type:token-exchange';
const ACCESS_TOKEN = 'urn:ietf:params:oauth:token-type:access_token';

export async function startToolServer({ issuer, invoicesUrl, mode }) {
  if (!['passthrough', 'exchange'].includes(mode)) throw new Error(`unknown mode ${mode}`);
  const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  let self = '';
  let lastIssued = null;   // the claims of the last token this server sent downstream (for the demo to show)

  const tokenRequest = async (params) => {
    const r = await fetch(`${issuer}/token`, { method: 'POST', body: new URLSearchParams(params) });
    const body = await r.json();
    if (!r.ok) throw Object.assign(new Error(body.error_description || body.error), { status: r.status, oauth: body.error });
    return body.access_token;
  };
  const downstreamToken = async (userToken) => {
    if (mode === 'passthrough') return userToken;             // ← the forbidden move
    const actor = await tokenRequest({ grant_type: 'client_credentials', client_id: AGENT.id, client_secret: AGENT.secret, resource: issuer });
    return tokenRequest({
      grant_type: EXCHANGE, resource: invoicesUrl,
      subject_token: userToken, subject_token_type: ACCESS_TOKEN,
      actor_token: actor, actor_token_type: ACCESS_TOKEN,
    });
  };

  const srv = await listen(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    const tool = req.method === 'POST' && pathname.match(/^\/tools\/(list_invoices|delete_invoice)$/)?.[1];
    if (!tool) return send(res, 404, { error: 'not_found' });

    const userToken = bearer(req);
    try {
      await jwtVerify(userToken || '', jwks, { issuer, audience: self });   // issued for me, or refused
    } catch (e) {
      return send(res, 401, { error: 'invalid_token', error_description: e.code || e.message });
    }

    let token;
    try {
      token = await downstreamToken(userToken);
    } catch (e) {
      return send(res, 403, { error: e.oauth || 'access_denied', error_description: `the agent could not get access: ${e.message}` });
    }
    lastIssued = decodeJwt(token);

    const { id } = await readBody(req);
    const r = tool === 'list_invoices'
      ? await fetch(`${invoicesUrl}/invoices`, { headers: { authorization: `Bearer ${token}` } })
      : await fetch(`${invoicesUrl}/invoices/${encodeURIComponent(id ?? '')}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
    const text = await r.text();
    // the tool call itself succeeded; what the API said comes back as downstream_status
    return send(res, 200, { downstream_status: r.status, downstream: text ? JSON.parse(text) : null });
  });
  self = srv.url;

  return { url: srv.url, close: srv.close, mode, lastIssued: () => lastIssued };
}
