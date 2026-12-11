import test from 'node:test';import assert from 'node:assert/strict';
import {transportFingerprint,draftReplacement,recoverDraftRecord} from '../extension/owned-drafts.mjs';
import {ConversationEngine} from '../extension/conversation-engine.mjs';
test('draft recovery requires exact local ownership, content hash, chat and proof that Send never started',async()=>{
 const id='11111111-1111-4111-8111-111111111111',fingerprint=await transportFingerprint({id,site:'chatgpt-web',purpose:'task',prompt:'You are answering one request for a local Harness agent. Read only.'});assert.match(fingerprint,/^[a-f0-9]{64}$/);
 const journal={[id]:{site:'chatgpt-web',tabId:9,fingerprint}},probe={requestId:id,fingerprint,state:'draft',sameChat:true,unchanged:true},target={tabId:9,site:'chatgpt-web'};
 assert.deepEqual(draftReplacement(journal,probe,target),{id,fingerprint});
 for(const change of [{requestId:'foreign'},{fingerprint:'a'.repeat(64)},{state:'submitting'},{state:'submitted'},{state:'unknown'},{activeRequestId:'another'},{sameChat:false},{unchanged:false}])assert.equal(draftReplacement(journal,{...probe,...change},target),null);
 assert.equal(draftReplacement({},probe,target),null);assert.equal(draftReplacement(journal,probe,{...target,tabId:10}),null);assert.equal(draftReplacement(journal,probe,{...target,site:'gemini-web'}),null);
 for(const marker of ['submitted','complete'])assert.equal(draftReplacement({[id]:{...journal[id],[marker]:true}},probe,target),null);
});
test('native image prompts and unsupported provider drafts do not acquire connector replacement authority',async()=>{
 assert.equal(await transportFingerprint({id:'id',site:'chatgpt-web',purpose:'task',prompt:'Create a dog image'}),null);assert.equal(await transportFingerprint({id:'id',site:'gemini-web',purpose:'task',prompt:'You are answering one request for a local Harness agent.'}),null);
});

test('a missing draft journal can be repaired only from the current exact job and an unsent page receipt',async()=>{
 const job={id:'11111111-1111-4111-8111-111111111111',purpose:'task',prompt:'You are answering one request for a local Harness agent. Read only.'};
 const target={site:'chatgpt-web',tabId:55},fingerprint=await transportFingerprint({...job,site:target.site});
 const proof={requestId:job.id,fingerprint,state:'draft',sameChat:true,unchanged:true};
 const record=await recoverDraftRecord({},proof,job,target);assert.equal(record.fingerprint,fingerprint);assert.equal(record.tabId,55);
 assert.deepEqual(draftReplacement({[job.id]:record},proof,target),{id:job.id,fingerprint});
 for(const change of [{requestId:'another'},{fingerprint:'0'.repeat(64)},{state:'unknown'},{state:'submitting'},{state:'submitted'},{sameChat:false},{unchanged:false},{activeRequestId:job.id}])assert.equal(await recoverDraftRecord({},{...proof,...change},job,target),null);
 for(const marker of ['submitted','complete'])assert.equal(await recoverDraftRecord({[job.id]:{[marker]:true}},proof,job,target),null);
 assert.equal(await recoverDraftRecord({},proof,{...job,submitted:true},target),null);
 assert.equal(await recoverDraftRecord({},proof,{...job,prompt:job.prompt+' Edited'},target),null);
});
test('safe draft retry preserves the request payload and takes a fresh attempt identity, with a hard bound',()=>{
 const engine=new ConversationEngine({}),step={id:'old',kind:'task',prompt:'Read the page only.',wire:'old wire'},task={provider:'chatgpt-web',delivery:{steps:[step],index:0},job:{id:'old',consumed:true,submissionPhase:'draft'},receipts:[]};
 engine.retryUnsent(task);assert.notEqual(step.id,'old');assert.equal(step.prompt,'Read the page only.');assert.equal(step.wire,step.prompt);assert.equal(task.draftRetries,1);
 for(const change of [{submitted:true},{submissionPhase:'submitting'},{submissionPhase:'unknown'},{consumed:false}])assert.throws(()=>engine.retryUnsent({...task,job:{...task.job,...change}}));
 task.job.id=step.id;task.draftRetries=2;assert.throws(()=>engine.retryUnsent(task),/still cannot submit/);
});
