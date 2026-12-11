import test from 'node:test';import assert from 'node:assert/strict';
import {validateCall} from '../extension/core.mjs';
import {validateShapes,drawingSVG,DrawingStore} from '../extension/drawing.mjs';
import {DrawingService} from '../extension/drawing-service.mjs';
const storage=()=>{let data={};return {get:async()=>structuredClone(data),set:async change=>{data=structuredClone({...data,...change});}};};
test('editorial drawings validate and export styles while phrase highlights stay page-only',()=>{
 const shapes=[
  {type:'marker',x:2,y:4,width:40,height:20,color:'#83e6ba'},
  {type:'arrow',x:10,y:15,x2:60,y2:15,bend:40,dash:'dashed'},
  {type:'text',x:10,y:70,text:'Review',font:'handwritten'},
  {type:'sticker',x:80,y:70,emoji:'✨',rotation:25,fontSize:54},
  {type:'sparkline',x:5,y:95,width:70,height:20,values:[3,7,4]}
 ];
 const svg=drawingSVG({width:160,height:140,shapes});
 assert.match(svg,/<polygon/);
 assert.match(svg,/Q 35 55 60 15/);
 assert.match(svg,/stroke-dasharray="/);
 assert.match(svg,/Segoe Print/);
 assert.match(svg,/rotate\(25 80 70\)/);
 assert.match(svg,/5,115 40,95 75,110/);
 assert.throws(()=>validateShapes([{...shapes[3],emoji:'<img>'}]),/sticker/);
 assert.throws(()=>validateShapes([{...shapes[4],values:[0,Infinity]}]),/sparkline/);
 const phrase={type:'phrase_highlight',x:0,y:0,text:'Wrap across words',occurrence:2};
 assert.throws(()=>validateShapes([phrase]),/live browser/);
 assert.ok(validateCall({name:'draw_on_page',arguments:{tabId:1,documentId:'test',shapes:[phrase]}}));
});
test('drawing discovery validates exact schemas, bounded geometry, text and anchors',()=>{
 const args={title:'Diagram',width:1000,height:700,background:'#202324',shapes:[{type:'arrow',x:40,y:30,x2:200,y2:80}]};assert.ok(validateCall({name:'drawing_create',arguments:args}));
 for(const patch of [{width:NaN},{height:9000},{background:'url(https://tracker.test/a)'},{shapes:[{type:'rect',x:0,y:0,width:-1,height:5}]},{shapes:[{type:'html',x:0,y:0}]},{shapes:[{type:'path',x:0,y:0,points:[[1,2],[Infinity,3]]}]},{shapes:[{type:'text',x:0,y:0,text:'x'.repeat(501)}]},{shapes:[{type:'rect',x:0,y:0,width:1,height:1,onclick:'alert(1)'}]}])assert.throws(()=>validateCall({name:'drawing_create',arguments:{...args,...patch}}));
 const anchored={type:'highlight',x:0,y:0,width:100,height:30,elementId:'e1'};assert.throws(()=>validateShapes([anchored]));assert.ok(validateCall({name:'draw_on_page',arguments:{tabId:9,documentId:'doc',shapes:[anchored]}}));
 assert.throws(()=>validateShapes(Array.from({length:101},()=>({type:'rect',x:0,y:0,width:1,height:1}))));
 assert.throws(()=>validateShapes(Array.from({length:11},()=>({type:'path',x:0,y:0,points:Array.from({length:500},()=>[1,1])}))));
 assert.ok(validateCall({name:'export_drawing',arguments:{drawingId:'dr-abc',format:'svg'}}));
});
test('SVG never interprets user labels or includes remote images, markup or paint URLs',()=>{
 const svg=drawingSVG({width:200,height:100,background:'#202324',shapes:[{type:'text',x:3,y:4,text:'<script>alert("x")</script>'}]});assert.ok(svg.includes('&lt;script&gt;'));assert.ok(!svg.includes('<script>'));assert.throws(()=>drawingSVG({shapes:[]},'https://tracker.test/pixel'));assert.throws(()=>validateShapes([{type:'rect',x:0,y:0,width:1,height:1,fill:'url(#x)'}]));
});
test('drawing storage persists scenes and enforces workspace isolation',async()=>{
 const s=storage(),store=new DrawingStore(s);await store.save({id:'dr-a',owner:'alice',scene:{shapes:[]}});assert.deepEqual(await new DrawingStore(s).list('bob'),[]);await assert.rejects(()=>store.get('bob','dr-a'));assert.equal((await store.get('alice','dr-a')).id,'dr-a');
});
test('redacted SVG exports only the flattened copy; original screenshot is not embedded',async()=>{
 const data=storage(),png=new Blob(['FLATTENED'],{type:'image/png'}),rows=new Map(),captures={get:async id=>({id,blob:png}),preview:async id=>id==='redacted'?'data:image/png;base64,RkxBVFRFTkVE':'data:image/png;base64,U0VDUkVU'},files={get:async id=>rows.get(id),meta:({blob,...meta})=>meta,put:async row=>{rows.set(row.id,row);return {id:row.id};}},service=new DrawingService({storage:data,captures,files});await service.store.save({id:'dr-redacted',owner:'alice',title:'Redacted',captureId:'redacted',baseCaptureId:'secret',scene:{width:200,height:100,shapes:[{type:'redact',x:0,y:0,width:100,height:30}]}});const result=await service.export('alice','dr-redacted','svg'),svg=await rows.get(result.file.id).blob.text();assert.ok(svg.includes('RkxBVFRFTkVE'));assert.ok(!svg.includes('U0VDUkVU'));assert.equal((await service.export('alice','dr-redacted','svg')).reused,true);await assert.rejects(()=>service.export('bob','dr-redacted','svg'));
});
test('lost acknowledgements, simultaneous saves and worker recreation cannot create a second drawing',async()=>{
 const previous=globalThis.OffscreenCanvas;let puts=0;
 globalThis.OffscreenCanvas=class{getContext(){return {fillRect(){}};}async convertToBlob(){return new Blob(['PNG'],{type:'image/png'});}};
 try{const data=storage(),captures={put:async()=>({id:'capture-'+(++puts)})},files={},service=new DrawingService({storage:data,captures,files}),args={title:'Once',width:100,height:100,background:'#202324',shapes:[]},options={operationId:'save-once'};
  const [a,b]=await Promise.all([service.create('alice',args,options),service.create('alice',args,options)]);assert.equal(a.drawingId,b.drawingId);assert.equal(puts,1);
  assert.equal((await new DrawingService({storage:data,captures,files}).create('alice',args,options)).drawingId,a.drawingId);assert.equal(puts,1);
  await assert.rejects(()=>service.create('alice',{...args,title:'Different request'},options),/different request/);assert.equal(puts,1);
 }finally{globalThis.OffscreenCanvas=previous;}
});
