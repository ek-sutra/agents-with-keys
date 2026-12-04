// 02 · Who did that — the agent or the person? The token names both; the agent gets less than the person; the agent
// can be turned off without locking the person out.
import { startAuthServer, AGENT, USER } from '../shared/as.mjs';
import { startInvoicesApi } from '../shared/invoices.mjs';
import { startToolServer } from '../shared/tools.mjs';
import { userTokenFor, callTool, direct, claimsOf, lastLog, closeAll } from '../shared/client.mjs';

export async function run() {
  const auth = await startAuthServer();
  const api = await startInvoicesApi({ issuer: auth.issuer });
  const tools = await startToolServer({ issuer: auth.issuer, invoicesUrl: api.url, mode: 'exchange' });
  try {
    const forTools = await userTokenFor(auth.issuer, tools.url);
    const read = await callTool(tools, forTools, 'list_invoices');
    const issued = tools.lastIssued();
    const readLog = lastLog(api);

    const del = await callTool(tools, forTools, 'delete_invoice', { id: '8812' });
    const delLog = lastLog(api);

    // Priya herself, with her own token for the API, may delete: the limit is on the agent, not on her
    const own = await userTokenFor(auth.issuer, api.url);
    const ownClaims = claimsOf(own);
    const ownDelete = await direct(`${api.url}/invoices/8813`, own, 'DELETE');
    const ownDeleteLog = lastLog(api);

    // turn the agent off: no new tokens for it; Priya's own access is untouched
    auth.turnOff(AGENT.id);
    const logsBefore = api.logs.length;
    const afterOff = await callTool(tools, forTools, 'list_invoices');
    const reachedApi = api.logs.length > logsBefore;
    const ownStill = await direct(`${api.url}/invoices`, own);
    const ownStillLog = lastLog(api);

    return {
      issued, read: { status: read.downstream_status, log: readLog },
      del: { status: del.downstream_status, error: del.downstream?.error_description, log: delLog },
      own: { scope: ownClaims.scope, deleteStatus: ownDelete.status, log: ownDeleteLog },
      off: { status: afterOff.status, error: afterOff.error_description, reachedApi, ownStatus: ownStill.status, ownLog: ownStillLog },
      user: USER.sub, agent: AGENT.id,
    };
  } finally {
    await closeAll(auth, api, tools);
  }
}
