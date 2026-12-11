// Native input acceptance against a disposable local form, no model/account.
import fs from 'node:fs';import os from 'node:os';import {join,resolve} from 'node:path';import {createServer} from 'node:http';import assert from 'node:assert/strict';
import {chromium} from '../../browser_harness/node_modules/playwright-core/index.mjs';
const root=resolve(import.meta.dirname,'..'),extension=fs.mkdtempSync(join(os.tmpdir(),'friday-key-extension-'));fs.cpSync(join(root,'extension'),extension,{recursive:true});
const manifest=JSON.parse(fs.readFileSync(join(extension,'manifest.json'),'utf8'));manifest.host_permissions=['http://127.0.0.1/*'];fs.writeFileSync(join(extension,'manifest.json'),JSON.stringify(manifest));
let count=0;const server=createServer((req,res)=>{if(req.url==='/submit'){count++;res.end('ok');return;}res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Native input fixture</title><label>Search<input id="q"></label><button id="submit">Submit</button><script>document.querySelector("#q").onkeydown=e=>{if(e.key==="Enter")fetch("/submit",{method:"POST"});};document.querySelector("button").onclick=()=>fetch("/submit",{method:"POST"});</script>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
const context=await chromium.launchPersistentContext(fs.mkdtempSync(join(os.tmpdir(),'friday-key-profile-')),{executablePath:join(os.homedir(),'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'),headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]});
try{
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');const page=await context.newPage();await page.goto(url);const background=await context.newPage();await background.goto('chrome-extension://'+new URL(worker.url()).host+'/panel.html');await background.bringToFront();
 const results=await background.evaluate(async origin=>{
  const tab=(await chrome.tabs.query({})).find(t=>t.url===origin+'/');
  const {NativeInput}=await import(chrome.runtime.getURL('debugger-input.mjs'));const input=new NativeInput(chrome);
  await chrome.scripting.executeScript({target:{tabId:tab.id},files:['page-agent.js']});
  const read=async()=> (await chrome.tabs.sendMessage(tab.id,{type:'friday-page',operation:'read'})).result;
  const run=async(name,label,extra={})=>{const snap=await read(),element=snap.elements.find(e=>e.label===label);const args={tabId:tab.id,documentId:snap.documentId,elementId:element.elementId,...extra};const prepared=(await chrome.tabs.sendMessage(tab.id,{type:'friday-page',operation:'prepare',focus:name!=='click',...args})).result;return input.run(tab.id,{name,arguments:args},prepared);};
  await run('fill','Search',{text:'school bags'});
  const filled=(await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>document.querySelector('#q').value}))[0].result;
  await run('press','Search',{key:'Enter'});return {filled,hidden:true};
 },url);
 for(let i=0;i<30&&count!==1;i++)await new Promise(r=>setTimeout(r,100));assert.equal(count,1);assert.equal(results.filled,'school bags');
 const out=resolve(root,'../../output/playwright/friday-browser/native-key-result.json');fs.writeFileSync(out,JSON.stringify({status:'passed',background:true,nativeFill:true,nativeEnter:true,submissions:count},null,2));console.log('Native background fill and Enter passed; exactly one submission.');
}finally{await context.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
