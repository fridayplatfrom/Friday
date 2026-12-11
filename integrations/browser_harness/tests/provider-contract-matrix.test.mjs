import test from 'node:test';import assert from 'node:assert/strict';
import {PROVIDERS} from '../providers.mjs';import {BrowserAdapter} from '../index.mjs';import {SessionStore} from '../session-store.mjs';
import {unprefixedToolRequest} from '../unprefixed-tool.mjs';
const tool={name:'read',parameters:{type:'object',properties:{file_path:{type:'string'}},required:['file_path']}};
const call={name:'read',arguments:{file_path:'isolated-fixture.txt'}};
const base=site=>({sessionId:'matrix-'+site,model:site,tools:[tool],messages:[{role:'user',content:[{type:'text',text:'Read the isolated fixture now.'}]}]});
const collect=async stream=>{const out=[];for await(const event of stream)out.push(event);return out;};
for(const site of Object.keys(PROVIDERS)){
 test(site+': malformed bare JSON is never executed; only the corrected reply emits one call',async()=>{
  const requests=[];const bridge={sessions:new SessionStore(),async *request(actual,prompt,_signal,meta){assert.equal(actual,site);requests.push({prompt,meta});yield {type:'done',text:requests.length===1?'JSON '+JSON.stringify(call):'HARNESS_TOOL_CALL\n```json\n'+JSON.stringify(call)+'\n```'};}};
  const events=await collect(new BrowserAdapter(bridge,{introduction:false}).stream(base(site)));
  assert.equal(requests.length,2);assert.match(requests[1].prompt,/Nothing executed/);
  assert.equal(events.filter(e=>e.type==='tool-call-delta').length,1);assert.equal(events.filter(e=>e.type==='text-delta').length,0);
 });
 if(!PROVIDERS[site].capabilities.imageInput)test(site+': unsupported image fails before provider submission and preserves the source message',async()=>{
  let submissions=0;const input={...base(site),messages:[{role:'user',content:[{type:'image',attachment:{attachmentId:'synthetic-image'}}]}]};const before=JSON.stringify(input);
  await assert.rejects(collect(new BrowserAdapter({sessions:new SessionStore(),async *request(){submissions++;}},{introduction:false}).stream(input)),/attachment transfer/);
  assert.equal(submissions,0);assert.equal(JSON.stringify(input),before);
 });
}
test('ordinary JSON, quoted examples, unknown tools, auxiliary turns and tool-free replies never gain execution',()=>{
 const o=base('chatgpt-web'),json=JSON.stringify(call);
 assert.equal(unprefixedToolRequest(json,o),true);
 for(const extra of [{purpose:'compaction'},{tools:[]},{toolChoice:'none'},{messages:[{role:'user',content:[{type:'text',text:'Explain this example.'}]}]}])assert.equal(unprefixedToolRequest(json,{...o,...extra}),false);
 for(const value of [JSON.stringify({...call,name:'not-scoped'}),'Example: '+json,JSON.stringify({value:391}),JSON.stringify({...call,extra:true})])assert.equal(unprefixedToolRequest(value,o),false);
});
