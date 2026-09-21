// Local-only isolated prototype: no env, auth cookies, database or mutations.
import http from 'node:http';
import { readFile,readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
const dir=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(dir,'../..');
let fontCSS='';
for(const name of await readdir(path.join(root,'.next/static/css'))){if(!name.endsWith('.css'))continue;const css=await readFile(path.join(root,'.next/static/css',name),'utf8');fontCSS+=(css.match(/@font-face\{[^}]*Kanit[^}]*\}/g)||[]).join('\n').replace(/font-family:[^;]+/g,"font-family:PrototypeKanit").replaceAll('../media/','/media/');}
const compiled=await postcss([tailwind({base:dir})]).process(await readFile(path.join(dir,'style.css'),'utf8'),{from:path.join(dir,'style.css')});
const files=new Map([['/components',[path.join(dir,'components.html'),'text/html; charset=utf-8']],['/components.js',[path.join(dir,'components.js'),'text/javascript; charset=utf-8']],['/',[path.join(dir,'index.html'),'text/html; charset=utf-8']],['/app.js',[path.join(dir,'app.js'),'text/javascript; charset=utf-8']],['/logo.png',[path.join(root,'public/ncss-logo.png'),'image/png']]]);
http.createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(req.method!=='GET'){res.writeHead(405);res.end();return;}res.setHeader('Cache-Control','no-store');if(p==='/style.css'){res.setHeader('Content-Type','text/css');res.end(fontCSS+compiled.css);return;}let entry=files.get(p);if(/^\/media\/[a-zA-Z0-9_.-]+\.woff2$/.test(p))entry=[path.join(root,'.next/static',p),'font/woff2'];if(!entry){res.writeHead(404);res.end('Not found');return;}res.setHeader('Content-Type',entry[1]);res.end(await readFile(entry[0]));}catch{res.writeHead(500);res.end('Prototype asset unavailable');}}).listen(3100,'127.0.0.1',()=>console.log('Campus Workspace B: http://127.0.0.1:3100 (mock data only)'));
