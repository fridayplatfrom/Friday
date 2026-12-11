import test from 'node:test';import assert from 'node:assert/strict';
const tick=()=>new Promise(resolve=>setTimeout(resolve,20));
let listener,store={},jobs=[],introductions=[],introReply='HARNESS_READY',actions=[],created=100,rejectNextRun=false,failNextAction=false,pageUnavailable=false,modelAccess=true,startPortMode='normal',rejectStart=null,modelDraft=false,draftProbe=null,emptyHealthOnce=false;
let install,menuClick;const menus=[];
let injectionGate=null,injectionEntered=null,closedTabs=[];
const tabs=new Map([[11,{id:11,url:'https://chatgpt.com/c/fixture',title:'Synthetic model',windowId:1}],[22,{id:22,url:'https://example.org/form?private=secret#fragment',title:'Synthetic form',windowId:1}],[33,{id:33,url:'https://private.example.org/',title:'OUT_OF_SCOPE',windowId:1}]]);
const panel={id:'fixture',url:'chrome-extension://fixture/panel.html'},model={id:'fixture',url:tabs.get(11).url,tab:tabs.get(11)};
globalThis.chrome={
 storage:{local:{async get(){return structuredClone(store);},async set(input){store=structuredClone({...store,...input});}}},
 runtime:{id:'fixture',getURL:path=>'chrome-extension://fixture/'+path,async sendMessage(){},onMessage:{addListener:fn=>{listener=fn;}},onInstalled:{addListener(fn){install=fn;}}},
 contextMenus:{create(item,done){menus.push(item);done();},onClicked:{addListener(fn){menuClick=fn;} }},
 permissions:{async contains(request){return !request?.origins?.some(origin=>origin.startsWith('https://chatgpt.com/'))||modelAccess;}},scripting:{async executeScript(request){if(request.files?.includes('page-agent.js')&&injectionGate){const gate=injectionGate;injectionGate=null;injectionEntered?.();await gate;}}},sidePanel:{setPanelBehavior(){}},alarms:{create(){},onAlarm:{addListener(){}}},
 tabs:{async get(id){if(!tabs.has(id))throw Error('Missing tab');return tabs.get(id);},async query(){return [...tabs.values()];},async update(id,change){Object.assign(tabs.get(id),change);return tabs.get(id);},async create(input){const tab={id:++created,...input};tabs.set(tab.id,tab);return tab;},async sendMessage(tabId,message){
  if(message.type==='harness-ping'&&emptyHealthOnce){emptyHealthOnce=false;return undefined;}if(message.type==='harness-ping')return {ok:true,provider:'chatgpt-web',readyState:'complete',hasEditor:!pageUnavailable,hasDraft:modelDraft,isGenerating:false};
  if(message.type==='harness-draft-status')return draftProbe||{ok:true,hasDraft:modelDraft};
  if(message.type==='harness-run'){if(message.purpose==='introduction'){introductions.push(message);const text=introReply;setTimeout(()=>listener({type:'harness-event',event:{id:message.id,type:'done',text}},{...model,url:tabs.get(tabId).url,tab:tabs.get(tabId)},()=>{}),0);return {ok:true,started:true};}jobs.push(message);if(message.replaceDraft)modelDraft=false;if(startPortMode==='lost')throw Error('Start message port closed');if(startPortMode==='hung')return new Promise(()=>{});if(startPortMode==='delayed')return new Promise((_resolve,reject)=>{rejectStart=reject;});if(rejectNextRun){rejectNextRun=false;return {ok:false,error:'Synthetic listener refused delivery'};}return {ok:true,started:true};}
  if(message.type==='friday-page'){if(message.operation==='cursor')return {ok:true,result:{visualOnly:true}};if(message.operation==='prepare')return message.elementId==='e99'?{ok:false,error:'Element changed'}:{ok:true,result:{x:10,y:10,label:'Search',tag:'INPUT',requiresApproval:message.elementId==='e2'}};actions.push(message);if(failNextAction){failNextAction=false;throw Error('Synthetic input transport lost');}return {ok:true,result:message.operation==='read'?{documentId:'doc',text:'A public form',elements:[{elementId:'e1',label:'Search'}]}:{filled:true}};}
  if(message.type==='harness-pulse')return {ok:false,resumeAvailable:false};
  return {ok:true};
 }}
};
await import('../extension/worker.mjs');
const send=(type,data={},sender=panel)=>new Promise(resolve=>listener({type,...data},sender,resolve));
const get=async()=>{const r=await send('state');assert.equal(r.ok,true);return r.result;};
async function waitModel(){for(let i=0;i<250;i++){const s=await get();if(s.task?.phase==='thinking'&&s.task.job?.stepKind==='task'&&s.task.job.id===jobs.at(-1)?.id)return;if(s.task?.phase==='interrupted')throw Error(s.task.status);await tick();}const pending=await get();throw Error('Model task request did not become ready: '+JSON.stringify({phase:pending.task?.phase,job:pending.task?.job?.id,lastJob:jobs.at(-1)?.id,status:pending.task?.status}));}
async function settle(){for(let i=0;i<250;i++){const s=await get();if(['approval','question','complete','stopped','interrupted'].includes(s.task?.phase)||s.task?.phase==='thinking'&&s.task.job?.stepKind==='task'&&s.task.job.id===jobs.at(-1)?.id)return;await tick();}throw Error('Task did not settle');}
const reply=async text=>{await waitModel();const job=jobs.at(-1);await send('harness-event',{event:{id:job.id,type:'done',text}},{...model,url:tabs.get(job.tabId||store.fridayBrowser.task.job.tabId)?.url||model.url,tab:tabs.get(store.fridayBrowser.task.job.tabId)});await settle();};
const wire=(name,args)=>'HARNESS_TOOL_CALL\n```json\n'+JSON.stringify(Array.isArray(name)?name:{name,arguments:args})+'\n```';
test('serial native-free browser loop, approval race, isolation and recovery',async t=>{
 await t.test('untrusted website cannot issue panel commands',async()=>{assert.equal((await send('start',{prompt:'bad',consent:true},model)).ok,false);});
 assert.equal((await get()).askBeforeActions===true,false);await send('approval-setting',{enabled:true});
 await send('scope',{tabIds:[22]});assert.equal((await send('connect',{tabId:11})).ok,true);
 const starts=await Promise.all([send('start',{prompt:'Inspect the synthetic form',consent:true}),send('start',{prompt:'Do not admit me',consent:true})]);await waitModel();
 await t.test('simultaneous starts admit exactly one task without leaking other tabs or URL secrets',async()=>{assert.equal(starts.filter(r=>r.ok).length,1);assert.equal(jobs.length,1);assert.ok(!jobs[0].prompt.includes('OUT_OF_SCOPE'));assert.ok(!jobs[0].prompt.includes('private=secret'));});
 await reply(wire('read',{tabId:22}));await tick();
 await t.test('read returns an actual result and advances the model once',async()=>{assert.equal(actions.length,1);assert.equal(jobs.length,2);assert.match(jobs[1].prompt,/A public form/);});
 await t.test('a retried terminal event is acknowledged after the next request starts without replaying its tools',async()=>{const old=jobs[0],current=jobs.at(-1),before=actions.length;const result=await send('harness-event',{event:{id:old.id,type:'done',text:wire('open',{url:'https://example.org/duplicate'})}},model);assert.equal(result.ok,true);assert.equal(result.duplicate,true);assert.equal((await get()).task.job.id,current.id);assert.equal(actions.length,before);const denied=await send('harness-event',{event:{id:old.id,type:'done',text:'bad'}},{...model,tab:{id:99}});assert.equal(denied.ok,false);});
 await reply(wire('fill',{tabId:22,documentId:'doc',elementId:'e1',text:'school bags'}));
 await t.test('a proposed fill waits for user approval',async()=>{const s=await get();assert.equal(s.task.phase,'approval');assert.equal(actions.length,1);});
 const pending=(await get()).task.pendingCall;const approvals=await Promise.all([send('approve',{callId:pending.id}),send('approve',{callId:pending.id})]);await waitModel();
 await t.test('double approval cannot execute the field action twice',async()=>{assert.equal(approvals.filter(r=>r.ok).length,1);assert.equal(actions.filter(a=>a.operation==='fill').length,1);assert.equal(jobs.length,3);});
 await reply('The synthetic form field was filled.');
 await t.test('full final reply returns and receipts remain complete',async()=>{const s=await get();assert.equal(s.task.phase,'complete');assert.equal(s.task.receipts.length,2);assert.ok(s.task.receipts.every(r=>r.status==='completed'));assert.equal(s.task.events.at(-1).text,'The synthetic form field was filled.');});
 await t.test('duplicate terminal website event is acknowledged without execution',async()=>{const job=jobs.at(-1);const result=await send('harness-event',{event:{id:job.id,type:'done',text:wire('open',{url:'https://example.org/duplicate'})}},model);assert.equal(result.ok,true);await tick();assert.equal(created,100);assert.equal((await get()).task.phase,'complete');});
 await t.test('model connection checks only observe readiness and never submit a prompt or tool',async()=>{
  const before=actions.length,jobsBefore=jobs.length;const attempts=await Promise.all([send('setup',{action:'test'}),send('setup',{action:'test'})]);assert.ok(attempts.every(r=>r.ok&&r.result.health.ready));assert.equal(jobs.length,jobsBefore);assert.equal(actions.length,before);
  assert.equal((await send('setup',{action:'default'})).ok,true);
 });
 await t.test('an empty Chrome health response recovers the passive listener without submitting a task',async()=>{
  const before=jobs.length,actionCount=actions.length;emptyHealthOnce=true;const checks=await Promise.all([send('connection-check'),send('connection-check')]);assert.ok(checks.every(r=>r.ok&&r.result.ready));assert.equal(jobs.length,before);assert.equal(actions.length,actionCount);
 });
 await t.test('a missing editor is reported without claiming sign-in or sending a test message',async()=>{
  const before=jobs.length;pageUnavailable=true;const check=await send('connection-check');assert.equal(check.result.ready,false);assert.equal(check.result.state,'needs-attention');assert.equal(jobs.length,before);pageUnavailable=false;assert.equal((await send('connection-check')).result.ready,true);
 });
 await t.test('missing model website access is diagnosed without submitting or modifying the paired chat',async()=>{
  const before=jobs.length,actionCount=actions.length;modelAccess=false;const result=await send('connection-check');assert.equal(result.ok,true);assert.equal(result.result.state,'permission-required');assert.equal(result.result.ready,false);assert.match(result.result.message,/Allow chatgpt.com/);assert.equal(jobs.length,before);assert.equal(actions.length,actionCount);assert.equal((await send('connect',{tabId:11})).ok,false);assert.equal(jobs.length,before);modelAccess=true;assert.equal((await send('connection-check')).result.ready,true);
 });
 await t.test('a task can start without preselected tabs and discover an existing site',async()=>{
  await send('scope',{tabIds:[]});const r=await send('start',{prompt:'Find the synthetic form',consent:true,automatic:true});assert.equal(r.ok,true);await tick();
  await reply(wire('find_tabs',{query:'synthetic'}));await tick();assert.match(jobs.at(-1).prompt,/Synthetic form/);assert.equal(created,100);
  await reply(wire('use_tab',{tabId:22}));await tick();
  assert.equal((await get()).task.target.tabId,22);
 });
 await t.test('routine fields run automatically, but a risky element waits for approval',async()=>{
  const before=actions.filter(a=>a.operation==='fill').length;
  await reply(wire('fill',{tabId:22,documentId:'doc',elementId:'e1',text:'safe text'}));await new Promise(r=>setTimeout(r,350));assert.equal(actions.filter(a=>a.operation==='fill').length,before+1);
  await reply(wire('click',{tabId:22,documentId:'doc',elementId:'e2'}));assert.equal((await get()).task.phase,'approval');assert.equal(actions.filter(a=>a.operation==='click').length,0);
  await send('stop');
 });
 await t.test('unavailable native typing and keys fail before dispatch without uncertain or repeated actions',async()=>{
  await send('scope',{tabIds:[22]});await send('start',{prompt:'Test keyboard availability',consent:true});await waitModel();const before=actions.length;
  await reply(wire('type',{tabId:22,documentId:'doc',elementId:'e1',text:'safe cell'}));let task=(await get()).task;assert.equal(task.receipts.at(-1).status,'rejected');assert.equal(task.receipts.at(-1).result.executed,false);assert.ok(!task.uncertain);assert.equal(actions.length,before);
  await reply(wire('press',{tabId:22,documentId:'doc',elementId:'e1',key:'Enter'}));task=(await get()).task;assert.equal(task.receipts.at(-1).status,'rejected');assert.ok(!task.uncertain);assert.equal(actions.length,before);await reply('Native controls are required; no text or key was sent.');
 });
 await t.test('stale element preflight returns a correction without dispatching an action',async()=>{
  await send('scope',{tabIds:[22]});await send('start',{prompt:'Check the form',consent:true});await tick();const before=actions.length;
  await reply(wire('click',{tabId:22,documentId:'doc',elementId:'e99'}));await tick();assert.equal(actions.length,before);assert.match(jobs.at(-1).prompt,/No action was dispatched/);assert.equal((await get()).task.receipts.at(-1).status,'rejected');
 });
 await t.test('inline user answers return once through shared question facts and archive full replies',async()=>{
  const before=actions.length;await reply(wire('ask_user_question',{questions:[{id:'color',question:'Which color?',options:[{label:'Green'},{label:'Purple'}]}]}));const s=await get();assert.equal(s.task.phase,'question');assert.equal(s.task.interactions.at(-1).kind,'question');assert.equal(actions.length,before);
  const callId=s.task.pendingQuestion.id,answers=[{id:'color',answer:'Green'}];const responses=await Promise.all([send('answer-question',{callId,answers}),send('answer-question',{callId,answers})]);await waitModel();assert.equal(responses.filter(r=>r.ok).length,1);assert.match(jobs.at(-1).prompt,/Green/);assert.equal(actions.length,before);
  await reply('The requested color is green.');const history=await send('history');assert.ok(history.result.some(r=>r.id===s.task.id));const saved=await send('read-session',{id:s.task.id});assert.equal(saved.result.job,undefined);assert.equal(saved.result.events.at(-1).text,'The requested color is green.');assert.equal(saved.result.receipts.filter(r=>r.name==='ask_user_question').length,1);
 });
 await t.test('original independent tool batches return correlated results in one continuation',async()=>{
  await send('start',{prompt:'Read independent browser information',consent:true,automatic:true});await waitModel();const before=jobs.length;
  await reply(wire([{name:'tabs',arguments:{}},{name:'read',arguments:{tabId:22}}]));const s=await get();assert.equal(jobs.length,before+1);assert.deepEqual(s.task.receipts.map(r=>r.name),['tabs','read']);assert.equal(s.task.messages.filter(m=>m.role==='tool').slice(-2).length,2);await reply('Both results received.');
 });
 await t.test('selected text starts once even if two panels submit the same intent',async()=>{
  const source={id:'fixture',url:tabs.get(22).url,tab:tabs.get(22),frameId:0};await send('friday-selection',{text:'Selected passage',prompt:'Explain the passage'},source);const draft=(await get()).composerDraft,before=jobs.length;const results=await Promise.all([send('start',{prompt:draft.prompt,intentId:draft.id,consent:true}),send('start',{prompt:draft.prompt,intentId:draft.id,consent:true})]);assert.ok(results.every(r=>r.ok));await waitModel();assert.equal(jobs.length,before+1);assert.match(jobs.at(-1).prompt,/Selected passage/);assert.equal((await get()).task.messages.at(-1).ui.selection,'Selected passage');assert.equal((await send('harness-job-file',{jobId:(await get()).task.job.id,id:'other',index:0},source)).ok,false);await reply('The passage is explained.');
 });
 await t.test('an invalid batch executes nothing and uses original unavailable-tool feedback',async()=>{
  await send('start',{prompt:'Check unavailable-tool recovery',consent:true,automatic:true});await waitModel();const before=actions.length;await reply(wire([{name:'read',arguments:{tabId:22}},{name:'pwsh',arguments:{}}]));assert.equal(actions.length,before);assert.equal((await get()).task.receipts.length,0);assert.match(jobs.at(-1).prompt,/unavailable tool/);await reply('The unavailable tool was not run.');
 });
 await t.test('turning off page context still permits a question without automatically attaching current tabs',async()=>{const before=actions.length;assert.equal((await send('start',{prompt:'Answer without page context',consent:true,pageContext:false})).ok,true);await waitModel();const task=(await get()).task;assert.equal(task.browserContext.active,null);assert.deepEqual(task.tabs,[]);assert.deepEqual(task.candidates,[]);assert.deepEqual(task.tabIds,[]);await reply('A plain answer.');assert.equal(actions.length,before);});
 await t.test('new chats are isolated and history resumes the original URL without sending or replaying work',async()=>{
  const old=(await get()).task,oldIntroCount=introductions.length;await send('new-session');const newId=(await get()).conversationId;assert.notEqual(newId,old.sessionId);const before=created;await send('start',{prompt:'A separate conversation',consent:true});await waitModel();assert.equal(created,before+1);assert.equal((await get()).task.messages.length,1);assert.equal(introductions.length,oldIntroCount+1);await reply('New chat ready.');
  const jobsBefore=jobs.length,actionsBefore=actions.length;await send('restore-session',{id:old.id});assert.equal(jobs.length,jobsBefore);assert.equal(actions.length,actionsBefore);await send('start',{prompt:'Continue the earlier conversation',consent:true});await waitModel();assert.equal((await get()).task.job.tabId,11);assert.equal(created,before+1);assert.equal(introductions.length,oldIntroCount+1);assert.ok((await get()).task.messages.some(m=>m.role==='user'&&m.content[0].text===old.prompt));await reply('Earlier conversation continued.');
 });
 await t.test('a lost start ACK retains job ownership and accepts the full reply without resending',async()=>{
  const before=jobs.length,actionCount=actions.length;startPortMode='lost';await send('start',{prompt:'Lost ACK test, report only',consent:true});await waitModel();for(let n=0;n<50&&!(await get()).task.job.startAckLost;n++)await tick();assert.equal((await get()).task.phase,'thinking');assert.equal((await get()).task.job.startAckLost,true);await reply('Full reply survived the lost start ACK.');assert.equal((await get()).task.phase,'complete');assert.equal(jobs.length,before+1);assert.equal(actions.length,actionCount);startPortMode='normal';
 });
 await t.test('a hung start port cannot swallow a terminal reply or hold the next task',async()=>{
  const before=jobs.length;startPortMode='hung';await send('start',{prompt:'Hung ACK test',consent:true});await waitModel();await reply('The terminal event wins over a hung start port.');assert.equal((await get()).task.phase,'complete');startPortMode='normal';await send('start',{prompt:'Next task after hung ACK',consent:true});await waitModel();await reply('Next task completed.');assert.equal(jobs.length,before+2);
 });
 await t.test('late transport failure cannot revive a stopped request',async()=>{
  const before=jobs.length;startPortMode='delayed';await send('start',{prompt:'Cancel the pending start test',consent:true});await waitModel();for(let n=0;n<50&&!rejectStart;n++)await tick();assert.equal(typeof rejectStart,'function');await send('stop');rejectStart(Error('Late start port failure'));await tick();await tick();assert.equal((await get()).task.phase,'stopped');assert.equal(jobs.length,before+1);startPortMode='normal';rejectStart=null;
 });
 await t.test('concurrent recovery requests share one preparation and one website delivery',async()=>{
  await send('start',{prompt:'Recover a preparation that did not submit',consent:true});await waitModel();await send('harness-event',{event:{id:jobs.at(-1).id,type:'error',message:'Editor not ready; no prompt was submitted.'}},model);const task=(await get()).task;assert.equal(task.phase,'interrupted');task.delivery=null;task.needsRequest=true;const before=jobs.length;const results=await Promise.all([send('resume'),send('resume'),send('resume')]);assert.ok(results.every(r=>r.ok));await waitModel();assert.equal(jobs.length,before+1);assert.equal((await get()).task.phase,'thinking');await reply('One recovered delivery completed.');
 });
 await t.test('a proven unsent own draft retries with a new attempt ID and returns one full reply',async()=>{
  await send('start',{prompt:'Recover an unsent connector draft',consent:true});await waitModel();const old=jobs.at(-1),fingerprint=(await get()).ownedDrafts[old.id].fingerprint;await send('harness-event',{event:{id:old.id,type:'error',message:'Send was not ready; no message submitted.',submissionPhase:'draft'}},model);modelDraft=true;draftProbe={requestId:old.id,fingerprint,state:'draft',sameChat:true,unchanged:true};const before=jobs.length;assert.equal((await send('resume')).ok,true);await waitModel();assert.equal(jobs.length,before+1);assert.notEqual(jobs.at(-1).id,old.id);assert.deepEqual(jobs.at(-1).replaceDraft,{id:old.id,fingerprint});await reply('The recovered request completed once.');assert.equal((await get()).task.phase,'complete');draftProbe=null,emptyHealthOnce=false;modelDraft=false;
 });
 await t.test('Reconnect repairs the current own unsent draft after its hash journal and error phase were lost',async()=>{
  await send('start',{prompt:'Recover the current legacy draft',consent:true});await waitModel();const old=jobs.at(-1),fingerprint=(await get()).ownedDrafts[old.id].fingerprint;
  await send('harness-event',{event:{id:old.id,type:'error',message:'Draft left visible; Send was not clicked.'}},model);
  delete (await get()).ownedDrafts[old.id];modelDraft=true;draftProbe={requestId:old.id,fingerprint,state:'draft',sameChat:true,unchanged:true};
  const before=jobs.length;const recovery=await Promise.all([send('resume'),send('resume')]);assert.ok(recovery.every(r=>r.ok));await waitModel();assert.equal(jobs.length,before+1);assert.notEqual(jobs.at(-1).id,old.id);assert.deepEqual(jobs.at(-1).replaceDraft,{id:old.id,fingerprint});
  await reply('The recovered current draft returned its full reply once.');assert.equal((await get()).task.phase,'complete');draftProbe=null,emptyHealthOnce=false;modelDraft=false;
 });
 await t.test('a retry blocked before Send can continue its prepared step without rotating the old job twice',async()=>{
  await send('start',{prompt:'Resume the prepared unsent retry',consent:true});await waitModel();const old=jobs.at(-1),fingerprint=(await get()).ownedDrafts[old.id].fingerprint;
  await send('harness-event',{event:{id:old.id,type:'error',message:'Send not ready.',submissionPhase:'draft'}},model);
  modelDraft=true;draftProbe={requestId:old.id,fingerprint,state:'draft',sameChat:true,unchanged:false};const before=jobs.length;
  await send('resume');for(let n=0;n<150&&(await get()).task.phase!=='interrupted';n++)await tick();assert.equal(jobs.length,before);
  const task=(await get()).task,preparedId=task.delivery.steps[task.delivery.index].id;assert.notEqual(preparedId,old.id);assert.equal(task.job.id,old.id);
  draftProbe.unchanged=true;assert.equal((await send('resume')).ok,true);await waitModel();assert.equal(jobs.length,before+1);assert.equal(jobs.at(-1).id,preparedId);
  await reply('The prepared request was sent once and returned.');draftProbe=null,emptyHealthOnce=false;modelDraft=false;
 });
 await t.test('human-edited and unproven old drafts remain protected during recovery',async()=>{
  await send('start',{prompt:'Protect a changed draft',consent:true});await waitModel();const old=jobs.at(-1);await send('harness-event',{event:{id:old.id,type:'error',message:'Pre-send failure',submissionPhase:'draft'}},model);modelDraft=true;draftProbe={requestId:old.id,fingerprint:'0'.repeat(64),state:'draft',sameChat:true,unchanged:true};const before=jobs.length;await send('resume');for(let n=0;n<100&&(await get()).task.phase!=='interrupted';n++)await tick();assert.equal(jobs.length,before);assert.equal((await get()).task.phase,'interrupted');assert.equal(modelDraft,true);await send('stop');modelDraft=false;draftProbe=null,emptyHealthOnce=false;
 });
 await t.test('Stop during page preparation cannot run a late action or interrupt a new task',async()=>{
  await send('start',{prompt:'Prepare an action, then stop it',consent:true,automatic:true});await waitModel();
  let release;injectionGate=new Promise(resolve=>release=resolve);const entered=new Promise(resolve=>injectionEntered=resolve);
  const old=jobs.at(-1),before=actions.length;
  await send('harness-event',{event:{id:old.id,type:'done',text:wire('click',{tabId:22,documentId:'doc',elementId:'e1'})}},{...model,tab:tabs.get((await get()).task.job.tabId)});
  await entered;await send('stop');assert.equal((await get()).task.phase,'stopped');
  await send('start',{prompt:'A new question after cancellation',consent:true});await waitModel();const next=(await get()).task.id;
  release();await tick();await tick();assert.equal(actions.length,before);assert.equal((await get()).task.id,next);assert.equal((await get()).task.phase,'thinking');
  await reply('The new task completed without the cancelled click.');injectionEntered=null;
 });
 await t.test('capability discovery reports actual extension limits without performing browser input',async()=>{
  await send('start',{prompt:'Check supported tools',consent:true});await waitModel();const before=actions.length;
  await reply(wire('browser_capabilities',{}));await waitModel();const result=(await get()).task.receipts.at(-1).result;
  assert.equal(result.runtime,'chrome-extension');assert.equal(result.terminal,false);assert.equal(result.files.arbitraryFilesystem,false);assert.equal(result.desktopControl,false);assert.ok(result.tools.includes('close_tab'));assert.equal(actions.length,before);
  await reply('Browser capabilities checked.');
 });
 await t.test('closing a task tab requires approval and a repeated approval cannot close another tab',async()=>{
  const target={id:700,url:'https://example.org/disposable',windowId:1,title:'Disposable test tab'};tabs.set(target.id,target);chrome.tabs.remove=async id=>{closedTabs.push(id);tabs.delete(id);};
  await send('scope',{tabIds:[22,700]});await send('start',{prompt:'Close the disposable tab',consent:true});await waitModel();
  await reply(wire('close_tab',{tabId:700}));assert.equal((await get()).task.phase,'approval');assert.equal(tabs.has(700),true);
  const call=(await get()).task.pendingCall;const results=await Promise.all([send('approve',{callId:call.id}),send('approve',{callId:call.id})]);assert.equal(results.filter(r=>r.ok).length,1);await waitModel();assert.deepEqual(closedTabs,[700]);assert.equal(tabs.has(11),true);
  await reply('Closed only the approved task tab.');await send('scope',{tabIds:[22]});
 });
 await t.test('a tool reply to the introduction cannot execute anything or enter automatic recovery',async()=>{
  await send('new-session');const before=actions.length,requests=jobs.length;introReply=wire('tabs',{});await send('start',{prompt:'Test introduction gate',consent:true});await settle();const s=await get();assert.equal(s.task.phase,'interrupted');assert.match(s.task.controlFailure,/did not acknowledge/);assert.equal(s.task.pendingReply,null);assert.equal(s.task.receipts.length,0);assert.equal(actions.length,before);assert.equal(jobs.length,requests);assert.equal((await send('resume')).ok,false);await send('stop');introReply='HARNESS_READY';
 });
 await t.test('a model success claim cannot hide an uncertain action or repeat it',async()=>{
  await send('start',{prompt:'Inspect a synthetic uncertain action',consent:true,automatic:true});await tick();const before=actions.length;failNextAction=true;await reply(wire('click',{tabId:22,documentId:'doc',elementId:'e1'}));await new Promise(r=>setTimeout(r,350));await reply('Everything succeeded.');const s=await get();assert.equal(actions.length,before+1);assert.equal(s.task.receipts.at(-1).status,'uncertain');assert.match(s.task.status,/needs review/);assert.ok(s.task.events.some(e=>e.kind==='error'&&e.text.includes('does not verify')));
 });
 await t.test('disabled prompts run a requested risky click once and retain the preference across restart',async()=>{
  await send('approval-setting',{enabled:false});await send('start',{prompt:'Click the observed control once',consent:true});await waitModel();const count=actions.filter(a=>a.operation==='click').length;
  await reply(wire('click',{tabId:22,documentId:'doc',elementId:'e2'}));await waitModel();assert.equal((await get()).askBeforeActions,false);assert.equal(actions.filter(a=>a.operation==='click').length,count+1);assert.equal((await get()).task.phase,'thinking');await reply('Clicked once.');
  await import('../extension/worker.mjs?preference-restart');assert.equal((await get()).askBeforeActions,false);assert.equal(actions.filter(a=>a.operation==='click').length,count+1);
 });
 await t.test('Pause buffers a model reply, observes on Resume and discards the old undispatched action',async()=>{
  await send('approval-setting',{enabled:false});await send('start',{prompt:'Inspect then click the control',consent:true});await waitModel();const count=actions.filter(a=>a.operation==='click').length;assert.equal((await send('pause-task')).ok,true);const job=jobs.at(-1);
  const currentJob=(await get()).task.job;assert.equal((await send('harness-event',{event:{id:job.id,type:'done',text:wire('click',{tabId:22,documentId:'doc',elementId:'e2'})}},{...model,url:tabs.get(currentJob.tabId).url,tab:tabs.get(currentJob.tabId)})).ok,true);await tick();assert.equal(actions.filter(a=>a.operation==='click').length,count);assert.ok((await get()).task.pendingReply);await import('../extension/worker.mjs?manual-pause-restart');assert.equal((await get()).task.userPaused,true);const reads=actions.filter(a=>a.operation==='read').length;const resumes=await Promise.all([send('resume-task'),send('resume-task')]);assert.ok(resumes.every(r=>r.ok));await waitModel();assert.equal(actions.filter(a=>a.operation==='read').length,reads+1);assert.equal(actions.filter(a=>a.operation==='click').length,count);assert.equal((await get()).task.receipts.at(-1).status,'not-executed');assert.match(jobs.at(-1).prompt,/Manual takeover ended/);await reply('Resumed with fresh observations; the old click was not repeated.');
 });
 await t.test('a final reply buffered during Pause is saved as complete after Resume',async()=>{
  await send('start',{prompt:'Return a simple final answer',consent:true});await waitModel();await send('pause-task');const job=(await get()).task.job;await send('harness-event',{event:{id:job.id,type:'done',text:'Finished while paused.'}},{...model,url:tabs.get(job.tabId).url,tab:tabs.get(job.tabId)});await tick();assert.equal((await send('resume-task')).ok,true);const task=(await get()).task;assert.equal(task.phase,'complete');assert.equal(task.userPaused,false);assert.equal((await send('read-session',{id:task.id})).result.userPaused,false);
 });
 await t.test('on-page Stop is task-owned, cannot be issued by another page and dispatches no tool',async()=>{
  await send('start',{prompt:'Wait without any action',consent:true});await waitModel();const taskId=(await get()).task.id,before=actions.length,owner={id:'fixture',url:tabs.get(22).url,tab:tabs.get(22),frameId:0};
  assert.equal((await send('friday-overlay-stop',{taskId},{...owner,tab:tabs.get(33),url:tabs.get(33).url})).ok,false);assert.equal((await send('friday-overlay-stop',{taskId:'stale'},owner)).ok,false);assert.equal((await send('friday-overlay-stop',{taskId},owner)).ok,true);assert.equal((await get()).task.phase,'stopped');assert.equal(actions.length,before);assert.equal((await send('friday-overlay-stop',{taskId},owner)).ok,false);
 });
 await t.test('upgrade releases an undispatched old review when prompts are disabled, exactly once',async()=>{
  await send('approval-setting',{enabled:true});await send('start',{prompt:'Click the observed test control once',consent:true});await waitModel();await reply(wire('click',{tabId:22,documentId:'doc',elementId:'e2'}));assert.equal((await get()).task.phase,'approval');const count=actions.filter(a=>a.operation==='click').length;
  store.fridayBrowser.askBeforeActions=false;await import('../extension/worker.mjs?review-upgrade');await waitModel();assert.equal(actions.filter(a=>a.operation==='click').length,count+1);await reply('Completed the old requested action once.');await import('../extension/worker.mjs?review-upgrade-again');assert.equal((await get()).task.phase,'complete');assert.equal(actions.filter(a=>a.operation==='click').length,count+1);
 });
 await t.test('monitoring tasks refuse browser writes but continue with observation tools',async()=>{
  await send('stop');await send('scope',{tabIds:[22]});await send('start',{prompt:'Read-only monitor',consent:true,readOnly:true});await waitModel();const before=actions.length;await reply(wire('fill',{tabId:22,documentId:'doc',elementId:'e1',text:'not allowed'}));let task=(await get()).task;assert.equal(task.receipts.at(-1).status,'rejected');assert.equal(task.receipts.at(-1).result.executed,false);assert.equal(actions.length,before);await reply(wire('read',{tabId:22}));await reply('Observed without changing the website.');assert.equal((await get()).task.phase,'complete');
 });
 await t.test('new requests queue behind the running chat and acknowledgment retries do not duplicate tasks',async()=>{
  await send('stop');await send('scope',{tabIds:[22]});const submitted=await send('submit',{requestId:'queue-first',prompt:'First queued observation',consent:true});assert.equal(submitted.ok,true,submitted.error);await waitModel();const before=jobs.length;assert.equal((await send('submit',{requestId:'wrong-owner',prompt:'Must not queue',consent:true,expected:{conversationId:'foreign',workspaceId:'personal',provider:'chatgpt-web'}})).ok,false);
  const second={requestId:'queue-second',prompt:'Second queued observation',consent:true};assert.equal((await send('submit',second)).ok,true);assert.equal((await send('submit',second)).result.duplicate,true);await tick();assert.equal(jobs.length,before);assert.equal((await send('queue-list')).result.items.filter(i=>i.status==='queued').length,1);
  await reply('First queued observation completed.');for(let i=0;i<250;i++){const value=await get();if(value.task?.prompt==='Second queued observation'&&value.task.phase==='thinking')break;await tick();}assert.equal((await get()).task.prompt,'Second queued observation');await reply('Second queued observation completed.');assert.equal((await get()).task.phase,'complete');assert.equal((await send('queue-list')).result.items.filter(i=>i.status==='complete').length,2);
 });
 await t.test('Stop pauses waiting requests; resuming the queue launches the next item once',async()=>{
  await send('submit',{requestId:'queue-stop-active',prompt:'Hold this observation',consent:true});await waitModel();await send('submit',{requestId:'queue-stop-waiting',prompt:'Run only after queue resume',consent:true});const before=jobs.length;await send('stop');assert.equal((await send('queue-list')).result.paused,true);await tick();assert.equal(jobs.length,before);await send('queue-pause',{paused:false});await waitModel();assert.equal((await get()).task.prompt,'Run only after queue resume');await reply('Resumed queued request completed once.');assert.equal((await get()).task.phase,'complete');
 });
 await t.test('restart interrupts an unknown action and does not replay it',async()=>{
  store.fridayBrowser.task.phase='executing';store.fridayBrowser.task.receipts.push({id:'uncertain',status:'started'});const before=actions.length;
  await import('../extension/worker.mjs?restart');await tick();assert.equal((await get()).task.phase,'interrupted');assert.equal((await send('resume')).ok,false);assert.equal(actions.length,before);
 });
 await t.test('the highlight menu sends a local scoped overlay command and no model job',async()=>{
  install();
  const parent=menus.find(item=>item.title==='Highlight with Friday');
  assert.ok(parent);
  assert.equal(menus.filter(item=>item.parentId===parent.id).length,5);
  assert.ok(menus.some(item=>item.id==='friday-ask-selection'));
  const mint=menus.find(item=>item.parentId===parent.id&&item.title==='Mint');
  const before=jobs.length,localActions=actions.length;
  menuClick({menuItemId:mint.id,selectionText:'A public form',frameId:0},tabs.get(11));
  await tick();assert.equal(actions.length,localActions,'Model tabs are protected');
  const page=tabs.get(22);
  menuClick({menuItemId:mint.id,selectionText:'A public form',frameId:0,pageUrl:page.url},page);
  await tick();
  assert.deepEqual(actions.at(-1),{type:'friday-page',operation:'drawing-highlight-selection',pageURL:page.url,selectionText:'A public form',color:'#83e6ba'});
  assert.equal(jobs.length,before);
 });

});
