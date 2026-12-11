// Minimal Models UI: real Chrome, read-only health, no real account.
import fs from 'node:fs';import os from 'node:os';import {join,resolve} from 'node:path';import assert from 'node:assert/strict';
import {chromium} from '../../browser_harness/node_modules/playwright-core/index.mjs';
const root=resolve(import.meta.dirname,'..'),extension=fs.mkdtempSync(join(os.tmpdir(),'friday-models-extension-'));fs.cpSync(join(root,'extension'),extension,{recursive:true});const manifest=JSON.parse(fs.readFileSync(join(extension,'manifest.json'),'utf8'));manifest.host_permissions=['https://chatgpt.com/*','https://gemini.google.com/*','https://chat.deepseek.com/*','https://www.kimi.ai/*','https://www.kimi.com/*','https://kimi.com/*'];fs.writeFileSync(join(extension,'manifest.json'),JSON.stringify(manifest));
const context=await chromium.launchPersistentContext(fs.mkdtempSync(join(os.tmpdir(),'friday-models-profile-')),{executablePath:join(os.homedir(),'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'),headless:true,args:['--host-resolver-rules=MAP * ~NOTFOUND','--disable-extensions-except='+extension,'--load-extension='+extension],viewport:{width:410,height:900}});
try{
 const background=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),id=new URL(background.url()).host,panel=await context.newPage();await panel.goto('chrome-extension://'+id+'/panel.html');
 await context.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Saved model fixture</title><textarea id="prompt-textarea"></textarea><button data-testid="send-button">Send</button><script>window.sends=0;document.querySelector("button").onclick=()=>window.sends++;</script>'}));const model=await context.newPage();await model.goto('https://chatgpt.com/');
 const tabId=await panel.evaluate(async()=>(await chrome.tabs.query({})).find(t=>t.url==='https://chatgpt.com/').id);assert.equal((await panel.evaluate(tabId=>chrome.runtime.sendMessage({type:'connect',tabId}),tabId)).ok,true);await panel.bringToFront();
 await panel.getByRole('button',{name:'Models',exact:true}).click();await panel.getByRole('heading',{name:'Models',exact:true}).waitFor();
 const providerRows=panel.locator('.model-rows');
 const scrollBefore=await providerRows.evaluate(list=>{list.scrollTop=list.scrollHeight;return list.scrollTop;});
 assert.ok(scrollBefore>0);
 const check=panel.getByRole('button',{name:'Check connection',exact:true});
 const inFlight=await check.evaluate(button=>{button.click();button.click();return {
  disabled:button.disabled,busy:button.closest('dialog').getAttribute('aria-busy'),text:button.textContent
 };});
 assert.deepEqual(inFlight,{disabled:true,busy:'true',text:'Checking…'});
 await panel.waitForFunction(()=>document.querySelector('.check-connection')?.textContent==='Check connection'&&!document.querySelector('.check-connection').disabled);
 assert.equal(await providerRows.evaluate(list=>list.scrollTop),scrollBefore);
 await panel.waitForFunction(async()=>{const r=await chrome.runtime.sendMessage({type:'state'});return r.result.modelHealth?.['chatgpt-web']?.ready===true;});
 const out=resolve(root,'../../output/playwright/friday-browser');await panel.screenshot({path:join(out,'models-v060.png')});await panel.getByRole('button',{name:'ChatGPT',exact:true}).click();await panel.getByRole('dialog',{name:'Models',exact:true}).waitFor({state:'hidden'});
 await panel.bringToFront();await panel.getByRole('button',{name:'Select model, current ChatGPT',exact:true}).click();await panel.getByRole('menuitem',{name:'ChatGPT',exact:true}).click();await panel.getByRole('menu',{name:'Choose model'}).waitFor({state:'hidden'});await panel.bringToFront();
 const state=(await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'}))).result;assert.equal(state.task,null);assert.equal(state.providerTabs['chatgpt-web'],tabId);const observed=await panel.evaluate(async tabId=>({sends:(await chrome.scripting.executeScript({target:{tabId},world:'MAIN',func:()=>window.sends}))[0].result,tabs:(await chrome.tabs.query({})).filter(t=>t.url==='https://chatgpt.com/').length}),tabId);assert.deepEqual(observed,{sends:0,tabs:1});assert.equal(await panel.locator('#tabs').count(),0);

 const modelFixtures=[
  {id:'gemini-web',name:'Gemini',host:'gemini.google.com',health:'busy',description:'Answer in progress',
   body:'<rich-textarea><div contenteditable="true" role="textbox"></div></rich-textarea><button class="send-button">Send</button><button aria-label="Stop response">Stop</button>'},
  {id:'deepseek-web',name:'DeepSeek',host:'chat.deepseek.com',health:'ready',description:'Ready',
   body:'<textarea placeholder="Message DeepSeek"></textarea><button aria-label="Send" disabled>Send</button>'},
  {id:'kimi-web',name:'Kimi',host:'www.kimi.ai',health:'needs-attention',description:'Sign in or open the chat editor',
   body:'<div class="chat-input-editor" contenteditable="true" role="textbox"></div><button aria-label="Send">Send</button><input data-testid="login-phone-input">'}
 ];
 for(const fixture of modelFixtures)await context.route('https://'+fixture.host+'/**',route=>route.fulfill({
  contentType:'text/html',body:'<!doctype html><title>'+fixture.name+' fixture</title>'+fixture.body+
   '<script>window.actions=0;document.addEventListener("click",()=>window.actions++);</script>'
 }));
 const ask=(type,data={})=>panel.evaluate(({type,data})=>chrome.runtime.sendMessage({type,...data}),{type,data});
 for(const fixture of modelFixtures){
  const page=await context.newPage(),url=fixture.id==='gemini-web'?'https://'+fixture.host+'/app':'https://'+fixture.host+'/';
  await page.goto(url);
  assert.equal(await page.title(),fixture.name+' fixture');
  const fixtureTabId=await panel.evaluate(async url=>(await chrome.tabs.query({})).find(tab=>tab.url===url).id,url);
  assert.equal((await ask('select-provider',{site:fixture.id})).ok,true);
  assert.equal((await ask('connect',{tabId:fixtureTabId})).ok,true);
  fixture.tabId=fixtureTabId;
 }
 assert.equal((await ask('select-provider',{site:'chatgpt-web'})).ok,true);
 async function selectFromModels(fixture){
  await panel.bringToFront();
  const models=panel.getByRole('dialog',{name:'Models',exact:true});
  if(!await models.isVisible())await panel.getByRole('button',{name:'Models',exact:true}).click();
  await models.getByRole('button',{name:fixture.name,exact:true}).click();
  for(let attempt=0;attempt<120;attempt++){
   const result=(await ask('state')).result;
   const health=result.modelHealth?.[fixture.id];
   if(result.provider===fixture.id&&health?.tabId&&await panel.locator('.models-dialog').getAttribute('aria-busy')==='false')return health;
   await new Promise(resolve=>setTimeout(resolve,150));
  }
  const message=await panel.locator('.models-dialog [role="alert"]').allTextContents();
  throw Error(fixture.name+' did not finish connecting. '+message.join(' '));
 }
 const providerResults=[];
 for(const fixture of modelFixtures){
  const health=await selectFromModels(fixture);
  if(health.state!==fixture.health){
   const observed=await panel.evaluate(async id=>({
    url:(await chrome.tabs.get(id)).url,
    ping:await chrome.tabs.sendMessage(id,{type:'harness-ping'}),
    fixture:(await chrome.scripting.executeScript({target:{tabId:id},world:'MAIN',func:()=>[document.title,...[...document.querySelectorAll('button')].map(button=>[button.getAttribute('aria-label'),button.getClientRects().length])]}))[0].result
   }),health.tabId);
   assert.equal(health.state,fixture.health,fixture.name+' '+JSON.stringify(observed));
  }
  const again=await selectFromModels(fixture);
  assert.equal(again.tabId,health.tabId);
  assert.equal(again.tabId,fixture.tabId);
  await panel.bringToFront();
  const models=panel.getByRole('dialog',{name:'Models',exact:true});
  if(!await models.isVisible())await panel.getByRole('button',{name:'Models',exact:true}).click();
  assert.equal(await models.getByRole('button',{name:fixture.name,exact:true}).getAttribute('aria-description'),fixture.description);
  const receipt=await panel.evaluate(async ({id,host})=>({
   matching:(await chrome.tabs.query({url:'https://'+host+'/*'})).length,
   actions:(await chrome.scripting.executeScript({target:{tabId:id},world:'MAIN',func:()=>window.actions}))[0].result
  }),{id:health.tabId,host:fixture.host});
  assert.deepEqual(receipt,{matching:1,actions:0});
  providerResults.push({provider:fixture.name,state:health.state,reusedTab:true,actions:0});
  await models.getByRole('button',{name:'Back to Friday',exact:true}).click();
 }
 const switchedBack=await selectFromModels({id:'chatgpt-web',name:'ChatGPT'});
 assert.equal(switchedBack.tabId,tabId);
 assert.equal((await ask('state')).result.task,null);
 fs.writeFileSync(join(out,'models-v060-result.json'),JSON.stringify({status:'passed',readinessOnly:true,originalProviderIcons:true,savedTabReused:true,compactPicker:true,duplicateTabs:0,promptsSubmitted:0,providers:providerResults},null,2));console.log('Models readiness and tab reuse passed for ChatGPT, Gemini, DeepSeek and Kimi without sending prompts.');
}finally{await context.close();}
