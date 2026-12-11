// Tab discovery/reuse against real Chrome windows, using local fixtures only.
import fs from 'node:fs';import os from 'node:os';import {join,resolve} from 'node:path';import {createServer} from 'node:http';import assert from 'node:assert/strict';
import {chromium} from '../../browser_harness/node_modules/playwright-core/index.mjs';
const root=resolve(import.meta.dirname,'..'),extension=join(root,'extension');const server=createServer((_req,res)=>{res.setHeader('Content-Type','text/html');res.end('<title>School bag shop fixture</title><h1>Local shop</h1>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const context=await chromium.launchPersistentContext(fs.mkdtempSync(join(os.tmpdir(),'friday-tab-profile-')),{executablePath:join(os.homedir(),'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'),headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]});
try{
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');const panel=await context.newPage();await panel.goto('chrome-extension://'+new URL(worker.url()).host+'/panel.html');
 const result=await panel.evaluate(async origin=>{
  const {TabDirectory,relevantTabs}=await import(chrome.runtime.getURL('tab-directory.mjs'));
  const directory=new TabDirectory(chrome,url=>url?.includes('/model-fixture'));
  const other=await chrome.windows.create({url:origin+'/shop?private=fixture',focused:false});const existing=other.tabs[0];
  const all=await directory.inventory(),found=relevantTabs(all,'127.0.0.1');
  const root=await directory.openOrReuse(origin+'/',{windowId:other.id});
  const [a,b]=await Promise.all([directory.openOrReuse(origin+'/new'),directory.openOrReuse(origin+'/new')]);
  const matches=(await chrome.tabs.query({})).filter(t=>t.url===origin+'/new'||t.pendingUrl===origin+'/new');
  return {found:found.some(t=>t.tabId===existing.id),redacted:!JSON.stringify(all).includes('private=fixture'),rootReused:root.reused&&root.tab.id===existing.id,duplicateCount:matches.length,sameId:a.tab.id===b.tab.id};
 },origin);
 assert.equal(result.found,true);assert.equal(result.redacted,true);assert.equal(result.rootReused,true);assert.equal(result.duplicateCount,1);assert.equal(result.sameId,true);
 fs.writeFileSync(resolve(root,'../../output/playwright/friday-browser/tab-browser-result.json'),JSON.stringify({status:'passed',...result},null,2));console.log('Real Chrome tab discovery across windows and concurrent open deduplication passed.');
}finally{await context.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
