import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {createServer} from 'node:http';
import {join,resolve} from 'node:path';
import {chromium} from '../../browser_harness/node_modules/playwright-core/index.mjs';
import {cleanupFixture} from './fixture-cleanup.mjs';
import {providerHTTPSFixture} from './provider-https-fixture.mjs';

const root=resolve(import.meta.dirname,'..'),out=resolve(root,'../../output/playwright/friday-browser/queue-restart');
const extension=fs.mkdtempSync(join(os.tmpdir(),'friday-workflow-extension-'));
const profile=fs.mkdtempSync(join(os.tmpdir(),'friday-workflow-profile-'));
const modelURL='https://chatgpt.com/c/friday-queue-restart';
const first='QUEUE_FIRST: submit the local form once.';
const second='QUEUE_SECOND: read the attached notes.';
const third='QUEUE_THIRD: answer without any attachments.';
let submissions=0,targetId,history='';
fs.mkdirSync(out,{recursive:true});
fs.cpSync(join(root,'extension'),extension,{recursive:true});
const manifestPath=join(extension,'manifest.json'),manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
manifest.host_permissions=['https://chatgpt.com/*','http://127.0.0.1/*'];
fs.writeFileSync(manifestPath,JSON.stringify(manifest));
const targetServer=createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method==='POST'&&req.url==='/record'){submissions++;res.end('ok');return;}
 res.setHeader('Content-Type','text/html');
 res.end(`<!doctype html><title>Queue target</title><form><button>Record once</button></form><p id="receipt">${submissions?'Recorded once.':'Waiting.'}</p>
 <script>document.querySelector('form').onsubmit=async event=>{event.preventDefault();await fetch('/record',{method:'POST'});document.querySelector('#receipt').textContent='Recorded once.';};</script>`);
});
await new Promise(resolve=>targetServer.listen(0,'127.0.0.1',resolve));
const targetURL='http://127.0.0.1:'+targetServer.address().port+'/';
const secure=await providerHTTPSFixture(extension,[modelURL],()=>provider(targetId,history));

function provider(tabId,history){
 return `<!doctype html><title>Queue provider fixture</title><main>${history}</main>
 <textarea id="prompt-textarea"></textarea><input type="file" multiple accept=".txt"><div id="attachments"></div><button data-testid="send-button">Send</button>
 <script>
 const editor=document.querySelector('textarea'),input=document.querySelector('input'),chips=document.querySelector('#attachments');
 const nl=String.fromCharCode(10),fence=String.fromCharCode(96).repeat(3),key='queue-fixture-requests';
 const wire=(name,args)=>['HARNESS_TOOL_CALL',fence+'json',JSON.stringify({name,arguments:args}),fence].join(nl);
 const transcript=()=>JSON.parse(localStorage.getItem(key)||'[]');
 input.onchange=()=>{
  chips.replaceChildren(...[...input.files].map(file=>{
   const chip=document.createElement('span');chip.dataset.testid='attachment-chip';chip.textContent=file.name;return chip;
  }));
 };
 let stage='FIRST',firstStep=0;
 document.querySelector('[data-testid="send-button"]').onclick=async()=>{
  const text=editor.value;
  if(!text)return;
  const selected=[...input.files];
  editor.value='';input.value='';chips.replaceChildren();
  const previous=transcript(),article=document.createElement('article'),user=document.createElement('div'),answer=document.createElement('div'),copy=document.createElement('button');
  article.dataset.testid='conversation-turn-'+previous.length;
  user.dataset.messageAuthorRole='user';user.textContent=text;
  answer.dataset.messageAuthorRole='assistant';answer.style.whiteSpace='pre-wrap';
  copy.dataset.testid='copy-turn-action-button';copy.textContent='Copy';
  article.append(user);document.querySelector('main').append(article);
  let reply,kind='intro',partial=false;
  if(text.includes('Friday Browser platform note:'))reply='HARNESS_READY';
  else try{
   const envelope=JSON.parse(text.slice(text.lastIndexOf(nl+'{')+1));
   const latest=envelope.messages.filter(message=>message.role==='user').at(-1)?.content?.[0]?.text;
   const job=latest?.match(/^QUEUE_(FIRST|SECOND|THIRD):/)?.[1];
   if(job)stage=job;
   kind=stage.toLowerCase();
   if(stage==='FIRST'){
    if(++firstStep===1)reply=wire('read',{tabId:${tabId}});
    else{
     const result=JSON.parse(envelope.messages.filter(message=>message.role==='tool').at(-1).content[0].text);
     if(firstStep===2){
      const button=result.elements.find(element=>element.label==='Record once');
      reply=wire('click',{tabId:${tabId},documentId:result.documentId,elementId:button.elementId});
     }else{
      if(!result.after?.text.includes('Recorded once.'))throw Error('Missing local form receipt');
      reply='Pending original reply. '.repeat(100);partial=true;
     }
    }
   }else if(stage==='SECOND')reply='SECOND_QUEUE_DONE';
   else reply='THIRD_QUEUE_DONE';
  }catch(error){reply='FIXTURE_FAILURE '+error.message;}
  const files=await Promise.all(selected.map(async file=>({name:file.name,text:await file.text()})));
  localStorage.setItem(key,JSON.stringify([...previous,{kind,files}]));
  answer.textContent=reply;article.append(answer);
  if(!partial)article.append(copy);
 };
 </script>`;
}

