// npm run demo 03
import { run } from './scenario.mjs';
import { say, head, logLine } from '../shared/print.mjs';

head('03 · Whose invoices can your agent see?');
say('The invoices API holds two customers\' invoices. priya@company.com works at company.com.');
say('The agent lists invoices three ways.');
const r = await run();
const show = (label, x, note) => {
  say();
  say(label);
  say(`    token:         sub=${x.claims.sub}  act=${x.claims.act?.sub ?? '-'}  client_id=${x.claims.client_id}`);
  say(`    API answered:  ${x.status}, ${x.count} invoices from ${x.customers.join(' + ')}${note ? `  ← ${note}` : ''}`);
  logLine(x.log);
};
show('(a) As a service (client credentials): the agent signs in as itself.', r.service, 'every customer\'s invoices');
show('(b) As the user (impersonation): token exchange with no actor.', r.impersonation, 'right invoices, wrong record');
say('    The log says Priya did it. Only client_id — if anyone logs it — hints that an agent was there.');
show('(c) As both (delegation): token exchange with the agent as the actor.', r.delegation);
say('    Priya\'s invoices only, and the log names the agent.');
say();
