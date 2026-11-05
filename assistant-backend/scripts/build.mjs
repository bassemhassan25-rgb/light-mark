import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
await fs.mkdir(path.join(root,'dist/server'),{recursive:true});
await build({entryPoints:[path.join(root,'src/worker.mjs')],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:path.join(root,'dist/server/index.js'),minify:false,legalComments:'eof'});
await fs.cp(path.join(root,'migrations'),path.join(root,'dist/migrations'),{recursive:true});
console.log('Built the standalone assistant service; no deployment performed.');
