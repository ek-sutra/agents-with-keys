// 04 · Where does your agent get its key? The agent knows only the API's address. It follows the API's 401 to the
// API's protected-resource metadata (RFC 9728), then to the authorization server's metadata (RFC 8414), and asks for
// a token for that API by name (RFC 8707 `resource`). Then two shortcuts that fail.
import { startAuthServer, AGENT } from '../shared/as.mjs';
import { startInvoicesApi } from '../shared/invoices.mjs';
import { userTokenFor, tokenRequest, direct, lastLog, closeAll } from '../shared/client.mjs';

const EXCHANGE = 'urn:ietf:params:oauth:grant-type:token-exchange';
const ACCESS_TOKEN = 'urn:ietf:params:oauth:token-type:access_token';
const AGENT_APP = 'urn:demo:agent-app';

// the agent's delegated token: the user's token plus its own, exchanged for a token for `resource`
async function delegatedToken(issuer, userToken, resource) {
  const actor = await tokenRequest(issuer, { grant_type: 'client_credentials', client_id: AGENT.id, client_secret: AGENT.secret, resource: issuer });
  const t = await tokenRequest(issuer, {
    grant_type: EXCHANGE, resource,
    subject_token: userToken, subject_token_type: ACCESS_TOKEN,
    actor_token: actor.access_token, actor_token_type: ACCESS_TOKEN,
  });
  return t.access_token;
}

export async function run() {
  const auth = await startAuthServer();
  const oldAuth = await startAuthServer();   // the authorization server the agent's config still names
  const api = await startInvoicesApi({ issuer: auth.issuer });
  try {
    const steps = [];
    // 1. call with no token: 401, and the header says where to look
    const first = await direct(`${api.url}/invoices`);
    const metaUrl = first.wwwAuthenticate?.match(/resource_metadata="([^"]+)"/)?.[1];
    steps.push({ step: 'call with no token', status: first.status, header: first.wwwAuthenticate, log: lastLog(api) });
    // 2. the API's protected-resource metadata names its authorization server
    const meta = (await direct(metaUrl)).body;
    steps.push({ step: 'protected-resource metadata', url: metaUrl, resource: meta.resource, authorization_servers: meta.authorization_servers });
    // 3. that authorization server's own metadata gives the token endpoint
    const asMeta = (await direct(`${meta.authorization_servers[0]}/.well-known/oauth-authorization-server`)).body;
    steps.push({ step: 'authorization server metadata', issuer: asMeta.issuer, token_endpoint: asMeta.token_endpoint });
    // 4. a token for this API, by name; 5. the call
    const userToken = await userTokenFor(asMeta.issuer, AGENT_APP);
    const token = await delegatedToken(asMeta.issuer, userToken, meta.resource);
    const ok = await direct(`${api.url}/invoices`, token);
    steps.push({ step: 'call with a token for this API', status: ok.status, log: lastLog(api) });

    // shortcut 1: a hard-coded authorization server (the one in the agent's config, not the one the API names)
    const oldUser = await userTokenFor(oldAuth.issuer, AGENT_APP);
    const fromOld = await delegatedToken(oldAuth.issuer, oldUser, api.url);
    const hardCoded = await direct(`${api.url}/invoices`, fromOld);
    // shortcut 2: the right authorization server, but a token asked for the wrong resource (the agent's own app)
    const wrong = await delegatedToken(auth.issuer, userToken, AGENT_APP);
    const wrongResource = await direct(`${api.url}/invoices`, wrong);

    return {
      steps, apiUrl: api.url, issuer: auth.issuer, oldIssuer: oldAuth.issuer,
      hardCoded: { status: hardCoded.status, error: hardCoded.body?.error_description },
      wrongResource: { status: wrongResource.status, error: wrongResource.body?.error_description, log: lastLog(api) },
    };
  } finally {
    await closeAll(auth, oldAuth, api);
  }
}
