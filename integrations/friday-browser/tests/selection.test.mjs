import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {CaptureStore,cropBounds} from '../extension/capture-store.mjs';import {SelectionService} from '../extension/selection-service.mjs';import {statusLabel} from '../extension/chat-render.mjs';
test('crop coordinates scale with the actual capture and reject out-of-page or empty selections',()=>{
 assert.deepEqual(cropBounds({x:10,y:20,width:80,height:60},{width:400,height:300},{width:800,height:600}),{x:20,y:40,width:160,height:120});
 for(const rect of [{x:-1,y:0,width:80,height:60},{x:390,y:0,width:80,height:60},{x:0,y:0,width:0,height:20},{x:NaN,y:0,width:80,height:60}])assert.throws(()=>cropBounds(rect,{width:400,height:300},{width:800,height:600}));
});
test('selected image bytes survive storage and exact original-uploader chunks with a real SHA-256',async()=>{
 const store=new CaptureStore(null),bytes=new Uint8Array(500000).fill(79),meta=await store.put(new Blob([bytes],{type:'image/png'}),{url:'https://example.org/'});assert.equal(meta.next,2);assert.equal(meta.sha256,createHash('sha256').update(bytes).digest('hex'));const received=Buffer.concat(await Promise.all([0,1].map(async index=>Buffer.from((await store.chunk(meta.id,index)).data,'base64'))));assert.deepEqual(received,Buffer.from(bytes));assert.ok((await store.preview(meta.id)).startsWith('data:image/png;base64,'));await assert.rejects(store.chunk(meta.id,2));await assert.rejects(store.put(new Blob(['bad'],{type:'text/plain'}),{}));
});
test('selection ownership, expiration and restricted pages fail before capture',async()=>{
 const state={capture:{token:'own',tabId:2,at:Date.now()}},chrome={runtime:{getURL:p=>'chrome-extension://test/'+p},tabs:{async get(){return {id:9,url:'chrome://settings'};}}},service=new SelectionService(chrome,{getState:()=>state,update:async fn=>fn(),context:async()=>({active:{tabId:9}})});
 assert.throws(()=>service.owns({token:'wrong'},{tab:{id:2}}));assert.throws(()=>service.owns({token:'own'},{tab:{id:3}}));state.capture.at=Date.now()-120001;assert.throws(()=>service.owns({token:'own'},{tab:{id:2}}));await assert.rejects(service.source(),/cannot be selected/);
});
test('text selection is quoted context and preserves only query-free source metadata',async()=>{
 const state={},service=new SelectionService({}, {getState:()=>state,update:async fn=>fn()});await service.text({text:'A selected passage',prompt:'Explain it'},{id:2,url:'https://example.org/article?secret=token#part',title:'Article'});assert.equal(state.composerDraft.text,'A selected passage');assert.equal(state.composerDraft.prompt,'Explain it');assert.equal(state.composerDraft.source.url,'https://example.org/article');assert.equal(state.composerDraft.autoSend,true);await assert.rejects(service.text({text:'a'.repeat(12001)},{id:2,url:'https://example.org/'}));
});
test('chat status is concise and never exposes protocol or tool identifiers',()=>{assert.equal(statusLabel({phase:'executing',pendingCall:{name:'read'}}),'Reading…');assert.equal(statusLabel({phase:'complete',uncertain:true}),'Review needed');assert.equal(statusLabel({phase:'thinking',streaming:'Hello'}),'Writing…');});
test('selection listeners are reused when healthy and reinstalled when the page listener is missing',async()=>{
 let healthy=true;const scripts=[],chrome={runtime:{getManifest:()=>({version:'0.6.0'})},tabs:{async sendMessage(){if(!healthy)throw Error('No receiving end');return {ok:true,build:'0.6.0'};}},scripting:{async executeScript(command){scripts.push(command);}}},service=new SelectionService(chrome,{}),tab={id:2,url:'https://example.org/'};
 await service.install(tab);assert.equal(scripts.length,0);healthy=false;await service.install(tab);assert.equal(scripts.length,2);assert.deepEqual(scripts[1].files,['selection-agent.js']);
});
