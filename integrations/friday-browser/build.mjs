import './build-api.mjs';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
await build({entryPoints:[fileURLToPath(new URL('extension/drawing-overlay.mjs',import.meta.url))],outfile:fileURLToPath(new URL('extension/drawing-overlay.js',import.meta.url)),bundle:true,format:'iife',platform:'browser',target:'chrome116',legalComments:'none'});
import fs from 'node:fs';import {createHash} from 'node:crypto';import {deflateSync} from 'node:zlib';
const root=new URL('./',import.meta.url),extension=new URL('extension/',root),vendor=new URL('vendor/',extension);fs.mkdirSync(vendor,{recursive:true});
const workbookBytes=fs.readFileSync(new URL('exceljs.min.js',vendor));
if(createHash('sha256').update(workbookBytes).digest('hex')!=='7e49da68588e250dbb8bba190d2caa8ab3787cc0284bda1d8b2f805c4df742c9')throw Error('Pinned ExcelJS 4.4.0 browser bundle is missing or changed.');
const receipts=[];
for(const file of ['provider-catalog.js','turns.js','content.js','tab-manager.js','provider-icons.js','transfers.js','delivery-lifecycle.js']){
 const bytes=fs.readFileSync(new URL('../browser_harness/extension/'+file,root));fs.writeFileSync(new URL(file,vendor),bytes);receipts.push({file,sha256:createHash('sha256').update(bytes).digest('hex')});
}
for(const file of ['onboarding-client.mjs','direct-model-menu.mjs','request-scheduler.mjs','provider-contract.mjs','interactions.mjs','activity.mjs','tool-discovery.mjs','protocol.mjs','adapter-compatibility.mjs','browser-testing.mjs','file-workflow.mjs','providers.mjs','context.mjs','handoff.mjs','session-store.mjs']){
 const bytes=fs.readFileSync(new URL('../browser_harness/'+file,root));fs.writeFileSync(new URL(file,vendor),bytes);receipts.push({file,sha256:createHash('sha256').update(bytes).digest('hex')});
 if(['activity.mjs','tool-discovery.mjs'].includes(file)){
  const original=bytes.toString();if((original.match(/from 'node:crypto'/g)||[]).length!==1)throw Error('Crypto adapter import changed: '+file);
  fs.writeFileSync(new URL(file.replace('.mjs','.browser.mjs'),vendor),original.replace("from 'node:crypto'","from '../crypto-adapter.mjs'"));
 }
}
// Browser builds retain every algorithm and change platform imports only.
const replacements={
 'protocol':[["'node:crypto'","'../crypto-adapter.mjs'"],["'./providers.mjs'","'./providers.browser.mjs'"]],
 'providers':[["'./extension/provider-catalog.js'","'./provider-catalog.js'"]],
 'context':[["import { digest } from './file-store.mjs';","import { digest, Buffer } from '../context-platform.mjs';"],["'./protocol.mjs'","'./protocol.browser.mjs'"],["'./tool-discovery.mjs'","'./tool-discovery.browser.mjs'"]],
 'handoff':[["'./protocol.mjs'","'./protocol.browser.mjs'"]],
 'session-store':[["'node:fs'","'../no-filesystem.mjs'"],["'node:path'","'../no-filesystem.mjs'"],["'node:crypto'","'../crypto-adapter.mjs'"],["'./protocol.mjs'","'./protocol.browser.mjs'"],["'./providers.mjs'","'./providers.browser.mjs'"]]
};
for(const [name,edits] of Object.entries(replacements)){
 let source=fs.readFileSync(new URL(name+'.mjs',vendor),'utf8');
 for(const [before,after]of edits){if(!source.includes(before))throw Error('Shared platform import changed: '+name+' '+before);source=source.replaceAll(before,after);}
 fs.writeFileSync(new URL(name+'.browser.mjs',vendor),source);
}
fs.writeFileSync(new URL('browser-imports.json',vendor),JSON.stringify(replacements,null,2));
for(const [source,target]of [['assets/friday.png','browser-models/brand/friday.png'],['assets/provider-icons-LICENSE.txt','vendor/provider-icons-LICENSE.txt']]){
 const bytes=fs.readFileSync(new URL('../browser_harness/'+source,root));fs.mkdirSync(new URL('.',new URL(target,extension)),{recursive:true});
 fs.writeFileSync(new URL(target,extension),bytes);
}
fs.writeFileSync(new URL('sources.json',vendor),JSON.stringify({source:'Friday existing browser connector; copied at build time, never patched in place',files:receipts},null,2));
// Small code-drawn mark, no external image or font dependency.
const crc=bytes=>{let n=0xffffffff;for(const byte of bytes){n^=byte;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);}return (n^0xffffffff)>>>0;};
const chunk=(name,data)=>{const body=Buffer.concat([Buffer.from(name),data]),head=Buffer.alloc(4),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);tail.writeUInt32BE(crc(body));return Buffer.concat([head,body,tail]);};
fs.mkdirSync(new URL('icons/',extension),{recursive:true});
for(const size of [16,32,128]){
 const pixels=Buffer.alloc((size*4+1)*size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const at=y*(size*4+1)+1+x*4,cornerX=Math.max(size*.22-x,0,x-size*.78),cornerY=Math.max(size*.22-y,0,y-size*.78),inside=Math.hypot(cornerX,cornerY)<size*.23;
  const bar=y>=size*.28&&y<size*.72&&[[.25,.35],[.45,.55],[.65,.75]].some(([a,b])=>x>=size*a&&x<size*b);
  pixels.set(bar?[155,214,188,255]:[20,63,46,inside?255:0],at);
 }
 const header=Buffer.alloc(13);header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=8;header[9]=6;
 fs.writeFileSync(new URL('icons/'+size+'.png',extension),Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]));
}
console.log('Built Friday Browser: '+receipts.length+' exact shared source files, original brand/icons, no runtime dependencies.');
