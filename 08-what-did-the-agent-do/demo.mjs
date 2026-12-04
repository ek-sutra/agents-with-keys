// npm run demo 08
import { run } from './scenario.mjs';
import { say, head } from '../shared/print.mjs';

head('08 · What did the agent do for Priya?');
const r = await run();
say('One morning: the reconciler lists invoices and tries a delete, the payables agent pays one, Priya deletes one.');

const show = (label, m) => {
  say();
  say(label);
  for (const line of m.lines) say(`    ${line}`);
  for (const [q, rows] of Object.entries(m.answers)) {
    say(`  ${q}  ${rows.length} ${rows.length === 1 ? 'call' : 'calls'}`);
    for (const row of rows) say(`      ${row.method} ${row.path} → ${row.status}`);
  }
};
show('(a) Token exchange — the API\'s log:', r.exchange);
show('(b) Passthrough — the same morning, the API\'s log:', r.passthrough);
say();
say('Same questions, same query. Only the first log can answer them: in the second, every call looks like Priya alone —');
say(`and the reconciler\'s delete went through (${r.passthrough.records[1].status}), because it carried Priya\'s own key.`);
say();
