import test from 'node:test';
import assert from 'node:assert/strict';
import {browserTestingInstruction} from '../browser-testing.mjs';
import {buildPrompt,buildContextTransfer} from '../protocol.mjs';
import {prepareContext} from '../context.mjs';
import {linkedSnapshotNotice} from '../workspace-browser-manager.mjs';

const options=()=>({model:'gemini-web',system:'Read-only inspection only.',tools:[{name:'mcp__browser__browser_snapshot',parameters:{type:'object',properties:{}}}],messages:[{role:'user',content:[{type:'text',text:'Test the authorized local page without changing it.'}]}]});
test('verification guidance preserves scope and data across full and incremental requests',()=>{
 const input=options(),before=structuredClone(input),first=prepareContext(input);
 assert.match(first.prompt,/FRIDAY BROWSER VERIFICATION/);assert.match(first.prompt,/respect read-only scope/);assert.ok(first.prompt.includes(input.system));
 assert.match(first.prompt,/browser_navigate replaces the current tab/);assert.match(first.prompt,/pending count can include its own result awaiting native acknowledgement/);
 const next={...input,messages:[...input.messages,{role:'tool',toolCallId:'observed',content:[{type:'text',text:'Nothing here just yet. Try another search.'}]}]};
 const delta=prepareContext(next,first.checkpoint);assert.equal(delta.incremental,true);assert.match(delta.prompt,/FRIDAY BROWSER VERIFICATION/);assert.ok(delta.prompt.includes('Nothing here just yet. Try another search.'));
 assert.match(delta.prompt,/all requested websites simultaneously, without duplicates/);assert.match(delta.prompt,/refresh with a read-only tab list first/);
 assert.match(delta.prompt,/do not add a tab-list call just to poll/);assert.match(delta.prompt,/Reuse the fresh inline snapshot/);
 assert.deepEqual(input,before);
});
test('data transfer parts remain non-executable; browser guidance belongs to task commit only',()=>{
 const input=options();input.messages[0].content[0].text+='x'.repeat(50000);
 const transfer=buildContextTransfer(input,{maxChars:12000,transferId:'browser-test'});
 assert.ok(transfer.parts.length>1);
 assert.ok(transfer.parts.every(p=>!p.prompt.includes('FRIDAY BROWSER VERIFICATION')&&p.prompt.includes('Do not act')));
 assert.match(transfer.prompt,/FRIDAY BROWSER VERIFICATION/);
 const restored=JSON.parse(transfer.parts.map(p=>JSON.parse(p.prompt.split('\nFRIDAY_CONTEXT_PART_JSON\n')[1].split('\nFRIDAY_CONTEXT_PART_END\n')[0]).content).join(''));
 assert.deepEqual(restored.messages,input.messages);assert.deepEqual(restored.tools,input.tools);
});
test('auxiliary operations and sessions without native browser tools receive no browser testing mandate',()=>{
 assert.equal(browserTestingInstruction({...options(),purpose:'compact'}),'');
 assert.equal(browserTestingInstruction({...options(),tools:[]}),'');
 assert.doesNotMatch(buildPrompt({...options(),tools:[]}),/FRIDAY BROWSER VERIFICATION/);
});
test('linked snapshot reminder distinguishes an artifact pointer from inline evidence without mutating results',()=>{
 const result={content:[{type:'text',text:'### Ran Playwright code\nawait page.click();\n### Snapshot\n- [Snapshot](.playwright-mcp\\page.yml)'}]},before=structuredClone(result);
 assert.match(linkedSnapshotNotice(result)[0].text,/Do not repeat the action/);assert.deepEqual(result,before);
 assert.deepEqual(linkedSnapshotNotice({isError:true,...result}),[]);
 assert.deepEqual(linkedSnapshotNotice({content:[{type:'text',text:'### Snapshot\n```yaml\n- button "Submit"\n```'}]}),[]);
 assert.deepEqual(linkedSnapshotNotice({content:[{type:'text',text:'ordinary text mentioning [Snapshot](somewhere)'}]}),[]);
});
