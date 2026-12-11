// Best-effort presentation channel, separate from the action ledger.
export function overlayStatus(task){
 if(task.resuming)return 'Checking current page';
 if(task.userPaused)return task.phase==='executing'?'Pausing after this action':'Paused · You have control';
 if(task.phase==='thinking')return 'Thinking…';
 if(task.phase==='interrupted')return task.uncertain||task.receipts?.some(r=>['started','uncertain'].includes(r.status))?'Action needs review':task.controlFailure?'Needs attention':'Waiting to reconnect';
 if(task.phase==='approval'||task.phase==='permission')return 'Waiting for permission';
 if(task.phase==='question')return 'Waiting for your answer';
 if(task.phase==='executing')return ({read:'Reading',read_many:'Reading pages',fill:'Typing',type:'Typing',fill_form:'Filling form',click:'Clicking',scroll:'Scrolling',extract_products:'Collecting products',extract_table:'Reading table',extract_many:'Collecting data',screenshot:'Taking screenshot',mcp_call:'Using connected tool'})[task.pendingCall?.name]||'Working';
 return 'Working';
}
export class TaskOverlays{
 constructor(chrome,getState,isProvider){this.chrome=chrome;this.state=getState;this.isProvider=isProvider;this.owned=new Map();this.running=null;}
 sync({force=false}={}){if(this.running)return this.running;const s=this.state(),t=s?.task,key=JSON.stringify([t?.id,t?.phase,t?.pendingCall?.name,t?.tabIds,t?.userPaused,t?.resuming,s?.showCursor,s?.protectPage]);if(!force&&key===this.lastKey&&Date.now()-this.lastAt<3000)return Promise.resolve();this.lastKey=key;this.lastAt=Date.now();this.running=this.run().catch(()=>{}).finally(()=>{this.running=null;});return this.running;}
 async run(){
  const state=this.state(),task=state?.task,live=task&&!['complete','stopped'].includes(task.phase),ids=new Set(live?task.tabIds:[]);
  for(const [id,taskId]of this.owned)if(!ids.has(id)||taskId!==task?.id){await this.chrome.tabs.sendMessage(id,{type:'friday-overlay',taskId,active:false},{frameId:0}).catch(()=>{});this.owned.delete(id);}
  if(!live)return;
  await Promise.allSettled([...ids].map(async tabId=>{
   const tab=await this.chrome.tabs.get(tabId);if(tab.incognito||this.isProvider(tab.pendingUrl||tab.url))return;const url=new URL(tab.url);if(!['http:','https:'].includes(url.protocol)||!await this.chrome.permissions.contains({origins:[url.origin+'/*']}))return;
   const message={type:'friday-overlay',taskId:task.id,active:true,enabled:state.showCursor!==false&&!task.userPaused,paused:!!task.userPaused&&task.phase!=='executing'&&!task.resuming,protect:state.protectPage!==false&&(!task.userPaused||task.phase==='executing'||task.resuming),status:overlayStatus(task)};
   const current=()=>this.state().task===task&&!['complete','stopped'].includes(task.phase)&&task.tabIds.includes(tabId);
   if(!current())return;try{const reply=await this.chrome.tabs.sendMessage(tabId,message,{frameId:0});if(!reply?.ok)throw Error('Task overlay listener missing.');}catch{if(!current())return;await this.chrome.scripting.executeScript({target:{tabId,frameIds:[0]},files:['automation-cursor.js']});if(!current())return;await this.chrome.tabs.sendMessage(tabId,message,{frameId:0});}
   this.owned.set(tabId,task.id);
   if(!current()){await this.chrome.tabs.sendMessage(tabId,{type:'friday-overlay',taskId:task.id,active:false},{frameId:0}).catch(()=>{});this.owned.delete(tabId);}
  }));
 }
}
