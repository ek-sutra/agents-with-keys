// 08 · What did the agent do for Priya? The same morning of work, recorded twice: once by an API whose tokens name
// the agent (token exchange), once by an API that receives the user's own token (passthrough). Then the three
// questions a customer's security team asks, as queries over each log.
import { startAuthServer } from '../shared/as.mjs';
import { startInvoicesApi } from '../shared/invoices.mjs';
import { startToolServer } from '../shared/tools.mjs';
import { userTokenFor, callTool, direct, closeAll } from '../shared/client.mjs';

export const USER = 'priya@company.com';
export const RECONCILER = { id: 'agent:invoice-reconciler', secret: 'demo-secret' };
export const PAYABLES = { id: 'agent:payables', secret: 'demo-secret-2' };

// The three questions. Each is a filter over the API's records (sub, act, client_id, scope, aud, method, path, status).
export const QUESTIONS = {
  'What did agent:invoice-reconciler do for Priya?': (r) => r.sub === USER && r.act === RECONCILER.id,
  'Did any agent change anything?': (r) => r.act !== null && r.method !== 'GET' && r.status < 300,
  'Which calls were Priya alone?': (r) => r.sub === USER && r.act === null,
};

async function morning(mode) {
  const auth = await startAuthServer({
    users: { [USER]: ['invoices:read', 'invoices:write', 'invoices:pay'] },
    clients: {
      [RECONCILER.id]: { secret: RECONCILER.secret, scopes: ['invoices:read'] },
      [PAYABLES.id]: { secret: PAYABLES.secret, scopes: ['invoices:read', 'invoices:pay'] },
    },
  });
  // passthrough needs an API that skips the audience check — otherwise it would refuse every forwarded token
  const api = await startInvoicesApi({ issuer: auth.issuer, naive: mode === 'passthrough' });
  const reconciler = await startToolServer({ issuer: auth.issuer, invoicesUrl: api.url, mode, agent: RECONCILER });
  const payables = await startToolServer({ issuer: auth.issuer, invoicesUrl: api.url, mode, agent: PAYABLES });
  try {
    const forReconciler = await userTokenFor(auth.issuer, reconciler.url);
    const forPayables = await userTokenFor(auth.issuer, payables.url);
    const own = await userTokenFor(auth.issuer, api.url);
    await callTool(reconciler, forReconciler, 'list_invoices');            // the reconciler reads
    await callTool(reconciler, forReconciler, 'delete_invoice', { id: '8812' }); // and tries to delete
    await callTool(payables, forPayables, 'pay_invoice', { id: '8811' });   // the payables agent pays one
    await direct(`${api.url}/invoices`, own);                               // Priya looks herself
    await direct(`${api.url}/invoices/8813`, own, 'DELETE');                // and deletes one
    const answers = Object.fromEntries(Object.entries(QUESTIONS).map(([q, f]) => [q, api.records.filter(f)]));
    return { lines: [...api.logs], records: api.records, answers };
  } finally {
    await closeAll(auth, api, reconciler, payables);
  }
}

export async function run() {
  return { exchange: await morning('exchange'), passthrough: await morning('passthrough') };
}
