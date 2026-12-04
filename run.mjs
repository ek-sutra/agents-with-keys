// npm run demo [NN] — run one prototype's demo (01–08), or every demo in order.
import { readdir } from 'node:fs/promises';

const want = process.argv[2];
const folders = (await readdir(new URL('.', import.meta.url), { withFileTypes: true }))
  .filter((d) => d.isDirectory() && /^\d\d-/.test(d.name)).map((d) => d.name).sort();
const chosen = want ? folders.filter((f) => f.startsWith(want.padStart(2, '0'))) : folders;
if (!chosen.length) {
  console.error(`No prototype "${want}". Choose one of: ${folders.map((f) => f.slice(0, 2)).join(' ')}`);
  process.exit(1);
}
for (const f of chosen) await import(`./${f}/demo.mjs`);
