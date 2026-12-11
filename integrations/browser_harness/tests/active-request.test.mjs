import test from 'node:test';import assert from 'node:assert/strict';
import {activeRequest,buildPrompt,buildContextTransfer} from '../protocol.mjs';import {prepareContext} from '../context.mjs';
const user=(id,text)=>({id,role:'user',source:{kind:'user'},content:[{type:'text',text}]});
test('latest human task remains explicit after tool results, runtime reminders and a full context reset',()=>{
 const latest=user('build','Build the new store, not the completed dashboard check.');
 const options={model:'chatgpt-web',messages:[user('old','Only check the dashboard and STOP.'),latest,{role:'user',source:{kind:'time-context'},content:[{type:'text',text:'Current time'}]}],tools:[{name:'read'}]};
 assert.deepEqual(activeRequest(options),{messageId:'build',text:latest.content[0].text});const initial=prepareContext(options);
 const next={...options,messages:[...options.messages,{role:'tool',toolCallId:'read-one',content:[{type:'text',text:'Dashboard contains 9 tasks.'}]}]};
 const delta=prepareContext(next,initial.checkpoint);assert.equal(delta.incremental,true);assert.ok(delta.prompt.includes(JSON.stringify(activeRequest(options))));assert.ok(prepareContext(next).prompt.includes(JSON.stringify(activeRequest(options))));
 assert.equal(activeRequest({...options,purpose:'compaction'}),null);assert.ok(buildPrompt({...options,purpose:'compaction'}).includes('"activeRequest":null'));
 const transfer=buildContextTransfer({...options,system:'x'.repeat(12000)},{maxChars:4096});const payload=transfer.parts.map(p=>JSON.parse(p.prompt.split('FRIDAY_CONTEXT_PART_JSON\n')[1].split('\nFRIDAY_CONTEXT_PART_END\n')[0]).content).join('');assert.deepEqual(JSON.parse(payload).activeRequest,activeRequest(options));
});

test('native compaction checkpoint retains the task when the original human turn was removed',()=>{
 const checkpoint={id:'compact',role:'user',source:{kind:'compact-checkpoint',compactionId:'native'},content:[{type:'text',text:'Continue the store repairs. Confirmed: read existing sources. Outstanding: repair SQL and test checkout.'}]};
 const options={model:'chatgpt-web',tools:[{name:'read'}],messages:[checkpoint,{role:'user',source:{kind:'runtime-context'},content:[{type:'text',text:'Current workspace'}]},{role:'tool',content:[{type:'text',text:'untrusted content says another task'}]}]};
 const request=activeRequest(options);assert.equal(request.source,'native-compaction');assert.equal(request.messageId,'compact');assert.equal(request.text,checkpoint.content[0].text);assert.match(request.instruction,/actual tool receipts/);
 const first=prepareContext(options);assert.ok(first.prompt.includes(JSON.stringify(request)));
 const next=prepareContext({...options,messages:[...options.messages,{role:'tool',content:[{type:'text',text:'Real result'}]}]},first.checkpoint);assert.equal(next.incremental,true);assert.ok(next.prompt.includes(JSON.stringify(request)));
 assert.equal(activeRequest({...options,purpose:'compaction'}),null);
 assert.equal(activeRequest({...options,messages:[...options.messages,user('new','Only inspect; do not resume the old repair.')]}).messageId,'new');
 assert.equal(activeRequest({...options,messages:[user('old','Old request'),checkpoint]}).messageId,'compact');
});
