import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {createServer} from 'node:http';
import {basename,dirname,join,resolve} from 'node:path';
import {chromium} from '../../browser_harness/node_modules/playwright-core/index.mjs';
import {cleanupFixture} from './fixture-cleanup.mjs';
import {isolateFixtureDownloads} from './fixture-downloads.mjs';
import {stopExtensionWorker,assertExtensionWorkerRestarted} from './worker-restart-fixture.mjs';

const root=resolve(import.meta.dirname,'..');
const out=resolve(root,'../../output/playwright/friday-browser/download-recovery');
const extension=fs.mkdtempSync(join(os.tmpdir(),'friday-workflow-extension-'));
const profile=fs.mkdtempSync(join(os.tmpdir(),'friday-workflow-profile-'));
fs.mkdirSync(out,{recursive:true});
fs.cpSync(join(root,'extension'),extension,{recursive:true});
const manifestPath=join(extension,'manifest.json');
const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
manifest.host_permissions=['http://127.0.0.1/*','https://chatgpt.com/*'];
manifest.permissions.push('downloads');
fs.writeFileSync(manifestPath,JSON.stringify(manifest));
const downloadDirectory=isolateFixtureDownloads(profile);
const cases=['complete','interrupted'].map(state=>({
 state,name:'friday-'+state+'.txt',archiveFirst:state==='complete',requests:0,
 bytes:Buffer.from('Friday download fixture '+state+'\n'.repeat(10000))
}));
const server=createServer((req,res)=>{
 const fixture=cases.find(row=>req.url==='/file/'+row.name);
 res.setHeader('Cache-Control','no-store');
 if(fixture){
  fixture.requests++;
  res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+fixture.name+'"','Content-Length':fixture.bytes.length});
  res.write(fixture.bytes.subarray(0,32));
  fixture.release=()=>res.end(fixture.bytes.subarray(32));
  return;
 }
 const page=cases.find(row=>req.url==='/'+row.state);
 if(!page){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type','text/html');
 res.end(`<!doctype html><title>Friday download fixture</title><main><a href="/file/${page.name}" download>Download report</a></main>`);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;

function providerHTML(tabId){
 return `<!doctype html><main></main><textarea id="prompt-textarea"></textarea><button data-testid="send-button">Send</button><script>
 const nl=String.fromCharCode(10),fence=String.fromCharCode(96).repeat(3);
 const wire=(name,args)=>['HARNESS_TOOL_CALL',fence+'json',JSON.stringify({name,arguments:args}),fence].join(nl);
 window.prompts=0;let taskSteps=0;
 document.querySelector('button').onclick=()=>{
  const editor=document.querySelector('textarea'),text=editor.value;
  if(!text)return;
  editor.value='';window.prompts++;
  const article=document.createElement('article');article.dataset.testid='conversation-turn-'+window.prompts;
  const user=document.createElement('div');user.dataset.messageAuthorRole='user';user.textContent=text;article.append(user);
  document.querySelector('main').append(article);
  let reply;
  if(text.includes('Friday Browser platform note:'))reply='HARNESS_READY';
  else if(++taskSteps===1)reply=wire('read',{tabId:${tabId}});
  else if(taskSteps===2){
   const envelope=JSON.parse(text.slice(text.lastIndexOf(nl+'{')+1));
   const data=JSON.parse(envelope.messages.filter(m=>m.role==='tool').at(-1).content[0].text);
   const link=data.elements.find(e=>e.label==='Download report');
   reply=wire('click',{tabId:${tabId},documentId:data.documentId,elementId:link.elementId});
  }else reply='FRIDAY_DOWNLOAD_REQUESTED';
  const answer=document.createElement('div');answer.dataset.messageAuthorRole='assistant';answer.textContent=reply;answer.style.whiteSpace='pre-wrap';
  const copy=document.createElement('button');copy.dataset.testid='copy-turn-action-button';copy.textContent='Copy';
  article.append(answer,copy);
 };
 </script>`;
}

async function until(read,description){
 const deadline=Date.now()+45000;
 do{
  const result=await read();
  if(result)return result;
  await new Promise(resolve=>setTimeout(resolve,100));
 }while(Date.now()<deadline);
 assert.fail('Timed out waiting for '+description);
}

const context=await chromium.launchPersistentContext(profile,{
 executablePath:join(os.homedir(),'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'),
 headless:true,viewport:{width:530,height:950},downloadsPath:downloadDirectory,
 args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--disable-extensions-except='+extension,'--load-extension='+extension]
});
let panel;
try{
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 panel=await context.newPage();
 await panel.goto('chrome-extension://'+new URL(worker.url()).host+'/panel.html');
 const chromeSession=await context.newCDPSession(panel);
 await chromeSession.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDirectory});
 await chromeSession.detach();
 const send=async(type,args={})=>{
  const response=await panel.evaluate(({type,args})=>chrome.runtime.sendMessage({type,...args}),{type,args});
  assert.equal(response.ok,true,response.error);
  return response.result;
 };
 const tabId=url=>panel.evaluate(async url=>(await chrome.tabs.query({})).find(tab=>tab.url===url).id,url);
 const chromeDownload=id=>panel.evaluate(async id=>(await chrome.downloads.search({id}))[0],id);
 const results=[];
 for(const fixture of cases){
  const targetURL=origin+'/'+fixture.state,modelURL='https://chatgpt.com/c/friday-download-'+fixture.state;
  const target=await context.newPage();
  await target.goto(targetURL);
  const targetTab=await tabId(targetURL);
  await context.route(modelURL,route=>route.fulfill({contentType:'text/html',body:providerHTML(targetTab)}));
  const model=await context.newPage();
  await model.goto(modelURL);
  await send('connect',{tabId:await tabId(modelURL)});
  await send('scope',{tabIds:[targetTab]});
  await send('approval-setting',{enabled:true});
  await panel.bringToFront();
  await panel.getByRole('button',{name:'Controls',exact:true}).click();
  await panel.locator('#automatic').uncheck();
  await panel.getByRole('button',{name:'Controls',exact:true}).click();
  await panel.locator('#prompt').fill('Download the report using the existing link.');
  await panel.getByRole('button',{name:'Start task',exact:true}).click();
  await panel.getByRole('button',{name:'Allow once'}).waitFor({timeout:45000});
  await panel.getByRole('button',{name:'Allow once'}).click();
  await panel.getByText('FRIDAY_DOWNLOAD_REQUESTED',{exact:true}).waitFor({timeout:45000});
  const task=await until(async()=>{
   const {task}=await send('state');
   return task?.phase==='complete'&&task.downloads.length===1?task:null;
  },'the original download receipt');
  const [original]=task.downloads;
  assert.equal(original.state,'in_progress');
  assert.equal(original.provenance.confidence,'referrer-and-action');
  assert.equal(fixture.requests,1);
  const prompts=await model.evaluate(()=>window.prompts);
  if(fixture.archiveFirst)await send('new-session');
  const stopped=await stopExtensionWorker(context,panel);
  if(fixture.state==='complete')fixture.release();
  else await panel.evaluate(id=>chrome.downloads.cancel(id),original.id);
  const settled=await until(async()=>{
   const item=await chromeDownload(original.id);
   return item?.state===fixture.state?item:null;
  },'Chrome to settle the original download');
  if(fixture.state==='complete'){
   assert.equal(resolve(dirname(settled.filename)).toLowerCase(),resolve(downloadDirectory).toLowerCase());
   assert.ok(fs.readFileSync(settled.filename).equals(fixture.bytes),'Chrome saved the original complete file');
  }
  if(!fixture.archiveFirst){
   await until(async()=>(await send('state')).task?.downloads?.[0]?.state===fixture.state,'the active download card to update');
   await send('new-session');
  }
  const saved=await send('read-session',{id:task.id});
  assert.deepEqual(saved.downloads.map(file=>[file.id,file.state]),[[original.id,fixture.state]]);
  await assertExtensionWorkerRestarted(context,stopped);
  const space=(await send('space-list')).downloads.filter(file=>file.id===original.id);
  assert.deepEqual(space.map(file=>[file.taskId,file.state]),[[task.id,fixture.state]]);
  await panel.getByRole('button',{name:'Space',exact:true}).click();
  const card=panel.locator('.space-file').filter({hasText:basename(settled.filename)||original.name});
  await card.getByText(fixture.state==='complete'?'Downloaded':'Download interrupted',{exact:true}).waitFor();
  assert.equal(await card.getByRole('button',{name:'Show download'}).count(),fixture.state==='complete'?1:0);
  await panel.getByRole('button',{name:'Chat',exact:true}).click();
  assert.equal(await model.evaluate(()=>window.prompts),prompts);
  assert.equal(fixture.requests,1);
  results.push({state:fixture.state,sameChromeDownloadId:true,workerRestart:true,archivedBeforeSettling:fixture.archiveFirst,promptReplay:false,networkRequests:fixture.requests});
  console.log('PASS: original download ended as '+fixture.state+' after worker restart.');
 }
 fs.writeFileSync(join(out,'result.json'),JSON.stringify({passed:true,syntheticProvider:true,results},null,2));
}catch(error){
 if(panel)fs.writeFileSync(join(out,'failure.json'),JSON.stringify({
  error:error.stack,body:await panel.locator('body').innerText({timeout:2000}).catch(()=>''),state:await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'})).catch(()=>null)
 },null,2));
 throw error;
}finally{
 await context.close();
 server.closeAllConnections();
 await new Promise(resolve=>server.close(resolve));
 cleanupFixture(profile,extension);
}
