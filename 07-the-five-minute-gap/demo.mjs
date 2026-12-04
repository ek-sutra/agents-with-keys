// npm run demo 07
import { run } from './scenario.mjs';
import { say, head, logLine } from '../shared/print.mjs';

head('07 · The five-minute gap');
const r = await run();
say(`${r.agent} lists invoices for ${r.user}, and its tool server keeps the token. Then the agent is turned off.`);

say();
say('(a) The API verifies each JWT locally:');
say(`    before: ${r.jwt.before}   after turning it off: ${r.jwt.after.status}  ← still in, for about ${r.jwt.secondsLeft} more seconds`);
logLine(r.jwt.after.log);
say(`    introspection calls: ${r.jwt.introspections} for ${r.jwt.requests} requests`);

say();
say('(b) The API asks the authorization server about every token (RFC 7662 introspection):');
say(`    before: ${r.introspect.before}   after turning it off: ${r.introspect.after.status}  "${r.introspect.after.error}"`);
logLine(r.introspect.after.log);
say(`    ${r.user}'s own call: ${r.introspect.own.status}`);
say(`    introspection calls: ${r.introspect.introspections} for ${r.introspect.requests} requests  ← the cost`);
say();
