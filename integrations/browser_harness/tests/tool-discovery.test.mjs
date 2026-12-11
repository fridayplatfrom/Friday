import test from 'node:test';
import assert from 'node:assert/strict';
import {registerFridayTools,DISCOVERY_MAX_CHARS,toolBootstrap} from '../tool-discovery.mjs';
import {prepareContext} from '../context.mjs';
import {existsSync} from 'node:fs';
import {BrowserAdapter} from '../index.mjs';
import {SessionStore} from '../session-store.mjs';
import {TOOL_PREFIX} from '../protocol.mjs';
const schema=name=>({name,description:name,parameters:{type:'object',properties:{}}});
const wire=name=>({type:'done',text:TOOL_PREFIX+'```json\n'+JSON.stringify({name,arguments:{}})+'\n```'});
const collect=async stream=>{const out=[];for await(const event of stream)out.push(event);return out;};
const input={sessionId:'discovery',provider:'browser-web',model:'chatgpt-web',tools:[schema('read'),schema('friday_tools')],messages:[{role:'user',content:[{type:'text',text:'Inspect this workspace'}]}]};

test('continuation schema hints reuse current scoped definitions, invalidate on changes and never grant removed tools',()=>{
 const messages=[{role:'assistant',content:[{type:'tool-call',name:'friday_tools',arguments:'{"query":"read hidden"}'},{type:'tool-call',name:'read',arguments:'{}'}]}];
 const tools=[schema('read'),schema('friday_tools')],first=toolBootstrap(tools,messages);
 assert.deepEqual(first.schemas,[tools[0]]);assert.ok(JSON.stringify(first.schemas).length<=DISCOVERY_MAX_CHARS);
 const changed=[{...schema('read'),parameters:{type:'object',properties:{path:{type:'string'}},required:['path']}},schema('friday_tools')];
 const second=toolBootstrap(changed,messages);assert.notEqual(second.version,first.version);assert.deepEqual(second.schemas,[changed[0]]);
 assert.equal(toolBootstrap([schema('friday_tools')],messages).schemas,undefined);assert.equal(toolBootstrap([],messages).schemas,undefined);
 const huge=toolBootstrap([{...schema('read'),description:'x'.repeat(10000)}],messages);assert.equal(huge.schemas,undefined);
 const firstContext=prepareContext({...input,tools,messages});const next=prepareContext({...input,tools,messages:[...messages,{role:'tool',content:[{type:'text',text:'done'}]}]},firstContext.checkpoint);
 assert.match(next.prompt,/Reuse already supplied schemas/);assert.match(next.prompt,/"reuseSchemas":\[/);assert.doesNotMatch(next.prompt,/call it with \{\} for the current compact directory/);
});

const nativeRuntime=new URL('../desktop/.packaging/resources/harness/dsh/node_modules/@deepseek-ai/dsh-tools/lib/index.js',import.meta.url);
test('discovery schemas are accepted by the actual bundled Harness registry validator',{skip:!existsSync(nativeRuntime)},async()=>{
 const {assertObjectJsonSchema,assertSupportedJsonSchema,validateJsonSchemaValue}=await import(nativeRuntime.href);
 let definition;registerFridayTools({tools:{register(tool){definition=tool;},schemas(){return [schema('read')];}}});
 assertObjectJsonSchema(definition.parameters);assertSupportedJsonSchema(definition.output.schema);
 const result=await definition.execute({},{agent:{}});
 // Validation is performed by the real runtime, including its supported subset.
 assert.deepEqual(validateJsonSchemaValue(definition.output.schema,result),[]);
});

test('discovery pages remain below native pruning threshold, retain complete schemas and prefer exact names',async()=>{
 let definition;const tools=Array.from({length:59},(_,i)=>({...schema('tool_'+i),parameters:{type:'object',description:'x'.repeat(1700)}}));
 tools[1].description='tool_0 also mentioned here';
 registerFridayTools({tools:{register(tool){definition=tool;},schemas(){return tools;}}});
 const directory=await definition.execute({},{agent:{}});assert.equal(directory.mode,'directory');assert.equal(directory.tools.length,59);assert.equal(directory.tools[0].parameters,undefined);
 assert.ok(JSON.stringify(directory).length<DISCOVERY_MAX_CHARS);
 const exact=await definition.execute({query:'tool_0'},{agent:{}});assert.deepEqual(exact.tools,[tools[0]]);
 let offset=0,seen=[];
 do{const result=await definition.execute({query:'tool_',offset},{agent:{}});assert.ok(JSON.stringify(result).length<=DISCOVERY_MAX_CHARS);seen.push(...result.tools);offset=result.nextOffset;}while(offset!==null);
 assert.deepEqual(seen,tools);
 await assert.rejects(definition.execute({offset:-1},{agent:{}}),/offset/);
 await assert.rejects(definition.execute({limit:101},{agent:{}}),/limit/);
});

test('every continuation reasserts current discovery without granting tools to tool-free requests',()=>{
 const first=prepareContext(input),next=prepareContext({...input,messages:[...input.messages,{role:'tool',content:[{type:'text',text:'Result'}]}]},first.checkpoint);
 assert.equal(next.incremental,true);const data=JSON.parse(next.prompt.slice(next.prompt.indexOf('{"messages":')));
 assert.deepEqual(data.currentTools.discovery,schema('friday_tools'));assert.deepEqual(data.currentTools.names,['read','friday_tools']);
 const empty={...input,tools:[]},before=prepareContext(empty),after=prepareContext({...empty,messages:[...empty.messages,{role:'user',content:[]}]},before.checkpoint);
 assert.ok(after.prompt.includes('"discovery":null'));assert.ok(after.prompt.includes('"names":[]'));
});

test('Gemini context transfer fits its observed editor budget without losing snapshot data',()=>{
 const options={...input,model:'gemini-web',messages:[{role:'user',content:[{type:'text',text:'long data '.repeat(8000)}]}]};
 const result=prepareContext(options);assert.ok(result.parts.length>1);assert.ok(result.prompt.length<=28000);
 for(const part of result.parts)assert.ok(part.prompt.length<=28000);
});

test('multi-tool discovery queries match any requested term without returning unrelated tools',async()=>{
 let definition;registerFridayTools({tools:{register(tool){definition=tool;},schemas(){return ['pwsh','write','job_output','browser_snapshot','unrelated'].map(schema);}}});
 const result=await definition.execute({query:'PWSH, job_output browser_snapshot'},{agent:{}});
 assert.deepEqual(result.tools.map(t=>t.name),['pwsh','job_output','browser_snapshot']);
 assert.equal((await definition.execute({query:'   '},{agent:{}})).tools.length,5);
});

test('multi-name discovery surfaces requested schemas before description matches without losing paged results',async()=>{
 let definition;const noisy=Array.from({length:10},(_,i)=>({...schema('observer_'+i),description:'Read page state',parameters:{type:'object',description:'x'.repeat(1200)}}));
 const requested=['glob','read','grep','edit'].map(schema),hidden={...schema('hidden_read'),description:'read'};
 registerFridayTools({tools:{register(tool){definition=tool;},schemas(){return [...noisy,...requested,hidden];},resolveExecution(name){return name!=='hidden_read';}}});
 const first=await definition.execute({query:'glob read grep edit'},{agent:{}});
 assert.deepEqual(first.tools.slice(0,4),requested);assert.ok(JSON.stringify(first).length<=DISCOVERY_MAX_CHARS);
 let page=first,seen=[];do{seen.push(...page.tools);if(page.nextOffset===null)break;page=await definition.execute({query:'glob read grep edit',offset:page.nextOffset},{agent:{}});}while(true);
 assert.deepEqual(seen,[...requested,...noisy]);assert.equal(new Set(seen.map(t=>t.name)).size,seen.length);
});

test('discovery reads the current agent registry, respects dispatch visibility and never executes another tool',async()=>{
 const agent={id:'scope-a'},other={id:'scope-b'};let definition,reads=0;
 let available=[schema('read'),schema('hidden'),schema('browser')];
 const registry={register(tool){definition=tool;return()=>{};},schemas(scope){assert.equal(scope,agent);reads++;return available;},resolveExecution(name,scope){assert.equal(scope,agent);return name!=='hidden';}};
 registerFridayTools({tools:registry});
 const first=await definition.execute({}, {agent});assert.deepEqual(first.tools.map(t=>t.name),['read','browser']);
 const filtered=await definition.execute({query:'browser'},{agent});assert.equal(filtered.version,first.version);assert.deepEqual(filtered.tools.map(t=>t.name),['browser']);
 available=[schema('new-tool')];const next=await definition.execute({}, {agent});assert.notEqual(next.version,first.version);assert.deepEqual(next.tools.map(t=>t.name),['new-tool']);
 await assert.rejects(definition.execute({},{}),/agent session/);
 await assert.rejects(definition.execute({query:3},{agent}),/optional string/);
 await assert.rejects(definition.execute({extra:true},{agent}),/optional string/);
 await assert.rejects(definition.execute({}, {agent:other}),/reference-equal/);
 assert.equal(reads,3);
});

for(const model of ['chatgpt-web','gemini-web','deepseek-web','kimi-web'])test(`${model}: unavailable tool corrects once and emits only the corrected call`,async()=>{
 const requests=[];const bridge={async *request(site,prompt,signal,meta){requests.push({site,prompt,meta});yield requests.length===1?wire('invented_command'):wire('read');}};
 const events=await collect(new BrowserAdapter(bridge,{introduction:false}).stream({...input,model}));
 assert.equal(requests.length,2);assert.equal(requests[1].meta.externalMessageId,null);assert.deepEqual(requests[1].meta.attachments,[]);
 assert.ok(requests[1].prompt.includes('No calls from that reply were emitted or executed'));assert.ok(requests[1].prompt.includes('"name":"friday_tools"'));
 assert.deepEqual(events.filter(e=>e.type==='tool-call-delta').map(e=>e.name),['read']);
});

test('mixed batch containing an unknown tool emits none of its calls before correction',async()=>{
 let requests=0;const bridge={async *request(){requests++;yield requests===1?{type:'done',text:TOOL_PREFIX+JSON.stringify([{name:'read',arguments:{}},{name:'unknown',arguments:{}}])}:wire('friday_tools');}};
 const events=await collect(new BrowserAdapter(bridge,{introduction:false}).stream(input));
 assert.deepEqual(events.filter(e=>e.type==='tool-call-delta').map(e=>e.name),['friday_tools']);assert.equal(requests,2);
});

test('repeated unknown calls stop after one correction; transport failures never retry',async()=>{
 let requests=0;const bridge={async *request(){requests++;yield wire('unknown');}};
 await assert.rejects(collect(new BrowserAdapter(bridge,{introduction:false}).stream(input)),{code:'FRIDAY_TOOL_UNAVAILABLE'});assert.equal(requests,2);
 requests=0;bridge.request=async function*(){requests++;throw Error('connection lost after submission');};
 await assert.rejects(collect(new BrowserAdapter(bridge,{introduction:false}).stream(input)),/connection lost/);assert.equal(requests,1);
});

test('successful calls are emitted once and never trigger discovery recovery',async()=>{
 let requests=0;const bridge={async *request(){requests++;yield wire('read');}};
 const events=await collect(new BrowserAdapter(bridge,{introduction:false}).stream(input));
 assert.equal(requests,1);assert.equal(events.filter(e=>e.type==='tool-call-delta').length,1);
});

test('browser task identity comes from the active native user message and survives tool continuations',async()=>{
 const bridge={async *request(){yield wire('read');}},adapter=new BrowserAdapter(bridge,{introduction:false});
 const messages=[{id:'native-human-a',role:'user',source:{kind:'user'},content:[{type:'text',text:'Inspect the local page'}]}];
 await collect(adapter.stream({...input,messages}));assert.equal(bridge.browserTaskScopes.get('discovery'),'native-human-a');
 await collect(adapter.stream({...input,messages:[...messages,{role:'tool',content:[]}]}));assert.equal(bridge.browserTaskScopes.get('discovery'),'native-human-a');
 await collect(adapter.stream({...input,messages:[...messages,{id:'native-human-b',role:'user',source:{kind:'user'},content:[{type:'text',text:'Inspect it again'}]}]}));assert.equal(bridge.browserTaskScopes.get('discovery'),'native-human-b');
});

test('malformed-reply repair includes scoped discovery without resending the original large context',async()=>{
 const requests=[];const bridge={async *request(_site,prompt){requests.push(prompt);yield requests.length===1?{type:'done',text:'HARNESS_TOOL_CALL'}:wire('friday_tools');}};
 const events=await collect(new BrowserAdapter(bridge,{introduction:false}).stream(input));
 assert.equal(requests.length,2);assert.match(requests[1],/"discovery":\{"name":"friday_tools"/);
 assert.ok(requests[1].length<7000);assert.deepEqual(events.filter(e=>e.type==='tool-call-delta').map(e=>e.name),['friday_tools']);
});

test('cancellation and image/file responses cannot trigger an unavailable-tool correction',async()=>{
 for(const type of ['image','file']){
  let requests=0;const bridge={sessions:new SessionStore(),async *request(){requests++;yield type==='image'?{type:'image',image:{id:'test',url:'https://example.invalid/image'}}:{type:'file',file:{name:'fixture.txt',url:'/fixture'}};yield wire('unknown');}};
  await assert.rejects(collect(new BrowserAdapter(bridge,{introduction:false}).stream(input)));assert.equal(requests,1);
 }
 const controller=new AbortController();let requests=0;const bridge={async *request(){requests++;yield wire('unknown');controller.abort();}};
 await assert.rejects(collect(new BrowserAdapter(bridge,{introduction:false}).stream({...input,signal:controller.signal})),{name:'AbortError'});assert.equal(requests,1);
});

test('auxiliary requests without tools never gain authority through recovery',async()=>{
 let requests=0;const bridge={async *request(){requests++;yield wire('friday_tools');}};
 await assert.rejects(collect(new BrowserAdapter(bridge,{introduction:false}).stream({...input,purpose:'compaction'})),{code:'FRIDAY_TOOL_UNAVAILABLE'});assert.equal(requests,1);
});
