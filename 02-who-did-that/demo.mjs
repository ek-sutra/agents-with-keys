// npm run demo 02
import { run } from './scenario.mjs';
import { say, head, logLine } from '../shared/print.mjs';

head('02 · Who did that — the agent or the person?');
const r = await run();
say('The exchanged token names both:');
say(`    { "sub": "${r.issued.sub}", "act": { "sub": "${r.issued.act.sub}" }, "aud": "${r.issued.aud}", "scope": "${r.issued.scope}" }`);

say();
say('The agent lists invoices:');
say(`    API answered:  ${r.read.status}`);
logLine(r.read.log);

say();
say('The agent tries to delete invoice 8812:');
say(`    API answered:  ${r.del.status}  "${r.del.error}"  ← the agent was only ever given invoices:read`);
logLine(r.del.log);

say();
say(`${r.user} herself has: ${r.own.scope}. With her own token she deletes invoice 8813:`);
say(`    API answered:  ${r.own.deleteStatus}`);
logLine(r.own.log);

say();
say(`Turn the agent off (${r.agent}):`);
say(`    agent's next call:  ${r.off.status}  "${r.off.error}"  (it never reached the API: ${!r.off.reachedApi})`);
say(`    ${r.user}'s own call:  ${r.off.ownStatus}`);
logLine(r.off.ownLog);
say();
say('Note: a token already issued stays valid until it expires (5 minutes here). Turning an agent off stops new');
say('tokens; short lifetimes do the rest — and 07 shows the gap that leaves.');
say();
