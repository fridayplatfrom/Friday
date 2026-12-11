// UI preferences are independent of the active execution ledger.
export class PresentationStore{
 constructor(storage){this.storage=storage;this.value={drafts:{},scroll:{},selected:[],expanded:[],retentionDays:0};this.timer=null;}
 async load(){const saved=(await this.storage.get('fridayPresentation')).fridayPresentation;if(saved&&typeof saved==='object'){for(const key of ['drafts','scroll'])if(saved[key]&&typeof saved[key]==='object'&&!Array.isArray(saved[key]))this.value[key]=saved[key];if(Array.isArray(saved.selected))this.value.selected=saved.selected.slice(0,6);if(Array.isArray(saved.expanded))this.value.expanded=saved.expanded.filter(v=>typeof v==='string').slice(-100);if(typeof saved.drawingSort==='string')this.value.drawingSort=saved.drawingSort;}return this.value;}
 set(key,value){this.value[key]=value;clearTimeout(this.timer);this.timer=setTimeout(()=>void this.flush().catch(()=>{}),250);}
 remember(key,id,value){this.value[key]||={};delete this.value[key][id];this.value[key][id]=value;const keys=Object.keys(this.value[key]);for(const old of keys.slice(0,-30))delete this.value[key][old];this.set(key,this.value[key]);}
 async flush(){clearTimeout(this.timer);await this.storage.set({fridayPresentation:this.value});}
}
export function elapsedTime(start,now=Date.now()){if(!Number.isFinite(start)||start>now)return '';const seconds=Math.floor((now-start)/1000);return seconds<60?seconds+'s':Math.floor(seconds/60)+'m '+seconds%60+'s';}
export function visibleMessages(messages,limit=60){return messages.slice(Math.max(0,messages.length-limit));}
// Update only changed blocks so streaming does not reset links/scroll every tick.
export function patchContent(target,next){
 const previous=[...target.childNodes],incoming=[...next.childNodes];
 for(let i=0;i<incoming.length;i++){const current=previous[i],replacement=incoming[i];if(current?.isEqualNode(replacement))continue;if(current)current.replaceWith(replacement);else target.append(replacement);}
 for(const extra of previous.slice(incoming.length))extra.remove();
}
export function diagnosticReport(state,manifest){return {createdAt:new Date().toISOString(),version:manifest.version,runtime:'chrome-extension',provider:state.provider,phase:state.task?.phase||'idle',listener:state.task?.listenerHealth?{responded:state.task.listenerHealth.responded,at:state.task.listenerHealth.at}:null,tools:(state.task?.receipts||[]).map(r=>({id:r.id,tool:r.name,status:r.status,observation:r.observation||null,steps:r.result?.steps?.map(s=>({index:s.index,status:s.status}))})),notice:'Prompts, page content, URLs, account data and attachment bytes excluded.'};}
