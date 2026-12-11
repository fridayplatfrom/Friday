import {DrawingStore,validateDrawing,rasterDrawing,drawingSVG} from './drawing.mjs';
import {MAX_CAPTURE_BYTES} from './capture-store.mjs';
export const drawingExportFileId=(drawingId,format)=>drawingId+'-'+format;
export const drawingFileName=(title,format)=>(title.replace(/[^\p{L}\p{N} _-]/gu,'_')||'Friday-drawing')+'.'+format;
export class DrawingService{
 constructor({storage,captures,files}){this.store=new DrawingStore(storage);this.captures=captures;this.files=files;this.pending=new Map();}
 async capture(owner,id,task){const row=await this.captures.get(id);const known=task&&(task.workspaceId||'personal')===owner&&(task.attachments?.some(a=>a.id===id)||task.messages?.some(m=>m.ui?.assetIds?.includes(id))||task.events?.some(e=>e.captureId===id)||task.receipts?.some(r=>r.result?.captureId===id));if(!row||(row.source?.owner?row.source.owner!==owner:!known))throw Error('Screenshot is unavailable in this workspace.');return row;}
 create(owner,args,options={}){const key=options.operationId?owner+':'+options.operationId:null,request=JSON.stringify(options.fileId===undefined?args:{args,fileId:options.fileId});if(key&&this.pending.has(key)){const old=this.pending.get(key);return old.request===request?old.work:Promise.reject(Error('Drawing identity belongs to a different request.'));}const work=this.createOnce(owner,structuredClone(args),options,request);if(key){this.pending.set(key,{work,request});work.finally(()=>this.pending.delete(key)).catch(()=>{});}return work;}
 async createOnce(owner,args,{task,operationId,fileId},requestBody){
  if(operationId!==undefined&&(typeof operationId!=='string'||!operationId||operationId.length>100))throw Error('Invalid drawing operation identity.');
  if(fileId!==undefined&&(args.captureId||typeof fileId!=='string'||!fileId||fileId.length>100))throw Error('Invalid drawing file reference.');
  const name=args.captureId||fileId?'annotate_screenshot':'drawing_create';validateDrawing({name,arguments:args});
  // Durable call identity handles a lost acknowledgement without creating another copy.
  const request=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(requestBody))),b=>b.toString(16).padStart(2,'0')).join('');const rows=await this.store.list(owner),old=rows.find(r=>r.operationId===operationId&&operationId);if(old){if(old.request!==request)throw Error('Drawing identity belongs to a different request.');return this.result(old);}if(rows.length>=40)throw Error('Drawing library is full (40 per workspace).');
  let base,baseCaptureId=args.captureId||null,width=args.width,height=args.height;
  if(fileId){
   base=await this.files.get(fileId);
   if(base?.owner!==owner||base.mime!=='image/png')throw Error('PNG unavailable in this workspace.');
   if(base.blob.size>MAX_CAPTURE_BYTES)throw Error('Choose a PNG up to 8 MB to annotate.');
  }else if(baseCaptureId){base=await this.capture(owner,baseCaptureId,task);}
  if(base){const bitmap=await createImageBitmap(base.blob);width=bitmap.width;height=bitmap.height;bitmap.close();}
  if(width>8192||height>8192||width*height>16777216)throw Error('Image exceeds the 16 megapixel annotation limit.');
  const scene={width,height,background:args.background||'#202324',shapes:args.shapes},blob=await rasterDrawing(scene,base?.blob);
  if(fileId)baseCaptureId=(await this.captures.put(base.blob,{owner,title:base.name,kind:'drawing-source'})).id;
  const capture=await this.captures.put(blob,{owner,title:args.title,kind:'drawing',baseCaptureId}),row={id:'dr-'+crypto.randomUUID(),owner,title:args.title,scene,baseCaptureId,captureId:capture.id,operationId,request,createdAt:Date.now()};await this.store.save(row);return this.result(row);
 }
 result(row){return {drawingId:row.id,captureId:row.captureId,title:row.title,width:row.scene.width,height:row.scene.height,saved:true,modelInput:'not-shared',notice:'Saved visual copy. Page contents and original image are unchanged.'};}
 async export(owner,id,format){validateDrawing({name:'export_drawing',arguments:{drawingId:id,format}});const row=await this.store.get(owner,id),png=await this.captures.get(row.captureId);if(!png)throw Error('Saved drawing image is unavailable.');let blob=png.blob;
  if(format==='svg'){const redacted=row.scene.shapes.some(s=>s.type==='redact');let image;if(redacted)image=await this.captures.preview(row.captureId);else if(row.baseCaptureId){const base=await this.captures.get(row.baseCaptureId);if(!base)throw Error('Original screenshot is unavailable.');image=await this.captures.preview(row.baseCaptureId);}blob=new Blob([drawingSVG(redacted?{...row.scene,shapes:[]}:row.scene,image)],{type:'image/svg+xml'});}
  const fileId=drawingExportFileId(row.id,format),existing=await this.files.get(fileId);if(existing)return {file:this.files.meta(existing),saved:true,reused:true};
  const bytes=new Uint8Array(await blob.arrayBuffer()),sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const file=await this.files.put({id:fileId,owner,name:drawingFileName(row.title,format),mime:blob.type,size:blob.size,blob,sha256,next:Math.ceil(blob.size/393216),createdAt:Date.now()});return {file,saved:true};
 }
}
