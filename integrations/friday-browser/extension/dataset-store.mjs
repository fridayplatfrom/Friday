// Collected page data stays separate from model history. No cookies or credentials.
import './vendor/exceljs.min.js';
const MAX_ROWS=10000,MAX_BYTES=4*1024*1024;
const bytes=value=>new TextEncoder().encode(JSON.stringify(value)).length;
const key=row=>{let origin='';try{origin=new URL(row.url).origin;}catch{}return row.productId?origin+':product:'+row.productId:row._sourceRow!==undefined?row._sourceURL+':row:'+row._sourceRow:row.url||JSON.stringify(Object.entries(row).sort(([a],[b])=>a.localeCompare(b)));};
export function mergeRows(existing,incoming){
 if(!Array.isArray(incoming)||incoming.length>100)throw Error('Extract at most 100 rows per page.');
 const rows=new Map(existing.map(row=>[key(row),row]));
 for(const row of incoming){if(!row||Array.isArray(row)||typeof row!=='object'||Object.keys(row).length>100||Object.values(row).some(v=>v!==null&&!['string','number','boolean'].includes(typeof v)))throw Error('Dataset rows must contain scalar observed values.');rows.set(key(row),{...rows.get(key(row)),...row});}
 const result=[...rows.values()];if(result.length>MAX_ROWS||bytes(result)>MAX_BYTES)throw Error('Dataset reached its local size limit. Export it before collecting more.');return result;
}
export class DatasetStore{
 constructor(indexedDB=globalThis.indexedDB){this.idb=indexedDB;this.memory=new Map();this.exports=new Map();this.database=null;this.lock=Promise.resolve();}
 async open(){
  if(!this.idb)return null;
  if(!this.database)this.database=new Promise((resolve,reject)=>{const r=this.idb.open('friday-datasets');let abandoned=false;r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('datasets'))r.result.createObjectStore('datasets',{keyPath:'id'});};r.onsuccess=()=>{if(abandoned){r.result.close();return;}r.result.onversionchange=()=>{r.result.close();this.database=null;};resolve(r.result);};r.onerror=()=>reject(r.error);r.onblocked=()=>{abandoned=true;reject(Error('Close older Friday views to upgrade dataset storage.'));};}).catch(error=>{this.database=null;throw error;});return this.database;
 }
 async openExports(){if(!this.idb)return null;if(!this.exportDatabase)this.exportDatabase=new Promise((resolve,reject)=>{const r=this.idb.open('friday-file-previews',1);let abandoned=false;r.onupgradeneeded=()=>r.result.createObjectStore('exports',{keyPath:'id'});r.onsuccess=()=>{if(abandoned){r.result.close();return;}r.result.onversionchange=()=>{r.result.close();this.exportDatabase=null;};resolve(r.result);};r.onerror=()=>reject(r.error);r.onblocked=()=>{abandoned=true;reject(Error('File preview storage is busy.'));};}).catch(error=>{this.exportDatabase=null;throw error;});return this.exportDatabase;}
 async get(id,owner){const db=await this.open(),row=db?await new Promise((resolve,reject)=>{const r=db.transaction('datasets').objectStore('datasets').get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);}):this.memory.get(id);if(!row||row.owner!==owner)throw Error('Dataset is unavailable in this conversation.');return structuredClone(row);}
 async save(row){const db=await this.open();if(!db){this.memory.set(row.id,structuredClone(row));return;}await new Promise((resolve,reject)=>{const tx=db.transaction('datasets','readwrite');tx.objectStore('datasets').put(row);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);});}
 append({id,owner,rows,source,receiptId}){
  const operation=this.lock.then(async()=>{
   const saved=id?await this.get(id,owner):{id:'ds-'+crypto.randomUUID(),owner,rows:[],sources:[],receipts:[],createdAt:Date.now()};
   if(saved.receipts.includes(receiptId))return {...saved,duplicate:true};
   saved.rows=mergeRows(saved.rows,rows);saved.updatedAt=Date.now();saved.receipts.push(receiptId);
   saved.sources.push({...source,receiptId,rows:rows.length});if(saved.sources.length>500)throw Error('Dataset page limit reached. Export before collecting more.');
   await this.save(saved);return saved;
  });this.lock=operation.catch(()=>{});return operation;
 }
 async read(id,owner,{offset=0,limit=50}={}){const row=await this.get(id,owner),rows=row.rows.slice(offset,offset+limit);while(rows.length&&JSON.stringify(rows).length>24000)rows.pop();return {datasetId:id,total:row.rows.length,rows,nextOffset:offset+rows.length<row.rows.length&&rows.length?offset+rows.length:null,sources:row.sources.slice(-10),sourceCount:row.sources.length,partial:true,...(!rows.length&&offset<row.rows.length?{error:'This row exceeds the model response budget. Use dataset_transform to select fewer columns; export_dataset keeps the complete saved data.'}:{}),notice:'Saved observed rows, paginated to a 24,000-character response budget; collection does not prove every website page was visited.'};}

 async snapshot(data,filename){const saved={id:'file-'+crypto.randomUUID(),owner:data.owner,filename,rows:structuredClone(data.rows),createdAt:Date.now()},db=await this.openExports();if(!db)this.exports.set(saved.id,saved);else await new Promise((resolve,reject)=>{const tx=db.transaction('exports','readwrite');tx.objectStore('exports').put(saved);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});return saved.id;}
 async preview(id,owner){const db=await this.openExports();let saved=db?await new Promise((resolve,reject)=>{const r=db.transaction('exports').objectStore('exports').get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);}):this.exports.get(id);if(!saved&&this.idb){const legacy=await this.open();if(legacy.objectStoreNames.contains('exports'))saved=await new Promise((resolve,reject)=>{const r=legacy.transaction('exports').objectStore('exports').get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}if(!saved||saved.owner!==owner)throw Error('File preview is unavailable in this conversation.');return {filename:saved.filename,rows:structuredClone(saved.rows.slice(0,1000)),total:saved.rows.length,truncated:saved.rows.length>1000};}
}
export const csvCell=value=>{const text=String(value??'');return '"'+(/^[\s\u0000-\u001f]*[=+@-]/.test(text)?"'"+text:text).replaceAll('"','""')+'"';};
export async function exportRows(rows,format){
 const columns=[...new Set(rows.flatMap(Object.keys))];
 if(format==='csv')return {mime:'text/csv;charset=utf-8',bytes:new TextEncoder().encode('\ufeff'+[columns,...rows.map(row=>columns.map(c=>row[c]))].map(values=>values.map(csvCell).join(',')).join('\r\n'))};
 if(format!=='xlsx')throw Error('Unknown export format.');
 // Bundled at build time. External page values are literal cells, never formulas.
 const workbook=new globalThis.ExcelJS.Workbook(),sheet=workbook.addWorksheet('Collected data');
 sheet.addRow(columns);for(const row of rows)sheet.addRow(columns.map(column=>row[column]??null));
 sheet.getRow(1).font={bold:true};sheet.views=[{state:'frozen',ySplit:1}];(sheet.columns||[]).forEach(c=>c.width=24);
 return {mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',bytes:new Uint8Array(await workbook.xlsx.writeBuffer())};
}
export function downloadURL(bytes,mime){let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return 'data:'+mime+';base64,'+btoa(text);}

