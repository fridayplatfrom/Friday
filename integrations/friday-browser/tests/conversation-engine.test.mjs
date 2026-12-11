import test from 'node:test';import assert from 'node:assert/strict';
import {ConversationEngine} from '../extension/conversation-engine.mjs';import {SharedEngine} from '../extension/shared-engine.mjs';
import {INTRODUCTION_VERSION} from '../extension/vendor/protocol.browser.mjs';
import {prepareContext as nodeContext} from '../../browser_harness/context.mjs';
const fixture=(provider='chatgpt-web')=>{const state={},shared=new SharedEngine(()=>state),engine=new ConversationEngine(shared),task={id:crypto.randomUUID(),sessionId:crypto.randomUUID(),provider,prompt:'Find school bags',tabs:[],candidates:[],receipts:[],messages:[]};engine.user(task,task.prompt);return {engine,shared,task};};
const wire=calls=>'HARNESS_TOOL_CALL\n```json\n'+JSON.stringify(calls)+'\n```';
async function ready(engine,task){task.delivery=await engine.plan(task);while(task.delivery.steps[task.delivery.index]?.ack)engine.acknowledge(task,task.delivery.steps[task.delivery.index].ack);task.job={id:task.delivery.steps[task.delivery.index].id};}
const payload=prompt=>JSON.parse(prompt.slice(prompt.lastIndexOf('\n{')+1));

test('native API tools use shared validation and reject a reused historical call ID before dispatch',()=>{
 const {engine,task}=fixture('api:test');task.job={api:true};const block={type:'tool-call',id:'unique-call',name:'tabs',arguments:'{}'};
 assert.equal(engine.finishNative(task,[block],{kind:'model',provider:'api:test',model:'fixture'}).calls.length,1);
 const count=task.messages.length;assert.throws(()=>engine.finishNative(task,[block],{}),/previous tool-call ID/);assert.equal(task.messages.length,count);
 assert.throws(()=>engine.finishNative(task,[{...block,id:'other',name:'pwsh'}],{}));assert.equal(task.receipts.length,0);
 const result=engine.finishNative(task,[{type:'text',text:wire({name:'open',arguments:{url:'https://example.org'}})}],{});assert.ok(result.answer);assert.equal(result.calls,undefined);
});

