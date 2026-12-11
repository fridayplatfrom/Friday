// Platform storage adapter. The active execution ledger remains in Chrome
// storage; IndexedDB holds read-only historical snapshots, never replay jobs.
export class SessionArchive{
 constructor(indexedDB=globalThis.indexedDB){this.idb=indexedDB;this.fallback=new Map();this.database=null;}
 async open(){
  if(!this.idb)return null;
  if(!this.database)this.database=new Promise((resolve,reject)=>{const request=this.idb.open('friday-browser-sessions',2);request.onupgradeneeded=()=>{
   if(!request.result.objectStoreNames.contains('sessions'))request.result.createObjectStore('sessions',{keyPath:'id'});
   if(!request.result.objectStoreNames.contains('summaries')){const summaries=request.result.createObjectStore('summaries',{keyPath:'id'});const cursor=request.transaction.objectStore('sessions').openCursor();cursor.onsuccess=()=>{const next=cursor.result;if(next){summaries.put(summary(next.value));next.continue();}};}
  };let abandoned=false;request.onsuccess=()=>{if(abandoned){request.result.close();return;}request.result.onversionchange=()=>{request.result.close();this.database=null;};resolve(request.result);};request.onerror=()=>reject(request.error);request.onblocked=()=>{abandoned=true;reject(Error('Session history upgrade is blocked by another open Friday view. No saved data was replaced.'));};}).catch(error=>{this.database=null;throw error;});return this.database;
 }
 async put(task){const saved=structuredClone({...task,archivedAt:Date.now()});delete saved.job;delete saved.continuation;delete saved.pendingReply;delete saved.pendingApiResult;const db=await this.open();if(!db){this.fallback.set(task.id,saved);return;}
  await new Promise((resolve,reject)=>{const tx=db.transaction(['sessions','summaries'],'readwrite');tx.objectStore('sessions').put(saved);tx.objectStore('summaries').put(summary(saved));tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);});
 }
 async get(id){const db=await this.open();if(!db)return this.fallback.get(id)||null;return new Promise((resolve,reject)=>{const r=db.transaction('sessions').objectStore('sessions').get(id);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);});}
 async list(){const db=await this.open();const rows=db?await new Promise((resolve,reject)=>{const r=db.transaction('summaries').objectStore('summaries').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);}):[...this.fallback.values()].map(summary);return rows.sort((a,b)=>b.archivedAt-a.archivedAt);}
 async delete(id){const db=await this.open();if(!db){this.fallback.delete(id);return;}await new Promise((resolve,reject)=>{const tx=db.transaction(['sessions','summaries'],'readwrite');tx.objectStore('sessions').delete(id);tx.objectStore('summaries').delete(id);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});}
 async search(query){const needle=query.toLocaleLowerCase(),matches=row=>[row.prompt,...(row.messages||[]).filter(m=>['user','assistant'].includes(m.role)).flatMap(m=>(m.content||[]).filter(b=>b.type==='text').map(b=>b.text))].some(value=>String(value||'').toLocaleLowerCase().includes(needle)),db=await this.open();if(!db)return [...this.fallback.values()].filter(matches).map(summary).slice(0,100);return new Promise((resolve,reject)=>{const rows=[],request=db.transaction('sessions').objectStore('sessions').openCursor();request.onsuccess=()=>{const cursor=request.result;if(!cursor||rows.length>=100){resolve(rows.sort((a,b)=>b.archivedAt-a.archivedAt));return;}if(matches(cursor.value))rows.push(summary(cursor.value));cursor.continue();};request.onerror=()=>reject(request.error);});}
}
const summary=({id,prompt,phase,status,archivedAt,provider,workspaceId})=>({id,prompt,phase,status,archivedAt,provider,workspaceId});
