// 05 · One key per tool. A tool server with three tools — list, pay, delete. The bug: it asks once for every scope
// and caches one broad token, so the token behind "list invoices" can also pay. The fix: each tool exchanges for
// only the scope it needs.
import { startAuthServer } from '../shared/as.mjs';
import { startInvoicesApi } from '../shared/invoices.mjs';
import { startToolServer } from '../shared/tools.mjs';
import { userTokenFor, callTool, direct, closeAll } from '../shared/client.mjs';

export const USER = 'priya@company.com';
export const AGENT = { id: 'agent:payables', secret: 'demo-secret', scopes: ['invoices:read', 'invoices:pay', 'invoices:write'] };

async function day(mode) {
  const auth = await startAuthServer({
    users: { [USER]: ['invoices:read', 'invoices:pay', 'invoices:write'] },
    clients: { [AGENT.id]: { secret: AGENT.secret, scopes: AGENT.scopes } },
  });
  const api = await startInvoicesApi({ issuer: auth.issuer });
  const tools = await startToolServer({ issuer: auth.issuer, invoicesUrl: api.url, mode: 'exchange', agent: AGENT, scopes: mode });
  try {
    const priya = await userTokenFor(auth.issuer, tools.url);
    const list = await callTool(tools, priya, 'list_invoices');
    const listToken = tools.lastToken();
    const listScope = tools.lastIssued().scope;
    // the token behind "list invoices" leaks — into a log, a trace, a third-party call — and someone tries to pay with it
    const leaked = await direct(`${api.url}/invoices/8811/pay`, listToken, 'POST');
    const leakedLog = api.logs.at(-1);
    const pay = await callTool(tools, priya, 'pay_invoice', { id: '8812' });
    const payScope = tools.lastIssued().scope;
    return { list: { status: list.downstream_status, scope: listScope }, leaked: { status: leaked.status, error: leaked.body?.error_description, log: leakedLog }, pay: { status: pay.downstream_status, scope: payScope }, calls: tools.calls };
  } finally {
    await closeAll(auth, api, tools);
  }
}

export async function run() {
  return { broad: await day('broad'), perTool: await day('per-tool'), user: USER, agent: AGENT.id };
}
