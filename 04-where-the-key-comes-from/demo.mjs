// npm run demo 04
import { run } from './scenario.mjs';
import { say, head, logLine } from '../shared/print.mjs';

head('04 · Where does your agent get its key?');
say('The agent knows one thing: the invoices API\'s address. Everything else it finds by asking.');
const r = await run();
const [s1, s2, s3, s4] = r.steps;
say();
say(`1. Call with no token → ${s1.status}`);
say(`    WWW-Authenticate: ${s1.header}`);
say(`2. Read the API's protected-resource metadata (RFC 9728)`);
say(`    resource: ${s2.resource}   authorization_servers: ${s2.authorization_servers.join(', ')}`);
say(`3. Read that authorization server's metadata (RFC 8414)`);
say(`    token_endpoint: ${s3.token_endpoint}`);
say(`4. Ask for a token with resource = ${s2.resource} (RFC 8707), then call → ${s4.status}`);
logLine(s4.log);

say();
say('Two shortcuts that fail:');
say(`(a) A hard-coded authorization server (${r.oldIssuer}, not the one the API names):`);
say(`    API answered:  ${r.hardCoded.status}  "${r.hardCoded.error}"  ← signed by a server this API doesn't trust`);
say('(b) The right authorization server, but a token asked for the wrong resource (the agent\'s own app):');
say(`    API answered:  ${r.wrongResource.status}  "${r.wrongResource.error}"`);
logLine(r.wrongResource.log);
say();
