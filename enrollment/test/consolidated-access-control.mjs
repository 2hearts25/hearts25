import {readFileSync} from 'node:fs';
import {startPg} from './pg-local.mjs';

const {db,stop}=await startPg();
try {
  const source = readFileSync(new URL('../../supabase/tests/access-control.sql', import.meta.url), 'utf8');
  const vars = {};
  const substitute = sql => sql.replace(/:'#?([a-z_0-9]+)'/gi, (_, name) => {
    if (!Object.hasOwn(vars, name)) throw new Error('Unknown fixture variable ' + name);
    return "'" + String(vars[name]).replaceAll("'", "''") + "'";
  });
  let batch = [];
  for (const line of source.split(/\r?\n/)) {
    if (line.startsWith('\\set ')) continue;
    if (!line.endsWith('\\gset')) { batch.push(line); continue; }
    await db.exec(substitute(batch.join('\n')));
    batch = [];
    const {rows} = await db.query(substitute(line.slice(0,-5)));
    if (rows.length !== 1) throw new Error('Expected one variable row');
    Object.assign(vars, rows[0]);
  }
  await db.exec(substitute(batch.join('\n')));
  console.log('PASS existing enrollment access-control SQL, including cross-family isolation and financial RPC restrictions');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {await stop();}
