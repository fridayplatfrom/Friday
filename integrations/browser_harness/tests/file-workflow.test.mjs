import test from 'node:test';import assert from 'node:assert/strict';
import {previouslyRead,FILE_WORKFLOW_INSTRUCTION} from '../file-workflow.mjs';
import {prepareContext} from '../context.mjs';
import {ReplyDecoder} from '../protocol.mjs';
const tool=name=>({name,description:'SCHEMA_'+name,parameters:{type:'object'}});
const pair=(id,name,args,text='complete file',isError=false)=>[{role:'assistant',content:[{type:'tool-call',id,name,arguments:JSON.stringify(args)}]},{role:'tool',toolCallId:id,isError,content:[{type:'text',text}]}];
test('read hints preserve windows and excerpts, reject errors, and invalidate after possible mutations',()=>{
 const a=pair('a','read',{file_path:'a.css',offset:20,limit:4},'line truncated');
 assert.deepEqual(previouslyRead(a)[0],{path:'a.css',offset:20,limit:4,excerpt:true,callId:'a'});
 assert.equal(previouslyRead([...a,...pair('b','read',{file_path:'b'},'Error: denied',true)]).length,1);
 assert.equal(previouslyRead([...a,...pair('todo','todo_write',{})]).length,1);
 for(const name of ['edit','write','pwsh','mcp__browser__browser_run_code_unsafe'])assert.equal(previouslyRead([...a,...pair('m',name,{})]).length,0);
});
test('incremental schema reuse is tied to acknowledged prefix and current exact catalog',()=>{
 const options={model:'chatgpt-web',tools:[tool('read'),tool('write'),tool('friday_tools')],messages:[{role:'user',content:[{type:'text',text:'Build UI'}]}]};
 const first=prepareContext(options),next={...options,messages:[...options.messages,...pair('a','read',{file_path:'index.html'})]};
 const delta=prepareContext(next,first.checkpoint);
 assert.equal(delta.incremental,true);assert.ok(delta.prompt.includes('reuseSchemas'));assert.ok(!delta.prompt.includes('SCHEMA_read'));assert.ok(delta.prompt.includes('previouslyRead'));
 const changed=prepareContext({...next,tools:[tool('read')]},first.checkpoint);assert.equal(changed.incremental,false);assert.ok(changed.prompt.includes('SCHEMA_read'));
 const old={...first.checkpoint};delete old.knownSchemaNames;assert.ok(prepareContext(next,old).prompt.includes('SCHEMA_read'));
});
test('file batches keep all individual calls and reject oversized batches without dispatch',()=>{
 const tools=[tool('read'),tool('write')];const decode=text=>{const d=new ReplyDecoder(tools);d.push(text);return d.finish();};
 const calls=Array.from({length:8},(_,i)=>({name:i<4?'read':'write',arguments:{file_path:`${i}.txt`,...(i<4?{}:{content:'hello'})}}));
 const result=decode('HARNESS_TOOL_CALL\n```json\n'+JSON.stringify(calls)+'\n```');assert.equal(result.blocks.length,8);
 assert.throws(()=>decode('HARNESS_TOOL_CALL\n```json\n'+JSON.stringify([...calls,calls[0]])+'\n```'));
 assert.match(FILE_WORKFLOW_INSTRUCTION,/not atomic/);assert.match(FILE_WORKFLOW_INSTRUCTION,/Never batch dependent/);
});
