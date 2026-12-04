// 03 · Whose invoices can your agent see? The same "list invoices" call, three ways: the agent as a service, the
// agent impersonating the user, and the agent acting for the user (delegation).
import { startAuthServer, AGENT, USER } from '../shared/as.mjs';
import { startInvoicesApi } from '../shared/invoices.mjs';
import { userTokenFor, tokenRequest, direct, claimsOf, lastLog, closeAll } from '../shared/client.mjs';

const EXCHANGE = 'urn:ietf:params:oauth:grant-type:token-exchange';
const ACCESS_TOKEN = 'urn:ietf:params:oauth:token-type:access_token';
const AGENT_APP = 'urn:demo:agent-app';   // where the user signed in: the agent's own app

export async function run() {
  const auth = await startAuthServer();
  const api = await startInvoicesApi({ issuer: auth.issuer });
  const see = async (token) => {
    const r = await direct(`${api.url}/invoices`, token);
    const invoices = r.body?.invoices ?? [];
    return { status: r.status, count: invoices.length, customers: [...new Set(invoices.map((i) => i.customer))].sort(), claims: claimsOf(token), log: lastLog(api) };
  };
  try {
    const priya = await userTokenFor(auth.issuer, AGENT_APP);

    // (a) as a service: the agent signs in as itself — and the API sees no user at all
    const svc = await tokenRequest(auth.issuer, { grant_type: 'client_credentials', client_id: AGENT.id, client_secret: AGENT.secret, resource: api.url });
    const service = await see(svc.access_token);

    // (b) as the user (impersonation): exchange with no actor token — the new token names only Priya
    const imp = await tokenRequest(auth.issuer, {
      grant_type: EXCHANGE, resource: api.url, client_id: AGENT.id, client_secret: AGENT.secret,
      subject_token: priya, subject_token_type: ACCESS_TOKEN,
    });
    const impersonation = await see(imp.access_token);

    // (c) as both (delegation): exchange with the agent's own token as the actor — sub = Priya, act = the agent
    const actor = await tokenRequest(auth.issuer, { grant_type: 'client_credentials', client_id: AGENT.id, client_secret: AGENT.secret, resource: auth.issuer });
    const del = await tokenRequest(auth.issuer, {
      grant_type: EXCHANGE, resource: api.url,
      subject_token: priya, subject_token_type: ACCESS_TOKEN,
      actor_token: actor.access_token, actor_token_type: ACCESS_TOKEN,
    });
    const delegation = await see(del.access_token);

    return { service, impersonation, delegation, user: USER.sub, agent: AGENT.id };
  } finally {
    await closeAll(auth, api);
  }
}
