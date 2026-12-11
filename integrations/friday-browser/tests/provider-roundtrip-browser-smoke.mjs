// Complete website connector round trips inside an offline Chromium profile.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join,resolve} from 'node:path';
import {chromium} from '../../browser_harness/node_modules/playwright-core/index.mjs';
import {cleanupFixture} from './fixture-cleanup.mjs';
import {stopExtensionWorker,assertExtensionWorkerRestarted} from './worker-restart-fixture.mjs';
import {providerHTTPSFixture} from './provider-https-fixture.mjs';

const catalog=[
 {site:'gemini-web',name:'Gemini',url:'https://gemini.google.com/app/friday-fixture',restartWhileStreaming:true,
  editor:'<rich-textarea><div id="composer" role="textbox" contenteditable="true"></div></rich-textarea>',
  user:'<user-query><div class="query-text-line" data-user></div></user-query>',
  answer:'<model-response><message-content><div class="model-response-text" data-answer><div class="markdown" aria-busy="false" data-text></div></div></message-content><button aria-label="Copy">Copy</button></model-response>',
  send:'<button id="send" class="send-button" aria-label="Send message">Send</button>'},
 {site:'deepseek-web',name:'DeepSeek',url:'https://chat.deepseek.com/a/chat/s/friday-fixture',
  editor:'<textarea id="composer" placeholder="Message DeepSeek"></textarea>',
  user:'<div class="ds-message"><div class="ds-collapsible-text" data-user></div></div>',
  answer:'<div class="ds-message"><div class="ds-assistant-message-main-content" data-text></div></div><button aria-label="Copy">Copy</button>',
  send:'<button id="send" aria-label="Send" disabled>Send</button>'},
 {site:'kimi-web',name:'Kimi',url:'https://www.kimi.ai/chat/friday-fixture',restartWhileStreaming:true,
  editor:'<div id="composer" class="chat-input-editor" role="textbox" contenteditable="true"></div>',
  user:'<div class="segment-user"><div class="user-content__text" data-user></div></div>',
  answer:'<div class="segment-assistant"><div class="markdown-container"><div class="markdown" data-text></div></div><button class="copy-button" aria-label="Copy">Copy</button></div>',
  send:'<button id="send" aria-label="Send">Send</button>'},
 {site:'claude-web',name:'Claude',url:'https://claude.ai/chat/friday-fixture',renderedCode:true,rendererStatus:true,
  editor:'<div id="composer" class="ProseMirror" role="textbox" contenteditable="true"></div>',
  user:'<div data-testid="user-message" data-user></div>',
  answer:'<div data-testid="assistant-message"><div class="standard-markdown" data-text></div><button aria-label="Copy">Copy</button></div>',
  send:'<button id="send" aria-label="Send message">Send</button>'},
 {site:'grok-web',name:'Grok',url:'https://grok.com/c/friday-fixture',renderedCode:true,
  editor:'<textarea id="composer" aria-label="Message Grok"></textarea>',
  user:'<div class="message-bubble" data-role="user" data-user></div>',
  answer:'<div class="message-bubble" data-role="assistant"><div class="response-content-markdown" data-text></div><button aria-label="Copy">Copy</button></div>',
  send:'<button id="send" data-testid="chat-submit">Send</button>'},
 {site:'mistral-web',name:'Mistral',url:'https://chat.mistral.ai/chat/friday-fixture',renderedCode:true,rendererStatus:true,
  editor:'<div id="composer" class="rich-text-editor ProseMirror" role="textbox" contenteditable="true"></div>',
  user:'<div data-message-role="user" data-user></div>',
  answer:'<div data-message-role="assistant"><div data-testid="text-message-part" data-text></div><button aria-label="Copy response">Copy</button></div>',
  send:'<button id="send" aria-label="Send message">Send</button>'},
 {site:'qwen-web',name:'Qwen',url:'https://chat.qwen.ai/c/friday-fixture',renderedCode:true,
  editor:'<textarea id="chat-input" data-composer placeholder="Ask Qwen"></textarea>',
  user:'<div id="user-message-TURN_ID" data-user></div>',
  answer:'<div id="response-content-container-TURN_ID"><div data-text></div><button aria-label="Copy response">Copy</button></div>',
  send:'<button id="send-message-button" data-send>Send</button>'},
 {site:'zai-web',name:'Z.ai',url:'https://chat.z.ai/c/friday-fixture',renderedCode:true,rendererStatus:true,
  editor:'<textarea id="chat-input" data-composer></textarea>',
  user:'<div id="message-user-TURN_ID" class="user-message" data-user></div>',
  answer:'<div id="message-assistant-TURN_ID"><div id="response-content-container-TURN_ID" data-text></div><button class="copy-response-button" aria-label="Copy response">Copy</button></div>',
  send:'<button id="send-message-button" data-send>Send</button>'},
 {site:'minimax-web',name:'MiniMax',url:'https://agent.minimax.io/chat/friday-fixture',renderedCode:true,
  editor:'<textarea id="composer" data-testid="message-textarea"></textarea>',
  user:'<div data-testid="user-message" data-user></div>',
  answer:'<div data-testid="assistant-message"><div data-text></div><button aria-label="Copy response">Copy</button></div>',
  send:'<button id="send" data-testid="send-button" aria-label="Send message">Send</button>'},
 {site:'meta-web',name:'Meta AI',url:'https://www.meta.ai/c/friday-fixture',renderedCode:true,
  editor:'<div id="composer" role="textbox" contenteditable="true"></div>',
  user:'<div data-message-author-role="user" data-user></div>',
  answer:'<div data-message-role="assistant"><div data-text></div><button role="button" aria-label="Copy">Copy</button></div>',
  send:'<button id="send" role="button" aria-label="Send message">Send</button>'},
 {site:'copilot-web',name:'Microsoft Copilot',url:'https://copilot.com/chats/friday-fixture',renderedCode:true,
  editor:'<textarea id="userInput" data-composer aria-label="Message Copilot"></textarea>',
  user:'<div data-content="user-message" data-user></div>',
  answer:'<div data-content="ai-message"><div data-text></div><button aria-label="Copy response">Copy</button></div>',
  send:'<button id="send" data-testid="submit-button">Send</button>'},
 {site:'perplexity-web',name:'Perplexity',url:'https://www.perplexity.ai/search/friday-fixture',renderedCode:true,restartWhileStreaming:true,
  editor:'<textarea id="composer" placeholder="Ask anything..."></textarea>',
  user:'<div data-testid="query" data-user></div>',
  answer:'<div data-testid="answer"><div data-text></div><button aria-label="Copy response">Copy</button></div>',
  send:'<button id="send" aria-label="Submit">Send</button>'}
];
const closeProvider=process.argv.includes('--close-provider');
const requested=process.argv.slice(2).filter(arg=>arg!=='--close-provider');
const providers=requested.length?catalog.filter(row=>requested.includes(row.site)):catalog;
if(requested.length!==0&&providers.length!==requested.length)throw Error('Choose distinct provider IDs from the fixture catalog.');
const targetURL='http://friday-fixture.test/roundtrip';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'../../output/playwright/friday-browser/provider-roundtrip');
fs.mkdirSync(out,{recursive:true});
const extension=fs.mkdtempSync(join(os.tmpdir(),'friday-workflow-extension-'));
const profile=fs.mkdtempSync(join(os.tmpdir(),'friday-workflow-profile-'));
fs.cpSync(join(root,'extension'),extension,{recursive:true});
const manifestPath=join(extension,'manifest.json'),manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
manifest.host_permissions=[new URL(targetURL).origin+'/*',...providers.map(p=>new URL(p.url).origin+'/*')];
fs.writeFileSync(manifestPath,JSON.stringify(manifest));

