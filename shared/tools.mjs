// An MCP-style tool server: the agent's tools, sitting between the agent and the downstream APIs.
// It acts as the agent's own client (by default agent:invoice-reconciler).
//
//   POST /tools/list_invoices                  → GET    invoices /invoices           (invoices:read)
//   POST /tools/delete_invoice  { "id": … }    → DELETE invoices /invoices/:id      (invoices:write)
//   POST /tools/pay_invoice     { "id": … }    → POST   invoices /invoices/:id/pay  (invoices:pay)
//   POST /tools/fetch_payroll                  → GET    payroll  /payroll            (payroll:read)
//
// The caller sends the user's token, issued for THIS server (audience checked by jose). Then, two modes:
//
//   passthrough  forwards the SAME user token downstream. The MCP specification forbids this (2025-06-18,
//                Authorization → Access Token Privilege Restriction; Security Best Practices → Token Passthrough).
//   exchange     trades the user's token, plus the agent's own token, for a NEW token issued for the downstream API
//                that names both of them (RFC 8693 token exchange; sub = user, act = agent).
//
// How much each exchanged token may do (`scopes`):
//   'all'       (default) whatever both the user and the agent may do — one exchange per call
//   'broad'     every scope any tool needs, asked for once and cached: one key that opens every door
//   'per-tool'  only the scope this tool needs, one token per tool
// `cache: true` keeps each exchanged token until it expires (tool servers often do; 07 shows what that costs).
import { jwtVerify, createRemoteJWKSet, decodeJwt } from 'jose';
import { listen, readBody, send, bearer } from './lib.mjs';
import { AGENT } from './as.mjs';

const EXCHANGE = 'urn:ietf:params:oauth:grant-type:token-exchange';
const ACCESS_TOKEN = 'urn:ietf:params:oauth:token-type:access_token';

const TOOLS = {
  list_invoices: { api: 'invoices', method: 'GET', path: () => '/invoices', needs: 'invoices:read' },
  delete_invoice: { api: 'invoices', method: 'DELETE', path: (b) => `/invoices/${encodeURIComponent(b.id ?? '')}`, needs: 'invoices:write' },
  pay_invoice: { api: 'invoices', method: 'POST', path: (b) => `/invoices/${encodeURIComponent(b.id ?? '')}/pay`, needs: 'invoices:pay' },
  fetch_payroll: { api: 'payroll', method: 'GET', path: () => '/payroll', needs: 'payroll:read' },
};

export async function startToolServer({ issuer, invoicesUrl, payrollUrl, mode, agent = AGENT, scopes = 'all', cache = false }) {
  if (!['passthrough', 'exchange'].includes(mode)) throw new Error(`unknown mode ${mode}`);
  if (!['all', 'broad', 'per-tool'].includes(scopes)) throw new Error(`unknown scopes ${scopes}`);
  const apis = { invoices: invoicesUrl, payroll: payrollUrl };
  const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  const cached = new Map();
  const calls = [];          // one entry per tool call: which tool, which scope the downstream token carried, the result
  let self = '';
  let lastIssued = null;     // the claims of the last token this server sent downstream (for the demo to show)
  let lastToken = null;

  const tokenRequest = async (params) => {
    const r = await fetch(`${issuer}/token`, { method: 'POST', body: new URLSearchParams(params) });
    const body = await r.json();
    if (!r.ok) throw Object.assign(new Error(body.error_description || body.error), { status: r.status, oauth: body.error });
    return body.access_token;
  };
  const wantScope = (tool) => {
    if (scopes === 'per-tool') return TOOLS[tool].needs;
    if (scopes === 'broad') return [...new Set(Object.values(TOOLS).filter((t) => t.api === TOOLS[tool].api).map((t) => t.needs))].join(' ');
    return undefined;
  };
  const downstreamToken = async (userToken, tool) => {
    if (mode === 'passthrough') return userToken;             // ← the forbidden move
    const resource = apis[TOOLS[tool].api];
    const scope = wantScope(tool);
    const key = `${resource} ${scope ?? '*'}`;
    if ((cache || scopes === 'broad') && cached.has(key)) return cached.get(key);
    const actor = await tokenRequest({ grant_type: 'client_credentials', client_id: agent.id, client_secret: agent.secret, resource: issuer });
    const token = await tokenRequest({
      grant_type: EXCHANGE, resource,
      subject_token: userToken, subject_token_type: ACCESS_TOKEN,
      actor_token: actor, actor_token_type: ACCESS_TOKEN,
      ...(scope ? { scope } : {}),
    });
    if (cache || scopes === 'broad') cached.set(key, token);
    return token;
  };

  const srv = await listen(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    const tool = req.method === 'POST' && pathname.match(/^\/tools\/([a-z_]+)$/)?.[1];
    if (!tool || !TOOLS[tool] || !apis[TOOLS[tool].api]) return send(res, 404, { error: 'not_found' });

    const userToken = bearer(req);
    try {
      await jwtVerify(userToken || '', jwks, { issuer, audience: self });   // issued for me, or refused
    } catch (e) {
      return send(res, 401, { error: 'invalid_token', error_description: e.code || e.message });
    }

    let token;
    try {
      token = await downstreamToken(userToken, tool);
    } catch (e) {
      calls.push({ tool, scope: null, status: 403, error: e.oauth });
      return send(res, 403, { error: e.oauth || 'access_denied', error_description: `the agent could not get access: ${e.message}` });
    }
    lastToken = token;
    lastIssued = decodeJwt(token);

    const body = await readBody(req);
    const t = TOOLS[tool];
    const r = await fetch(`${apis[t.api]}${t.path(body)}`, { method: t.method, headers: { authorization: `Bearer ${token}` } });
    const text = await r.text();
    calls.push({ tool, scope: lastIssued.scope ?? null, status: r.status });
    // the tool call itself succeeded; what the API said comes back as downstream_status
    return send(res, 200, { downstream_status: r.status, downstream: text ? JSON.parse(text) : null });
  });
  self = srv.url;

  return { url: srv.url, close: srv.close, mode, calls, lastIssued: () => lastIssued, lastToken: () => lastToken };
}
