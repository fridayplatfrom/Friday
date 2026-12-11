import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {createServer} from 'node:http';
import {join,resolve} from 'node:path';
import {chromium} from '../../browser_harness/node_modules/playwright-core/index.mjs';
import {cleanupFixture} from './fixture-cleanup.mjs';
import {providerHTTPSFixture} from './provider-https-fixture.mjs';

const root=resolve(import.meta.dirname,'..'),out=resolve(root,'../../output/playwright/friday-browser/network-recovery');
const extension=fs.mkdtempSync(join(os.tmpdir(),'friday-workflow-extension-'));
const profile=fs.mkdtempSync(join(os.tmpdir(),'friday-workflow-profile-'));
const modelURL='https://chatgpt.com/c/friday-network-fixture';
const partial='Original reply after the verified form submission. '.repeat(40);
const complete=partial+' FULL_NETWORK_REPLY_END';
let accepts=0,replyReads=0,submissions=0,targetId;
fs.mkdirSync(out,{recursive:true});
fs.cpSync(join(root,'extension'),extension,{recursive:true});
const manifestPath=join(extension,'manifest.json'),manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
manifest.host_permissions=['https://chatgpt.com/*','http://127.0.0.1/*'];
fs.writeFileSync(manifestPath,JSON.stringify(manifest));
const targetServer=createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method==='POST'&&req.url==='/record'){submissions++;res.end('ok');return;}
 res.setHeader('Content-Type','text/html');
 res.end(`<!doctype html><title>Network action target</title><form><button>Record submission</button></form><p>Waiting.</p>
 <script>document.querySelector('form').onsubmit=async event=>{event.preventDefault();await fetch('/record',{method:'POST'});document.querySelector('p').textContent='Recorded once.';};</script>`);
});
await new Promise(resolve=>targetServer.listen(0,'127.0.0.1',resolve));
const targetURL='http://127.0.0.1:'+targetServer.address().port+'/';
const https=await providerHTTPSFixture(extension,[modelURL],(_host,path)=>{
 if(path==='/accept'){
  accepts++;
  return {body:'accepted',contentType:'text/plain'};
 }
 if(path==='/reply'){
  replyReads++;
  return {body:complete,contentType:'text/plain'};
 }
 return provider(targetId);
});
function provider(tabId){
 return `<!doctype html><title>Network provider fixture</title><main></main>
 <textarea id="prompt-textarea"></textarea><button data-testid="send-button">Send</button>
 <script>
 const editor=document.querySelector('textarea'),send=document.querySelector('[data-testid="send-button"]');
 const nl=String.fromCharCode(10),fence=String.fromCharCode(96).repeat(3);
 const wire=(name,args)=>['HARNESS_TOOL_CALL',fence+'json',JSON.stringify({name,arguments:args}),fence].join(nl);
 window.sends=0;window.errors=[];
 editor.oninput=()=>{
  const stage=window.sends+1;
  if(editor.value&&!editor.value.includes('Friday Browser platform note:')&&(stage===1||stage===3)){
   send.disabled=true;window.draftStage=stage;
  }
 };
 window.enableSend=()=>{send.disabled=false;};
 send.onclick=async()=>{
  const text=editor.value;
  if(!text)return;
  editor.value='';
  const intro=text.includes('Friday Browser platform note:');
  const stage=intro?0:++window.sends;
  const article=document.createElement('article'),user=document.createElement('div'),answer=document.createElement('div'),copy=document.createElement('button');
  article.dataset.testid='conversation-turn-'+stage;
  user.dataset.messageAuthorRole='user';user.textContent=text;
  answer.dataset.messageAuthorRole='assistant';answer.style.whiteSpace='pre-wrap';
  copy.dataset.testid='copy-turn-action-button';copy.textContent='Copy';
  article.append(user,answer);
  const append=(text,finished)=>{
   answer.textContent=text;if(finished)article.append(copy);
   document.querySelector('main').append(article);
  };
  if(intro){append('HARNESS_READY',true);return;}
  try{
   const accepted=await fetch('/accept',{cache:'no-store'});
   if(!accepted.ok)throw Error('Send acceptance missing');
   if(stage===1){
    window.exposeReceipt=()=>append(wire('read',{tabId:${tabId}}),true);
    window.awaitingReceipt=true;
    return;
   }
   const envelope=JSON.parse(text.slice(text.lastIndexOf(nl+'{')+1));
   const result=JSON.parse(envelope.messages.filter(message=>message.role==='tool').at(-1).content[0].text);
   if(stage===2){
    const button=result.elements.find(element=>element.label==='Record submission');
    append(wire('click',{tabId:${tabId},documentId:result.documentId,elementId:button.elementId}),true);
    return;
   }
   if(stage!==3||!result.after?.text.includes('Recorded once.'))throw Error('Wrong tool result on continuation');
   append(${JSON.stringify(partial)},false);
   window.readFinal=async()=>{
    try{
     const response=await fetch('/reply',{cache:'no-store'});
     if(!response.ok)throw Error('Reply request failed');
     append(await response.text(),true);return true;
    }catch{append("This response couldn't load.",false);return false;}
   };
  }catch(error){window.errors.push(error.message);append('FIXTURE_FAILURE '+error.message,true);}
 };
 </script>`;
}

