// Browser storage port for Harness's immutable, hashed attachment/chunk contract.
export const FILE_CHUNK=384*1024,FILE_MAX=32*1024*1024;
const MIME={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',pdf:'application/pdf',txt:'text/plain',md:'text/markdown',csv:'text/csv',tsv:'text/tab-separated-values',json:'application/json',xml:'application/xml',html:'text/html',css:'text/css',js:'text/javascript',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'};
export const fileMime=name=>MIME[String(name).split('.').at(-1).toLowerCase()]||'application/octet-stream';
export const fileName=value=>{if(typeof value!=='string'||!value.trim()||/[\u0000-\u001f]/.test(value))throw Error('Invalid filename.');return value.replace(/[/\\]/g,'_').slice(0,180);};
export function bytesBase64(bytes){let value='';for(let i=0;i<bytes.length;i+=8192)value+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(value);}
const digest=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
export class FileStore{
 constructor(idb=globalThis.indexedDB){this.idb=idb;this.memory=new Map();this.staging=new Map();}
 async open(){if(!this.idb)return null;if(!this.db)this.db=new Promise((resolve,reject)=>{const r=this.idb.open('friday-files',1);r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id'});r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();this.db=null;};resolve(r.result);};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Close older Friday file views.'));}).catch(e=>{this.db=null;throw e;});return this.db;}
 async transaction(mode,operation){const db=await this.open();if(!db)return operation(null);return new Promise((resolve,reject)=>{const tx=db.transaction('files',mode),request=operation(tx.objectStore('files'));let result;request.onsuccess=()=>result=request.result;tx.oncomplete=()=>resolve(result);tx.onabort=tx.onerror=()=>reject(tx.error);});}
 async get(id){return this.idb?this.transaction('readonly',s=>s.get(id)):this.memory.get(id);}
 async put(row){if(this.idb)await this.transaction('readwrite',s=>s.put(row));else this.memory.set(row.id,row);return this.meta(row);}
 async saveGenerated(owner,name,blob){
  if(!blob.size||blob.size>FILE_MAX)throw Error('The image exceeds the 32 MB workspace file limit.');
  return this.put({id:crypto.randomUUID(),owner,folderId:'',name:fileName(name),mime:blob.type,blob,size:blob.size,
   sha256:await digest(await blob.arrayBuffer()),next:Math.ceil(blob.size/FILE_CHUNK),createdAt:Date.now()});
 }
 meta({blob,...row}){return row;}
 async list(owner){const rows=this.idb?await this.transaction('readonly',s=>s.getAll()):[...this.memory.values()];return rows.filter(r=>!owner||r.owner===owner).map(r=>this.meta(r)).sort((a,b)=>b.createdAt-a.createdAt);}
 async begin({id,name,size,owner,folderId=''}){
  if(!/^[a-f0-9-]{36}$/.test(id)||!Number.isInteger(size)||size<1||size>FILE_MAX||typeof owner!=='string')throw Error('Choose a file between 1 byte and 32 MB.');
  name=fileName(name);
  const saved=await this.get(id),pending=this.staging.get(id),existing=saved||pending;
  if(existing&&(existing.owner!==owner||existing.name!==name||existing.size!==size||existing.folderId!==folderId))throw Error('The saved upload belongs to another file or folder.');
  if(saved)return {file:this.meta(saved)};
  if(pending)return {next:pending.parts.length,received:pending.received};
  if(this.staging.size>=8)throw Error('Wait for the current files to finish.');
  this.staging.set(id,{id,name,size,mime:fileMime(name),owner,folderId,parts:[],received:0,createdAt:Date.now()});
  return {next:0,received:0};
 }
 abort(id,owner){const row=this.staging.get(id);if(row&&row.owner!==owner)throw Error('File belongs to another workspace.');this.staging.delete(id);return {aborted:true};}
 async append(id,index,data,owner){
  const row=this.staging.get(id);
  if(!row)throw Error('File transfer was interrupted.');
  if(owner&&row.owner!==owner)throw Error('File belongs to another workspace.');
  if(index!==row.parts.length||typeof data!=='string'||data.length>Math.ceil(FILE_CHUNK/3)*4+4)throw Error('File transfer is out of order.');
  const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
  if(!bytes.length||bytes.length>FILE_CHUNK||row.received+bytes.length>row.size)throw Error('Invalid file chunk.');
  row.parts.push(bytes);row.received+=bytes.length;
  return {next:row.parts.length,received:row.received};
 }
 async finish(id,owner,expectedHash){
  const row=this.staging.get(id);
  if(!row){
   const saved=await this.get(id);
   if(!saved)throw Error('File transfer was interrupted.');
   if(owner&&saved.owner!==owner)throw Error('File belongs to another workspace.');
   if(expectedHash&&saved.sha256!==expectedHash)throw Error('Image bytes did not match the original.');
   return this.meta(saved);
  }
  if(owner&&row.owner!==owner)throw Error('File belongs to another workspace.');
  if(row.received!==row.size)throw Error('File transfer is incomplete.');
  const blob=new Blob(row.parts,{type:row.mime}),sha256=await digest(await blob.arrayBuffer());
  if(expectedHash&&sha256!==expectedHash){this.staging.delete(id);throw Error('Image bytes did not match the original.');}
  const {parts,received,...meta}=row;
  const saved=await this.put({...meta,blob,sha256,next:Math.ceil(blob.size/FILE_CHUNK)});
  this.staging.delete(id);
  return saved;
 }
 async chunk(id,index){const row=await this.get(id);if(!row||!Number.isInteger(index)||index<0||index>=row.next)throw Error('File chunk unavailable.');return {data:bytesBase64(new Uint8Array(await row.blob.slice(index*FILE_CHUNK,(index+1)*FILE_CHUNK).arrayBuffer()))};}
 async remove(id,owner){const row=await this.get(id);if(!row||row.owner!==owner)throw Error('This file belongs to another workspace.');if(this.idb)await this.transaction('readwrite',s=>s.delete(id));else this.memory.delete(id);}
 async move(id,owner,folderId){const row=await this.get(id);if(!row||row.owner!==owner)throw Error('This file belongs to another workspace.');return this.put({...row,folderId});}
 async preview(id){const row=await this.get(id);if(!row)throw Error('File unavailable.');return {name:row.name,mime:row.mime,data:bytesBase64(new Uint8Array(await row.blob.arrayBuffer()))};}
}