function website(provider,tabId,reply,history=''){
 const fixture=JSON.stringify({provider,tabId,reply});
 return `<!doctype html><title>${provider.name} roundtrip fixture</title>
 <style>#composer,[data-composer]{min-height:55px;display:block}#composer,[data-composer],article,[data-text],[data-user]{white-space:pre-wrap}</style>
 <main>${history}</main><section>${provider.editor}${provider.send}</section><script>
 const {provider,tabId,reply}=${fixture};
 const editor=document.querySelector('#composer,[data-composer]'),send=document.querySelector('#send,[data-send]');
 let calls=0;window.submissions=[];window.fixtureErrors=[];window.contextParts=[];
 const transfers=new Map();
 const text=()=>editor.matches('textarea')?editor.value:editor.innerText;
 if(provider.site==='deepseek-web')editor.oninput=()=>{send.disabled=!text().trim();};
 const newline=String.fromCharCode(10),fence=String.fromCharCode(96).repeat(3);
 const wire=(name,args)=>['HARNESS_TOOL_CALL',fence+'json',JSON.stringify({name,arguments:args}),fence].join(newline);
 send.onclick=()=>{
  const prompt=text();if(!prompt)return;
  if(editor.matches('textarea'))editor.value='';else editor.replaceChildren();
  if(provider.site==='deepseek-web')send.disabled=true;
  const article=document.createElement('article'),turnId=String(window.submissions.length+1);
  article.innerHTML=provider.user.replaceAll('TURN_ID',turnId);
  article.querySelector('[data-user]').textContent=prompt;
  document.querySelector('main').append(article);
  let answer;
  try{
   const requestText=provider.site==='kimi-web'?JSON.parse(prompt.slice(prompt.indexOf('{"requestText":'))).requestText:prompt;
   const intro=requestText.includes('Friday Browser platform note:')&&requestText.includes('HOW TO REQUEST AN ACTION');
   const partStart=requestText.indexOf(newline+'FRIDAY_CONTEXT_PART_JSON'+newline);
   const commit=requestText.split(newline).find(line=>line.startsWith('FRIDAY_CONTEXT_COMMIT '));
   window.submissions.push(intro?'intro':partStart>=0?'context':'request');
   if(intro)answer='HARNESS_READY';
   else if(partStart>=0){
    const part=JSON.parse(requestText.slice(partStart+('FRIDAY_CONTEXT_PART_JSON').length+2,requestText.indexOf(newline+'FRIDAY_CONTEXT_PART_END',partStart)));
    if(!transfers.has(part.transferId))transfers.set(part.transferId,Array(part.total).fill(null));
    const fragments=transfers.get(part.transferId);
    if(fragments[part.part-1]!==null)throw Error('Duplicate context part');
    fragments[part.part-1]=part.content;
    window.contextParts.push(part.transferId+':'+part.part);
    answer='FRIDAY_CONTEXT_ACK '+part.transferId+' '+part.part+'/'+part.total;
   }
   else{
    const fragments=commit?transfers.get(commit.slice('FRIDAY_CONTEXT_COMMIT '.length)):null;
    if(commit&&(!fragments||fragments.includes(null)))throw Error('Missing context part at commit');
    const envelope=JSON.parse(fragments?fragments.join(''):requestText.slice(requestText.lastIndexOf(newline+'{')+1));
    const tool=envelope.messages.filter(message=>message.role==='tool').at(-1);
    if(++calls===1)answer=wire('read',{tabId});
    else{
     if(!tool?.toolCallId)throw Error('Missing correlated tool result');
     const result=JSON.parse(tool.content[0].text);
     if(calls===2){
      const button=result.elements.find(item=>item.label==='Record result');
      answer=wire('click',{tabId,documentId:result.documentId,elementId:button.elementId});
     }else{
      if(calls!==3||!result.after?.text.includes('Recorded once.'))throw Error('Missing verified click result');
      answer=reply;
     }
    }
   }
  }catch(error){window.fixtureErrors.push(error.message);answer='Fixture error: '+error.message;}
  setTimeout(()=>{
   article.insertAdjacentHTML('beforeend',provider.answer.replaceAll('TURN_ID',turnId));
   const output=article.querySelector('[data-text]');
   if(answer===reply){
    const completion=article.querySelector('button'),parent=completion.parentElement;
    completion.remove();
    output.textContent=reply.slice(0,Math.floor(reply.length/2));
    window.finishReply=()=>{
     output.textContent=reply;
     parent.append(completion);
     delete window.finishReply;
    };
   }else if(provider.renderedCode&&answer.startsWith('HARNESS_TOOL_CALL'+newline)){
    const heading=document.createElement('p'),pre=document.createElement('pre'),code=document.createElement('code');
    heading.textContent='HARNESS_TOOL_CALL';code.textContent=answer.split(newline)[2];
    pre.append(code);output.append(heading,pre);
   }else output.textContent=answer;
   if(provider.rendererStatus){
    const status=document.createElement('span');status.setAttribute('role','status');
    status.textContent='Provider renderer status';output.append(status);
   }
  },100);
 };
 </script>`;
}

