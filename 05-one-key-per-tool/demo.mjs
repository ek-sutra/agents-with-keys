// npm run demo 05
import { run } from './scenario.mjs';
import { say, head, logLine } from '../shared/print.mjs';

head('05 · One key per tool');
const r = await run();
say(`${r.agent} has three tools: list_invoices, pay_invoice, delete_invoice. It acts for ${r.user}.`);
const show = (label, d, note) => {
  say();
  say(label);
  say(`    list_invoices ran with scope:  ${d.list.scope}`);
  say(`    pay_invoice ran with scope:    ${d.pay.scope}`);
  say(`    The list token leaks, and someone pays invoice 8811 with it: ${d.leaked.status}${d.leaked.error ? `  "${d.leaked.error}"` : ''}${note ? `  ← ${note}` : ''}`);
  logLine(d.leaked.log);
};
show('(a) One broad token, asked for once and cached:', r.broad, 'a read tool\'s key paid an invoice');
show('(b) One token per tool, each with only the scope it needs:', r.perTool);
say();