const launch=(restoring=false)=>chromium.launchPersistentContext(profile,{
 executablePath:join(os.homedir(),'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'),
 headless:true,viewport:{width:520,height:950},
 args:[...secure.args,...(restoring?['--restore-last-session']:[]),'--disable-extensions-except='+extension,'--load-extension='+extension]
});
let context=await launch(),panel;
async function until(read,description){
 const deadline=Date.now()+60000;
 do{
  const value=await read();
  if(value)return value;
  await new Promise(resolve=>setTimeout(resolve,100));
 }while(Date.now()<deadline);
 assert.fail('Timed out waiting for '+description);
}
try{
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 const id=new URL(worker.url()).host,panelURL='chrome-extension://'+id+'/panel.html';
 panel=await context.newPage();await panel.goto(panelURL);
 const ask=async(type,data={})=>{
  const r=await panel.evaluate(({type,data})=>chrome.runtime.sendMessage({type,...data}),{type,data});
  assert.equal(r.ok,true,r.error);return r.result;
 };
 const state=()=>ask('state');
 const queue=()=>ask('queue-list');
 const findTab=url=>panel.evaluate(async url=>(await chrome.tabs.query({})).find(tab=>tab.url===url).id,url);
 const target=await context.newPage();await target.goto(targetURL);
 targetId=await findTab(targetURL);
 const model=await context.newPage();await model.goto(modelURL);
 await ask('connect',{tabId:await findTab(modelURL)});
 await ask('scope',{tabIds:[targetId]});
 await ask('approval-setting',{enabled:true});
 await panel.bringToFront();
 await panel.locator('#prompt').fill(first);
 await panel.getByRole('button',{name:'Start task',exact:true}).click();
 await panel.getByRole('button',{name:'Allow once'}).click({timeout:45000});
 await panel.locator('#stream').waitFor({timeout:45000});
 const before=(await state()).task;
 assert.match(before.streaming,/Pending original reply/);
 assert.equal(submissions,1);
 const picker=panel.waitForEvent('filechooser');
 await panel.getByRole('button',{name:'Attach files',exact:true}).click();
 await (await picker).setFiles({name:'queue-notes.txt',mimeType:'text/plain',buffer:Buffer.from('attachment for the second task only')});
 const attachment=await until(async()=>(await state()).composerDraft?.fileIds?.[0],'the queued attachment');
 await panel.locator('#prompt').fill(second);
 await panel.getByRole('button',{name:'Queue task',exact:true}).click();
 await until(async()=>(await queue()).items.find(row=>row.prompt===second&&row.status==='queued'),'the second request to queue');
 await until(async()=>!(await state()).composerDraft,'the used attachment draft to clear');
 await panel.locator('#prompt').fill(third);
 await panel.getByRole('button',{name:'Queue task',exact:true}).click();
 const waiting=await until(async()=>{
  const rows=(await queue()).items;
  return rows.length===3?rows:null;
 },'three saved queue entries');
 assert.deepEqual(waiting.map(row=>[row.prompt,row.status]),[[first,'running'],[second,'queued'],[third,'queued']]);
 assert.deepEqual(waiting[1].payload.fileIds,[attachment]);
 assert.deepEqual(waiting[2].payload.fileIds,[]);
 assert.equal(waiting[0].taskId,before.id);
 history=await model.evaluate(()=>{
  const main=document.querySelector('main').cloneNode(true),last=main.lastElementChild,answer=last.querySelector('[data-message-author-role="assistant"]');
  answer.textContent='FIRST_QUEUE_DONE';
  const copy=document.createElement('button');copy.dataset.testid='copy-turn-action-button';copy.textContent='Copy';last.append(copy);
  return main.innerHTML;
 });
 await panel.evaluate(()=>chrome.storage.session.set({fridayQueueOldBrowser:true}));
 await context.close();
 assert.equal(model.isClosed(),true);
 context=await launch(true);
 const restarted=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 assert.equal(new URL(restarted.url()).host,id);
 panel=context.pages().find(page=>page.url()===panelURL)||await context.newPage();
 if(panel.url()!==panelURL)await panel.goto(panelURL);
 assert.deepEqual(await panel.evaluate(()=>chrome.storage.session.get('fridayQueueOldBrowser')),{});
 await panel.getByText('THIRD_QUEUE_DONE',{exact:true}).waitFor({timeout:80000});
 const completed=await until(async()=>{
  const rows=(await queue()).items;
  return rows.length===3&&rows.every(row=>row.status==='complete')?rows:null;
 },'all three queue entries to complete');
 assert.deepEqual(completed.map(row=>row.id),waiting.map(row=>row.id));
 assert.equal(completed[0].taskId,before.id);
 assert.equal(new Set(completed.map(row=>row.taskId)).size,3);
 const archives=await Promise.all(completed.map(row=>ask('read-session',{id:row.taskId})));
 for(let i=0;i<archives.length;i++){
  assert.equal(archives[i].sessionId,before.sessionId);
  assert.equal(archives[i].provider,'chatgpt-web');
  assert.equal(archives[i].messages.at(-1).content[0].text,['FIRST_QUEUE_DONE','SECOND_QUEUE_DONE','THIRD_QUEUE_DONE'][i]);
 }
 assert.deepEqual(archives[1].attachments.map(file=>file.id),[attachment]);
 assert.equal(archives[2].attachments.length,0);
 const restoredTargetId=await findTab(targetURL);
 assert.notEqual(restoredTargetId,targetId);
 assert.ok((await state()).scope.includes(restoredTargetId));
 for(const task of archives)assert.ok(task.tabBindings.some(tab=>tab.tabId===restoredTargetId&&tab.url===targetURL));
 const modelId=await findTab(modelURL);
 const [trace]=await panel.evaluate(tabId=>chrome.scripting.executeScript({target:{tabId},world:'MAIN',func:()=>JSON.parse(localStorage.getItem('queue-fixture-requests'))}),modelId);
 assert.deepEqual(trace.result.map(row=>row.kind),['intro','first','first','first','second','third']);
 assert.deepEqual(trace.result[4].files,[{name:'queue-notes.txt',text:'attachment for the second task only'}]);
 assert.deepEqual(trace.result[5].files,[]);
 assert.equal(submissions,1);
 assert.equal(await panel.evaluate(async url=>(await chrome.tabs.query({})).filter(tab=>tab.url===url).length,modelURL),1);
 fs.writeFileSync(join(out,'result.json'),JSON.stringify({passed:true,syntheticProvider:true,browserRestart:true,activeTaskRecovered:true,queuedTasksInOrder:2,attachmentsIsolated:true,originalTabScopeRestored:true,submissions,providerRequests:trace.result.map(row=>row.kind)},null,2));
 console.log('PASS: active task recovered and both queued tasks ran in order after a full browser restart.');
}catch(error){
 if(panel)fs.writeFileSync(join(out,'failure.json'),JSON.stringify({error:error.stack,
  body:await panel.locator('body').innerText({timeout:2000}).catch(()=>''),state:await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'})).catch(()=>null),
  queue:await panel.evaluate(()=>chrome.runtime.sendMessage({type:'queue-list'})).catch(()=>null)
 },null,2));
 throw error;
}finally{
 await context.close();
 await secure.close();
 targetServer.closeAllConnections();
 await new Promise(resolve=>targetServer.close(resolve));
 cleanupFixture(profile,extension);
}
