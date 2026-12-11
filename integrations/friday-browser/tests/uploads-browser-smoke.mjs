// Real Chromium file picker and original ChatGPT connector against a synthetic page.
import fs from 'node:fs';import os from 'node:os';import assert from 'node:assert/strict';import {join,resolve} from 'node:path';import {chromium} from '../../browser_harness/node_modules/playwright-core/index.mjs';import {cleanupFixture} from './fixture-cleanup.mjs';
import {stopExtensionWorker,assertExtensionWorkerRestarted} from './worker-restart-fixture.mjs';
import {FILE_CHUNK} from '../extension/file-store.mjs';
const interrupt=process.argv.includes('--interrupt-upload');
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'../../output/playwright/friday-browser',interrupt?'upload-recovery':'uploads');fs.mkdirSync(out,{recursive:true});const extension=fs.mkdtempSync(join(os.tmpdir(),'friday-workflow-extension-')),profile=fs.mkdtempSync(join(os.tmpdir(),'friday-workflow-profile-'));fs.cpSync(join(root,'extension'),extension,{recursive:true});const manifest=JSON.parse(fs.readFileSync(join(extension,'manifest.json')));manifest.host_permissions=['https://chatgpt.com/*'];fs.writeFileSync(join(extension,'manifest.json'),JSON.stringify(manifest));const context=await chromium.launchPersistentContext(profile,{executablePath:join(os.homedir(),'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'),headless:true,args:['--host-resolver-rules=MAP * ~NOTFOUND','--disable-extensions-except='+extension,'--load-extension='+extension],viewport:{width:520,height:850}});let panel;const errors=[];context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
try{const html=`<!doctype html><main></main><form onsubmit="return false"><textarea id="prompt-textarea"></textarea><input type="file" multiple accept="image/*,.pdf,.txt,.docx"><div id="chips"></div><button type="button" data-testid="send-button">Send</button></form><script>window.sent=[];window.transfers=[];document.querySelector('input').onchange=async e=>{document.querySelector('#chips').replaceChildren();window.transfers=await Promise.all([...e.target.files].map(async f=>({name:f.name,type:f.type,size:f.size,bytes:[...new Uint8Array(await f.arrayBuffer())]})));for(const f of e.target.files){const chip=document.createElement('span');chip.dataset.testid='attachment-chip';chip.textContent=f.name;document.querySelector('#chips').append(chip);}};document.querySelector('button').onclick=()=>{const input=document.querySelector('textarea'),text=input.value;if(!text)return;const intro=text.includes('Friday Browser platform note:')&&text.includes('HOW TO REQUEST AN ACTION');window.sent.push({intro,text,files:structuredClone(window.transfers)});input.value='';document.querySelector('input').value='';document.querySelector('#chips').replaceChildren();window.transfers=[];const article=document.createElement('article');article.dataset.turnKey='upload-'+window.sent.length;article.dataset.testid='conversation-turn-'+window.sent.length;const user=document.createElement('div');user.dataset.messageAuthorRole='user';user.textContent=text;article.append(user);document.querySelector('main').append(article);setTimeout(()=>{const answer=document.createElement('div');answer.dataset.messageAuthorRole='assistant';answer.textContent=intro?'HARNESS_READY':'FRIDAY_UPLOAD_RECEIVED: photo.png, notes.txt, document.pdf, report.docx';const copy=document.createElement('button');copy.dataset.testid='copy-turn-action-button';copy.textContent='Copy';article.append(answer,copy);},60);};</script>`;
 await context.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:html}));const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),base='chrome-extension://'+new URL(worker.url()).host,model=await context.newPage();await model.goto('https://chatgpt.com/');panel=await context.newPage();await panel.goto(base+'/panel.html');const send=(type,data={})=>panel.evaluate(({type,data})=>chrome.runtime.sendMessage({type,...data}),{type,data}),modelId=await worker.evaluate(async()=>(await chrome.tabs.query({})).find(t=>t.url==='https://chatgpt.com/').id);assert.equal((await send('connect',{tabId:modelId})).ok,true);
 const assets=[
  {name:'photo.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')},
  {name:'notes.txt',mimeType:'text/plain',buffer:interrupt?Buffer.alloc(FILE_CHUNK+19,'Friday note\n'):Buffer.from('Friday attachment test')},
  {name:'document.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nTest bytes')},
  {name:'report.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:Buffer.from('PK fixture original bytes')}
 ];
 if(interrupt){
  await panel.evaluate(()=>{
   const send=chrome.runtime.sendMessage.bind(chrome.runtime),names=new Map();
   const fixture=window.uploadFixture={attempts:[],statuses:[],waiting:false};
   const progress=document.querySelector('#upload-status');
   new MutationObserver(()=>fixture.statuses.push(progress.textContent)).observe(progress,{childList:true});
   chrome.runtime.sendMessage=async(message,...args)=>{
    if(message.type==='files-begin'){
     names.set(message.file.id,message.file.name);
     fixture.attempts.push({id:message.file.id,name:message.file.name});
    }
    const response=await send(message,...args);
    const name=names.get(message.id);
    if(message.type==='files-chunk'&&name==='notes.txt'&&message.index===0&&!fixture.cut){
     fixture.cut=true;
     await new Promise(resolve=>{fixture.release=resolve;fixture.waiting=true;});
    }
    if(message.type==='files-finish'&&name==='document.pdf'&&!fixture.finishLost){
     fixture.finishLost=response.ok;
     throw Error('The message port closed before a response was received.');
    }
    return response;
   };
  });
 }
 const pickerPromise=panel.waitForEvent('filechooser');
 await panel.getByRole('button',{name:'Attach files',exact:true}).click();
 await (await pickerPromise).setFiles(assets);
 let retainedFile;
 if(interrupt){
  await panel.waitForFunction(()=>window.uploadFixture.waiting);
  const files=(await send('files-list')).result;
  assert.deepEqual(files.map(file=>file.name),['photo.png']);
  retainedFile=files[0].id;
  assert.equal(await model.evaluate(()=>window.sent.length),0);
  const stopped=await stopExtensionWorker(context,panel);
  await panel.evaluate(()=>window.uploadFixture.release());
  await panel.waitForFunction(()=>window.uploadFixture.statuses.some(status=>status.startsWith('Retrying notes.txt')));
  await assertExtensionWorkerRestarted(context,stopped);
 }
 let state;
 for(let tries=0;tries<120;tries++){
  state=(await send('state')).result;
  if(state?.composerDraft?.fileIds?.length===4)break;
  await new Promise(resolve=>setTimeout(resolve,150));
 }
 assert.equal(state?.composerDraft?.fileIds?.length,4);
 if(interrupt){
  const trace=await panel.evaluate(()=>{
   const {attempts,statuses,finishLost}=window.uploadFixture;
   return {attempts,statuses,finishLost};
  });
  assert.equal(trace.finishLost,true);
  assert.ok(trace.statuses.some(status=>status.startsWith('Retrying document.pdf')));
  for(const name of ['notes.txt','document.pdf']){
   const ids=trace.attempts.filter(file=>file.name===name).map(file=>file.id);
   assert.equal(ids.length,2);assert.equal(ids[0],ids[1]);
  }
  assert.equal(trace.attempts.filter(file=>file.name==='photo.png').length,1);
  assert.ok(state.composerDraft.fileIds.includes(retainedFile));
 }
 assert.equal(await model.evaluate(()=>window.sent.length),0);
 await panel.locator('#prompt').fill('Inspect the four selected attachments.');
 await panel.getByRole('button',{name:'Start task',exact:true}).click();
 await panel.getByText('FRIDAY_UPLOAD_RECEIVED: photo.png, notes.txt, document.pdf, report.docx',{exact:true}).waitFor({timeout:90000});
 const sent=await model.evaluate(()=>window.sent),tasks=sent.filter(r=>!r.intro);
 assert.equal(tasks.length,1);
 assert.equal(sent.find(r=>r.intro).files.length,0);
 assert.equal(tasks[0].files.length,4);
 for(const asset of assets)assert.ok(Buffer.from(tasks[0].files.find(f=>f.name===asset.name).bytes).equals(asset.buffer),asset.name+' should preserve exact bytes');
 await panel.reload();
 assert.equal((await model.evaluate(()=>window.sent.filter(r=>!r.intro))).length,1);
 await panel.getByRole('button',{name:'Space',exact:true}).click();
 await panel.locator('#space-content').getByText('report.docx',{exact:true}).waitFor();
 assert.equal((await send('files-list')).result.length,4);
 await panel.screenshot({path:join(out,'space.png')});
 assert.deepEqual(errors,[]);
 fs.writeFileSync(join(out,'result.json'),JSON.stringify({passed:true,syntheticChatGPT:true,realChromium:true,nativeFilePicker:true,originalHarnessTransfer:true,photo:true,text:true,pdf:true,docxOriginalBytes:true,files:4,taskSubmissions:1,refreshResubmissions:0,spaceLibrary:true,...(interrupt?{workerRestartDuringChunk:true,finishAcknowledgementLost:true,retriedOnlyAffectedFiles:true}:{}),errors},null,2));
 console.log(interrupt?'PASS: interrupted text upload and lost PDF acknowledgement recovered; no duplicate file or prompt.':'PASS: all four original files uploaded; one task submission and saved library.');
}catch(error){if(panel)fs.writeFileSync(join(out,'failure.json'),JSON.stringify({error:error.message,body:await panel.locator('body').innerText().catch(()=>''),state:await panel.evaluate(()=>chrome.runtime.sendMessage({type:'state'})).catch(()=>null),errors},null,2));throw error;}finally{await context.close();cleanupFixture(profile,extension);}
