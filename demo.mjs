// npm run demo — both stories, printed with the API's own log lines.
import { prototype1, prototype2 } from './scenarios.mjs';

const say = (s = '') => console.log(s);
const head = (s) => { say(); say(s); say('─'.repeat(s.length)); };

head('Prototype 1 · Carrying someone else\'s key');
say('The user signs in for the agent\'s tool server. The tool server then calls the invoices API.');
const p1 = await prototype1();

say();
say('(a) The tool server forwards the SAME token (passthrough), and the API skips the audience check.');
say(`    token was issued for: ${p1.a.tokenAud}`);
say(`    sent to:              ${p1.a.apiUrl}`);
say(`    API answered:         ${p1.a.status}  ← accepted a token that was never issued for it`);
say(`    API log:  ${p1.a.log}`);
say('    The log blames the user directly. Nothing says an agent or a tool server was involved.');

say();
say('(b) Same passthrough, but the API checks the audience (jose: audience = its own URL).');
say(`    API answered:         ${p1.b.status}  "${p1.b.error}"`);
say(`    API log:  ${p1.b.log}`);

say();
say('(c) The tool server exchanges the user\'s token, plus the agent\'s own, for a NEW token issued for the API.');
say(`    new token aud:        ${p1.c.issued.aud}`);
say(`    sub / act:            ${p1.c.issued.sub} / ${p1.c.issued.act?.sub}`);
say(`    API answered:         ${p1.c.status}`);
say(`    API log:  ${p1.c.log}`);

head('Prototype 2 · Who did that — the agent or the person?');
const p2 = await prototype2();
say('The exchanged token names both:');
say(`    { "sub": "${p2.issued.sub}", "act": { "sub": "${p2.issued.act.sub}" }, "aud": "${p2.issued.aud}", "scope": "${p2.issued.scope}" }`);

say();
say('The agent lists invoices:');
say(`    API answered:  ${p2.read.status}`);
say(`    API log:  ${p2.read.log}`);

say();
say('The agent tries to delete invoice 8812:');
say(`    API answered:  ${p2.del.status}  "${p2.del.error}"  ← the agent was only ever given invoices:read`);
say(`    API log:  ${p2.del.log}`);

say();
say(`${p2.user} herself has: ${p2.own.scope}. With her own token she deletes invoice 8813:`);
say(`    API answered:  ${p2.own.deleteStatus}`);
say(`    API log:  ${p2.own.log}`);

say();
say(`Turn the agent off (${p2.agent}):`);
say(`    agent's next call:  ${p2.off.status}  "${p2.off.error}"  (it never reached the API: ${!p2.off.reachedApi})`);
say(`    ${p2.user}'s own call:  ${p2.off.ownStatus}`);
say(`    API log:  ${p2.off.ownLog}`);
say();
say('Note: a token already issued stays valid until it expires (5 minutes here). Turning an agent off stops new');
say('tokens; short lifetimes do the rest. This is a demo authorization server, not a production one.');
say();
