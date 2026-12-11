import test from 'node:test';import assert from 'node:assert/strict';
import {DatasetStore,mergeRows,exportRows} from '../extension/dataset-store.mjs';
import {attributeDownload,refreshDownloadRecords} from '../extension/download-provenance.mjs';
import {validateCall} from '../extension/core.mjs';
import {NativeInput} from '../extension/debugger-input.mjs';
import {SharedEngine} from '../extension/shared-engine.mjs';
import {SessionArchive} from '../extension/session-archive.mjs';
import {CaptureStore} from '../extension/capture-store.mjs';
test('dataset collection deduplicates pages, isolates conversations and consumes receipts once',async()=>{
 const store=new DatasetStore(null),first=await store.append({owner:'a',receiptId:'r1',rows:[{productId:'1',title:'Bag',price:'₹499'}],source:{url:'https://shop.test/search'}});
 const next=await store.append({id:first.id,owner:'a',receiptId:'r2',rows:[{productId:'1',title:'Bag',price:'₹450'},{productId:'2',title:'Bag two'}],source:{url:'https://shop.test/page2'}});
 assert.equal(next.rows.length,2);assert.equal(next.rows[0].price,'₹450');
 assert.equal((await store.append({id:first.id,owner:'a',receiptId:'r2',rows:[{productId:'3'}],source:{}})).duplicate,true);
 assert.equal((await store.read(first.id,'a',{offset:1,limit:1})).rows[0].productId,'2');await assert.rejects(store.get(first.id,'b'),/conversation/);
 assert.throws(()=>mergeRows([], [{invalid:{nested:'data'}}]),/scalar/);assert.throws(()=>mergeRows([],Array.from({length:101},()=>({x:1}))),/100/);
});
test('CSV escapes formulas, commas, quotes and preserves Unicode; XLSX round trips literal cells',async()=>{
 const rows=[{title:'=HYPERLINK("bad")',price:42},{title:'नमस्ते, "bag"',price:null}],csv=await exportRows(rows,'csv');
 const text=new TextDecoder().decode(csv.bytes);assert.match(text,/'=HYPERLINK/);assert.match(text,/नमस्ते, ""bag""/);
 const xlsx=await exportRows(rows,'xlsx'),book=new globalThis.ExcelJS.Workbook();await book.xlsx.load(xlsx.bytes);
 assert.equal(book.worksheets[0].rowCount,3);assert.equal(book.worksheets[0].getCell('A2').value,rows[0].title);assert.equal(book.worksheets[0].getCell('B2').value,42);assert.equal(book.worksheets[0].getCell('A3').value,rows[1].title);
 assert.ok((await exportRows([],'xlsx')).bytes.length>0);
});
test('blocked database opens are retryable and version changes clear cached handles',async()=>{
 for(const Store of [SessionArchive,CaptureStore,DatasetStore]){
  let count=0,handle;const idb={open(){const request={};queueMicrotask(()=>{if(++count===1)request.onblocked();else{handle={close(){},objectStoreNames:{contains:()=>true}};request.result=handle;request.onsuccess();}});return request;}};
  const store=new Store(idb);await assert.rejects(store.open());assert.equal(await store.open(),handle);handle.onversionchange();await store.open();assert.equal(count,3);
 }
});
test('native target revalidation rejects a changed document before any input',async()=>{
 let commands=0,detached=0;const chrome={permissions:{contains:async()=>true},debugger:{attach:async()=>{},detach:async()=>{detached++;},sendCommand:async()=>{commands++;}}};
 const input=new NativeInput(chrome);await assert.rejects(input.run(1,{name:'click',arguments:{}},{x:1,y:1},{validateTarget:async()=>{throw Error('covered');}}),/covered/);
 assert.equal(commands,0);assert.equal(detached,1);
 let reads=0;await assert.rejects(input.run(1,{name:'click',arguments:{}},{x:1,y:1},{validateTarget:async()=>({x:10*++reads,y:1})}),/moved/);assert.equal(commands,1);
});
test('native capture and input cannot contend for the same debugger attachment',async()=>{
 let release;const gate=new Promise(r=>release=r),chrome={permissions:{contains:async()=>true},debugger:{attach:async()=>gate,detach:async()=>{},sendCommand:async()=>({data:'ok'})}};
 const input=new NativeInput(chrome),one=input.screenshot(4);await assert.rejects(input.run(4,{name:'click',arguments:{}},{x:1,y:1}),/busy/);release();await one;
});
test('focus lost after Ctrl+A blocks text insertion without retrying the key sequence',async()=>{
 const commands=[];let checks=0;const input=new NativeInput({permissions:{contains:async()=>true},debugger:{attach:async()=>{},detach:async()=>{},sendCommand:async(_,method,params)=>commands.push({method,params})}});
 await assert.rejects(input.run(1,{name:'fill',arguments:{text:'private'}},{x:1,y:1},{validateFocus:async()=>{if(++checks===2)throw Error('focus changed');}}),/focus changed/);
 assert.equal(commands.filter(c=>c.method==='Input.insertText').length,0);assert.equal(commands.filter(c=>c.params.type==='keyDown').length,1);assert.equal(commands.filter(c=>c.params.type==='keyUp').length,1);
});
test('CDN downloads need a matching recent task referrer, never domain-only attribution',()=>{
 const task={tabBindings:[{tabId:3,url:'https://shop.test/export'}],receipts:[{id:'once',name:'click',arguments:{tabId:3},status:'completed',at:10000}]};
 const item={url:'https://cdn.test/file.csv',referrer:'https://shop.test/export',startTime:new Date(10500).toISOString()};
 assert.equal(attributeDownload(item,task).callId,'once');assert.equal(attributeDownload({...item,referrer:'https://shop.test/other'},task),null);assert.equal(attributeDownload({...item,referrer:''},task),null);assert.equal(attributeDownload({...item,startTime:new Date(30000).toISOString()},task),null);
});
test('download recovery looks up saved IDs only and keeps filenames free of local paths',async()=>{
 const records=[
  {id:4,name:'export.xlsx',state:'initiated',snapshotId:'saved-snapshot'},
  {id:5,name:'paused.txt',state:'in_progress'},
  {id:6,name:'removed.txt',state:'complete'},
  {id:7,name:'try-later.txt',state:'in_progress'}
 ];
 const lookups=[];
 const chrome={permissions:{contains:async()=>true},downloads:{async search(query){
  lookups.push(query);
  if(query.id===4)return [{state:'complete',exists:true,filename:'C:/private/local/export.xlsx'}];
  if(query.id===5)return [{state:'interrupted',exists:false,filename:'C:/private/local/paused.txt'}];
  if(query.id===6)return [];
  throw Error('Download service unavailable');
 }}};
 const updated=await refreshDownloadRecords(chrome,records);
 assert.deepEqual(lookups,[{id:4},{id:5},{id:6},{id:7}]);
 assert.deepEqual(updated.map(file=>file.state),['complete','interrupted','unavailable','in_progress']);
 assert.equal(updated[0].snapshotId,'saved-snapshot');
 assert.equal(updated[0].name,'export.xlsx');
 assert.equal(updated[3],records[3]);
 chrome.permissions.contains=async()=>false;
 assert.equal(await refreshDownloadRecords(chrome,records),records);
 assert.equal(lookups.length,4);
});
test('new tools use strict discoverable schemas and bounded arguments',async()=>{
 for(const call of [{name:'read',arguments:{tabId:3,query:'Next',offset:100,limit:50}},{name:'scroll',arguments:{tabId:3,direction:'left',documentId:'d',elementId:'e1'}},{name:'wait',arguments:{tabId:3,condition:'contains',text:'Saved',timeoutMs:5000,frameId:1}}])assert.equal(validateCall(call),call);
 for(const call of [{name:'wait',arguments:{tabId:3,timeoutMs:15001}},{name:'scroll',arguments:{tabId:3,direction:'down',elementId:'e1'}},{name:'export_dataset',arguments:{datasetId:'ds-'+crypto.randomUUID(),format:'csv',filename:'../secrets'}},{name:'read',arguments:{tabId:3,script:'bad'}}])assert.throws(()=>validateCall(call));
 const engine=new SharedEngine(()=>({}));await engine.prepare();assert.equal(engine.schemas.find(s=>s.name==='read').parameters.properties.offset.type,'integer');assert.equal(engine.schemas.find(s=>s.name==='extract_table').parameters.properties.frameId.type,'integer');
});
