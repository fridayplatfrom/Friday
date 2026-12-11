// Real Chromium extension smoke test in an isolated disposable profile.
// The model is a routed synthetic website, NOT a live ChatGPT acceptance test.
import fs from 'node:fs';import {resolve,join} from 'node:path';import os from 'node:os';import assert from 'node:assert/strict';import {createServer} from 'node:http';
import {chromium} from '../../browser_harness/node_modules/playwright-core/index.mjs';
const advanced=process.argv.includes('--advanced');
const taskOnly=process.argv.includes('--task-only');
const richEditor=process.argv.includes('--rich-editor');
const sendLayout=process.argv.includes('--portal-send')?'portal':process.argv.includes('--external-send')?'associated':process.argv.includes('--semantic-send')?'semantic':'siblings';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'../../output/playwright/friday-browser',richEditor?'rich-editor-v066':sendLayout==='siblings'?(advanced?'advanced-v060':'basic-v060'):'send-'+sendLayout);fs.mkdirSync(out,{recursive:true});
const extension=fs.mkdtempSync(join(os.tmpdir(),'friday-extension-fixture-'));fs.cpSync(join(root,'extension'),extension,{recursive:true});
const manifest=JSON.parse(fs.readFileSync(join(extension,'manifest.json'),'utf8'));manifest.host_permissions=['http://127.0.0.1/*','https://chatgpt.com/*'];fs.writeFileSync(join(extension,'manifest.json'),JSON.stringify(manifest));
let submitted=0,tabId;
const form=`<!doctype html><title>Friday synthetic form</title><style>body{font:18px system-ui;padding:60px;background:#f5f7f6}input,button{font:inherit;padding:12px;margin:12px}main{max-width:700px}</style><main><h1>Friday browser control test</h1><p>Synthetic local data only.</p><form><label for="bags">School bag search</label><input id="bags" name="search"><button>Search bags</button></form><p id="result">No search yet.</p><input type="password" aria-label="Password" value="DO_NOT_SHARE"><script>document.querySelector('form').onsubmit=async e=>{e.preventDefault();await fetch('/submit',{method:'POST'});document.querySelector('#result').textContent='Saved school bags search.';};</script></main>`;
const server=createServer((req,res)=>{if(req.url==='/submit'){submitted++;res.end('ok');}else if(req.url==='/frame'){res.setHeader('Content-Type','text/html');res.end('<label>Frame search<input name="frameSearch"></label>');}else{res.setHeader('Content-Type','text/html');res.end(form);}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
const editor=richEditor?'<div id="prompt-textarea" role="textbox" contenteditable="true" aria-label="Ask ChatGPT"></div>':'<textarea id="prompt-textarea" aria-label="Ask ChatGPT"></textarea>';
const sendMarkup=sendLayout==='siblings'?editor+'<button data-testid="send-button">Send</button>':sendLayout==='portal'?'<section><form id="chat-editor">'+editor+'</form><div><button type="button" data-testid="send-button">Send</button></div></section>':'<form id="chat-editor">'+editor+'</form><button form="chat-editor" type="submit" '+(sendLayout==='associated'?'data-testid="send-button"':'aria-label="Deliver"')+'>Deliver</button>';
const fixture=()=>`<!doctype html><title>Friday fixture model</title><main id="chat"></main>${sendMarkup}<script>
let n=0;let total=0;window.sendClickCount=0;document.querySelector('#chat-editor')?.addEventListener('submit',e=>e.preventDefault());const wire=(name,args)=>'HARNESS_TOOL_CALL\\n\u0060\u0060\u0060json\\n'+JSON.stringify({name,arguments:args})+'\\n\u0060\u0060\u0060';
let literal='';window.decoratedUrls=0;
if(${richEditor})document.querySelector('#prompt-textarea').addEventListener('input',()=>{
 const editor=document.querySelector('#prompt-textarea');literal=editor.innerText;
 const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT),nodes=[];let node;while(node=walker.nextNode())nodes.push(node);
 for(const node of nodes){const value=node.nodeValue,pattern=/https?:[/][/][^" ]+/g;let match,at=0;const fragment=document.createDocumentFragment();while(match=pattern.exec(value)){fragment.append(document.createTextNode(value.slice(at,match.index)));const icon=document.createElement('span');icon.className='Mention-hIgCkC ProseMirror-widget';icon.setAttribute('data-inline-url-icon','');icon.setAttribute('aria-hidden','true');icon.setAttribute('contenteditable','false');const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),style=document.createElementNS('http://www.w3.org/2000/svg','style');style.textContent='@media screen { .url-icon { opacity: 1; } }';svg.append(style);icon.append(svg,document.createTextNode('Open URL'));fragment.append(icon,document.createTextNode(match[0]));window.decoratedUrls++;at=match.index+match[0].length;}if(at){fragment.append(document.createTextNode(value.slice(at)));node.replaceWith(fragment);}}
});
document.querySelector('button').onclick=()=>{window.sendClickCount++;const input=document.querySelector('#prompt-textarea'),text=${richEditor} ?literal:input.value;if(!text)return;if(${richEditor}){input.replaceChildren();literal='';}else input.value='';const intro=text.includes('Friday Browser platform note:')&&text.includes('HOW TO REQUEST AN ACTION');const article=document.createElement('article');article.dataset.testid='conversation-turn-'+total;article.dataset.turnKey='fixture-'+total;total++;const user=document.createElement('div');user.dataset.messageAuthorRole='user';user.textContent=text;article.append(user);document.querySelector('main').append(article);if(!intro)n++;
setTimeout(()=>{let answer;if(intro)answer='HARNESS_READY';else if(n===1)answer=wire('read',{tabId:${tabId}});else if(n===2||n===3){const envelope=JSON.parse(text.slice(text.lastIndexOf('\\n{')+1));const result=envelope.messages.findLast(m=>m.role==='tool');const data=JSON.parse(result.content[0].text);const page=data.after||data,field=page.elements.find(e=>e.label===(n===2?'School bag search':'Search bags'));answer=wire(n===2?'fill':'click',{tabId:${tabId},documentId:page.documentId,elementId:field.elementId,...(n===2?{text:'school bags'}:{})});}else answer='BROWSER_SMOKE_COMPLETE - the form search completed once.';
const assistant=document.createElement('div');assistant.dataset.messageAuthorRole='assistant';assistant.style.whiteSpace='pre-wrap';assistant.textContent=answer.replaceAll('\\n','\u005cn');const copy=document.createElement('button');copy.dataset.testid='copy-turn-action-button';copy.textContent='Copy';article.append(assistant,copy);},100);};</script>`;
const executable=join(os.homedir(),'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe');
const profile=fs.mkdtempSync(join(os.tmpdir(),'friday-browser-smoke-'));
const context=await chromium.launchPersistentContext(profile,{executablePath:executable,headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension],viewport:{width:410,height:900}});
const errors=[];context.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
let liveWorker,livePanel;
try{
 context.setDefaultTimeout(30000);
 const background=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');const id=new URL(background.url()).host;
 // MV3 workers can stop normally while idle. Use the durable extension page
 // for Chrome API probes rather than keeping a stale service-worker handle.
 const panel=await context.newPage();livePanel=panel;await panel.goto('chrome-extension://'+id+'/panel.html');await panel.evaluate(()=>chrome.runtime.sendMessage({type:'approval-setting',enabled:true}));const worker=panel;liveWorker=worker;
 await context.route('https://chatgpt.com/**',route=>route.fulfill({contentType:'text/html',body:fixture()}));
 const target=await context.newPage();await target.goto(url);
 tabId=await worker.evaluate(async origin=>(await chrome.tabs.query({})).find(t=>t.url?.startsWith(origin)).id,url);
 const model=await context.newPage();await model.goto('https://chatgpt.com/');
 await panel.bringToFront();
 await panel.getByRole('heading',{name:'Ask Friday.'}).waitFor();await panel.screenshot({path:join(out,'panel.png')});console.log('Panel loaded');
 // Seed the already-open routed fixture as the explicit saved chat. Chrome-created
 // first navigations can precede Playwright routing; never contact a live provider
 // merely to test automatic restoration/reuse.
 const modelId=await worker.evaluate(async()=>(await chrome.tabs.query({})).find(t=>t.url==='https://chatgpt.com/').id);
 await panel.evaluate(async tabId=>{const r=await chrome.runtime.sendMessage({type:'connect',tabId});if(!r.ok)throw Error(r.error);},modelId);
 if(!taskOnly){await panel.getByRole('button',{name:'Models',exact:true}).click();
 await panel.getByRole('button',{name:/^ChatGPT/}).click();
 await panel.bringToFront();
 await panel.getByRole('dialog',{name:'Models',exact:true}).waitFor({state:'hidden',timeout:30000});
 await panel.screenshot({path:join(out,'harness-models.png')});
 await panel.bringToFront();console.log('Harness Models source selected and reused the saved provider automatically');}
 if(advanced){await panel.getByRole('button',{name:'Controls',exact:true}).click();await panel.getByRole('button',{name:'Native controls',exact:true}).click();await panel.getByRole('button',{name:'Controls',exact:true}).click();}
 // No manual tab selection: the user last viewed this website, then the model.
 await target.bringToFront();await model.bringToFront();await panel.bringToFront();
 await panel.getByRole('button',{name:'Chat',exact:true}).click();await panel.locator('#consent').check();await panel.getByRole('button',{name:'Controls',exact:true}).click();await panel.locator('#automatic').uncheck();await panel.getByRole('button',{name:'Controls',exact:true}).click();await panel.getByRole('textbox',{name:'Task for Friday'}).fill('Search school bags in this local test form.');await panel.getByRole('button',{name:'Start task'}).click();
 let lastApproved='';
 for(let step=0;step<2;step++){
  const diagnosis=setInterval(()=>void panel.evaluate(async()=>{const r=await chrome.runtime.sendMessage({type:'state'});return {phase:r.result?.task?.phase,status:r.result?.task?.status,health:r.result?.task?.listenerHealth};}).then(v=>console.log('Task observation',JSON.stringify(v))).catch(()=>{}),10000);
  try{await panel.getByRole('button',{name:'Allow once',exact:true}).waitFor({timeout:60000});}finally{clearInterval(diagnosis);}
  await panel.waitForFunction(previous=>{const b=document.querySelector('#approve');return b&&!b.disabled&&b.dataset.callId&&b.dataset.callId!==previous&&!document.querySelector('#approval').hidden;},lastApproved,{timeout:30000});
  await panel.bringToFront();console.log('Reviewing approval',step+1);
  if(step===0){
   const before=await panel.evaluate(async()=>{const r=await chrome.runtime.sendMessage({type:'state'});return {callId:r.result.task.pendingCall.id,jobId:r.result.task.job.id};});
   const requestsBefore=await panel.evaluate(async modelId=>(await chrome.scripting.executeScript({target:{tabId:modelId},func:()=>document.querySelectorAll('[data-message-author-role="user"]').length}))[0].result,modelId);
   await panel.reload();await panel.getByRole('button',{name:'Allow once',exact:true}).waitFor();
   const after=await panel.evaluate(async()=>{const r=await chrome.runtime.sendMessage({type:'state'});return {callId:r.result.task.pendingCall.id,jobId:r.result.task.job.id};});assert.deepEqual(after,before);assert.equal(submitted,0);
   assert.equal(await panel.evaluate(async modelId=>(await chrome.scripting.executeScript({target:{tabId:modelId},func:()=>document.querySelectorAll('[data-message-author-role="user"]').length}))[0].result,modelId),requestsBefore);
  }
  // A proposed field change/click has not run before approval.
  if(step===0)assert.equal(await worker.evaluate(async targetId=>(await chrome.scripting.executeScript({target:{tabId:targetId},func:()=>document.querySelector('#bags').value}))[0].result,tabId),'');else assert.equal(submitted,0);
  const approvedCall=await panel.evaluate(async()=>{const r=await chrome.runtime.sendMessage({type:'state'});return r.result.task.pendingCall.id;});
  assert.equal(await panel.locator('#approve').getAttribute('data-call-id'),approvedCall);lastApproved=approvedCall;
  // A full extension page substitutes for Chrome's side panel in this fixture.
  // Keep the task tab active for native input, as it is with a real side panel.
  if(advanced){await target.bringToFront();await panel.evaluate(()=>document.querySelector('#approve').click());}
  else await panel.getByRole('button',{name:'Allow once',exact:true}).click();console.log('Approved',step+1);
  // The next approval can replace the old card before automation observes a
  // hidden frame. Correlate by call ID rather than by the shared button label.
  await panel.waitForFunction(async id=>{const r=await chrome.runtime.sendMessage({type:'state'});return r.result?.task?.pendingCall?.id!==id;},approvedCall,{timeout:30000});
 }
 await panel.getByText('BROWSER_SMOKE_COMPLETE - the form search completed once.',{exact:true}).waitFor({timeout:90000});
 await panel.getByText('Done',{exact:true}).waitFor({timeout:15000});
 console.log('Full reply received');
 assert.equal(submitted,1);assert.equal(await worker.evaluate(async targetId=>(await chrome.scripting.executeScript({target:{tabId:targetId},func:()=>document.querySelector('#bags').value}))[0].result,tabId),'school bags');
 const state=await worker.evaluate(async()=>(await chrome.storage.local.get('fridayBrowser')).fridayBrowser);
 assert.equal(state.task.phase,'complete');assert.equal(state.task.receipts.filter(r=>r.name==='click').length,1);assert.ok(!JSON.stringify(state.task.events).includes('DO_NOT_SHARE'));
 const stale=await worker.evaluate(async targetId=>chrome.tabs.sendMessage(targetId,{type:'friday-page',operation:'click',documentId:'stale-document',elementId:'e4'}),tabId);assert.equal(stale.ok,false);assert.equal(submitted,1);
 // Exercise richer DOM controls against disposable local elements, with actual
 // extension content-script messages. These are not extra model submissions.
 await worker.evaluate(async targetId=>chrome.scripting.executeScript({target:{tabId:targetId},func:()=>document.querySelector('main').insertAdjacentHTML('beforeend','<label>Size<select id="size"><option value="s">Small</option><option value="l">Large</option></select></label><label>Gift wrap<input id="gift" type="checkbox"></label><iframe src="/frame" title="Fixture frame"></iframe>')}),tabId);
 await worker.evaluate(async targetId=>{for(let i=0;i<30;i++){const frames=await chrome.webNavigation.getAllFrames({tabId:targetId});if(frames.some(f=>f.frameId>0&&f.url.endsWith('/frame')))return;await new Promise(r=>setTimeout(r,100));}throw Error('Fixture frame failed to load.');},tabId);
 const controls=await worker.evaluate(async targetId=>{
  const call=async args=>chrome.tabs.sendMessage(targetId,{type:'friday-page',...args},{frameId:0});
  let read=(await call({operation:'read'})).result;
  let element=read.elements.find(e=>e.label==='Size');const selected=await call({operation:'select',documentId:read.documentId,elementId:element.elementId,value:'l'});
  read=(await call({operation:'read'})).result;element=read.elements.find(e=>e.label==='Gift wrap');const checked=await call({operation:'check',documentId:read.documentId,elementId:element.elementId,checked:true});
  const frames=await chrome.webNavigation.getAllFrames({tabId:targetId});const child=frames.find(f=>f.frameId>0);
  await chrome.scripting.executeScript({target:{tabId:targetId,frameIds:[child.frameId]},files:['page-agent.js']});const frame=await chrome.tabs.sendMessage(targetId,{type:'friday-page',operation:'read'},{frameId:child.frameId});
  return {selected,checked,frame};
 },tabId);
 assert.equal(controls.selected.result.matches,true);assert.equal(controls.checked.result.checked,true);assert.ok(controls.frame.result.elements.some(e=>e.label==='Frame search'));
 const actual=await worker.evaluate(async targetId=>(await chrome.scripting.executeScript({target:{tabId:targetId},func:()=>({size:document.querySelector('#size').value,gift:document.querySelector('#gift').checked})}))[0].result,tabId);assert.equal(actual.size,'l');assert.equal(actual.gift,true);
 const taskSubmitted=submitted;let nativeKeyVerified=false;
 if(advanced){
  await panel.evaluate(async targetId=>{
   const {NativeInput}=await import(chrome.runtime.getURL('debugger-input.mjs'));
   const read=(await chrome.tabs.sendMessage(targetId,{type:'friday-page',operation:'read'},{frameId:0})).result;
   const element=read.elements.find(e=>e.label==='School bag search'),args={tabId:targetId,documentId:read.documentId,elementId:element.elementId,key:'Enter'};
   const prepared=(await chrome.tabs.sendMessage(targetId,{type:'friday-page',operation:'prepare',focus:true,...args},{frameId:0})).result;
   await new NativeInput(chrome).run(targetId,{name:'press',arguments:args},prepared);
  },tabId);
  for(let i=0;i<30&&submitted!==taskSubmitted+1;i++)await new Promise(r=>setTimeout(r,100));
  assert.equal(submitted,taskSubmitted+1);nativeKeyVerified=true;
 }
 await panel.getByText('BROWSER_SMOKE_COMPLETE - the form search completed once.',{exact:true}).scrollIntoViewIfNeeded();await panel.screenshot({path:join(out,'complete.png')});
 const home=await context.newPage();await home.setViewportSize({width:1280,height:800});await home.goto('chrome-extension://'+id+'/home.html');await home.screenshot({path:join(out,'home.png')});
 const modelRequests=await worker.evaluate(async modelId=>(await chrome.scripting.executeScript({target:{tabId:modelId},func:()=>document.querySelectorAll('[data-message-author-role="user"]').length}))[0].result,modelId);assert.equal(modelRequests,5);
 const sendClicks=await worker.evaluate(async modelId=>(await chrome.scripting.executeScript({target:{tabId:modelId},world:'MAIN',func:()=>window.sendClickCount}))[0].result,modelId);assert.equal(sendClicks,modelRequests);
 if(richEditor)assert.ok(await worker.evaluate(async modelId=>(await chrome.scripting.executeScript({target:{tabId:modelId},world:'MAIN',func:()=>window.decoratedUrls}))[0].result,modelId)>0,'Fixture must actually add the observed URL icon/SVG style nodes');
 await panel.reload();await panel.getByText('BROWSER_SMOKE_COMPLETE - the form search completed once.',{exact:true}).waitFor();assert.equal(submitted,advanced?2:1);
 assert.equal(await panel.evaluate(async modelId=>(await chrome.scripting.executeScript({target:{tabId:modelId},func:()=>document.querySelectorAll('[data-message-author-role="user"]').length}))[0].result,modelId),modelRequests);
 assert.deepEqual(errors,[]);fs.writeFileSync(join(out,advanced?'advanced-result.json':'result.json'),JSON.stringify({status:'passed',advanced,automaticActiveTab:true,syntheticModel:true,realChromeExtension:true,approvalRefresh:true,completionRefresh:true,modelRequests,submitted:taskSubmitted,nativeKeyVerified,totalSyntheticSubmissions:submitted,extraControls:{select:true,checkbox:true,frameRead:true},receipts:state.task.receipts.map(r=>({name:r.name,status:r.status})),pageErrors:errors},null,2));
 console.log('Real extension smoke passed: model → read → approved fill with verification → approved click with verification → full reply; one submission. Send layout: '+sendLayout+'; Send clicks: '+sendClicks+'; accepted requests: '+modelRequests+'.');
}catch(error){
 const bounded=(promise,ms=3000)=>Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('Diagnostic timed out')),ms))]);
 try{fs.writeFileSync(join(out,'failure-state.json'),JSON.stringify(await bounded(livePanel.evaluate(async()=>chrome.runtime.sendMessage({type:'state'}))),null,2));}catch{}
 for(const [i,p]of context.pages().entries()){try{fs.writeFileSync(join(out,'failure-'+i+'.txt'),await p.locator('body').innerText({timeout:2000}));}catch{}}
 for(const [i,p]of context.pages().entries()){try{fs.writeFileSync(join(out,'failure-'+i+'.html'),await bounded(p.content()));}catch{}}
 console.error('Browser errors:',JSON.stringify(errors));throw error;
}finally{await context.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
