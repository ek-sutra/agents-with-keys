// What the user and the agent do from outside: get a token, call a tool, call an API directly.
export async function userTokenFor(issuer, resource, { user, scope } = {}) {
  const params = { grant_type: 'urn:demo:user-login', resource };
  if (user) params.user = user;
  if (scope) params.scope = scope;
  const r = await fetch(`${issuer}/token`, { method: 'POST', body: new URLSearchParams(params) });
  return (await r.json()).access_token;
}

export async function tokenRequest(issuer, params) {
  const r = await fetch(`${issuer}/token`, { method: 'POST', body: new URLSearchParams(params) });
  return { status: r.status, ...(await r.json()) };
}

export async function callTool(tools, token, tool, body = {}) {
  const r = await fetch(`${tools.url}/tools/${tool}`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  return { status: r.status, ...(await r.json()) };
}

export async function direct(url, token, method = 'GET') {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const r = await fetch(url, { method, headers });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : null, wwwAuthenticate: r.headers.get('www-authenticate') };
}

export const claimsOf = (jwt) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString());
export const lastLog = (api) => api.logs.at(-1);
export const closeAll = (...servers) => Promise.all(servers.filter(Boolean).map((s) => s.close()));