test('original introduction acknowledgement gates task delivery and survives saved-session restore',async()=>{
 const {engine,task}=fixture();engine.bind(task.sessionId,task.provider,{id:1,url:'https://chatgpt.com/'});task.delivery=await engine.plan(task);assert.equal(task.delivery.steps[0].kind,'introduction');assert.match(task.delivery.steps[0].prompt,/HOW TO REQUEST AN ACTION/);
 assert.throws(()=>engine.acknowledge(task,wire({name:'tabs',arguments:{}})),/did not acknowledge/);assert.equal(task.delivery.index,0);assert.throws(()=>engine.finish(task,wire({name:'tabs',arguments:{}})),/cannot authorize/);
 engine.acknowledge(task,'HARNESS_READY');assert.equal(engine.sessions.introductionReady(task.sessionId,task.provider,INTRODUCTION_VERSION),true);
 engine.bind(task.sessionId,task.provider,{id:1,url:'https://chatgpt.com/c/saved'});assert.equal(engine.sessions.introductionReady(task.sessionId,task.provider,INTRODUCTION_VERSION),true);
 const restored=fixture().engine;restored.restore(engine.sessions.sessions);const next=await restored.plan(task);assert.equal(next.steps[0].kind,'task');
 restored.bind(task.sessionId,task.provider,{id:1,url:'https://chatgpt.com/c/different'});assert.equal(restored.sessions.introductionReady(task.sessionId,task.provider,INTRODUCTION_VERSION),false);
});
test('original complete snapshot contains real JSON schemas and committed result IDs; checkpoint enables incremental continuation',async()=>{
 const {engine,task}=fixture();await ready(engine,task);const request=payload(task.delivery.steps.at(-1).prompt);assert.equal(request.activeRequest.text,task.prompt);assert.equal(request.tools.find(t=>t.name==='fill').parameters.properties.tabId.type,'integer');assert.equal(request.messages[0].role,'user');
 const {calls}=engine.finish(task,wire([{name:'tabs',arguments:{}},{name:'read',arguments:{tabId:42}}]));assert.equal(calls.length,2);assert.notEqual(calls[0].id,calls[1].id);
 for(const call of calls)engine.result(task,call.id,{actual:true});const next=await engine.plan(task);assert.equal(next.incremental,true);const delta=payload(next.steps.at(-1).prompt);assert.equal(delta.activeRequest.text,task.prompt);assert.equal(delta.messages.filter(m=>m.role==='tool').length,2);assert.equal(delta.messages.at(-1).toolCallId,calls[1].id);
});
test('Gemini large context uses original ordered parts and explicit commit without erasing human instructions',async()=>{
 const {engine,task}=fixture('gemini-web');const original='Gravity 🪐 '.repeat(10000);task.messages[0].content[0].text=original;task.delivery=await engine.plan(task);const parts=task.delivery.steps.filter(s=>s.kind==='context-part');assert.ok(parts.length>1);assert.ok(task.delivery.steps.every(s=>s.wire.length<=28000));
 assert.throws(()=>engine.acknowledge(task,'WRONG'),/not acknowledged/);let joined='';for(const step of parts){const data=step.prompt.split('FRIDAY_CONTEXT_PART_JSON\n')[1].split('\nFRIDAY_CONTEXT_PART_END')[0];joined+=JSON.parse(data).content;engine.acknowledge(task,step.ack);}
 assert.equal(JSON.parse(joined).messages[0].content[0].text,original);assert.equal(task.delivery.steps[task.delivery.index].kind,'task');assert.match(task.delivery.steps.at(-1).prompt,/FRIDAY_CONTEXT_COMMIT/);
});
test('original decoder accepts fenced and raw calls, hides tool streaming and validates an entire batch before admission',async()=>{
 const {engine,task}=fixture();await ready(engine,task);assert.equal(engine.snapshot(task.job,'HARNESS_TOOL_'),'');assert.equal(engine.snapshot(task.job,wire({name:'tabs',arguments:{}})),'');assert.equal(engine.finish(task,wire({name:'tabs',arguments:{}})).calls[0].name,'tabs');
 task.job={id:crypto.randomUUID()};const before=task.messages.length;assert.throws(()=>engine.finish(task,wire([{name:'tabs',arguments:{}},{name:'read',arguments:{tabId:1,script:'bad'}}])),/schema/);assert.equal(task.messages.length,before);
 task.job={id:crypto.randomUUID()};assert.throws(()=>engine.finish(task,wire([{name:'read',arguments:{tabId:1}},{name:'fill',arguments:{tabId:1,documentId:'doc',elementId:'e1',text:'new'}}])),/dependent/);
 task.job={id:crypto.randomUUID()};assert.equal(engine.finish(task,'HARNESS_TOOL_CALL\n'+JSON.stringify({name:'tabs',arguments:{}})).calls[0].name,'tabs');
});
test('unavailable tools get original recovery feedback without becoming executable',async()=>{
 const {engine,task}=fixture();await ready(engine,task);let failure;try{engine.finish(task,wire({name:'pwsh',arguments:{}}));}catch(error){failure=error;}assert.equal(failure.code,'FRIDAY_TOOL_UNAVAILABLE');assert.match(engine.feedback(failure),/unavailable tool/);assert.ok(!task.messages.some(m=>m.role==='assistant'));
});
test('provider handoff retains committed history and original per-provider checkpoints',async()=>{
 const {engine,task}=fixture('gemini-web');engine.bind(task.sessionId,'gemini-web',{id:3,url:'https://gemini.google.com/app/saved'});await ready(engine,task);engine.finish(task,'The page has been inspected.');
 task.provider='deepseek-web';engine.user(task,'Continue the same task');const next=await engine.plan(task);assert.equal(next.handoff.from,'gemini-web');assert.match(next.steps.at(-1).prompt,/FRIDAY MODEL HANDOFF/);assert.ok(task.messages.some(m=>m.role==='assistant'));
});
test('large replies are preserved and corrupted saved sessions fail closed',async()=>{
 const {engine,task}=fixture();await ready(engine,task);const text='complete reply '.repeat(4000);assert.equal(engine.finish(task,text).answer,text);assert.throws(()=>engine.restore([]),/damaged/);
});
test('browser context output and catalog checkpoint match the actual Node connector',async()=>{
 const {engine,task}=fixture('gemini-web');await ready(engine,task);const parts=task.delivery.steps.filter(s=>s.kind==='context-part'),request=parts.length?JSON.parse(parts.map(step=>JSON.parse(step.prompt.split('FRIDAY_CONTEXT_PART_JSON\n')[1].split('\nFRIDAY_CONTEXT_PART_END')[0]).content).join('')):payload(task.delivery.steps.at(-1).prompt),original=nodeContext({model:task.provider,system:request.system,tools:request.tools,messages:request.messages});const clean=prompt=>{const id=prompt.match(/FRIDAY_CONTEXT_COMMIT ([a-f0-9-]+)/)?.[1];return id?prompt.replaceAll(id,'<transfer>'):prompt;};assert.equal(clean(task.delivery.steps.at(-1).prompt),clean(original.prompt));if(parts.length){const rebuilt=original.parts.map(part=>JSON.parse(part.prompt.split('FRIDAY_CONTEXT_PART_JSON\n')[1].split('\nFRIDAY_CONTEXT_PART_END')[0]).content).join('');assert.deepEqual(JSON.parse(rebuilt),request);}assert.deepEqual(task.delivery.checkpoint,original.checkpoint);
});
test('wrong context identifiers receive one non-executable correction, then require the exact acknowledgement',async()=>{
 const {engine,task}=fixture('gemini-web');task.messages[0].content[0].text='A'.repeat(70000);task.delivery=await engine.plan(task);const step=task.delivery.steps[0],oldId=step.id;assert.equal(engine.acknowledge(task,'FRIDAY_CONTEXT_ACK stale 1/2'),false);assert.equal(task.delivery.index,0);assert.notEqual(step.id,oldId);assert.match(step.prompt,/acknowledgement correction/);assert.throws(()=>engine.acknowledge(task,'FRIDAY_CONTEXT_ACK stale 1/2'),/not acknowledged/);engine.acknowledge(task,step.ack);assert.equal(task.delivery.index,1);
});
test('Kimi escaped editor payload falls back to acknowledged parts when its wire format exceeds the message budget',async()=>{
 const {engine,task}=fixture('kimi-web');task.messages[0].content[0].text='quote " and slash \\ '.repeat(2500);task.delivery=await engine.plan(task);assert.ok(task.delivery.steps.some(s=>s.kind==='context-part'));assert.ok(task.delivery.steps.every(s=>s.wire.length<=80000));assert.ok(task.delivery.steps.every(s=>s.wire.startsWith('FRIDAY_REQUEST_ID')));
});
