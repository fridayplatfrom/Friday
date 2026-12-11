import {STICKERS,PASTELS} from './drawing-style.mjs';
import {paintShapes} from './drawing.mjs';
import {previewDialog} from './data-table.mjs';
import {MAX_CAPTURE_BYTES} from './capture-store.mjs';
import {zipParts} from './zip.mjs';
import {showImage} from './chat-cards.mjs';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
export async function openDrawingEditor(request,{captureId,drawingId,file,taskId,attachFile}={}){
 let existing=drawingId?await request('drawing-get',{id:drawingId}):null;
 if(existing)captureId=existing.baseCaptureId;
 const scene=existing?structuredClone(existing.scene):{width:1000,height:700,background:'#202324',shapes:[]};let image;
 if(file&&(file.mime!=='image/png'||file.size>MAX_CAPTURE_BYTES))throw Error('Choose a PNG up to 8 MB to annotate.');
 if(captureId||file){
  const src=captureId?await request('capture-preview',{id:captureId}):'data:image/png;base64,'+(await request('files-preview',{id:file.id})).data;
  image=new Image();image.src=src;await image.decode();scene.width=image.naturalWidth;scene.height=image.naturalHeight;
  if(scene.width>8192||scene.height>8192||scene.width*scene.height>16777216)throw Error('Image exceeds the 16 megapixel annotation limit.');
 }
 const container=el('section',null,'drawing-editor'),toolbar=el('div',null,'drawing-toolbar'),stage=el('div',null,'drawing-stage'),canvas=el('canvas'),footer=el('div',null,'drawing-toolbar'),status=el('span','','drawing-status');canvas.width=scene.width;canvas.height=scene.height;canvas.setAttribute('aria-label','Drawing canvas');canvas.style.touchAction='none';stage.append(canvas);container.append(toolbar,stage,footer,status);const dialog=previewDialog(existing?.title||'Drawing studio',container,{requestClose});dialog.classList.add('drawing-dialog');
 const title=el('input');title.value=existing?.title||'Friday drawing';title.maxLength=100;title.setAttribute('aria-label','Drawing title');const swatch=el('input');swatch.type='color';swatch.value='#a9dec3';swatch.setAttribute('aria-label','Drawing color');const thickness=el('input');thickness.type='range';thickness.min='1';thickness.max='16';thickness.value='3';thickness.setAttribute('aria-label','Stroke width');
 let mode='arrow',draft,origin,undo=[],redo=[],selected=-1,stickerDrag,saved,changed=false,operationId=crypto.randomUUID(),busy=false;const buttons=[];
 let discardDialog;
 function requestClose(){
  if(busy||discardDialog?.open)return;
  if(!(changed&&!saved||draft||stickerDrag)){dialog.close();return;}
  const content=el('section'),actions=el('div',null,'drawing-toolbar');
  const keep=el('button','Keep editing'),discard=el('button','Discard changes'),saveAndClose=el('button','Save copy and close');
  const feedback=el('p',null,'drawing-status');feedback.setAttribute('role','status');
  const choices=[keep,saveAndClose,discard];
  for(const choice of choices){choice.type='button';actions.append(choice);}
  content.append(actions,feedback);
  const closePrompt=()=>{if(!busy)discardDialog.close();};
  discardDialog=previewDialog('Unsaved changes',content,{requestClose:closePrompt});
  keep.onclick=closePrompt;
  discard.onclick=()=>{if(!busy){discardDialog.close();dialog.close();}};
  saveAndClose.onclick=async()=>{
   if(busy)return;
   for(const choice of choices)choice.disabled=true;
   feedback.textContent='Saving…';
   try{
    await locked(save);
    discardDialog.close();dialog.close();
   }catch(error){feedback.textContent=error.message;}
   finally{for(const choice of choices)choice.disabled=false;}
  };
  keep.focus();
 }
 const paint=()=>{const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);if(image)ctx.drawImage(image,0,0,canvas.width,canvas.height);else if(scene.background!=='none'){ctx.fillStyle=scene.background;ctx.fillRect(0,0,canvas.width,canvas.height);}paintShapes(ctx,[...scene.shapes,...draft?[draft]:[]]);};
 const dirty=()=>{saved=null;changed=true;operationId=crypto.randomUUID();status.textContent='';};
 const button=(name,fn,parent=toolbar)=>{const b=el('button',name);b.type='button';b.onclick=async()=>{try{await fn();}catch(e){status.textContent=e.message;}};parent.append(b);return b;};
 for(const [type,label] of [['arrow','Arrow'],['rect','Rectangle'],['ellipse','Ellipse'],['highlight','Highlight'],['marker','Marker'],['sticker','Sticker'],['path','Pen'],['text','Text'],['redact','Redact']]){const b=button(label,()=>{mode=type;selected=-1;refreshControls();for(const item of buttons)item.setAttribute('aria-pressed',String(item===b));});b.setAttribute('aria-pressed',String(type===mode));buttons.push(b);}
 toolbar.append(swatch,thickness);const label=el('input');label.placeholder='Label text';label.maxLength=500;label.setAttribute('aria-label','Drawing label');toolbar.append(label);
 const styleBar=el('div',null,'drawing-toolbar drawing-styles');
 toolbar.after(styleBar);
 function selectControl(name,items){
  const select=el('select');select.setAttribute('aria-label',name);
  for(const [value,description] of items){const option=el('option',description);option.value=value;select.append(option);}
  styleBar.append(select);return select;
 }
 const palette=selectControl('Pastel color',[['','Pastel colors'],...Object.entries(PASTELS).map(([name,hex])=>[hex,name])]);
 palette.onchange=()=>{if(palette.value)swatch.value=palette.value;};
 swatch.oninput=()=>{palette.value='';};
 const line=selectControl('Arrow style',[['solid','Straight'],['curved','Curved'],['dashed','Dashed'],['dotted','Dotted'],['curved-dashed','Curved & dashed']]);
 const font=selectControl('Label font',[['sans','Sans serif'],['serif','Editorial serif'],['handwritten','Handwritten']]);
 const emoji=selectControl('Emoji sticker',STICKERS.map(mark=>[mark,mark]));
 function numberControl(name,min,max,value){
  const wrapper=el('label',name);const input=el('input');input.type='number';input.min=min;input.max=max;input.value=value;input.setAttribute('aria-label',name);wrapper.append(input);styleBar.append(wrapper);return input;
 }
 const size=numberControl('Size',8,160,44),rotation=numberControl('Angle',-180,180,0);
 const remove=button('Remove sticker',()=>{if(selected<0)return;commit();scene.shapes.splice(selected,1);selected=-1;refreshControls();paint();},styleBar);
 function refreshControls(){
  line.hidden=mode!=='arrow';font.hidden=label.hidden=mode!=='text';
  emoji.hidden=mode!=='sticker';size.parentElement.hidden=rotation.parentElement.hidden=mode!=='sticker';
  remove.hidden=mode!=='sticker';
  remove.style.visibility=selected<0?'hidden':'visible';
 }
 function commit(previous=structuredClone(scene.shapes)){
  undo.push(previous);if(undo.length>30)undo.shift();redo=[];dirty();
 }
 function undoOrRedo(from,to){
  if(busy||!from.length)return;
  to.push(structuredClone(scene.shapes));scene.shapes=from.pop();selected=-1;refreshControls();dirty();paint();
 }
 const undoButton=button('Undo',()=>undoOrRedo(undo,redo));
 const redoButton=button('Redo',()=>undoOrRedo(redo,undo));
 undoButton.title='Undo (Ctrl/Cmd+Z)';
 undoButton.setAttribute('aria-keyshortcuts','Control+Z Meta+Z');
 redoButton.title='Redo (Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y)';
 redoButton.setAttribute('aria-keyshortcuts','Control+Shift+Z Meta+Shift+Z Control+Y Meta+Y');
 button('Clear',()=>{if(busy||!scene.shapes.length)return;commit();scene.shapes=[];selected=-1;refreshControls();paint();});
 function bounded(input){return Math.min(Number(input.max),Math.max(Number(input.min),Number(input.value)||0));}
 for(const [input,key] of [[size,'fontSize'],[rotation,'rotation']])input.onchange=()=>{
  const value=bounded(input);input.value=value;
  if(selected>=0&&scene.shapes[selected][key]!==value){commit();scene.shapes[selected][key]=value;paint();}
 };
 emoji.onchange=()=>{if(selected>=0&&scene.shapes[selected].emoji!==emoji.value){commit();scene.shapes[selected].emoji=emoji.value;paint();}};
 const point=e=>{const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(canvas.width,(e.clientX-r.left)*canvas.width/r.width)),y:Math.max(0,Math.min(canvas.height,(e.clientY-r.top)*canvas.height/r.height))};};
 function stickerAt(p){
  return scene.shapes.findLastIndex(s=>{
   if(s.type!=='sticker')return false;
   const angle=-(s.rotation||0)*Math.PI/180,dx=p.x-s.x,dy=p.y-s.y;
   const x=dx*Math.cos(angle)-dy*Math.sin(angle),y=dx*Math.sin(angle)+dy*Math.cos(angle);
   const width=(s.fontSize||44)*1.2;
   return x>=-4&&y>=-4&&x<=width&&y<=width;
  });
 }
 const boxes=['rect','ellipse','highlight','redact','marker'];
 canvas.onpointerdown=e=>{
  if(busy||e.button!==0||origin)return;
  const p=point(e);canvas.setPointerCapture(e.pointerId);
  if(mode==='sticker'){
   selected=stickerAt(p);refreshControls();
   if(selected>=0){
    const sticker=scene.shapes[selected];emoji.value=sticker.emoji;size.value=sticker.fontSize||44;rotation.value=sticker.rotation||0;
    origin=p;stickerDrag={previous:structuredClone(scene.shapes),x:sticker.x,y:sticker.y};
   }else if(scene.shapes.length<100){
    commit();scene.shapes.push({type:'sticker',...p,emoji:emoji.value,fontSize:bounded(size),rotation:bounded(rotation)});
    selected=scene.shapes.length-1;refreshControls();paint();
   }else status.textContent='Use at most 100 shapes.';
   return;
  }
  if(scene.shapes.length>=100){status.textContent='Use at most 100 shapes.';return;}
  origin=p;draft={type:mode,...origin,color:swatch.value,strokeWidth:Number(thickness.value)};
  if(mode==='path')draft.points=[[origin.x,origin.y],[origin.x,origin.y]];
  else if(mode==='text'){
   const value=label.value.trim();
   if(!value){status.textContent='Enter label text first.';draft=origin=null;return;}
   Object.assign(draft,{text:value,font:font.value,fontSize:28});finish();
  }else if(boxes.includes(mode)){draft.width=draft.height=1;}
  else{draft.x2=origin.x;draft.y2=origin.y;draft.dash=line.value.includes('dashed')?'dashed':line.value==='dotted'?'dotted':'solid';draft.bend=0;}
  paint();
 };
 canvas.onpointermove=e=>{
  if(!origin)return;
  const p=point(e);
  if(stickerDrag){
   const sticker=scene.shapes[selected];
   sticker.x=Math.max(0,Math.min(canvas.width,stickerDrag.x+p.x-origin.x));
   sticker.y=Math.max(0,Math.min(canvas.height,stickerDrag.y+p.y-origin.y));
  }else if(draft){
   if(draft.type==='path'){if(draft.points.length<500)draft.points.push([p.x,p.y]);}
   else if(boxes.includes(draft.type)){
    draft.x=Math.min(origin.x,p.x);draft.y=Math.min(origin.y,p.y);
    draft.width=Math.max(1,Math.abs(p.x-origin.x));draft.height=Math.max(1,Math.abs(p.y-origin.y));
   }else{
    draft.x2=p.x;draft.y2=p.y;
    if(line.value.includes('curved'))draft.bend=Math.min(2048,Math.hypot(p.x-origin.x,p.y-origin.y)*.4);
   }
  }
  paint();
 };
 function finish(){
  if(stickerDrag){
   const sticker=scene.shapes[selected];
   if(sticker&&(sticker.x!==stickerDrag.x||sticker.y!==stickerDrag.y))commit(stickerDrag.previous);
  }else if(draft){commit();scene.shapes.push(draft);}
  stickerDrag=draft=origin=null;paint();
 }
 canvas.onpointerup=finish;
 canvas.onpointercancel=()=>{if(stickerDrag)scene.shapes=stickerDrag.previous;stickerDrag=draft=origin=null;paint();};
 refreshControls();
 async function save(){
  if(saved)return saved;
  if(draft||stickerDrag)finish();
  status.textContent='Saving…';
  const drawing=image?{shapes:scene.shapes}:scene;
  const payload={...drawing,title:title.value.trim()||'Friday drawing'};
  if(captureId)payload.captureId=captureId;
  saved=await request('drawing-save',{scene:payload,fileId:file?.id,operationId,taskId});
  status.textContent='Saved in Drawings';return saved;
 }
 async function locked(fn){if(busy)return;busy=true;const controls=[...container.querySelectorAll('button,input,select')];for(const control of controls)control.disabled=true;canvas.setAttribute('aria-busy','true');try{await fn();}finally{busy=false;for(const control of controls)control.disabled=false;canvas.removeAttribute('aria-busy');}}
 async function exportDrawing(format){
  if(draft||stickerDrag)finish();
  const id=saved?.drawingId||(existing&&!changed?existing.id:(await save()).drawingId);
  return (await request('drawing-export',{id,format})).file;
 }
 title.oninput=dirty;footer.append(title);
 const saveButton=button('Save copy',()=>locked(save),footer);
 saveButton.title='Save copy (Ctrl/Cmd+S)';
 saveButton.setAttribute('aria-keyshortcuts','Control+S Meta+S');
 dialog.addEventListener('keydown',event=>{
  if(!(event.ctrlKey||event.metaKey)||event.altKey||event.isComposing)return;
  const key=event.key.toLowerCase();
  if(key==='s'&&!event.shiftKey){
   event.preventDefault();if(!event.repeat)saveButton.click();return;
  }
  if(event.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
  if(key==='z'||(key==='y'&&!event.shiftKey)){
   event.preventDefault();
   if(key==='y'||event.shiftKey)redoButton.click();else undoButton.click();
  }
 });
 if(attachFile)button('Attach copy',()=>locked(async()=>{
  const copy=await exportDrawing('png');
  await attachFile(copy.id);
  dialog.close();
 }),footer);
 for(const format of ['png','svg'])button('Download '+format.toUpperCase(),()=>locked(async()=>{
  const copy=await exportDrawing(format);
  const file=await request('files-preview',{id:copy.id}),link=el('a');
  link.href='data:'+file.mime+';base64,'+file.data;
  link.download=file.name;link.click();
  status.textContent='Saved in Space and downloaded';
 }),footer);
 const hint=el('small',image?'Original stays unchanged. Redact covers pixels in exported copies.':'Vector canvas · PNG and SVG export');footer.append(hint);paint();return dialog;
}
export async function openDrawings(request,{workspaceId,taskId,attachFile,attachDrawings,saveDrawings,sortBy,onSort}={}){
 const rows=await request('drawing-list');
 const content=el('section',null,'drawing-library'),bar=el('div',null,'drawing-toolbar');
 const create=el('button','New drawing'),attach=el('button','Attach selected'),save=el('button','Save to Space');
 const download=el('button','Download ZIP');
 const archiveSelected=el('button','Archive selected');archiveSelected.type='button';
 const duplicate=el('button','Duplicate selected');duplicate.type='button';
 const filter=el('div',null,'drawing-toolbar drawing-filter'),search=el('input');
 const sort=el('select');sort.setAttribute('aria-label','Sort drawings');
 const orderByDate=(a,b)=>(a.createdAt??0)-(b.createdAt??0);
 const titleOrder=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
 const sorting=new Map([
  ['oldest',['Oldest first',orderByDate]],
  ['newest',['Newest first',(a,b)=>orderByDate(b,a)]],
  ['title',['Title A–Z',(a,b)=>titleOrder.compare(a.title,b.title)||orderByDate(a,b)]]
 ]);
 for(const [value,[label]] of sorting)sort.append(new Option(label,value));
 sort.value=sorting.has(sortBy)?sortBy:'oldest';
 const selectShown=el('button','Select shown'),clear=el('button','Clear selection');
 const favorites=el('button','Favorites');favorites.type='button';favorites.setAttribute('aria-pressed','false');
 const archived=el('button','Archived');archived.type='button';archived.setAttribute('aria-pressed','false');
 const selectionEnabled=!!(attachDrawings||saveDrawings||workspaceId);
 search.type='search';search.placeholder='Search drawings';search.setAttribute('aria-label','Search drawings');
 selectShown.type=clear.type='button';
 filter.append(search,sort);if(workspaceId)filter.append(favorites,archived);if(selectionEnabled)filter.append(selectShown,clear);
 const summary=el('p',null,'drawing-filter-summary');summary.setAttribute('aria-live','polite');
 const destination=el('select');destination.setAttribute('aria-label','Space destination');
 const status=el('p',null,'drawing-status');status.setAttribute('role','status');
 const undoArchive=el('button','Undo'),feedback=el('div',null,'drawing-toolbar');
 undoArchive.type='button';undoArchive.hidden=true;feedback.append(status,undoArchive);
 create.type=attach.type=save.type=download.type='button';
 attach.disabled=save.disabled=download.disabled=true;
 bar.append(create);
 if(attachDrawings&&rows.length)bar.append(attach);
 if(saveDrawings&&rows.length){
  const folders=await request('space-folders');
  const byId=new Map(folders.map(folder=>[folder.id,folder]));
  const paths=folders.map(folder=>{
   const names=[folder.name],visited=new Set([folder.id]);
   for(let parent=byId.get(folder.parentId);parent&&!visited.has(parent.id);parent=byId.get(parent.parentId)){
    names.unshift(parent.name);visited.add(parent.id);
   }
   return [names.join(' / '),folder.id];
  }).sort(([left],[right])=>left.localeCompare(right));
  destination.append(new Option('Keep existing folders',''),new Option('Space root','root'));
  for(const [name,id] of paths)destination.append(new Option(name,id));
  bar.append(destination,save);
 }
 if(workspaceId&&rows.length)bar.append(download);
 if(workspaceId&&rows.length)bar.append(duplicate,archiveSelected);
 if(rows.length)content.append(filter,summary);
 content.append(bar,feedback);
 const dialog=previewDialog('Drawings',content);
 const loadThumbnail=async img=>{
  try{
   const src=await request('drawing-thumbnail',{id:img.dataset.drawingId,workspaceId});
   if(dialog.open)img.src=src;
  }catch{img.classList.add('thumbnail-unavailable');}
 };
 const thumbnails=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(!dialog.open||!isIntersecting)continue;
   thumbnails.unobserve(target);
   void loadThumbnail(target);
  }
 },{root:dialog});
 dialog.addEventListener('close',()=>thumbnails.disconnect(),{once:true});
 const selected=new Set(),controls=[create,destination,search,sort,favorites,archived],items=[];
 let busy=false,openingPreview=false,favoritesOnly=false,archivedOnly=false;
 let archivePending=false,lastArchiveChange;
 let duplicateRequest;
 const archiveSelection=()=>items.filter(({row})=>selected.has(row.id)&&(row.archived===true)===archivedOnly);
 const update=()=>{
  const query=search.value.trim().toLocaleLowerCase();
  let shown=0,hiddenSelected=0,unselectedShown=0;
  for(const {row,item,checkbox,archive} of items){
   item.hidden=(row.archived===true)!==archivedOnly||(favoritesOnly&&row.favorite!==true)||!row.title.toLocaleLowerCase().includes(query);
   const marked=selected.has(row.id);
   if(checkbox)checkbox.checked=marked;
   if(archive)archive.disabled=busy||archivePending;
   if(item.hidden){if(marked)hiddenSelected++;}
   else{shown++;if(!marked)unselectedShown++;}
  }
  const matches=shown===1?'1 drawing':shown+' drawings';
  const hiddenNote=hiddenSelected?hiddenSelected+(favoritesOnly||archivedOnly||!query?' hidden by filters':' hidden by search'):'';
  summary.textContent=[shown?matches:'No matching drawings',selectionEnabled&&selected.size?selected.size+' selected':'',hiddenNote].filter(Boolean).join(' · ');
  selectShown.disabled=busy||!unselectedShown;
  clear.disabled=busy||!selected.size;
  attach.textContent=selected.size?'Attach selected ('+selected.size+')':'Attach selected';
  attach.disabled=save.disabled=download.disabled=duplicate.disabled=busy||openingPreview||archivePending||!selected.size||selected.size>8;
  const archiveCount=archiveSelection().length;
  const archiveLabel=archivedOnly?'Restore selected':'Archive selected';
  archiveSelected.textContent=archiveCount?archiveLabel+' ('+archiveCount+')':archiveLabel;
  archiveSelected.disabled=busy||openingPreview||archivePending||!archiveCount||archiveCount>8;
  undoArchive.hidden=!lastArchiveChange;
  undoArchive.disabled=busy||archivePending;
 };
 search.oninput=()=>{status.textContent='';update();};
 favorites.onclick=()=>{
  favoritesOnly=!favoritesOnly;
  favorites.setAttribute('aria-pressed',String(favoritesOnly));
  status.textContent='';update();
 };
 archived.onclick=()=>{
  archivedOnly=!archivedOnly;
  archived.setAttribute('aria-pressed',String(archivedOnly));
  status.textContent='';update();
 };
 const arrange=()=>{
  const [,compare]=sorting.get(sort.value);
  items.sort((a,b)=>compare(a.row,b.row));
  content.append(...items.map(({item})=>item));
 };
 sort.onchange=()=>{arrange();onSort?.(sort.value);update();};
 selectShown.onclick=()=>{
  const next=new Set(selected);
  for(const {row,item} of items)if(!item.hidden)next.add(row.id);
  if(next.size>8){status.textContent='Narrow the search or clear selections to choose up to eight drawings.';return;}
  for(const id of next)selected.add(id);
  status.textContent='';update();
 };
 clear.onclick=()=>{selected.clear();status.textContent='';update();};
 const setArchive=async (entries,target,undo=false)=>{
  if(busy||openingPreview||archivePending||!entries.length||entries.length>8)return;
  archivePending=true;status.textContent='';update();
  try{
   const ids=entries.map(({row})=>row.id);
   const {archived:changed}=await request('drawing-archive',{workspaceId,ids,archived:target,expectedArchived:!target});
   for(const {row,updateArchiveButton} of entries){
    row.archived=changed;selected.delete(row.id);updateArchiveButton();
   }
   lastArchiveChange=undo?undefined:{entries,target:!changed};
   undoArchive.setAttribute('aria-label',changed?'Undo archive':'Undo restore');
   const count=entries.length,subject=count===1?'Drawing':count+' drawings';
   status.textContent=undo?'Archive change undone':subject+(changed?' moved to Archived':' restored to the library');
  }catch(error){status.textContent=error.message;}
  finally{archivePending=false;update();}
 };
 archiveSelected.onclick=()=>void setArchive(archiveSelection(),!archivedOnly);
 undoArchive.onclick=()=>{
  if(!lastArchiveChange)return;
  const {entries,target}=lastArchiveChange;
  void setArchive(entries,target,true);
 };
 const openEditor=async drawingId=>{
  await openDrawingEditor(request,{drawingId,taskId,attachFile});
  dialog.close();
 };
 const editDrawing=async drawingId=>{
  try{await openEditor(drawingId);}catch(error){status.textContent=error.message;}
 };
 const renameDrawing=(row,onSaved)=>{
  const form=el('form',null,'drawing-toolbar'),title=el('input'),saveTitle=el('button','Save title');
  const error=el('p',null,'drawing-status');error.setAttribute('role','status');
  title.setAttribute('aria-label','Drawing title');title.value=row.title;title.maxLength=100;title.required=true;
  saveTitle.type='submit';form.append(title,saveTitle,error);
  const editor=previewDialog('Rename drawing',form);
  title.focus();title.select();
  form.onsubmit=async event=>{
   event.preventDefault();if(saveTitle.disabled)return;
   title.disabled=saveTitle.disabled=true;error.textContent='';
   try{
    const result=await request('drawing-rename',{workspaceId,id:row.id,title:title.value});
    onSaved(result.title);editor.close();
   }catch(failure){error.textContent=failure.message;}
   finally{title.disabled=saveTitle.disabled=false;}
  };
 };
 const previewDrawing=async (id,button)=>{
  if(busy||openingPreview)return;
  openingPreview=true;
  button.disabled=true;update();status.textContent='Opening full-size image…';
  try{
   const visible=items.filter(({item})=>!item.hidden).map(({row})=>row.id);
   const index=visible.indexOf(id);
   if(index<0)return;
   const load=async at=>{
    const drawingId=visible[at];
    const {name,src}=await request('drawing-download-entry',{id:drawingId,workspaceId});
    return {src,title:name,editImage:()=>openEditor(drawingId)};
   };
   const {src,title,editImage}=await load(index);
   if(dialog.open)showImage(src,title,editImage,{index,count:visible.length,load});
   status.textContent='';
  }catch(error){status.textContent=error.message;}
  finally{openingPreview=false;button.disabled=busy;update();}
 };
 create.onclick=()=>void editDrawing();
 const useSelection=async (fn,pending='Preparing PNGs…')=>{
  if(busy||openingPreview||archivePending||!selected.size||selected.size>8)return;
  busy=true;update();
  for(const control of controls)control.disabled=true;
  status.textContent=pending;
  try{await fn([...selected]);}
  catch(error){status.textContent=error.message;}
  finally{busy=false;for(const control of controls)control.disabled=false;update();}
 };
 duplicate.onclick=()=>useSelection(async ids=>{
  const key=JSON.stringify(ids);
  if(duplicateRequest?.key!==key)duplicateRequest={key,operationId:crypto.randomUUID()};
  const copies=await request('drawing-duplicate',{workspaceId,ids,operationId:duplicateRequest.operationId});
  duplicateRequest=undefined;
  for(const row of copies){if(!items.some(item=>item.row.id===row.id))addRow(row);}
  arrange();
  status.textContent=copies.length===1?'1 editable copy created':copies.length+' editable copies created';
 },'Duplicating drawings…');
 attach.onclick=()=>useSelection(async ids=>{await attachDrawings(ids);dialog.close();});
 save.onclick=()=>useSelection(async ids=>{
  const value=destination.value;
  const {count}=await saveDrawings(ids,value==='root'?'':value||undefined);
  status.textContent=count===1?'1 PNG available in Space':count+' PNGs available in Space';
 });
 download.onclick=()=>useSelection(async ids=>{
  const entries=[];
  for(const id of ids){
   const {name,src}=await request('drawing-download-entry',{id,workspaceId});
   const bytes=new Uint8Array(await(await fetch(src)).arrayBuffer());
   entries.push({name:String(entries.length+1).padStart(2,'0')+' - '+name,bytes});
  }
  const link=el('a'),url=URL.createObjectURL(new Blob(zipParts(entries),{type:'application/zip'}));
  link.href=url;link.download='Friday drawings.zip';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  status.textContent='ZIP download started';
 });
 if(!rows.length)content.append(el('p','Your drawings appear here.'));
 function addRow(row){
  const item=el('div',null,'drawing-library-item'),img=el('img'),name=el('strong',row.title),edit=el('button','Edit');
  let checkbox,previewButton;
  if(selectionEnabled){
   checkbox=el('input');checkbox.type='checkbox';checkbox.setAttribute('aria-label','Select '+row.title);
   checkbox.onchange=()=>{
    if(checkbox.checked)selected.add(row.id);else selected.delete(row.id);
    status.textContent=selected.size>8?'Select up to eight drawings.':'';
    update();
   };
   controls.push(checkbox);item.append(checkbox);
  }
  const entry={row,item,checkbox};
  img.alt='';
  img.decoding='async';img.dataset.drawingId=row.id;
  edit.type='button';edit.onclick=()=>void editDrawing(row.id);controls.push(edit);
  if(workspaceId){
   previewButton=el('button',null,'drawing-thumbnail');previewButton.type='button';
   previewButton.setAttribute('aria-label','Preview '+row.title);
   previewButton.append(img);previewButton.onclick=()=>void previewDrawing(row.id,previewButton);
   item.append(previewButton);controls.push(previewButton);
  }else item.append(img);
  const actions=el('div',null,'drawing-item-actions');actions.append(edit);
  item.append(name,actions);
  if(workspaceId){
   const favorite=el('button',null,'drawing-favorite');favorite.type='button';
   const markFavorite=()=>{
    favorite.textContent=row.favorite?'★':'☆';
    favorite.setAttribute('aria-pressed',String(row.favorite===true));
   };
   favorite.setAttribute('aria-label','Favorite '+row.title);markFavorite();
   favorite.onclick=async()=>{
    if(favorite.disabled)return;
    favorite.disabled=true;status.textContent='';
    try{
     const result=await request('drawing-favorite',{workspaceId,id:row.id,favorite:row.favorite!==true});
     row.favorite=result.favorite;markFavorite();update();
    }catch(error){status.textContent=error.message;}
    finally{favorite.disabled=busy;}
   };
   const rename=el('button','Rename');rename.type='button';
   const archive=el('button');archive.type='button';
   const updateArchiveButton=()=>{
    const label=row.archived?'Restore':'Archive';
    archive.textContent=label;archive.setAttribute('aria-label',label+' '+row.title);
   };
   updateArchiveButton();
   entry.archive=archive;entry.updateArchiveButton=updateArchiveButton;
   archive.onclick=()=>void setArchive([entry],row.archived!==true);
   rename.setAttribute('aria-label','Rename '+row.title);
   rename.onclick=()=>renameDrawing(row,title=>{
    row.title=title;name.textContent=title;
    checkbox?.setAttribute('aria-label','Select '+title);
    previewButton?.setAttribute('aria-label','Preview '+title);
    favorite.setAttribute('aria-label','Favorite '+title);
    updateArchiveButton();
    rename.setAttribute('aria-label','Rename '+title);
    if(sort.value==='title')arrange();
    status.textContent='Drawing renamed';update();
   });
   controls.push(rename,favorite,archive);actions.append(rename,archive,favorite);
  }
  content.append(item);
  if(dialog.open)thumbnails.observe(img);
  items.push(entry);
 }
 for(const row of rows)addRow(row);
 arrange();update();
 return dialog;
}
