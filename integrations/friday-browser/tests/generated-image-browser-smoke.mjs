import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join,resolve} from 'node:path';
import {deflateSync} from 'node:zlib';
import {chromium} from '../../browser_harness/node_modules/playwright-core/index.mjs';
import {cleanupFixture} from './fixture-cleanup.mjs';
import {stopExtensionWorker,assertExtensionWorkerRestarted} from './worker-restart-fixture.mjs';
import {providerHTTPSFixture} from './provider-https-fixture.mjs';
import {FILE_CHUNK} from '../extension/file-store.mjs';

const restartBrowser=process.argv.includes('--restart-browser');
const reopen=restartBrowser||process.argv.includes('--close-provider');
const url='https://chatgpt.com/c/friday-image-fixture';
function png(width,height,value){
 const header=Buffer.alloc(13),row=width*4+1,pixels=Buffer.alloc(row*height);
 header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
 for(let y=0;y<height;y++)pixels.fill(value,y*row+1,(y+1)*row);
 const chunk=(name,data)=>{
  const output=Buffer.alloc(data.length+12);
  output.writeUInt32BE(data.length);output.write(name,4);data.copy(output,8);
  let crc=0xffffffff;
  for(const byte of output.subarray(4,-4)){
   crc^=byte;
   for(let bit=0;bit<8;bit++)crc=crc&1?(crc>>>1)^0xedb88320:crc>>>1;
  }
  output.writeUInt32BE((crc^0xffffffff)>>>0,output.length-4);
  return output;
 };
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels,{level:0})),chunk('IEND',Buffer.alloc(0))]);
}
const secondWidth=reopen?512:8;
const original=new Map([['/first.png',png(512,256,255)],['/second.png',png(secondWidth,reopen?256:8,200)]]);
assert.ok(original.get('/first.png').length>FILE_CHUNK);
const html=`<!doctype html><title>Image transfer fixture</title><main></main><textarea id="prompt-textarea"></textarea><button data-testid="send-button">Send</button>
<script>
 window.prompts=[];
 document.querySelector('button').onclick=()=>{
  const input=document.querySelector('textarea'),text=input.value;
  if(!text)return;
  input.value='';
  const introductory=text.includes('Friday Browser platform note:');
  window.prompts.push(introductory?'intro':'image');
  const article=document.createElement('article');
  article.dataset.testid='conversation-turn-'+window.prompts.length;
  const user=document.createElement('div'),answer=document.createElement('div'),copy=document.createElement('button');
  user.dataset.messageAuthorRole='user';user.textContent=text;
  answer.dataset.messageAuthorRole='assistant';
  copy.dataset.testid='copy-turn-action-button';copy.textContent='Copy';
  article.append(user,answer);
  document.querySelector('main').append(article);
  if(introductory){answer.textContent='HARNESS_READY';article.append(copy);return;}
  article.dataset.talvtTurnState='generating';
  answer.innerHTML='<div role="progressbar" aria-valuenow="35">Creating image</div>';
  window.finishGeneration=()=>{
   answer.textContent='FRIDAY_IMAGE_FIXTURE_COMPLETE';
   const display=(path,label)=>{
    const wrapper=document.createElement('div'),img=document.createElement('img');
    wrapper.dataset.testid='generated-image-preview';img.alt=label;img.src=path;img.style.width='40px';
    wrapper.append(img);answer.append(wrapper);
   };
   display('/first.png','First generated image');
   window.showSecondImage=()=>display('/second.png','Second generated image');
   article.dataset.talvtTurnState='complete';article.append(copy);
  };
 };
</script>`;
const report=reopen?(restartBrowser?'generated-image-browser-restart':'generated-image-closed-tab'):'generated-image-recovery';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'../../output/playwright/friday-browser',report);
const extension=fs.mkdtempSync(join(os.tmpdir(),'friday-workflow-extension-')),profile=fs.mkdtempSync(join(os.tmpdir(),'friday-workflow-profile-'));
fs.mkdirSync(out,{recursive:true});fs.cpSync(join(root,'extension'),extension,{recursive:true});
const manifestPath=join(extension,'manifest.json'),manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
manifest.host_permissions=['https://chatgpt.com/*'];
manifest.content_scripts=[{matches:[url],js:['fixture-image-trace.js'],run_at:'document_start'}];
fs.writeFileSync(join(extension,'fixture-image-trace.js'),'('+installImageTrace.toString()+')('+JSON.stringify(reopen)+');');
fs.writeFileSync(manifestPath,JSON.stringify(manifest));
let restoredHTML=null;
const unrelated=png(8,8,15);
const fixtureHTTPS=reopen?await providerHTTPSFixture(extension,[url],(_host,path)=>{
 const asset=original.get(path)||(path==='/unrelated.png'?unrelated:null);
 return asset?{body:asset,contentType:'image/png'}:restoredHTML||html;
}):null;
const launch=(restoreTabs=false)=>chromium.launchPersistentContext(profile,{
 executablePath:join(os.homedir(),'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'),
 headless:true,viewport:{width:520,height:950},
 args:[...(fixtureHTTPS?.args||['--host-resolver-rules=MAP * ~NOTFOUND']),...(restoreTabs?['--restore-last-session']:[]),'--disable-extensions-except='+extension,'--load-extension='+extension]
});
let context=await launch();
let panel;
try{
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 if(!reopen)await context.route('https://chatgpt.com/**',route=>{
  const file=original.get(new URL(route.request().url()).pathname);
  return file?route.fulfill({contentType:'image/png',body:file}):route.fulfill({contentType:'text/html',body:html});
 });
 const model=await context.newPage();await model.goto(url);
 const panelURL='chrome-extension://'+new URL(worker.url()).host+'/panel.html';
 panel=await context.newPage();await panel.goto(panelURL);
 const findTab=()=>panel.evaluate(async url=>(await chrome.tabs.query({})).find(tab=>tab.url===url).id,url);
 const tabId=await findTab();
 const request=async(type,data={})=>{
  const response=await panel.evaluate(({type,data})=>chrome.runtime.sendMessage({type,...data}),{type,data});
  assert.equal(response.ok,true,response.error);
  return response.result;
 };
 await request('connect',{tabId});
 const inspect=(func,id=tabId)=>panel.evaluate(async({id,source})=>{
  const [result]=await chrome.scripting.executeScript({target:{tabId:id},func:source==='waiting'
   ?()=>globalThis.fridayImageFixture?.waiting
   :()=>globalThis.fridayImageFixture?.requests});
  return result.result;
 },{id,source:func});
 const until=async read=>{
  for(let attempt=0;attempt<120;attempt++){
   const value=await read();
   if(value)return value;
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.fail('Image transfer checkpoint was not reached');
 };
 await panel.locator('#prompt').fill('Create two generated test images.');
 await panel.getByRole('button',{name:'Start task',exact:true}).click();
 await panel.locator('#status-text').getByText(/Creating image · 35%/).waitFor({timeout:45000});
 await model.evaluate(()=>window.finishGeneration());
 if(reopen)await until(async()=>(await request('state')).task?.artifacts?.length===1);
 else await until(()=>inspect('waiting'));
 await model.evaluate(()=>window.showSecondImage());
 if(reopen)await until(()=>inspect('waiting'));
 const before=(await request('state')).task;
 assert.equal(before.artifacts?.length||0,reopen?1:0);
 assert.equal((await request('files-list')).length,reopen?1:0);
 assert.deepEqual(await model.evaluate(()=>window.prompts),['intro','image']);
 const earlierTransfers=reopen?await inspect('requests'):null;
 let stopped;
 if(reopen){
  const markup=await model.locator('main').innerHTML();
  const otherTurn='<article data-testid="conversation-turn-decoy"><div data-message-author-role="user">A separate question</div><div data-message-author-role="assistant"><div data-testid="generated-image-preview"><img src="/unrelated.png" alt="Unrelated image"></div></div></article>';
  restoredHTML=html.replace('<title>','<html data-fixture-restored><title>').replace('<main></main>',()=>'<main>'+markup+otherTurn+'</main>');
  if(restartBrowser){
   await panel.evaluate(()=>chrome.storage.session.set({fridayImageFixtureOldBrowser:true}));
   await context.close();
   assert.equal(model.isClosed(),true);
   context=await launch(true);
   const restarted=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
   assert.equal('chrome-extension://'+new URL(restarted.url()).host+'/panel.html',panelURL);
   panel=context.pages().find(page=>page.url()===panelURL)||await context.newPage();
   if(panel.url()!==panelURL)await panel.goto(panelURL);
   assert.deepEqual(await panel.evaluate(()=>chrome.storage.session.get('fridayImageFixtureOldBrowser')),{});
  }else await model.close();
 }else{
  stopped=await stopExtensionWorker(context,panel);
  await panel.reload();
  await panel.evaluate(tabId=>chrome.scripting.executeScript({target:{tabId},func:()=>globalThis.fridayImageFixture.release()}),tabId);
 }
 await panel.getByText('FRIDAY_IMAGE_FIXTURE_COMPLETE',{exact:true}).waitFor({timeout:60000});
 if(stopped)await assertExtensionWorkerRestarted(context,stopped);
 const final=(await request('state')).task;
 assert.equal(final.phase,'complete');
 assert.equal(final.job.id,before.job.id);
 assert.equal(final.imageWarning,undefined);
 assert.equal(final.artifacts.length,2);
 const saved=await request('files-list');
 assert.equal(saved.length,2);
 for(const [path,expected] of original){
  const name=(path==='/first.png'?'First':'Second')+' generated image.png';
  const savedFile=saved.find(file=>file.name===name);
  assert.ok(savedFile);
  const file=await request('files-preview',{id:savedFile.id});
  assert.ok(Buffer.from(file.data,'base64').equals(expected));
 }
 const newTabId=await findTab(),trace=await inspect('requests',newTabId);
 const firstId=saved.find(file=>file.name==='First generated image.png').id;
 const secondId=saved.find(file=>file.name==='Second generated image.png').id;
 if(reopen){
  assert.notEqual(newTabId,tabId);
  assert.equal(before.artifacts[0].id,firstId);
  const recheckedFirst=trace.filter(row=>row.id===firstId&&row.action==='begin');
  // Chrome may restore sessionStorage with the already-captured image marked.
  if(!restartBrowser)assert.equal(recheckedFirst.length,1);
  assert.ok(recheckedFirst.every(row=>row.saved));
  assert.ok(!trace.some(row=>row.id===firstId&&row.action==='chunk'));
  assert.ok(earlierTransfers.some(row=>row.id===secondId&&row.action==='chunk'&&row.index===0&&row.ok));
  assert.ok(trace.some(row=>row.id===secondId&&row.action==='chunk'&&row.index===(restartBrowser?0:1)&&row.ok));
  if(!restartBrowser)assert.ok(!trace.some(row=>row.id===secondId&&row.action==='chunk'&&row.index===0));
 }else{
  assert.ok(trace.some(row=>row.id===secondId&&row.action==='finish'&&row.ackLost));
  assert.ok(trace.filter(row=>row.id===firstId&&row.action==='begin').length>=2);
  assert.ok(trace.some(row=>row.id===secondId&&row.action==='begin'&&row.saved));
 }
 await panel.reload();
 await panel.locator('#timeline').getByText('Second generated image.png',{exact:true}).waitFor();
 await panel.waitForFunction(width=>[...document.querySelectorAll('#timeline img')].some(image=>image.alt==='Second generated image.png'&&image.naturalWidth===width),secondWidth);
 await panel.getByRole('button',{name:'Space',exact:true}).click();
 await panel.locator('#space-content').getByText('First generated image.png',{exact:true}).waitFor();
 const prompts=await panel.evaluate(async tabId=>(await chrome.scripting.executeScript({target:{tabId},world:'MAIN',func:()=>window.prompts}))[0].result,newTabId);
 assert.deepEqual(prompts,reopen?[]:['intro','image']);
 assert.equal(await panel.evaluate(async url=>(await chrome.tabs.query({})).filter(tab=>tab.url===url).length,url),1);
 fs.writeFileSync(join(out,'result.json'),JSON.stringify({
  passed:true,syntheticProvider:true,workerRestartDuringImage:!reopen,lostImageSaveAcknowledgement:!reopen,
  providerTabReopened:reopen,browserRestart:restartBrowser,committedImageReused:reopen,partialChunksReused:reopen&&!restartBrowser,
  unrelatedImageIgnored:reopen,actualProgress:35,generatedImages:2,originalBytesVerified:true,generationPrompts:1,chatAndSpace:true
 },null,2));
 console.log('PASS: generated images recovered byte-for-byte in Chat and Space with one generation prompt.');
}catch(error){
 if(panel)fs.writeFileSync(join(out,'failure.json'),JSON.stringify({
  error:error.stack,body:await panel.locator('body').innerText({timeout:2000}).catch(()=>''),state:await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'})).catch(()=>null)
 },null,2));
 throw error;
}finally{
 await context.close();
 await fixtureHTTPS?.close();
 cleanupFixture(profile,extension);
}

function installImageTrace(reopen){
 const send=chrome.runtime.sendMessage.bind(chrome.runtime),fixture=globalThis.fridayImageFixture={requests:[],waiting:false};
 const labels=new Map();
 chrome.runtime.sendMessage=async(message,...args)=>{
  const result=await send(message,...args);
  if(message.type!=='friday-generated-image')return result;
  const id=message.id||result?.result?.id,restored=document.documentElement.hasAttribute('data-fixture-restored');
  if(message.action==='begin'&&id)labels.set(id,message.alt);
  const record={action:message.action,index:message.index,id,ok:result?.ok,saved:result?.result?.saved===true};
  fixture.requests.push(record);
  if(!restored&&message.action==='chunk'&&message.index===0&&result?.ok&&!fixture.waiting&&labels.get(id)?.startsWith(reopen?'Second':'First')){
   await new Promise(resolve=>{fixture.release=resolve;fixture.waiting=true;});
  }
  if(!reopen&&message.action==='finish'&&labels.get(id)?.startsWith('Second')&&result?.ok&&!fixture.finishLost){
   fixture.finishLost=true;
   record.ackLost=true;
   throw Error('The message port closed before a response was received.');
  }
  return result;
 };
}
