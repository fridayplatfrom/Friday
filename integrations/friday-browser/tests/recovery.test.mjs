import test from 'node:test';import assert from 'node:assert/strict';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let serial=0;
async function fixture(task){
 let listener,store={fridayBrowser:{provider:'chatgpt-web',providerTabs:{'chatgpt-web':11},providerChats:{'chatgpt-web':'https://chatgpt.com/c/saved'},scope:[],task,history:[]}},sends=[];
 const tabs=[{id:55,url:'https://chatgpt.com/c/saved',windowId:1},{id:44,url:'https://example.org/form?record=1',windowId:1}];
 globalThis.chrome={storage:{local:{async get(){return structuredClone(store);},async set(value){store=structuredClone({...store,...value});}}},runtime:{id:'fixture',getURL:p=>'chrome-extension://fixture/'+p,async sendMessage(){},onMessage:{addListener:fn=>{listener=fn;}},onInstalled:{addListener(){}}},tabs:{async query(){return tabs;},async get(id){const tab=tabs.find(t=>t.id===id);if(!tab)throw Error('No tab');return tab;},async create(){throw Error('Recovery must not open a duplicate tab.');},async sendMessage(id,message){sends.push({targetId:id,...message});if(message.type==='harness-ping')return {ok:true,provider:'chatgpt-web',readyState:'complete',hasEditor:true};if(message.type==='harness-run')return {ok:true,started:true};if(message.type==='harness-pulse')return {ok:false,resumeAvailable:false};return {ok:true};}},scripting:{async executeScript(){}},permissions:{async contains(){return true;}},alarms:{onAlarm:{addListener(){}}},sidePanel:{}};
 await import('../extension/worker.mjs?recovery-'+(++serial));
 // Wait for durable recovery, rather than a machine-speed dependent 60 ms.
 const expected=task.pendingReply?'complete':task.phase==='executing'?'interrupted':'thinking';
 for(let n=0;n<200;n++){if(store.fridayBrowser.task?.phase===expected&&(expected!=='thinking'||sends.some(s=>s.type==='harness-run')))break;await sleep(10);}
 const send=type=>new Promise(resolve=>listener({type},{id:'fixture',url:'chrome-extension://fixture/panel.html'},resolve));
 return {send,sends,state:()=>store.fridayBrowser};
}
const base=()=>({id:'task',provider:'chatgpt-web',phase:'processing',prompt:'Finish the existing task',tabIds:[22],tabBindings:[{tabId:22,url:'https://example.org/form?record=1'}],events:[],receipts:[{id:'done',name:'fill',status:'completed'}],job:{id:'old',tabId:11,consumed:true}});
test('a durably received final reply is recovered without model submission or browser action',async()=>{
 const f=await fixture({...base(),pendingReply:'Verified final report.'});assert.equal(f.state().task.phase,'complete');assert.equal(f.state().task.events.at(-1).text,'Verified final report.');assert.equal(f.sends.filter(s=>s.type==='harness-run').length,0);assert.deepEqual(f.state().task.tabIds,[44]);
});
test('a saved unsent continuation restores tab identities and sends only the continuation',async()=>{
 const f=await fixture({...base(),continuation:'The fill already completed. Report only; do not repeat it.'});assert.equal(f.state().task.phase,'thinking');assert.deepEqual(f.state().task.tabIds,[44]);assert.equal(f.state().task.tabAliases[22],44);const jobs=f.sends.filter(s=>s.type==='harness-run');assert.equal(jobs.length,1);assert.equal(jobs[0].targetId,55);assert.match(jobs[0].prompt,/already completed/);await f.send('stop');
});
test('an uncertain started action blocks automatic recovery and prompt replay',async()=>{
 const f=await fixture({...base(),phase:'executing',continuation:'Do not send',receipts:[{id:'unknown',name:'click',status:'started'}]});assert.equal(f.state().task.phase,'interrupted');assert.ok(f.sends.every(s=>s.type==='friday-selection-ping'));assert.equal(f.sends.filter(s=>s.type==='harness-run'||s.type==='friday-page').length,0);
});
