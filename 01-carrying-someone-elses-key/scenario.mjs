// 01 · Carrying someone else's key — a tool server forwards the user's token to the API.
import { startAuthServer } from '../shared/as.mjs';
import { startInvoicesApi } from '../shared/invoices.mjs';
import { startToolServer } from '../shared/tools.mjs';
import { userTokenFor, callTool, claimsOf, lastLog, closeAll } from '../shared/client.mjs';

export async function run() {
  const auth = await startAuthServer();
  const naiveApi = await startInvoicesApi({ issuer: auth.issuer, naive: true });
  const api = await startInvoicesApi({ issuer: auth.issuer });
  const passToNaive = await startToolServer({ issuer: auth.issuer, invoicesUrl: naiveApi.url, mode: 'passthrough' });
  const passToApi = await startToolServer({ issuer: auth.issuer, invoicesUrl: api.url, mode: 'passthrough' });
  const exchange = await startToolServer({ issuer: auth.issuer, invoicesUrl: api.url, mode: 'exchange' });
  try {
    // (a) passthrough, and the API skips the audience check: the token issued for the tool server is accepted
    const t1 = await userTokenFor(auth.issuer, passToNaive.url);
    const a = await callTool(passToNaive, t1, 'list_invoices');
    const aLog = lastLog(naiveApi);
    // (b) passthrough, and the API checks the audience: refused
    const t2 = await userTokenFor(auth.issuer, passToApi.url);
    const b = await callTool(passToApi, t2, 'list_invoices');
    const bLog = lastLog(api);
    // (c) exchange: a new token, issued for the API, naming the agent
    const t3 = await userTokenFor(auth.issuer, exchange.url);
    const c = await callTool(exchange, t3, 'list_invoices');
    const cLog = lastLog(api);
    return {
      a: { tokenAud: claimsOf(t1).aud, apiUrl: naiveApi.url, status: a.downstream_status, log: aLog },
      b: { tokenAud: claimsOf(t2).aud, apiUrl: api.url, status: b.downstream_status, error: b.downstream?.error_description, log: bLog },
      c: { issued: exchange.lastIssued(), apiUrl: api.url, status: c.downstream_status, log: cLog },
    };
  } finally {
    await closeAll(auth, naiveApi, api, passToNaive, passToApi, exchange);
  }
}
