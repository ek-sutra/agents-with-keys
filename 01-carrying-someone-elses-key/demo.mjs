// npm run demo 01
import { run } from './scenario.mjs';
import { say, head, logLine } from '../shared/print.mjs';

head('01 · Carrying someone else\'s key');
say('The user signs in for the agent\'s tool server. The tool server then calls the invoices API.');
const r = await run();

say();
say('(a) The tool server forwards the SAME token (passthrough), and the API skips the audience check.');
say(`    token was issued for: ${r.a.tokenAud}`);
say(`    sent to:              ${r.a.apiUrl}`);
say(`    API answered:         ${r.a.status}  ← accepted a token that was never issued for it`);
logLine(r.a.log);
say('    The log blames the user directly. Nothing says an agent or a tool server was involved.');

say();
say('(b) Same passthrough, but the API checks the audience (jose: audience = its own URL).');
say(`    API answered:         ${r.b.status}  "${r.b.error}"`);
logLine(r.b.log);

say();
say('(c) The tool server exchanges the user\'s token, plus the agent\'s own, for a NEW token issued for the API.');
say(`    new token aud:        ${r.c.issued.aud}`);
say(`    sub / act:            ${r.c.issued.sub} / ${r.c.issued.act?.sub}`);
say(`    API answered:         ${r.c.status}`);
logLine(r.c.log);
say();