const context=await chromium.launchPersistentContext(profile,{
 executablePath:join(os.homedir(),'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'),
 headless:true,viewport:{width:540,height:950},
 args:[...https.args,'--disable-extensions-except='+extension,'--load-extension='+extension]
});
let panel;
try{
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 panel=await context.newPage();
 await panel.goto('chrome-extension://'+new URL(worker.url()).host+'/panel.html');
 const ask=async(type,data={})=>{
  const reply=await panel.evaluate(({type,data})=>chrome.runtime.sendMessage({type,...data}),{type,data});
  assert.equal(reply.ok,true,reply.error);return reply.result;
 };
 const state=async()=>(await ask('state')).task;
 const tabId=url=>panel.evaluate(async url=>(await chrome.tabs.query({})).find(tab=>tab.url===url).id,url);
 const target=await context.newPage();await target.goto(targetURL);targetId=await tabId(targetURL);
 const model=await context.newPage();await model.goto(modelURL);
 const network=await context.newCDPSession(model);
 const offline=async value=>{
  await network.send('Network.emulateNetworkConditions',{offline:value,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await model.waitForFunction(value=>navigator.onLine===!value,value);
 };
 const offlineLabel=()=>panel.locator('#status-text').filter({hasText:/Offline · Waiting to reconnect/}).waitFor({timeout:15000});
 const counts=async(sender,server)=>{
  assert.equal(await model.evaluate(()=>window.sends),sender);
  assert.equal(accepts,server);
 };
 await ask('connect',{tabId:await tabId(modelURL)});
 await ask('scope',{tabIds:[targetId]});
 await ask('approval-setting',{enabled:true});
 await panel.bringToFront();
 await panel.locator('#prompt').fill('Read the page, record one submission, and report the result.');
 await panel.getByRole('button',{name:'Start task',exact:true}).click();
 await model.waitForFunction(()=>window.draftStage===1);

 // The editor already holds Friday's draft, but no Send has happened.
 await offline(true);
 await offlineLabel();
 await model.evaluate(()=>window.enableSend());
 await panel.waitForTimeout(650);
 const firstDraft=(await state()).job;
 assert.equal(firstDraft.submitted===true,false);
 await counts(0,0);
 await offline(false);
 await model.waitForFunction(()=>window.awaitingReceipt===true);
 await counts(1,1);

 // The server has accepted Send, but the matching visible user turn is delayed.
 await offline(true);
 await offlineLabel();
 assert.equal((await state()).job.id,firstDraft.id);
 assert.equal((await state()).job.submitted===true,false);
 await counts(1,1);
 await offline(false);
 await model.evaluate(()=>window.exposeReceipt());
 await panel.getByRole('button',{name:'Allow once'}).click({timeout:45000});
 await model.waitForFunction(()=>window.draftStage===3);
 assert.equal(submissions,1);

 // The local form already submitted. Keep its tool result in the unsent draft.
 await offline(true);
 await offlineLabel();
 await model.evaluate(()=>window.enableSend());
 await panel.waitForTimeout(650);
 const continuation=(await state()).job;
 assert.notEqual(continuation.id,firstDraft.id);
 await counts(2,2);
 await offline(false);
 await panel.locator('#stream').waitFor({timeout:45000});
 assert.ok(partial.startsWith((await state()).streaming));
 await counts(3,3);

 // The provider cannot fetch the rest while offline. Reload the panel in place.
 await offline(true);
 assert.equal(await model.evaluate(()=>window.readFinal()),false);
 await offlineLabel();
 await panel.reload();
 await offlineLabel();
 assert.equal((await state()).job.id,continuation.id);
 assert.equal((await state()).job.submitted,true);
 assert.equal(replyReads,0);
 await counts(3,3);
 await offline(false);
 assert.equal(await model.evaluate(()=>window.readFinal()),true);
 await panel.getByText(/FULL_NETWORK_REPLY_END/).waitFor({timeout:45000});
 await panel.getByText('Done',{exact:true}).waitFor();
 const finished=await state();
 assert.equal(finished.job.id,continuation.id);
 assert.equal(finished.messages.at(-1).content[0].text,complete);
 assert.deepEqual(finished.receipts.map(receipt=>[receipt.name,receipt.status]),[['read','completed'],['click','completed']]);
 assert.deepEqual(await model.evaluate(()=>window.errors),[]);
 assert.equal(replyReads,1);
 assert.equal(submissions,1);
 await counts(3,3);
 await network.detach();
 fs.writeFileSync(join(out,'result.json'),JSON.stringify({
  passed:true,syntheticProvider:true,browserOfflineApplied:true,waitedBeforeSend:true,
  acceptedSendNotRepeated:true,toolResultWaitedOffline:true,midstreamPanelRefresh:true,
  fullReplyCharacters:complete.length,taskPrompts:accepts,formSubmissions:submissions
 },null,2));
 console.log('PASS: four offline interruptions recovered the original requests and one form submission.');
}catch(error){
 if(panel)fs.writeFileSync(join(out,'failure.json'),JSON.stringify({
  error:error.stack,body:await panel.locator('body').innerText({timeout:2000}).catch(()=>''),state:await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'})).catch(()=>null),
  accepts,replyReads,submissions
 },null,2));
 throw error;
}finally{
 await context.close();
 await https.close();
 targetServer.closeAllConnections();
 await new Promise(resolve=>targetServer.close(resolve));
 cleanupFixture(profile,extension);
}
