// The two stories, as functions: demo.mjs prints them, test.mjs asserts on them. Same code, same servers.
import { startAuthServer, AGENT, USER } from './as.mjs';
import { startInvoicesApi } from './invoices.mjs';
import { startToolServer } from './tools.mjs';

async function userTokenFor(issuer, resource) {
  const r = await fetch(`${issuer}/token`, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:demo:user-login', resource }) });
  return (await r.json()).access_token;
}
const call = async (tools, token, tool, body = {}) => {
  const r = await fetch(`${tools.url}/tools/${tool}`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  return { status: r.status, ...(await r.json()) };
};
const direct = async (url, token, method = 'GET') => {
  const r = await fetch(url, { method, headers: { authorization: `Bearer ${token}` } });
  return r.status;
};
const claimsOf = (jwt) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString());
const lastLog = (api) => api.logs.at(-1);

// Prototype 1 — "carrying someone else's key": a tool server forwards the user's token to the API.
export async function prototype1({ quiet = true } = {}) {
  const auth = await startAuthServer();
  const naiveApi = await startInvoicesApi({ issuer: auth.issuer, naive: true, quiet });
  const api = await startInvoicesApi({ issuer: auth.issuer, quiet });
  const passToNaive = await startToolServer({ issuer: auth.issuer, invoicesUrl: naiveApi.url, mode: 'passthrough' });
  const passToApi = await startToolServer({ issuer: auth.issuer, invoicesUrl: api.url, mode: 'passthrough' });
  const exchange = await startToolServer({ issuer: auth.issuer, invoicesUrl: api.url, mode: 'exchange' });
  try {
    // (a) passthrough, and the API skips the audience check: the token issued for the tool server is accepted
    const t1 = await userTokenFor(auth.issuer, passToNaive.url);
    const a = await call(passToNaive, t1, 'list_invoices');
    const aLog = lastLog(naiveApi);
    // (b) passthrough, and the API checks the audience: refused
    const t2 = await userTokenFor(auth.issuer, passToApi.url);
    const b = await call(passToApi, t2, 'list_invoices');
    const bLog = lastLog(api);
    // (c) exchange: a new token, issued for the API, naming the agent
    const t3 = await userTokenFor(auth.issuer, exchange.url);
    const c = await call(exchange, t3, 'list_invoices');
    const cLog = lastLog(api);
    return {
      a: { tokenAud: claimsOf(t1).aud, apiUrl: naiveApi.url, status: a.downstream_status, log: aLog },
      b: { tokenAud: claimsOf(t2).aud, apiUrl: api.url, status: b.downstream_status, error: b.downstream?.error_description, log: bLog },
      c: { issued: exchange.lastIssued(), apiUrl: api.url, status: c.downstream_status, log: cLog },
    };
  } finally {
    await Promise.all([auth, naiveApi, api, passToNaive, passToApi, exchange].map((s) => s.close()));
  }
}

// Prototype 2 — "agent or person": the token names both; the agent gets less than the person; the agent can be
// turned off without locking the person out.
export async function prototype2({ quiet = true } = {}) {
  const auth = await startAuthServer();
  const api = await startInvoicesApi({ issuer: auth.issuer, quiet });
  const tools = await startToolServer({ issuer: auth.issuer, invoicesUrl: api.url, mode: 'exchange' });
  try {
    const forTools = await userTokenFor(auth.issuer, tools.url);
    const read = await call(tools, forTools, 'list_invoices');
    const issued = tools.lastIssued();
    const readLog = lastLog(api);

    const del = await call(tools, forTools, 'delete_invoice', { id: '8812' });
    const delLog = lastLog(api);

    // Priya herself, with her own token for the API, may delete: the limit is on the agent, not on her
    const own = await userTokenFor(auth.issuer, api.url);
    const ownClaims = claimsOf(own);
    const ownDelete = await direct(`${api.url}/invoices/8813`, own, 'DELETE');
    const ownDeleteLog = lastLog(api);

    // turn the agent off: no new tokens for it; Priya's own access is untouched
    auth.turnOff(AGENT.id);
    const logsBefore = api.logs.length;
    const afterOff = await call(tools, forTools, 'list_invoices');
    const reachedApi = api.logs.length > logsBefore;
    const ownStill = await direct(`${api.url}/invoices`, own);
    const ownStillLog = lastLog(api);

    return {
      issued, read: { status: read.downstream_status, log: readLog },
      del: { status: del.downstream_status, error: del.downstream?.error_description, log: delLog },
      own: { scope: ownClaims.scope, deleteStatus: ownDelete, log: ownDeleteLog },
      off: { status: afterOff.status, error: afterOff.error_description, reachedApi, ownStatus: ownStill, ownLog: ownStillLog },
      user: USER.sub, agent: AGENT.id,
    };
  } finally {
    await Promise.all([auth, api, tools].map((s) => s.close()));
  }
}
