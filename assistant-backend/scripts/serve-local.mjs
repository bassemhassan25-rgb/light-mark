import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { Readable } from 'node:stream';
import { database } from './sqlite.mjs';
import { random, digest } from '../src/auth.mjs';
import service from '../src/worker.mjs';

const backend=path.resolve(import.meta.dirname,'..'),root=path.resolve(backend,'..'),state=path.join(backend,'.local');
await fs.mkdir(state,{recursive:true,mode:0o700});
let secrets;
try{secrets=JSON.parse(await fs.readFile(path.join(state,'secrets.json'),'utf8'));}
catch(error){if(error.code!=='ENOENT')throw error;secrets={sessionSecret:random(48),encryptionKey:random(32),adminAccessCode:random(32)};await fs.writeFile(path.join(state,'secrets.json'),JSON.stringify(secrets,null,2),{mode:0o600});}
const db=database(path.join(state,'requests.sqlite'));
db.raw.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
for(const filename of (await fs.readdir(path.join(backend,'migrations'))).sort())if(filename.endsWith('.sql')&&!db.raw.prepare('SELECT name FROM local_migrations WHERE name = ?').get(filename)){
  db.raw.exec('BEGIN');try{db.raw.exec(await fs.readFile(path.join(backend,'migrations',filename),'utf8'));db.raw.prepare('INSERT INTO local_migrations (name) VALUES (?)').run(filename);db.raw.exec('COMMIT');}catch(error){db.raw.exec('ROLLBACK');throw error;}
}
const staticPort=Number(process.env.BASMAT_STATIC_PORT||8086),apiPort=Number(process.env.BASMAT_API_PORT||8787);
const env={DB:db,SESSION_SECRET:secrets.sessionSecret,DATA_ENCRYPTION_KEY:secrets.encryptionKey,ADMIN_TOKEN_HASH:await digest(secrets.adminAccessCode),ALLOWED_ORIGINS:`http://127.0.0.1:${staticPort},http://localhost:${staticPort}`,OPENAI_API_KEY:process.env.OPENAI_API_KEY||''};
const api=http.createServer(async(req,res)=>{
  try{
    const chunks=[];let length=0;for await(const chunk of req){length+=chunk.length;if(length>65536){res.writeHead(413,{'Content-Type':'application/json'});res.end(JSON.stringify({message:'الطلب أطول من المسموح.'}));return;}chunks.push(chunk);}
    const headers=new Headers();for(const[key,value]of Object.entries(req.headers))if(value!==undefined)headers.set(key,Array.isArray(value)?value.join(','):value);
    headers.set('CF-Connecting-IP',req.socket.remoteAddress||'local');
    const request=new Request(`http://127.0.0.1:${apiPort}${req.url}`,{method:req.method,headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
    const response=await service.fetch(request,env);const outHeaders={};response.headers.forEach((value,key)=>{outHeaders[key]=value;});res.writeHead(response.status,outHeaders);
    if(req.method==='HEAD'||!response.body)res.end();else Readable.fromWeb(response.body).pipe(res);
  }catch{if(!res.headersSent)res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({message:'الخدمة غير متاحة الآن.'}));}
});
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.mp4':'video/mp4','.glb':'model/gltf-binary','.wasm':'application/wasm','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
const website=http.createServer(async(req,res)=>{
  try{
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    let url;try{url=decodeURIComponent(new URL(req.url,`http://127.0.0.1:${staticPort}`).pathname);}catch{res.writeHead(400);res.end();return;}
    if(url==='/')url='/index.html';
    if(!(/^\/(index\.html|styles\.css|app\.js|content\.js)$/.test(url)||url.startsWith('/assets/'))||/(^|\/)\./.test(url)||url.includes('\\')||url.includes('\0')){res.writeHead(404);res.end('Not found');return;}
    const file=path.resolve(root,'.'+url);if(!file.startsWith(root+path.sep)){res.writeHead(404);res.end();return;}
    const stat=await fs.stat(file);if(!stat.isFile())throw new Error();
    const headers={'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':stat.size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'};
    const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    if(range){const start=Number(range[1]),end=Math.min(range[2]?Number(range[2]):stat.size-1,stat.size-1);if(start>end||start>=stat.size){res.writeHead(416,{'Content-Range':`bytes */${stat.size}`});res.end();return;}res.writeHead(206,{...headers,'Content-Range':`bytes ${start}-${end}/${stat.size}`,'Content-Length':end-start+1});if(req.method==='HEAD')res.end();else createReadStream(file,{start,end}).pipe(res);return;}
    res.writeHead(200,headers);if(req.method==='HEAD')res.end();else createReadStream(file).pipe(res);
  }catch{res.writeHead(404);res.end('Not found');}
});
await Promise.all([new Promise(resolve=>api.listen(apiPort,'127.0.0.1',resolve)),new Promise(resolve=>website.listen(staticPort,'127.0.0.1',resolve))]);
console.log(`Website preview: http://127.0.0.1:${staticPort}/`);
console.log(`Private administration: http://127.0.0.1:${apiPort}/admin/`);
console.log('Local only. The administration access code is stored in the ignored .local/secrets.json file. No credentials were printed.');
let closing=false;function stop(){if(closing)return;closing=true;website.close();api.close();setTimeout(()=>{db.raw.close();process.exit(0);},100).unref();}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
