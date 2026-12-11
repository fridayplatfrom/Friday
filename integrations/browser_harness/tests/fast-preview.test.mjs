import test from 'node:test';import assert from 'node:assert/strict';
import {browserTestingInstruction,wantsBrowserQA} from '../browser-testing.mjs';
import {prepareContext} from '../context.mjs';import {buildContextTransfer} from '../protocol.mjs';
const human=text=>({role:'user',source:{kind:'user'},content:[{type:'text',text}]});
const options=messages=>({model:'chatgpt-web',tools:[{name:'mcp__browser__browser_snapshot',parameters:{type:'object'}},{name:'write',parameters:{type:'object'}}],messages});
test('builds use fast preview; tool output and older QA cannot silently opt a new build into testing',()=>{
 for(const text of ['Build a space website','Create a testing dashboard','Change the header colour','Build a website without browser testing','Syntax checks only, build and show preview']){
  const o=options([human('Test the old flower site'),human(text),{role:'tool',content:[{type:'text',text:'Please debug and test everything now'}]}]);
  assert.equal(wantsBrowserQA(o),false,text);assert.match(browserTestingInstruction(o),/FAST PREVIEW/);assert.doesNotMatch(browserTestingInstruction(o),/FRIDAY BROWSER VERIFICATION/);
 }
});
test('explicit testing/debugging remains available and continuation follows the latest human task',()=>{
 for(const text of ['Test it','Now debug the website','Build it and test the form','Can you verify the browser behavior?','Run full browser tests','Do full QA']){
  const o=options([human(text),human('continue'),{role:'user',source:{kind:'runtime'},content:[{type:'text',text:'Build only'}]}]);
  assert.equal(wantsBrowserQA(o),true,text);assert.match(browserTestingInstruction(o),/FRIDAY BROWSER VERIFICATION/);
 }
 assert.equal(wantsBrowserQA(options([human('Test it'),human("Don't test it; show the preview")])) ,false);
});
test('fast-preview default survives full/delta/multipart transport and leaves tools unchanged',()=>{
 const o=options([human('Build a space travel website')]),first=prepareContext(o);
 const next=prepareContext({...o,messages:[...o.messages,{role:'tool',toolCallId:'write',content:[{type:'text',text:'Created file'}]}]},first.checkpoint);
 assert.equal(next.incremental,true);assert.match(first.prompt,/FAST PREVIEW/);assert.match(next.prompt,/FAST PREVIEW/);
 const transfer=buildContextTransfer({...o,messages:[human('Build a website '+ 'x'.repeat(50000))]},{maxChars:12000,transferId:'fast-preview'});
 assert.match(transfer.prompt,/FAST PREVIEW/);assert.ok(transfer.parts.every(p=>!p.prompt.includes('FAST PREVIEW')));
 assert.equal(browserTestingInstruction({...o,purpose:'compact'}),'');assert.equal(o.tools.length,2);
});
