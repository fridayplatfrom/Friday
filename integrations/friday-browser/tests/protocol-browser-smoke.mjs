// Original connector protocol end-to-end, against synthetic pages only.
import fs from 'node:fs';import os from 'node:os';import {join,resolve} from 'node:path';import {createServer} from 'node:http';import assert from 'node:assert/strict';
import {providerHTTPSFixture} from './provider-https-fixture.mjs';
import {chromium} from '../../browser_harness/node_modules/playwright-core/index.mjs';
import {stopExtensionWorker,assertExtensionWorkerRestarted} from './worker-restart-fixture.mjs';
const restartBrowser=process.argv.includes('--restart-browser');
const restoreTabs=!process.argv.includes('--fresh-window');
const reloadProvider=process.argv.includes('--reload-provider');
const reopenMode=restartBrowser||reloadProvider||process.argv.includes('--close-provider');
const missingMarker=process.argv.includes('--missing-marker');
const actionStage=process.argv.find(arg=>arg.startsWith('--action-restart='))?.split('=')[1];
if(actionStage&&!['before-approval','after-approval','after-acceptance'].includes(actionStage))throw Error('Unknown action restart stage');
const reportDir=actionStage?'protocol-action-'+actionStage+(restartBrowser?'-browser':''):restartBrowser?(restoreTabs?'protocol-browser-restart':'protocol-browser-restart-fresh'):reloadProvider?'protocol-provider-refresh':reopenMode?(missingMarker?'protocol-closed-unverified':'protocol-closed-tab'):'protocol-v060';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'../../output/playwright/friday-browser',reportDir);fs.mkdirSync(out,{recursive:true});
const extension=fs.mkdtempSync(join(os.tmpdir(),'friday-protocol-extension-'));fs.cpSync(join(root,'extension'),extension,{recursive:true});const manifest=JSON.parse(fs.readFileSync(join(extension,'manifest.json')));manifest.host_permissions=['http://127.0.0.1/*','https://chatgpt.com/*'];fs.writeFileSync(join(extension,'manifest.json'),JSON.stringify(manifest));
let submitted=0;const server=createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.url==='/submit'){assert.equal(req.method,'POST');submitted++;res.end('ok');return;}
 res.setHeader('Content-Type','text/html');
 res.end(`<!doctype html><title>Friday protocol form</title><style>body{padding:30px;font:18px system-ui}input,button{padding:12px}</style><form><label>Bag search<input name="search"></label><button>Search bags</button></form><p id="result">${submitted?'Search completed once.':'No search yet.'}</p><input type="password" value="PRIVATE_VALUE"><script>document.querySelector("form").onsubmit=async e=>{e.preventDefault();await fetch("/submit",{method:"POST"});document.querySelector("#result").textContent="Search completed once.";};</script>`);
});await new Promise(r=>server.listen(0,'127.0.0.1',r));const targetURL='http://127.0.0.1:'+server.address().port+'/',modelURL='https://chatgpt.com/c/friday-protocol-fixture';
const reply='Verified result. '.repeat(2300)+' FULL_REPLY_END';let targetId;
const fixture=()=>`<!doctype html><title>Friday protocol fixture</title><main></main><textarea id="prompt-textarea"></textarea><button data-testid="send-button">Send</button><script>
window.requests=0;window.taskRequests=0;window.fixtureFailures=[];const wire=x=>'HARNESS_TOOL_CALL\\n\u0060\u0060\u0060json\\n'+JSON.stringify(x)+'\\n\u0060\u0060\u0060';
document.querySelector('button').onclick=()=>{const editor=document.querySelector('textarea'),text=editor.value;if(!text)return;editor.value='';const n=window.requests++,article=document.createElement('article');article.dataset.testid='conversation-turn-'+n;article.dataset.turnKey='protocol-'+n;const user=document.createElement('div');user.dataset.messageAuthorRole='user';user.textContent=text;article.append(user);document.querySelector('main').append(article);
setTimeout(()=>{let answer;try{if(text.includes('Friday Browser platform note:')&&text.includes('HOW TO REQUEST AN ACTION'))answer='HARNESS_READY';else{window.taskRequests++;const p=JSON.parse(text.slice(text.lastIndexOf('\\n{')+1)),messages=p.messages;if(!messages||!p.activeRequest)throw Error('Missing structured conversation');const latest=messages.filter(m=>m.role==='tool');if(window.taskRequests===1){if(!p.tools.some(t=>t.name==='fill'&&t.parameters.properties.tabId.type==='integer'))throw Error('Missing original JSON schema');answer=wire([{name:'tabs',arguments:{}},{name:'read',arguments:{tabId:${targetId}}}]);}else{const result=latest.at(-1);if(!result?.toolCallId)throw Error('Missing correlated tool result');const data=JSON.parse(result.content[0].text);if(window.taskRequests===2){if(latest.length!==2)throw Error('Independent batch did not return both results');const field=data.elements.find(e=>e.label==='Bag search');answer=wire({name:'fill',arguments:{tabId:${targetId},documentId:data.documentId,elementId:field.elementId,text:'school bags'}});}else if(window.taskRequests===3){if(data.field?.matches===false)throw Error('Fill mismatch');const page=data.after,button=page.elements.find(e=>e.label==='Search bags');answer=wire({name:'click',arguments:{tabId:${targetId},documentId:page.documentId,elementId:button.elementId}});}else{if(!data.after?.text.includes('Search completed once.'))throw Error('Submit not verified');answer=${JSON.stringify(reply)};}}}}catch(error){window.fixtureFailures.push(error.message);answer='FIXTURE_FAILURE '+error.message;}
const assistant=document.createElement('div');assistant.dataset.messageAuthorRole='assistant';assistant.style.whiteSpace='pre-wrap';assistant.textContent=answer.replaceAll('\\n','\u005cn');const copy=document.createElement('button');copy.dataset.testid='copy-turn-action-button';copy.textContent='Copy';
if(answer.endsWith(' FULL_REPLY_END')){
 assistant.textContent=answer.slice(0,1024);article.append(assistant);
 window.finishReply=()=>{assistant.textContent=answer;article.append(copy);delete window.finishReply;};
}else article.append(assistant,copy);
},100);};</script>`;
let savedChat=null;
const secureFixture=reopenMode?await providerHTTPSFixture(extension,[modelURL],()=>savedChat||fixture()):null;
const networkArgs=secureFixture?.args||['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'];
const profile=fs.mkdtempSync(join(os.tmpdir(),'friday-protocol-profile-'));
const launch=(restore=false)=>chromium.launchPersistentContext(profile,{executablePath:join(os.homedir(),'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'),headless:true,args:[...networkArgs,...(restore?['--restore-last-session']:[]),'--disable-extensions-except='+extension,'--load-extension='+extension],viewport:{width:480,height:950}});
let context=await launch(),panel;
async function restartChrome(id){
 await context.close();
 context=await launch(restoreTabs);
 const restarted=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 assert.equal(new URL(restarted.url()).host,id);
 const panelURL='chrome-extension://'+id+'/panel.html';
 panel=context.pages().find(page=>page.url()===panelURL)||await context.newPage();
 if(panel.url()!==panelURL)await panel.goto(panelURL);
 assert.deepEqual(await panel.evaluate(()=>chrome.storage.session.get('fridayRestartFixture')),{});
}
acceptance:try{
 const background=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),id=new URL(background.url()).host;panel=await context.newPage();await panel.goto('chrome-extension://'+id+'/panel.html');await panel.evaluate(()=>chrome.runtime.sendMessage({type:'approval-setting',enabled:true}));
 const target=await context.newPage();await target.goto(targetURL);targetId=await panel.evaluate(async url=>(await chrome.tabs.query({})).find(t=>t.url===url).id,targetURL);
 if(!reopenMode)await context.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:fixture()}));
 const model=await context.newPage();await model.goto(modelURL);let modelId=await panel.evaluate(async url=>(await chrome.tabs.query({})).find(t=>t.url===url).id,modelURL);
 if(restartBrowser){
  await model.evaluate(()=>{document.cookie='friday_fixture_login=active; Max-Age=3600; Path=/; Secure; SameSite=Lax';});
  await panel.evaluate(()=>chrome.storage.session.set({fridayRestartFixture:'first-browser'}));
 }
 await panel.bringToFront();assert.equal((await panel.evaluate(tabId=>chrome.runtime.sendMessage({type:'connect',tabId}),modelId)).ok,true);
 await target.bringToFront();await panel.bringToFront();await panel.locator('#consent').check();await panel.getByRole('button',{name:'Controls',exact:true}).click();await panel.locator('#automatic').uncheck();await panel.getByRole('button',{name:'Controls',exact:true}).click();await panel.locator('#prompt').fill('Search school bags in the local form.');await panel.locator('#send').click();
 let previousCallId;
 for(let i=0;i<2;i++){
  const approval=panel.locator(previousCallId?'#approve:not([data-call-id="'+previousCallId+'"]):not([data-call-id=""])':'#approve');
  await approval.waitFor({timeout:90000});await panel.bringToFront();const before=(await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'}))).result;
  previousCallId=before.task.pendingCall.id;
  if(i===0){await panel.reload();await panel.locator('#approve').waitFor();assert.equal((await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'}))).result.task.pendingCall.id,before.task.pendingCall.id);}
  if(i===1&&actionStage){
   const callId=before.task.pendingCall.id;
   assert.equal(before.task.pendingCall.name,'click');
   assert.equal(submitted,0);
   if(actionStage==='after-approval'){
    // Persist the approval, then freeze before executePending can start.
    await background.evaluate(callId=>{
     const set=chrome.storage.local.set.bind(chrome.storage.local);
     chrome.storage.local.set=async values=>{
      await set(values);
      const task=values.fridayBrowser?.task;
      if(task?.phase==='ready'&&task.pendingCall?.id===callId&&task.pendingCall.approved)await new Promise(()=>{});
     };
    },callId);
    await panel.locator('#approve').click();
    await expectStoredTask(task=>task.phase==='ready'&&task.pendingCall?.id===callId&&task.pendingCall.approved,'approval to persist');
   }
   if(actionStage==='after-acceptance'){
    // Block post-click observation while allowing the website to accept the form.
    await background.evaluate(()=>{
     const send=chrome.tabs.sendMessage.bind(chrome.tabs);
     let clicked=false;
     chrome.tabs.sendMessage=(tabId,message,...args)=>{
      if(message.type==='friday-page'){
       if(message.operation==='click')clicked=true;
       if(clicked&&message.operation==='read')return new Promise(()=>{});
      }
      return send(tabId,message,...args);
     };
    });
    await panel.locator('#approve').click();
    await target.getByText('Search completed once.',{exact:true}).waitFor();
    assert.equal(submitted,1);
    await expectStoredTask(task=>task.phase==='executing'&&task.receipts.some(r=>r.id===callId&&r.status==='started'),'action dispatch to persist');
   }
   const stopped=restartBrowser?null:await stopExtensionWorker(context,panel);
   if(restartBrowser)await restartChrome(id);
   else await panel.reload();
   const activeTask=async()=>(await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'}))).result.task;
   if(actionStage==='before-approval'){
    await panel.locator('#approve').waitFor();
    assert.equal((await activeTask()).pendingCall.id,callId);
    assert.equal(submitted,0);
    if(stopped)await assertExtensionWorkerRestarted(context,stopped);
   }else if(actionStage==='after-approval'){
    const proceed=panel.getByRole('button',{name:'Continue approved action'});
    await proceed.waitFor();
    const recovered=await activeTask();
    assert.equal(recovered.pendingCall.id,callId);
    assert.equal(recovered.pendingCall.approved,true);
    assert.ok(!recovered.receipts.some(r=>r.id===callId));
    assert.equal(submitted,0);
    if(stopped)await assertExtensionWorkerRestarted(context,stopped);
    await proceed.click();
    await target.getByText('Search completed once.',{exact:true}).waitFor();
    assert.equal(submitted,1);
    continue;
   }else{
    const check=panel.getByRole('button',{name:'Check result'});
    await check.waitFor();
    assert.equal((await activeTask()).receipts.find(r=>r.id===callId).status,'uncertain');
    assert.equal(await panel.locator('#resume').isVisible(),false);
    if(stopped)await assertExtensionWorkerRestarted(context,stopped);
    await check.click();
    await panel.locator('#recovery-card').getByText(/Search completed once\./).waitFor();
    assert.equal((await activeTask()).receipts.find(r=>r.id===callId).status,'uncertain');
    const resume=await panel.evaluate(()=>chrome.runtime.sendMessage({type:'resume'}));
    assert.equal(resume.ok,false);
    assert.match(resume.error,/will not run it again/);
    await panel.locator('#stop').click();
    await panel.getByText('Stopped',{exact:true}).waitFor();
    assert.equal(submitted,1);
    fs.writeFileSync(join(out,'result.json'),JSON.stringify({status:'passed',actionStage,syntheticProvider:true,workerRestart:!restartBrowser,browserRestart:restartBrowser,uncertainReceiptRetained:true,readOnlyCheck:true,submissions:submitted},null,2));
    console.log('Action stayed under review after the website accepted it. No replay.');
    break acceptance;
   }
  }
  assert.equal(submitted,0);await approval.click();console.log('Approved protocol action',i+1);
 }
 await panel.locator('#stream').waitFor({timeout:65000});
 const partial=(await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'}))).result.task;
 assert.ok(partial.streaming&&reply.startsWith(partial.streaming));
 assert.equal(submitted,1);
 await panel.reload();await panel.bringToFront();
 await panel.locator('#stream').waitFor({timeout:65000});
 const resumed=(await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'}))).result.task;
 assert.equal(resumed.job.id,partial.job.id);assert.equal(resumed.streaming,partial.streaming);
 assert.equal(await model.evaluate(()=>window.taskRequests),4);
 let stoppedWorker, originalCounts;
 const counters=tabId=>panel.evaluate(async tabId=>(await chrome.scripting.executeScript({target:{tabId},world:'MAIN',func:()=>({requests:window.requests,tasks:window.taskRequests,failures:window.fixtureFailures})}))[0].result,tabId);
 if(reopenMode){
  originalCounts=await counters(modelId);
  const markup=await model.locator('main').innerHTML();
  savedChat=`<!doctype html><title>Reopened Friday protocol fixture</title><main>${missingMarker?markup.replaceAll(partial.job.id,'missing-request-id'):markup}</main>
    <textarea id="prompt-textarea"></textarea><button data-testid="send-button">Send</button><script>
    window.requests=0;window.taskRequests=0;window.fixtureFailures=[];
    document.querySelector('[data-testid="send-button"]').onclick=()=>window.requests++;
    setTimeout(()=>{const answer=[...document.querySelectorAll('[data-message-author-role="assistant"]')].at(-1);
    answer.textContent=${JSON.stringify(reply)};const copy=document.createElement('button');copy.dataset.testid='copy-turn-action-button';copy.textContent='Copy';answer.parentNode.append(copy);},300);
    </script>`;
  const oldModelId=modelId;
  if(restartBrowser){
   await restartChrome(id);
   assert.equal(model.isClosed(),true);
  }else if(reloadProvider){
   await model.reload({waitUntil:'domcontentloaded'});
   assert.equal(await panel.evaluate(async url=>(await chrome.tabs.query({})).find(tab=>tab.url===url).id,modelURL),oldModelId);
  }else{
   const reopening=context.waitForEvent('page');
   await model.close();
   await (await reopening).waitForURL(modelURL,{waitUntil:'domcontentloaded'});
   modelId=await panel.evaluate(async url=>(await chrome.tabs.query({})).find(t=>t.url===url).id,modelURL);
   assert.notEqual(modelId,oldModelId);
  }
  if(missingMarker){
   await panel.getByText(/Could not verify the saved website turn after reload/).first().waitFor({timeout:65000});
   const task=(await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'}))).result.task;
   assert.equal(task.job.id,partial.job.id);assert.equal(task.phase,'interrupted');assert.equal(submitted,1);
   assert.deepEqual(await counters(modelId),{requests:0,tasks:0,failures:[]});
   fs.writeFileSync(join(out,'result.json'),JSON.stringify({status:'passed',syntheticProvider:true,unverifiedReplyRejected:true,reopenedChatRequests:0,submissions:submitted},null,2));
   console.log('Closed-tab recovery rejected an unverified reply without resubmitting.');
   break acceptance;
  }
 }else if(actionStage)await model.evaluate(()=>window.finishReply());
 else{
  stoppedWorker=await stopExtensionWorker(context,panel);
  await model.evaluate(()=>window.finishReply());
 }
 await panel.getByText('Done',{exact:true}).waitFor({timeout:90000});if(stoppedWorker)await assertExtensionWorkerRestarted(context,stoppedWorker);const state=(await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'}))).result;assert.equal(state.task.job.id,partial.job.id);assert.equal(submitted,1);assert.equal(state.task.events.at(-1).text,reply);assert.equal(state.task.messages.at(-1).content[0].text,reply);assert.deepEqual(state.task.receipts.map(r=>r.name),['tabs','read','fill','click']);assert.ok(state.task.receipts.every(r=>r.status==='completed'));assert.ok(!JSON.stringify(state.task.messages).includes('PRIVATE_VALUE'));await panel.screenshot({path:join(out,'complete.png')});
 if(restartBrowser){
  modelId=state.task.job.tabId;
  const savedLogin=await panel.evaluate(async tabId=>(await chrome.scripting.executeScript({
   target:{tabId},world:'MAIN',func:()=>({url:location.href,cookiePresent:/(?:^|; )friday_fixture_login=active(?:;|$)/.test(document.cookie)})
  }))[0].result,modelId);
  assert.deepEqual(savedLogin,{url:modelURL,cookiePresent:true});
 }
 const deliveredId=state.task.job.id;const duplicate=await panel.evaluate(async({tabId,deliveredId})=>(await chrome.scripting.executeScript({target:{tabId},func:id=>chrome.runtime.sendMessage({type:'harness-event',event:{id,type:'done',text:'This duplicate must not execute anything.'}}),args:[deliveredId]}))[0].result,{tabId:modelId,deliveredId});assert.equal(duplicate.ok,true);assert.equal(duplicate.duplicate,true);assert.equal(submitted,1);
 const savedId=state.task.id,savedSession=state.task.sessionId;await panel.reload();assert.equal((await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'}))).result.task.events.at(-1).text,reply);
 await panel.locator('#new-chat').click();
 await panel.waitForFunction(async id=>(await chrome.runtime.sendMessage({type:'state'})).result?.conversationId!==id,savedSession);
 await panel.getByRole('button',{name:'History',exact:true}).click();await panel.locator('#history-list button').first().click();await panel.getByRole('button',{name:'Continue this chat',exact:true}).click();
 await panel.waitForFunction(async id=>(await chrome.runtime.sendMessage({type:'state'})).result?.task?.id===id,savedId);
 const restored=(await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'}))).result;assert.equal(restored.task.sessionId,savedSession);assert.equal(submitted,1);
 const counts=await counters(modelId);
 assert.deepEqual(originalCounts||counts,{requests:5,tasks:4,failures:[]});
 if(reopenMode)assert.deepEqual(counts,{requests:0,tasks:0,failures:[]});
 assert.equal((await panel.evaluate(async url=>(await chrome.tabs.query({})).filter(t=>t.url===url).length,modelURL)),1);
 if(restartBrowser){
  const tabIds=await panel.evaluate(async url=>(await chrome.tabs.query({})).filter(t=>t.url===url).map(t=>t.id),targetURL);
  assert.equal(tabIds.length,restoreTabs?1:0);
  if(restoreTabs)assert.ok(state.task.tabIds.includes(tabIds[0]),'Restored task tab must be recognized under its current ID');
  else assert.equal(state.task.missingTabs.length,1,'A closed task tab must remain recorded as missing');
 }
 fs.writeFileSync(join(out,'result.json'),JSON.stringify({status:'passed',actionStage,syntheticProvider:true,originalIntroduction:true,structuredSchemas:true,originalIncrementalContext:true,independentBatch:true,fullReplyCharacters:reply.length,duplicateTerminalAcknowledged:true,approvalRefresh:true,midstreamRefresh:true,workerRestart:!reopenMode,browserRestart:restartBrowser,providerTabReopened:reopenMode&&!reloadProvider,providerTabRefreshed:reloadProvider,completionRefresh:true,historyRestoration:true,modelRequests:(originalCounts||counts).requests,...(reopenMode?{reopenedChatRequests:counts.requests}:{}),...(restartBrowser?{profileCookieRetained:true,taskTabRestored:restoreTabs}:{}),duplicateModelTabs:0,submissions:submitted,receipts:state.task.receipts.map(r=>({name:r.name,status:r.status}))},null,2));console.log('Original protocol Chrome acceptance passed after '+(actionStage?actionStage+' worker interruption.':restartBrowser?'a full browser restart.':reloadProvider?'a provider tab refresh.':reopenMode?'reopening the provider tab.':'a worker restart.'));
}catch(error){if(panel)try{fs.writeFileSync(join(out,'failure.txt'),await panel.locator('body').innerText({timeout:3000}));fs.writeFileSync(join(out,'failure-state.json'),JSON.stringify(await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'})),null,2));}catch{}throw error;}finally{await context.close();await secureFixture?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}

async function expectStoredTask(matches,description){
 for(let check=0;check<100;check++){
  const task=await panel.evaluate(async()=>(await chrome.storage.local.get('fridayBrowser')).fridayBrowser?.task);
  if(task&&matches(task))return;
  await new Promise(resolve=>setTimeout(resolve,50));
 }
 assert.fail('Timed out waiting for '+description);
}
