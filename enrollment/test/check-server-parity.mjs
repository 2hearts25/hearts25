// Frontend / backend parity: what families are shown by the BUILT website must be what submit-enrollment records and hashes.
// Run after `node build.mjs`:  node enrollment/test/check-server-parity.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const server = 'supabase/functions/submit-enrollment/', site = 'dist/assets/enrollment/';
const generated = f => { const s = read(server + f); return JSON.parse(s.slice(s.indexOf('export default ') + 15, s.lastIndexOf(' as any;'))); };
const leaves = o => (o && typeof o === 'object' ? Object.values(o).reduce((n, v) => n + leaves(v), 0) : 1);

const all = generated('i18n.gen.ts');
for (const l of ['en', 'es', 'fr', 'ar', 'sw']) {
  const shown = JSON.parse(read(site + 'i18n/' + l + '.json'));
  assert.deepEqual(all[l], shown, 'wording differs between website and server: ' + l);
  console.log(`ok ${l}: ${leaves(shown)} website values identical in the server dictionary`);
}
assert.deepEqual(generated('en.gen.ts'), all.en); console.log('ok English source used for PDFs matches');

// Shared modules: the website serves them as .js and the function imports the .mjs copy.
const norm = s => s.replace(/\r\n/g, '\n').replace(/\.mjs(['"])/g, '.js$1');
for (const m of ['ack-wording', 'core', 'agreements', 'evidence', 'file-check', 'financial']) {
  assert.equal(norm(read(server + m + '.mjs')), norm(read(site + m + '.js')), 'module differs: ' + m);
  console.log(`ok module ${m}: website and server copies identical`);
}
console.log('frontend/backend parity passed');
