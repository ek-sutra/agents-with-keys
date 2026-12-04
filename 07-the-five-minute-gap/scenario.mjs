// 07 · The five-minute gap. Turn the agent off. The token it already holds still works, because the API verifies
// JWTs locally — until the token expires (5 minutes here). Then the same API asks the authorization server about
// every token (RFC 7662 introspection), and the agent is refused at once. The cost: one extra call per request.
import { startAuthServer, AGENT, USER } from '../shared/as.mjs';
import { startInvoicesApi } from '../shared/invoices.mjs';
import { startToolServer } from '../shared/tools.mjs';
import { userTokenFor, callTool, direct, closeAll } from '../shared/client.mjs';

export const API_CLIENT = { id: 'api:invoices', secret: 'demo-api-secret' };

async function attempt(verify) {
  const auth = await startAuthServer({
    clients: { [AGENT.id]: { secret: AGENT.secret, scopes: AGENT.scopes }, [API_CLIENT.id]: { secret: API_CLIENT.secret, scopes: [] } },
  });
  const api = await startInvoicesApi({ issuer: auth.issuer, verify, introspector: API_CLIENT });
  // tool servers usually keep a token until it expires; this one does
  const tools = await startToolServer({ issuer: auth.issuer, invoicesUrl: api.url, mode: 'exchange', cache: true });
  try {
    const priya = await userTokenFor(auth.issuer, tools.url);
    const before = await callTool(tools, priya, 'list_invoices');
    const held = tools.lastIssued();
    auth.turnOff(AGENT.id);
    const after = await callTool(tools, priya, 'list_invoices');
    const afterLog = api.logs.at(-1);
    const own = await direct(`${api.url}/invoices`, await userTokenFor(auth.issuer, api.url));
    return {
      before: before.downstream_status,
      after: { status: after.downstream_status, error: after.downstream?.error_description, log: afterLog },
      secondsLeft: held.exp - Math.floor(Date.now() / 1000),
      own: { status: own.status, log: api.logs.at(-1) },
      requests: api.logs.length,
      introspections: auth.stats.introspections,
    };
  } finally {
    await closeAll(auth, api, tools);
  }
}

export async function run() {
  return { jwt: await attempt('jwt'), introspect: await attempt('introspect'), user: USER.sub, agent: AGENT.id };
}
