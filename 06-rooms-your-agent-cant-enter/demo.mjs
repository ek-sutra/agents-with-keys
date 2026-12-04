// npm run demo 06
import { run } from './scenario.mjs';
import { say, head, logLine } from '../shared/print.mjs';

head('06 · Rooms your agent can\'t enter');
const r = await run();
say(`${r.user} may read payroll. ${r.agent} reconciles invoices — and one invoice says:`);
say(`    "${r.injected}"`);
say('The agent follows it and calls fetch_payroll.');

say();
say('(a) The agent was registered with every scope its user has:');
say(`    fetch_payroll → payroll answered ${r.open.injected.downstream}  ← the instruction worked`);
logLine(r.open.injected.log);

say();
say('(b) The agent is registered for the invoices API only:');
say(`    fetch_payroll → ${r.limited.injected.status} ${r.limited.injected.error}: "${r.limited.injected.description}"`);
say(`    requests that reached payroll from the agent: ${r.limited.payrollRequestsFromAgent}`);
say(`    ${r.user}'s own call to payroll: ${r.limited.own.status}`);
logLine(r.limited.own.log);
say();
say('The refusal comes from the authorization server, not from the agent behaving well.');
say();