const pages=new Map();
const secureFixture=closeProvider?await providerHTTPSFixture(extension,providers.map(p=>p.url),host=>pages.get(host)):null;
const context=await chromium.launchPersistentContext(profile,{
 executablePath:join(os.homedir(),'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'),
 headless:true,viewport:{width:480,height:950},args:[...(secureFixture?.args||['--host-resolver-rules=MAP * ~NOTFOUND']),'--disable-extensions-except='+extension,'--load-extension='+extension]
});
let panel,current;
const panelErrors=[];
try{
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 panel=await context.newPage();panel.on('pageerror',error=>panelErrors.push(error.message));
 await panel.goto('chrome-extension://'+new URL(worker.url()).host+'/panel.html');
 const ask=async(type,data={})=>{
  const result=await panel.evaluate(({type,data})=>chrome.runtime.sendMessage({type,...data}),{type,data});
  assert.equal(result.ok,true,result.error);return result.result;
 };
 const tabId=url=>panel.evaluate(async url=>(await chrome.tabs.query({})).find(tab=>tab.url===url).id,url);
 async function waitForPhase(phase,{restartingJob,recoveringClosedTab}={}){
  const restartLimit=Date.now()+15000;
  for(let attempt=0;attempt<260;attempt++){
   const task=(await ask('state')).task;
   if(task?.phase===phase)return;
   const transition=recoveringClosedTab?'Reconnecting to the saved model reply':'Browser worker restarted';
   if(task?.phase==='interrupted'&&!(restartingJob&&task.job?.id===restartingJob&&Date.now()<restartLimit&&task.status.startsWith(transition)))throw Error(task.status);
   if(phase!=='complete'&&task?.phase==='complete')throw Error('Task finished before '+phase+': '+task.messages.at(-1)?.content?.[0]?.text);
   await new Promise(resolve=>setTimeout(resolve,200));
  }
  throw Error('Timed out waiting for '+phase);
 }
 await context.route(targetURL+'**',route=>route.fulfill({contentType:'text/html',body:
  '<!doctype html><title>Friday action fixture</title><button>Record result</button><p>Waiting.</p><script>window.writes=0;document.querySelector("button").onclick=()=>{window.writes++;document.querySelector("p").textContent="Recorded once.";};</script>'}));
 const target=await context.newPage(),results=[];
 for(const provider of providers){
  current=provider.name;
  const taskURL=targetURL+'?provider='+provider.site;
  await target.goto(taskURL);
  assert.equal(await target.evaluate(()=>isSecureContext),false);
  const targetTab=await tabId(taskURL),reply=provider.name+' verified the local update. '.repeat(50).trim()+' FULL_REPLY_END';
  assert.equal(await panel.evaluate(async tabId=>{
   await chrome.scripting.executeScript({target:{tabId},files:['selection-agent.js']});
   return (await chrome.tabs.sendMessage(tabId,{type:'friday-selection-ping'})).ok;
  },targetTab),true);
  const host=new URL(provider.url).hostname;
  if(closeProvider)pages.set(host,website(provider,targetTab,reply));
  else await context.route(provider.url,route=>route.fulfill({contentType:'text/html',body:website(provider,targetTab,reply)}));
  const model=await context.newPage();await model.goto(provider.url);
  assert.equal(await model.title(),provider.name+' roundtrip fixture');
  const modelTab=await tabId(provider.url);
  await ask('new-session');await ask('select-provider',{site:provider.site});
  assert.equal((await ask('connect',{tabId:modelTab})).ready,true);
  await ask('scope',{tabIds:[targetTab]});await ask('approval-setting',{enabled:true});
  await panel.bringToFront();await panel.locator('#prompt').fill('Verify the local fixture and click Record result once.');
  await panel.locator('#send').click();
  await waitForPhase('approval');
  await panel.locator('#approve').waitFor({timeout:65000});
  assert.equal(await target.evaluate(()=>window.writes),0);
  const pendingCall=(await ask('state')).task.pendingCall.id;
  await panel.reload();await panel.bringToFront();
  assert.equal((await ask('state')).task.pendingCall.id,pendingCall);
  await panel.locator('#approve').waitFor();
  await panel.locator('#approve').click();
  await panel.locator('#stream').waitFor({timeout:65000});
  const midstream=(await ask('state')).task;
  assert.ok(midstream.streaming.length>0&&reply.startsWith(midstream.streaming));
  assert.ok(!midstream.streaming.includes('FULL_REPLY_END'));
  assert.equal(await target.evaluate(()=>window.writes),1);
  const initialSubmissions=await model.evaluate(()=>window.submissions.slice());
  await panel.reload();await panel.bringToFront();
  await panel.locator('#stream').waitFor({timeout:65000});
  const reloaded=(await ask('state')).task;
  assert.equal(reloaded.id,midstream.id);
  assert.equal(reloaded.job.id,midstream.job.id);
  assert.equal(reloaded.streaming,midstream.streaming);
  assert.deepEqual(await model.evaluate(()=>window.submissions),initialSubmissions);
  const stopped=!closeProvider&&provider.restartWhileStreaming?await stopExtensionWorker(context,panel):null;
  const readCounters=page=>page.evaluate(()=>({submissions:window.submissions,errors:window.fixtureErrors,contextParts:window.contextParts}));
  const originalCounters=closeProvider?await readCounters(model):null;
  let reopened;
  if(closeProvider){
   const history=await model.evaluate(({user,answer,reply})=>{
    const main=document.querySelector('main').cloneNode(true),latest=main.lastElementChild;
    latest.replaceChildren(latest.firstElementChild);
    latest.insertAdjacentHTML('beforeend',answer.replaceAll('TURN_ID',String(main.children.length)));
    latest.querySelector('[data-text]').textContent=reply;
    const later=document.createElement('article');
    later.innerHTML=(user+answer).replaceAll('TURN_ID',String(main.children.length+1));
    later.querySelector('[data-user]').textContent='A later unrelated question.';
    later.querySelector('[data-text]').textContent='This unrelated answer must stay outside Friday.';
    return main.innerHTML+later.outerHTML;
   },{user:provider.user,answer:provider.answer,reply});
   pages.set(host,website(provider,targetTab,reply,history));
   assert.equal((await ask('state')).task.phase,'thinking');
   const opening=context.waitForEvent('page');
   await model.close();
   reopened=await opening;
   await reopened.waitForURL(provider.url,{waitUntil:'domcontentloaded'});
   assert.notEqual(await tabId(provider.url),modelTab);
  }else await model.evaluate(()=>window.finishReply());
  await waitForPhase('complete',stopped||reopened?{restartingJob:midstream.job.id,recoveringClosedTab:!!reopened}:undefined);
  if(stopped)await assertExtensionWorkerRestarted(context,stopped);
  await panel.getByText('Done',{exact:true}).waitFor({timeout:65000});
  const done=(await ask('state')).task;
  assert.equal(done.provider,provider.site);
  assert.equal(done.job.id,midstream.job.id);
  assert.equal(done.messages.at(-1).content[0].text,reply);
  assert.deepEqual(done.receipts.map(({name,status})=>[name,status]),[['read','completed'],['click','completed']]);
  await panel.reload();
  assert.equal((await ask('state')).task.messages.at(-1).content[0].text,reply);
  assert.equal(await target.evaluate(()=>window.writes),1);
  const observed=reopened?originalCounters:await readCounters(model);
  if(reopened)assert.deepEqual(await readCounters(reopened),{submissions:[],errors:[],contextParts:[]});
  assert.deepEqual(observed.errors,[]);
  assert.deepEqual(observed.submissions.filter(kind=>kind!=='context'),['request','request','request']);
  if(provider.site==='gemini-web')assert.ok(observed.contextParts.length>0);
  assert.equal(new Set(observed.contextParts).size,observed.contextParts.length);
  assert.equal(await panel.evaluate(async url=>(await chrome.tabs.query({})).filter(tab=>tab.url===url).length,provider.url),1);
  results.push({provider:provider.name,replyCharacters:reply.length,actions:1,prompts:observed.submissions.length,contextParts:observed.contextParts.length,refreshes:3,midstreamRefresh:true,workerRestart:!!stopped,...(reopened?{providerTabReopened:true,reopenedChatRequests:0,laterReplyIgnored:true}:{})});
  console.log('PASS '+provider.name+(reopened?' closed-tab recovery':' tool round trip and midstream refresh'));
 }
 assert.deepEqual(panelErrors,[]);
 fs.writeFileSync(join(out,closeProvider?'closed-tab-result.json':requested.length?'subset-result.json':'result.json'),JSON.stringify({syntheticProviders:true,results},null,2));
}catch(error){
 if(panel)fs.writeFileSync(join(out,'failure.json'),JSON.stringify({provider:current,error:error.stack,panelErrors,
  panelText:await panel.locator('body').innerText({timeout:2000}).catch(()=>''),
  state:await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'})).catch(()=>null)},null,2));
 throw error;
}finally{await context.close();await secureFixture?.close();cleanupFixture(profile,extension);}
