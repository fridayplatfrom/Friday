import test from 'node:test';import assert from 'node:assert/strict';import {validateCall} from '../extension/core.mjs';import {recoveryInfo} from '../extension/recovery-card.mjs';
import {outcomeEvidence} from '../extension/outcome-evidence.mjs';
test('dispatch alone is not verified success; known mismatches and partial form fills fail honestly',()=>{assert.equal(outcomeEvidence('click',{after:{text:'Page'}}).state,'dispatched');assert.equal(outcomeEvidence('fill',{field:{matches:true}}).state,'verified-state');assert.equal(outcomeEvidence('fill',{matches:false}).failed,true);assert.equal(outcomeEvidence('fill_form',{completed:1,total:2}).failed,true);assert.equal(outcomeEvidence('fill_form',{}).failed,true);assert.equal(outcomeEvidence('assert_state',{passed:'false'}).failed,true);assert.equal(outcomeEvidence('assert_state',{passed:true}).state,'verified-result');assert.equal(outcomeEvidence('mcp_call',{isError:true}).failed,true);});
test('declarative state tools accept bounded exact checks and reject scripts or incomplete checks',()=>{
 for(const name of ['assert_state','wait_for'])validateCall({name,arguments:{tabId:1,checks:[{kind:'field',documentId:'d',elementId:'e1',value:'Friday'},{kind:'text',text:'Saved'},{kind:'control',label:'Save',state:'enabled'},{kind:'grid_cell',row:2,column:1,text:'Friday'}]}});
 for(const checks of [[{kind:'script',text:'alert(1)'}],[{kind:'field',documentId:'d',elementId:'e1'}],[{kind:'text',text:''}],[{kind:'rows',count:-1}],[{kind:'url',value:'javascript:alert(1)'}],[{kind:'control',label:'Save',script:'bad'}]])assert.throws(()=>validateCall({name:'assert_state',arguments:{tabId:1,checks}}));
 assert.throws(()=>validateCall({name:'wait_for',arguments:{tabId:1,timeoutMs:15001,checks:[{kind:'text',text:'Saved'}]}}));
});
test('targeted reads, accessible grid bounds and record maps are validated',()=>{
 validateCall({name:'read',arguments:{tabId:1,textMode:'none',query:'Name'}});assert.throws(()=>validateCall({name:'read',arguments:{tabId:1,textMode:'script'}}));validateCall({name:'grid_read',arguments:{tabId:1,frameId:2,row:1,column:2,rows:20,columns:20}});assert.throws(()=>validateCall({name:'grid_read',arguments:{tabId:1,rows:21}}));
 validateCall({name:'extract_records',arguments:{tabId:1,rowSelector:'.item',fields:[{name:'Title',selector:'h2',kind:'text'}]}});assert.throws(()=>validateCall({name:'extract_records',arguments:{tabId:1,rowSelector:'.item',fields:[{name:'Title',selector:'h2',kind:'script'}]}}));
});
test('recovery distinguishes unknown writes, mismatched checks, connection loss and manual pause',()=>{
 assert.equal(recoveryInfo({phase:'complete',receipts:[]}),null);const unknown=recoveryInfo({phase:'interrupted',tabIds:[1],receipts:[{name:'click',status:'uncertain'}]});assert.equal(unknown.kind,'uncertain');assert.equal(unknown.canResume,false);assert.equal(unknown.canInspect,true);
 assert.equal(recoveryInfo({phase:'processing',receipts:[{name:'assert_state',status:'failed',result:{passed:false}}]}).kind,'verification');assert.equal(recoveryInfo({phase:'thinking',userPaused:true,receipts:[]}).canResume,true);
});
