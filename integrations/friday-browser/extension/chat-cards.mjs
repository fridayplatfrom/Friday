import {receiptMap} from './history-receipts.mjs';
import {renderMarkdown} from './chat-render.mjs';
import {previewURL} from './link-preview.mjs';
import {dataTable,previewDialog} from './data-table.mjs';

const icons={image:'M4 4h16v16H4z M4 15l5-5 4 4 3-3 4 4 M15 8h.01',file:'M6 3h8l4 4v14H6z M14 3v5h5 M9 12h6 M9 16h6',link:'M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-2 2 M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l2-2',check:'M5 12l4 4L19 6',read:'M3 5h7l2 2 2-2h7v15h-7l-2 2-2-2H3z M12 7v15',arrow:'M7 17L17 7 M7 7h10v10',search:'M10 17a7 7 0 110-14 7 7 0 010 14 M15 15l6 6'};
export function icon(name,document=globalThis.document){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.5');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icons[name]||icons.file);svg.append(path);return svg;}
const el=(tag,text,cls='')=>{const node=document.createElement(tag);node.className=cls;if(text)node.textContent=text;return node;};
export const formatBytes=size=>!Number.isFinite(size)||size<=0?'':size<1024?size+' B':size<1048576?(size/1024).toFixed(0)+' KB':(size/1048576).toFixed(1)+' MB';
const productKey=product=>product.url||product.productId||product.title||'';
export function safeLink(value){try{const url=new URL(value);return /^https?:$/.test(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}}
export function linksIn(text){const urls=new Set(),source=String(text).replace(/```[\s\S]*?```/g,'').replace(/`[^`]*`/g,'').replace(/!\[[^\]]*\]\([^)]*\)/g,'');for(const match of source.matchAll(/https?:\/\/[^\s<>"'`]+/g)){const value=match[0].replace(/[),.;!?\]}]+$/,'');if(safeLink(value))urls.add(value);}return [...urls].slice(0,3);}
function image(src,alt,onload){const img=document.createElement('img');img.alt=alt||'Preview';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.onload=onload||null;img.onerror=()=>{img.hidden=true;const parent=img.parentElement;parent?.classList.add('image-unavailable');if(parent?.classList.contains('product-picture')&&!parent.querySelector('svg'))parent.append(icon('search'));};if(src)img.src=src;return img;}
function external(url,label,cls){const a=el('a',label,cls);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';return a;}
export function showImage(src,title='Image preview',editImage,gallery){
 const dialog=el('dialog','','media-viewer'),head=el('div','','viewer-header'),heading=el('span',title),close=el('button','×','viewer-close'),tools=el('div','','viewer-tools'),stage=el('div','','viewer-stage'),size=el('small'),img=image(src,title);img.loading='eager';close.type='button';close.setAttribute('aria-label','Close image preview');head.append(heading,size,close);let zoom=1,pan,workingSource=src;
 const scale=value=>{zoom=Math.max(1,Math.min(4,value));img.style.maxWidth=zoom===1?'100%':'none';img.style.maxHeight=zoom===1?'calc(80vh - 100px)':'none';img.style.width=zoom===1?'auto':img.naturalWidth*zoom+'px';stage.dataset.zoom=String(zoom);};
 const imageActions=[];
 let navigate;
 if(gallery?.count>1){
  let index=gallery.index,loading=false;
  const previous=el('button','Previous'),next=el('button','Next'),position=el('small');
  previous.type=next.type='button';position.setAttribute('aria-live','polite');
  const update=()=>{
   previous.disabled=loading||index===0;
   next.disabled=loading||index===gallery.count-1;
   position.textContent=(index+1)+' of '+gallery.count;
   for(const button of imageActions)button.disabled=loading;
  };
  navigate=async direction=>{
   const target=index+direction;
   if(loading||target<0||target>=gallery.count)return;
   loading=true;update();
   size.textContent='Opening image…';
   try{
    const entry=await gallery.load(target);
    if(!dialog.open)return;
    index=target;title=entry.title;editImage=entry.editImage;workingSource=entry.src;
    heading.textContent=title;img.alt=title;img.hidden=false;img.src=workingSource;
    pan=null;scale(1);stage.scrollTo(0,0);
    for(const button of imageActions){if(button.getAttribute('aria-label')==='Copy image')button.textContent='Copy image';}
   }catch(error){size.textContent=error.message;}
   finally{loading=false;update();}
  };
  previous.onclick=()=>void navigate(-1);next.onclick=()=>void navigate(1);
  tools.append(previous,position,next);update();
 }
 for(const [label,action] of [['−',()=>scale(zoom-.5)],['+',()=>scale(zoom+.5)],['Fit',()=>scale(1)],['Full screen',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await dialog.requestFullscreen();}catch{}}],['Annotate',async event=>{
  const button=event.currentTarget;
  if(editImage){button.disabled=true;try{await editImage();dialog.close();}catch(error){size.textContent=error.message;}finally{button.disabled=false;}return;}
  if(stage.querySelector('canvas'))return;
  if(!img.naturalWidth){
   button.disabled=true;size.textContent='Opening image…';
   try{await img.decode();}catch{size.textContent='Image unavailable for annotation';return;}
   finally{button.disabled=false;}
   if(!dialog.open)return;
  }
  scale(1);const canvas=document.createElement('canvas'),ratio=Math.min(1,Math.sqrt(4000000/(img.naturalWidth*img.naturalHeight)));canvas.width=Math.round(img.naturalWidth*ratio);canvas.height=Math.round(img.naturalHeight*ratio);const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);img.hidden=true;stage.append(canvas);let start,snapshot;
  const point=e=>{const rect=canvas.getBoundingClientRect();return {x:(e.clientX-rect.left)*canvas.width/rect.width,y:(e.clientY-rect.top)*canvas.height/rect.height};};canvas.onpointerdown=e=>{try{snapshot=ctx.getImageData(0,0,canvas.width,canvas.height);start=point(e);canvas.setPointerCapture(e.pointerId);}catch{button.textContent='Markup unavailable';}};canvas.onpointermove=e=>{if(!start)return;const p=point(e);ctx.putImageData(snapshot,0,0);ctx.strokeStyle='#ff5c5c';ctx.lineWidth=Math.max(3,canvas.width/300);ctx.strokeRect(start.x,start.y,p.x-start.x,p.y-start.y);};canvas.onpointerup=()=>{start=null;};button.textContent='Apply markup';button.setAttribute('aria-label','Apply markup');button.onclick=()=>{try{workingSource=canvas.toDataURL('image/png');img.src=workingSource;img.hidden=false;canvas.remove();button.textContent='Annotated copy';button.setAttribute('aria-label','Annotated copy');button.disabled=true;}catch{button.textContent='Markup unavailable';img.hidden=false;canvas.remove();}};
 }],['Download',()=>{const a=document.createElement('a');a.href=workingSource;a.download=title.endsWith('.png')?title:title+'.png';a.click();}],['Copy image',async event=>{const button=event.currentTarget;try{const blob=await(await fetch(workingSource)).blob();await navigator.clipboard.write([new ClipboardItem({[blob.type]:blob})]);button.textContent='Copied';}catch{button.textContent='Use Download';}}]]){const button=el('button',label);button.type='button';button.onclick=action;button.setAttribute('aria-label',label==='+'?'Zoom in':label==='−'?'Zoom out':label);tools.append(button);if(['Download','Copy image','Annotate'].includes(label))imageActions.push(button);}
 img.onload=()=>{size.textContent=img.naturalWidth+' × '+img.naturalHeight;};img.ondragstart=e=>e.preventDefault();stage.onpointerdown=e=>{if(zoom<=1)return;pan={x:e.clientX,y:e.clientY,left:stage.scrollLeft,top:stage.scrollTop};stage.setPointerCapture(e.pointerId);};stage.onpointermove=e=>{if(pan){stage.scrollLeft=pan.left-(e.clientX-pan.x);stage.scrollTop=pan.top-(e.clientY-pan.y);}};stage.onpointerup=stage.onpointercancel=()=>{pan=null;};stage.append(img);dialog.append(head,tools,stage);document.body.append(dialog);close.onclick=()=>dialog.close();dialog.onclick=e=>{if(e.target===dialog)dialog.close();};dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.addEventListener('keydown',event=>{
  if(navigate&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&['ArrowLeft','ArrowRight'].includes(event.key)){
   event.preventDefault();void navigate(event.key==='ArrowLeft'?-1:1);return;
  }
  if(event.key==='+')scale(zoom+.5);
  if(event.key==='-')scale(zoom-.5);
  if(event.key==='0')scale(1);
 });dialog.showModal();close.focus();
}
export function imageCard({id,src,name='Screenshot',subtitle='Image',size},options={}){
 const figure=el('figure','','media-card'),button=el('button','','media-open'),picture=image(src,name,options.onImageLoad);button.type='button';button.setAttribute('aria-label','Open '+name);button.append(picture);button.disabled=!src;button.onclick=()=>showImage(picture.src,name,id&&!id.startsWith('file:')&&options.editImage?()=>options.editImage(id):null);
 const caption=el('figcaption','','card-caption'),badge=el('span','','file-badge');badge.append(icon('image'));const words=el('span','','card-label');words.append(el('strong',name),el('small',[subtitle,formatBytes(size)].filter(Boolean).join(' · ')));caption.append(badge,words,icon('arrow'));figure.append(button,caption);
 if(id&&options.editImage&&!id.startsWith('file:')){const edit=el('button','Draw','attach-image');edit.type='button';edit.setAttribute('aria-label','Draw on '+name);edit.onclick=async()=>{edit.disabled=true;try{await options.editImage(id);}catch(error){words.append(el('small',error.message));}finally{if(edit.isConnected)edit.disabled=false;}};caption.insertBefore(edit,caption.lastChild);}
 if(id&&options.attachImage){const attach=el('button','Attach','attach-image');attach.type='button';attach.setAttribute('aria-label','Attach '+name+' to next message');attach.onclick=async()=>{attach.disabled=true;try{await options.attachImage(id);}finally{if(attach.isConnected)attach.disabled=false;}};caption.insertBefore(attach,caption.lastChild);}
 if(id&&options.captureInfo)void options.captureInfo(id).then(info=>{if(!figure.isConnected)return;let host;try{host=new URL(info.source?.url).hostname;}catch{}words.querySelector('small').textContent=[host||subtitle,formatBytes(info.size||size),info.createdAt?new Date(info.createdAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):''].filter(Boolean).join(' · ');}).catch(()=>{});
 if(id&&options.preview){let pending;const load=()=>pending??=options.preview(id).then(url=>{if(!figure.isConnected)return;picture.src=url;button.disabled=false;}).catch(()=>{button.remove();figure.classList.add('image-unavailable');words.append(el('small','Preview unavailable'));});button.disabled=false;button.onfocus=load;button.onclick=async()=>{await load();if(picture.src)showImage(picture.src,name,id&&!id.startsWith('file:')&&options.editImage?()=>options.editImage(id):null);};if(typeof IntersectionObserver==='function'){const observer=new IntersectionObserver(entries=>{if(!figure.isConnected){observer.disconnect();return;}if(entries.some(e=>e.isIntersecting)){observer.disconnect();void load();}},{rootMargin:'160px'});observer.observe(figure);}else void load();}return figure;
}
export const downloadStatusLabel=state=>({complete:'Downloaded',interrupted:'Download interrupted',unavailable:'File missing',in_progress:'Downloading…',initiated:'Downloading…'}[state]||'');
function generatedImageCard(file,options){
 return imageCard({id:'file:'+file.id,name:file.name,subtitle:'Generated image',size:file.size},options);
}
export function fileCard(file,options={}){
 const card=el('div','','file-card'),badge=el('span','','file-badge');badge.append(icon('file'));const words=el('span','','card-label'),type=(file.name||'File').split('.').at(-1).toUpperCase(),status=downloadStatusLabel(file.state);
 words.append(el('strong',file.name||'File'),el('small',[type.length<8?type:'File',formatBytes(file.size??file.bytes),Number.isInteger(file.rows)?file.rows+' rows':'',status].filter(Boolean).join(' · ')));card.append(badge,words);
 if(file.owner&&options.libraryPreview){const button=el('button','Preview','file-preview');button.type='button';button.onclick=()=>void options.libraryPreview(file).catch(()=>{button.textContent='Unavailable';});card.append(button);}
 if(file.snapshotId&&options.filePreview){const button=el('button','Preview','file-preview');button.type='button';button.onclick=()=>{button.disabled=true;void options.filePreview(file).catch(()=>{button.textContent='Unavailable';}).finally(()=>{button.disabled=false;});};card.append(button);}
 if(!file.owner&&file.id!==undefined&&options.openDownload){const open=el('button','','file-action');open.type='button';open.title='Show in Downloads';open.setAttribute('aria-label','Show '+(file.name||'file')+' in Downloads');open.append(icon('arrow'));open.onclick=()=>options.openDownload(file.id);card.append(open);}else if(safeLink(file.url)){const link=external(file.url,'','file-action');link.setAttribute('aria-label','Open '+file.name);link.append(icon('arrow'));card.append(link);}return card;
}
export function productCard(product,options={}){
 const card=el('article','','product-card'),url=safeLink(product.url),picture=url?external(url,'','product-picture'):el('div','','product-picture');
 if(url)picture.setAttribute('aria-label','View '+(product.title||'product'));
 if(previewURL(product.image))picture.append(image(product.image,product.title||'Product'));else{picture.classList.add('image-unavailable');picture.append(icon('search'));}
 const content=el('div','','product-content');content.append(el('p',url?new URL(url).hostname.replace(/^www\./,''):'Observed product','card-eyebrow'));
 const title=el('h3');title.append(url?external(url,product.title||'Untitled product'):document.createTextNode(product.title||'Untitled product'));content.append(title);
 if(product.price)content.append(el('strong',product.price,'product-price'));if(product.rating)content.append(el('small',product.rating,'product-rating'));
 for(const key of ['availability','seller','delivery'])if(product[key])content.append(el('small',product[key],'product-detail'));
 if(options.select){const label=el('label','','product-select'),input=el('input');input.type='checkbox';input.checked=options.selected;input.setAttribute('aria-label','Compare '+(product.title||'product'));input.onchange=()=>{const selected=options.select(product,input.checked);if(typeof selected==='boolean')input.checked=selected;};label.append(input,document.createTextNode('Compare'));content.append(label);}
 if(url){const visit=external(url,'View product','product-visit');visit.append(icon('arrow'));content.append(visit);}card.append(picture,content);return card;
}
export function linkCard(url,options={}){
 const card=el('article','','link-card'),link=external(url,'','link-card-main'),body=el('div','','link-card-body'),host=new URL(url).hostname.replace(/^www\./,''),heading=el('strong',host),site=el('small',host,'card-eyebrow');body.append(site,heading);const desc=el('p','','link-description');body.append(desc);link.append(body,icon('arrow'));card.append(link);
 const apply=data=>{
  if(!card.isConnected)return;heading.textContent=data.title||host;site.textContent=data.site||host;desc.textContent=data.description||'';
  if(previewURL(data.image)&&!card.querySelector('img')){const img=image(data.image,data.title||'Link preview',options.onImageLoad);img.className='link-image';link.prepend(img);}
  if(data.state==='permission-required'&&options.allowPreview){const load=el('button','Load image preview','preview-permission');load.type='button';load.onclick=()=>{load.disabled=true;void options.allowPreview(url).then(data=>{load.remove();apply(data);}).catch(()=>{load.disabled=false;});};if(!card.querySelector('.preview-permission'))card.append(load);}
  else if(data.state==='unavailable'&&previewURL(url)&&options.retryPreview&&!card.querySelector('.preview-permission')){const retry=el('button','Retry preview','preview-permission');retry.type='button';retry.onclick=()=>{retry.disabled=true;void options.retryPreview(url).then(data=>{retry.remove();apply(data);}).catch(()=>{retry.disabled=false;});};card.append(retry);}
 };
 if(options.linkPreview)void options.linkPreview(url).then(apply).catch(()=>{});return card;
}
const activityNames={drawing_create:'Created drawing',annotate_screenshot:'Annotated screenshot',draw_on_page:'Drew on page',clear_drawing:'Cleared drawing',export_drawing:'Saved drawing file',save_source:'Saved a source',library_read:'Read saved references',save_product:'Saved a product',create_watch:'Scheduled monitoring',dataset_transform:'Prepared table data',document_create:'Created a document',browser_diagnostics:'Checked browser errors',save_source:'Saved source',library_read:'Read saved references',save_product:'Saved product',create_watch:'Scheduled monitoring',dataset_transform:'Prepared table',document_create:'Created document',browser_diagnostics:'Checked browser errors',assert_state:'Checked expected result',wait_for:'Waited for expected result',grid_read:'Read visible grid',extract_records:'Collected structured rows',read_many:'Read selected pages',open_many:'Opened selected pages',extract_many:'Collected page data',fill_form:'Filled form fields',read:'Read page',extract_products:'Collected products',extract_table:'Collected table',dataset_read:'Read saved data',export_dataset:'Created file',screenshot:'Captured screenshot',open:'Opened page',navigate:'Navigated to page',click:'Clicked page control',fill:'Filled field',type:'Entered text',scroll:'Scrolled page',wait:'Checked page',find_tabs:'Found browser tabs',tabs:'Checked browser tabs',ask_user_question:'Asked a question',friday_tools:'Checked available tools'};
function receiptCard(receipt,task,options){
 const fragment=document.createDocumentFragment(),result=receipt.result||{};
 if(receipt.name==='extract_products'&&Array.isArray(result.rows)&&receipt.status==='completed'){
  const section=el('section','','product-results');section.setAttribute('aria-label','Products');const heading=el('div','','section-caption');heading.append(el('strong','Products'),el('span',result.savedRows?result.savedRows+' saved':'Observed results'));section.append(heading);const grid=el('div','','product-grid');result.rows.slice(0,6).forEach(p=>grid.append(productCard(p,{selected:options.selected?.some(item=>productKey(item)===productKey(p)),select:(product,checked)=>{options.selected=(options.selected||[]).filter(p=>productKey(p)!==productKey(product));if(checked&&options.selected.length<6)options.selected.push(product);options.onSelection?.(options.selected);compare.hidden=options.selected.length<2;compare.textContent='Compare '+options.selected.length;return options.selected.some(p=>productKey(p)===productKey(product));}})));const compare=el('button','Compare selected','compare-products');compare.type='button';compare.hidden=(options.selected?.length||0)<2;compare.onclick=()=>previewDialog('Product comparison',dataTable((options.selected||[]).map(p=>({Product:p.title,Price:p.price??null,Rating:p.rating??null,Seller:p.seller??null,Availability:p.availability??null,Source:p.url}))));section.append(grid,compare);if(result.partial||result.previewOnly||result.rows.length>6)section.append(el('small',result.previewOnly||result.rows.length>6?'Showing a selection of the saved results.':'From the loaded page.','collection-note'));fragment.append(section);
 }
 if(receipt.name==='extract_many')for(const item of result.results||[])if(item.status==='completed')fragment.append(receiptCard({...receipt,name:item.result.kind==='table'?'extract_table':'extract_products',result:item.result},task,options));
 if(['extract_table','extract_records'].includes(receipt.name)&&result.rows?.length)fragment.append(dataTable(result.rows,{title:result.previewOnly?'Table preview · '+result.savedRows+' saved rows':'Observed table'}));
 if(['assert_state','wait_for'].includes(receipt.name)&&typeof result.passed==='boolean'){const card=el('section','','verification-card');card.append(el('strong',result.passed?'Checks passed':'Expected result not observed'));card.append(el('p',(result.checks||[]).filter(c=>c.passed).length+' / '+(result.checks||[]).length+' checks matched'+(result.timedOut?' · deadline reached':'')));for(const check of result.checks||[])card.append(el('small',(check.passed?'✓ ':'○ ')+check.kind.replaceAll('_',' ')+(check.notice?' · '+check.notice:'')));fragment.append(card);}
 if(receipt.name==='grid_read'&&result.cells?.length)fragment.append(dataTable(result.cells,{title:'Observed grid cells'}));
 if(receipt.name==='fill_form'&&result.steps){const line=el('div',result.completed+' / '+result.total+' fields verified · '+(result.submitted?'Submitted':'No submit requested'),'bulk-summary');fragment.append(line);}
  if(result.captureId&&['screenshot','drawing_create','annotate_screenshot'].includes(receipt.name))fragment.append(imageCard({id:result.captureId,name:result.title||'Screenshot',subtitle:result.modelInput==='queued-for-next-request'?'Queued for model':'Saved in Friday'},options));
 if(result.file?.owner)fragment.append(fileCard(result.file,options));
 if(receipt.name==='export_dataset'&&result.downloadId!==undefined){const download=task.downloads?.find(d=>d.id===result.downloadId);fragment.append(fileCard({...result,...download,id:result.downloadId,name:download?.name||result.filename},options));}
 return fragment;
}
export function renderChat(container,task,options={}){
 const expanded=new Set([...(options.expanded||[]),...[...container.querySelectorAll('.activity-trail details[open]')].map(d=>d.parentElement.dataset.first)]);const remember=(key,open)=>{if(open)expanded.add(key);else expanded.delete(key);options.onExpansion?.([...expanded]);};
 container.replaceChildren();const receipts=receiptMap(task),seen=new Set(),captures=new Set(),downloads=new Set(),productURLs=new Set((task.receipts||[]).filter(r=>r.name==='extract_products').flatMap(r=>(r.result?.rows||[]).map(p=>p.url)));let activities;
 const flush=()=>{activities=null;};
 const appendReceipt=id=>{const r=receipts.get(id);if(!r||seen.has(id))return;seen.add(id);
  if(!activities){activities=el('div','','activity-trail');activities.dataset.first=r.id;container.append(activities);}
  const item=el('div','','activity-item'),dot=el('span','','activity-icon');dot.append(icon(r.status==='completed'?'check':'read'));const name=el('span',['not-executed','rejected'].includes(r.status)?'Skipped page action':activityNames[r.name]||'Browser action'),state=el('small',r.historical?'Previous result':r.evidence?.state==='verified-result'?'Verified result':r.evidence?.state==='verified-state'?'Verified on page':r.evidence?.state==='mismatch'?'Check failed':r.evidence?.state==='dispatched'?'Sent':r.status==='uncertain'?'Needs review':['not-executed','rejected'].includes(r.status)?'Not run':r.status==='failed'?'Unavailable':r.status==='started'?'Working':'');item.append(dot,name,state);activities.append(item);
  if(r.result?.captureId)captures.add(r.result.captureId);if(r.result?.downloadId!==undefined)downloads.add(r.result.downloadId);
  const cards=receiptCard(r,task,options);if(cards.childNodes.length){container.append(cards);flush();}
 };
 const messages=task.messages?.length?task.messages:(task.events||[]).filter(e=>['user','answer'].includes(e.kind)).map(e=>({role:e.kind==='user'?'user':'assistant',content:[{type:'text',text:e.text}]}));
 const start=Math.max(0,messages.length-(options.messageLimit||60));if(start){const earlier=el('button','Load '+start+' earlier messages','load-earlier');earlier.type='button';earlier.onclick=options.onEarlier||(()=>{options.messageLimit=messages.length;renderChat(container,task,options);});container.append(earlier);}
 for(const [relativeIndex,message] of messages.slice(start).entries()){
  if(message.source?.kind==='attachment-context')continue;
  if(message.role==='tool'){appendReceipt(message.toolCallId);continue;}
  if(message.role==='assistant')for(const block of message.content||[])if(block.type==='tool-call')appendReceipt(block.id);
  if(!['user','assistant'].includes(message.role))continue;
  const value=(message.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('\n');if(!value&&!message.ui?.assetIds?.length)continue;flush();
  const node=el('section','','event '+(message.role==='user'?'user':'answer-message'));node.setAttribute('aria-label',message.role==='user'?'Your message':'Friday reply');
  if(message.role==='user'){
   const media=el('div','','attachment-stack');for(const id of message.ui?.assetIds||[]){const meta=task.attachments?.find(a=>a.id===id);media.append(meta?.mime&&!meta.mime.startsWith('image/')?fileCard(meta,options):imageCard({id,name:meta?.name||'Uploaded image',size:meta?.size,subtitle:'Attached'},options));}for(const file of message.ui?.files||[])media.append(file.mime.startsWith('image/')?imageCard({id:'file:'+file.id,name:file.name,subtitle:'Uploaded file'},options):fileCard(file,options));if(media.childNodes.length)node.append(media);
   if(message.ui?.selection)node.append(el('blockquote',message.ui.selection,'selected-quote'));const bubble=el('div',message.ui?.prompt||value,'user-bubble');node.append(bubble);
  }else{const byline=el('div','','reply-byline');byline.append(el('span','','reply-mark'),el('span','Friday'));node.append(byline);if(value.length>8000){const key='reply:'+task.id+':'+(start+relativeIndex),preview=el('div'),details=el('details'),summary=el('summary','Read full reply · '+value.length.toLocaleString()+' characters'),full=el('div');preview.append(renderMarkdown(value.slice(0,3000)+'…',document,{onImage:showImage}));details.className='long-reply';details.append(summary,full);details.open=expanded.has(key);const update=()=>{preview.hidden=details.open;if(details.open&&!full.childNodes.length)full.append(renderMarkdown(value,document,{onImage:showImage}));remember(key,details.open);};details.ontoggle=update;if(details.open)update();node.append(preview,details);}else node.append(renderMarkdown(value,document,{onImage:showImage}));}
  container.append(node);
  const urls=linksIn(message.ui?.prompt||value).filter(url=>!productURLs.has(url));
  if(urls.length&&options.linkPreview){const links=el('div','','link-previews');for(const url of urls){const extension=new URL(url).pathname.split('.').at(-1).toLowerCase();if(['pdf','csv','xlsx','docx','zip','txt','pptx'].includes(extension)){let name=new URL(url).pathname.split('/').at(-1);try{name=decodeURIComponent(name);}catch{}links.append(fileCard({name,url}));}else links.append(linkCard(url,options));}container.append(links);}
 }
 if(!start)for(const r of task.receipts||[])appendReceipt(r.id);
 if(!start)for(const event of task.events||[])if(event.kind==='screenshot'&&!captures.has(event.captureId)&&(event.captureId||event.image)){container.append(imageCard({id:event.captureId,src:event.image,name:'Screenshot',subtitle:'Saved in Friday'},options));if(event.captureId)captures.add(event.captureId);}
 for(const file of task.artifacts||[])if(file.generatedBy)container.append(generatedImageCard(file,options));
 if(task.imageWarning)container.append(el('p',task.imageWarning,'event'));
 if(!start)for(const download of task.downloads||[])if(!downloads.has(download.id))container.append(fileCard(download,options));
 if(captures.size>=2&&options.preview){const compare=el('button','Compare screenshots','compare-screenshots');compare.type='button';compare.onclick=async()=>{compare.disabled=true;try{const ids=[...captures].slice(-2),urls=await Promise.all(ids.map(id=>options.preview(id))),content=el('div','','screenshot-comparison');urls.forEach((src,i)=>content.append(imageCard({src,name:i?'After':'Before',subtitle:'Saved capture'})));previewDialog('Screenshot comparison',content);}catch{compare.textContent='Preview unavailable';}finally{compare.disabled=false;}};container.append(compare);}
 for(const trail of container.querySelectorAll('.activity-trail'))if(trail.children.length>3){const details=el('details'),summary=el('summary',trail.children.length+' browser steps');details.open=expanded.has(trail.dataset.first);details.ontoggle=()=>remember(trail.dataset.first,details.open);details.append(summary,...trail.children);trail.replaceChildren(details);}
}
export function taskAssets(task,options={}){const content=el('section','','task-assets'),captures=new Set(),files=new Set();for(const message of task.messages||[])for(const id of message.ui?.assetIds||[])captures.add(id);for(const event of task.events||[])if(event.captureId)captures.add(event.captureId);for(const receipt of task.receipts||[])if(receipt.result?.captureId)captures.add(receipt.result.captureId);for(const file of task.artifacts||[])if(!files.has(file.id)){files.add(file.id);content.append(file.generatedBy?generatedImageCard(file,options):fileCard(file,options));}for(const message of task.messages||[])for(const file of message.ui?.files||[])if(!files.has(file.id)){files.add(file.id);content.append(file.mime.startsWith('image/')?imageCard({id:'file:'+file.id,name:file.name},options):fileCard(file,options));}for(const id of captures)content.append(imageCard({id,name:'Saved image'},options));for(const file of task.downloads||[])if(!files.has(file.id)){files.add(file.id);content.append(fileCard(file,options));}const products=(task.receipts||[]).filter(r=>r.name==='extract_products').flatMap(r=>r.result?.rows||[]);for(const r of task.receipts||[])if(r.name==='extract_many')for(const page of r.result?.results||[])if(page.result?.kind==='products')products.push(...(page.result.rows||[]));if(products.length)content.append(dataTable(products,{title:'Observed products'}));if(!content.childNodes.length)content.append(el('p','No saved files or products in this task yet.'));return content;}
