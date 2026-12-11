// Actual Chrome Enter semantics in a disposable profile, with a child frame.
import fs from 'node:fs';import os from 'node:os';import {join,resolve} from 'node:path';import {createServer} from 'node:http';import assert from 'node:assert/strict';
import {chromium} from '../../browser_harness/node_modules/playwright-core/index.mjs';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'../../output/playwright/friday-browser/keyboard-v041');fs.mkdirSync(out,{recursive:true});
const extension=fs.mkdtempSync(join(os.tmpdir(),'friday-key-extension-'));fs.cpSync(join(root,'extension'),extension,{recursive:true});const manifest=JSON.parse(fs.readFileSync(join(extension,'manifest.json')));manifest.host_permissions=['http://127.0.0.1/*'];fs.writeFileSync(join(extension,'manifest.json'),JSON.stringify(manifest));
let submitted=0;const server=createServer((req,res)=>{if(req.url==='/submit'){submitted++;res.end('ok');return;}res.setHeader('Content-Type','text/html');res.end(req.url==='/frame'?'<input aria-label="Child field">':'<!doctype html><title>Keyboard fixture</title><form><label>Search<input name="search"></label><button>Submit</button></form><iframe src="/frame"></iframe><script>document.querySelector("form").onsubmit=e=>{e.preventDefault();fetch("/submit",{method:"POST"});};</script>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const context=await chromium.launchPersistentContext(fs.mkdtempSync(join(os.tmpdir(),'friday-key-profile-')),{executablePath:join(os.homedir(),'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'),headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]});
try{
 const background=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),id=new URL(background.url()).host,control=await context.newPage();await control.goto('chrome-extension://'+id+'/panel.html');
 const target=await context.newPage(),url='http://127.0.0.1:'+server.address().port+'/';await target.goto(url);await target.bringToFront();
 const tabId=await control.evaluate(async url=>(await chrome.tabs.query({})).find(t=>t.url===url).id,url);
 await control.evaluate(async tabId=>{
  await chrome.scripting.executeScript({target:{tabId},files:['page-agent.js']});const call=async args=>{const r=await chrome.tabs.sendMessage(tabId,{type:'friday-page',...args},{frameId:0});if(!r.ok)throw Error(r.error);return r.result;};
  const read=await call({operation:'read'}),element=read.elements.find(e=>e.label==='Search');if(!element)throw Error('Missing top-frame search');const args={tabId,documentId:read.documentId,elementId:element.elementId};
  await call({operation:'fill',...args,text:'school bags'});const next=await call({operation:'read'}),input=next.elements.find(e=>e.label==='Search'),keyArgs={tabId,documentId:next.documentId,elementId:input.elementId,key:'Enter'};
  const prepared=await call({operation:'prepare',focus:true,...keyArgs});const {NativeInput}=await import(chrome.runtime.getURL('debugger-input.mjs'));await new NativeInput(chrome).run(tabId,{name:'press',arguments:keyArgs},prepared);
 },tabId);
 for(let i=0;i<50&&submitted===0;i++)await new Promise(r=>setTimeout(r,100));assert.equal(submitted,1);await new Promise(r=>setTimeout(r,500));assert.equal(submitted,1);
 fs.writeFileSync(join(out,'result.json'),JSON.stringify({status:'passed',nativeEnter:true,topFrame:true,submissions:submitted,automaticRetries:0},null,2));console.log('Native Enter submitted the local form exactly once.');
}finally{await context.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
