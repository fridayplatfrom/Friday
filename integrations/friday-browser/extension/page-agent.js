(() => {
 const build='http-document-id-1';
 if(globalThis.FridayBrowserPage?.build===build)return;
 try{globalThis.FridayBrowserPage?.dispose?.();}catch{}
 // getRandomValues is available on HTTP pages where randomUUID is unavailable.
 const documentId=Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
 const elements=new Map();let serial=0,lastReadURL=null;
 const bulkRuns=new Map(),bulkCancelled=new Set();
 const yieldTask=()=>new Promise(resolve=>{const channel=new MessageChannel();channel.port1.onmessage=()=>{channel.port1.close();channel.port2.close();resolve();};channel.port2.postMessage(0);});
 function formTargets(message){
  if(message.documentId!==documentId||!Array.isArray(message.fields)||!message.fields.length||message.fields.length>20)throw Error('Invalid form batch.');const ids=new Set();
  return message.fields.map(field=>{if(ids.has(field.elementId))throw Error('A form field was repeated.');ids.add(field.elementId);const e=resolve({...message,elementId:field.elementId});
   if(field.name==='fill'&&(!['INPUT','TEXTAREA'].includes(e.tagName)||['file','checkbox','radio','submit','button','reset','image','hidden','password'].includes(e.type)))throw Error('Bulk fill supports standard non-sensitive text fields only.');
   if(field.name==='fill'&&e.tagName==='INPUT'){const probe=e.cloneNode(false);probe.value=field.text;if(probe.value!==field.text)throw Error('A requested value does not match the field format.');}
   if(field.name==='check'&&(!['checkbox','radio'].includes(e.type)||e.type==='radio'&&!field.checked))throw Error('Bulk check needs a checkbox or a selected radio.');
   if(field.name==='select'&&(e.tagName!=='SELECT'||![...e.options].some(o=>o.value===field.value)))throw Error('Bulk select option is unavailable.');
   if(!['fill','check','select'].includes(field.name))throw Error('Unsupported bulk form operation.');return {field,e,label:label(e)};
  });
 }
 async function fillForm(message){
  let targets;try{targets=formTargets(message);}catch(error){return {executed:false,preflight:false,completed:0,total:message.fields?.length||0,error:error.message};}
  const steps=[];let halted=false,uncertain=false;
  for(let index=0;index<targets.length;index++){
   const {field,e,label:title}=targets[index];if(halted||bulkCancelled.has(message.batchId)){steps.push({index,label:title,status:'not-executed'});continue;}
   let dispatched=false;try{
    if(resolve({...message,elementId:field.elementId})!==e)throw Error('Form target changed.');
    e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();globalThis.FridayCursor?.show({x:r.x+r.width/2,y:r.y+r.height/2,status:'Filling '+(index+1)+' / '+targets.length});
    if(typeof document.elementFromPoint==='function'){let hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);while(hit?.shadowRoot?.elementFromPoint){const next=hit.shadowRoot.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(!next||next===hit)break;hit=next;}if(hit!==e&&!e.contains(hit))throw Error('Form target is covered. No input was sent to this field.');}
    if(field.name==='fill'&&e.value!==field.text){Object.getOwnPropertyDescriptor(e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(e,field.text);dispatched=true;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}
    if(field.name==='select'&&e.value!==field.value){e.value=field.value;dispatched=true;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}
    if(field.name==='check'&&e.checked!==field.checked){if(e.type==='radio'&&!field.checked)throw Error('Choose another radio option.');dispatched=true;e.click();}
    await yieldTask();const matches=e.isConnected&&(field.name==='check'?e.checked===field.checked:e.value===(field.name==='fill'?field.text:field.value));if(!matches)throw Error('Website did not retain the requested field state.');
    if(e.validity?.valid===false){steps.push({index,label:title,status:'invalid',matches:true,changed:dispatched,valid:false,message:e.validationMessage});halted=true;continue;}
    steps.push({index,label:title,status:'verified',matches:true,changed:dispatched,valid:true});
    void chrome.runtime.sendMessage?.({type:'friday-bulk-progress',batchId:message.batchId,documentId,completed:index+1,total:targets.length}).catch(()=>{});
   }catch(error){steps.push({index,label:title,status:dispatched?'uncertain':'not-executed',error:error.message});uncertain=dispatched;halted=true;}
  }
  elements.clear();bulkCancelled.delete(message.batchId);
  return {executed:steps.some(s=>s.changed||s.status==='verified'||s.status==='uncertain'),completed:steps.filter(s=>s.status==='verified').length,total:targets.length,steps,uncertain,partial:steps.some(s=>s.status!=='verified'),submitted:false,notice:'Only field state was checked. No submit action was requested; site scripts may autosave. Do not repeat verified or uncertain steps.'};
 }
 let rootCache;
 const roots=()=>{if(rootCache)return rootCache;const found=[document],seen=new Set(found);for(let i=0;i<found.length;i++)for(const e of found[i].querySelectorAll('*'))if(e.shadowRoot&&!seen.has(e.shadowRoot)&&!e.closest?.('[data-friday-overlay],[data-private],[aria-hidden="true"],input,textarea,select,[contenteditable]')){seen.add(e.shadowRoot);found.push(e.shadowRoot);}return rootCache=found;};
 const queryAll=selector=>roots().flatMap(root=>[...root.querySelectorAll(selector)]).filter(e=>!e.closest?.('[data-friday-overlay]'));
 const safeURL=value=>{try{const u=new URL(value,location.href||location.origin);if(!/^https?:$/.test(u.protocol)||u.username||u.password)return null;for(const key of [...u.searchParams.keys()])if(/token|secret|password|session|auth|code|signature/i.test(key))u.searchParams.delete(key);return u.href;}catch{return null;}};
 const contextKey=e=>{const row=e.closest?.('[data-asin],[data-product-id],[role="row"],tr,article,li');return row?[row.getAttribute('data-asin'),row.getAttribute('data-product-id'),row.innerText?.slice(0,300)].join('|'):'';};
 const googleSheets=location.hostname==='docs.google.com'&&/^\/spreadsheets\/d\//.test(location.pathname);
 const sheetControl=e=>!googleSheets?'':e.id==='t-name-box'?'Name box':e.id==='waffle-rich-text-editor'?'Cell editor':e.matches('#t-formula-bar-input [role="textbox"]')?'Formula bar':'';
 const keyboardTarget=e=>['grid','gridcell','textbox','combobox'].includes(e.getAttribute('role'));
 const visible=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';
 const sensitive=e=>/password|one.?time|otp|credit|debit|card.?number|cc-|cvc|cvv|security.?code|social.?security/i.test([e.type,e.name,e.id,e.autocomplete,e.getAttribute('aria-label')].join(' '));
 const label=e=>{let associated='';if(e.labels?.[0]){const copy=e.labels[0].cloneNode(true);for(const input of copy.querySelectorAll('input,select,textarea,button'))input.remove();associated=copy.textContent;}const referenced=(e.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean).map(id=>document.getElementById(id)?.innerText||'').join(' ').trim();return (e.getAttribute('aria-label')||associated||referenced||sheetControl(e)||e.innerText||e.placeholder||e.name||e.tagName).replace(/\s+/g,' ').trim().slice(0,180);};
 const fingerprint=e=>[e.tagName,e.type,e.getAttribute('role'),label(e),e.getAttribute('href'),contextKey(e)].join('|');
 const risk=e=>{const search=e.form&&/\b(search|find)\b/i.test(label(e))&&(e.form.getAttribute('method')||'get').toLowerCase()==='get'&&!e.form.querySelector('input[type="password"]');const intent=label(e)+' '+(e.getAttribute('href')||'');return !search&&(e.type==='submit'||e.tagName==='BUTTON'&&e.form&&e.type!=='button')||/\b(buy|purchase|pay|order|checkout|publish|post|send|delete|remove|confirm|agree|accept|terms|subscribe|sign.?in|log.?in|connect account)\b|खरीद|भुगतान|प्रकाशित|हटाएं|شراء|دفع|حذف|购买|付款|删除|发布|購入|支払|削除|comprar|pagar|eliminar|publicar|acheter|payer|supprimer|kaufen|bezahlen|löschen/i.test(intent);};
 function resolve(message){
  if(message.documentId!==documentId)throw Error('Page navigated. Read it again; no action ran.');
  const saved=elements.get(message.elementId),e=saved?.e;
  if(!e?.isConnected||!visible(e)||saved.fingerprint!==fingerprint(e)||e.disabled||e.readOnly||e.getAttribute('aria-disabled')==='true'||e.getAttribute('aria-readonly')==='true'||sensitive(e))throw Error('Element changed or is unavailable. Read the page again; no action ran.');
  return e;
 }
 function read(options={}){
  lastReadURL=location.href;
  elements.clear();const items=[];
  const selector='a[href],button,input,textarea,select,[role="button"],[role="menuitem"],[role="option"],[role="tab"],[role="treeitem"],[role="slider"],[role="switch"],[role="checkbox"],[contenteditable="true"],[contenteditable="plaintext-only"],[role="textbox"],[role="combobox"],[role="grid"],[role="gridcell"][tabindex]';
  // Keyboard grids can sit after hundreds of toolbar controls. Reserve room
  // for them without discarding the remaining ordinary form controls.
  const targets=queryAll('[role="grid"],[role="textbox"],[role="combobox"],input[aria-label*="Name box" i]'+(googleSheets?',#t-name-box':'')).slice(0,25);
  const offset=options.offset||0,limit=options.limit||100,search=String(options.query||'').toLowerCase();let total=0;
  const scrollable=search&&options.textMode&&options.textMode!=='full'?[]:queryAll('*').filter(e=>(e.scrollHeight>e.clientHeight+8||e.scrollWidth>e.clientWidth+8)&&/auto|scroll/.test(getComputedStyle(e).overflow+getComputedStyle(e).overflowX+getComputedStyle(e).overflowY)).slice(0,20);
  for(const e of new Set([...targets,...scrollable,...queryAll(selector)])){
   if(!visible(e)||e.disabled||e.getAttribute('aria-disabled')==='true'||sensitive(e)||e.type==='hidden')continue;
   if(search&&!label(e).toLowerCase().includes(search))continue;
   total++;if(total<=offset||items.length>=limit)continue;
   const id='e'+(++serial);elements.set(id,{e,fingerprint:fingerprint(e)});
   items.push({...(options.includeBounds?{bounds:(()=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})()}:{}),elementId:id,tag:e.tagName.toLowerCase(),type:e.type||'',label:label(e),role:e.getAttribute('role')||'',href:e.href?safeURL(e.href):undefined,scrollable:scrollable.includes(e),expanded:e.getAttribute('aria-expanded'),ariaChecked:e.getAttribute('aria-checked'),selected:e.getAttribute('aria-selected'),readOnly:e.readOnly===true||e.getAttribute('aria-readonly')==='true',keyboard:keyboardTarget(e),requiresApproval:risk(e),...(e.tagName==='SELECT'?{options:[...e.options].slice(0,100).map(o=>({value:o.value,label:o.label})),optionsTruncated:e.options.length>100}:{}),...(['checkbox','radio'].includes(e.type)?{checked:e.checked}:{})});
  }
  // Clone and remove inputs/private/hidden regions before collecting text.
  // Read rendered text before cloning so computed visibility is respected.
  const textLimit=options.textMode==='none'?0:options.textMode==='summary'?2000:11000;
  const walkers=textLimit?roots().map(root=>document.createTreeWalker(root===document?document.body:root,NodeFilter.SHOW_TEXT)):[],parts=[];let size=0,node;
  for(const walker of walkers){
  while((node=walker.nextNode())&&size<textLimit){
   const p=node.parentElement;if(!p||p.closest('script,style,noscript,input,textarea,select,[contenteditable], [aria-hidden="true"], [data-private], [data-friday-overlay]')||!visible(p))continue;
   if(search&&!node.textContent.toLowerCase().includes(search))continue;
   const text=node.textContent.replace(/\s+/g,' ').trim();if(text){parts.push(text);size+=text.length;}
  }
  }
  const coverage={textMode:options.textMode||'full',textOmitted:!textLimit,textTruncated:!!textLimit&&size>=textLimit,elementsTruncated:offset+items.length<total,totalElements:total,offset,nextOffset:offset+items.length<total?offset+items.length:null,scrollContainersOmitted:!!(search&&options.textMode&&options.textMode!=='full'),shadowRoots:roots().length-1,notice:'Loaded DOM only; lazy/paginated content and closed shadow roots may be absent.'};
  const range=googleSheets?document.getElementById('t-name-box')?.value||'':'';
  return {documentId,viewport:{width:globalThis.innerWidth||0,height:globalThis.innerHeight||0,scrollX:globalThis.scrollX||0,scrollY:globalThis.scrollY||0,devicePixelRatio:globalThis.devicePixelRatio||1},url:location.origin+location.pathname,title:document.title,coverage,text:parts.join('\n').slice(0,textLimit),elements:items,readyState:document.readyState,...(googleSheets?{spreadsheet:{kind:'google-sheets',selectedRange:/^\$?[A-Z]{1,3}\$?[1-9]\d{0,6}(?::\$?[A-Z]{1,3}\$?[1-9]\d{0,6})?$/.test(range)?range:null,notice:'Name box navigates only. Formula bar and Cell editor edit the selected cell. Commit explicitly and verify; input contents are excluded.'}}:{}),canvas:{present:queryAll('canvas').some(visible),keyboardGrid:items.some(e=>e.role==='grid'),notice:'Canvas pixels are not cell values. A dispatched key is not evidence that a cell was saved.'},validation:queryAll('input:invalid,select:invalid,textarea:invalid').filter(e=>visible(e)&&!sensitive(e)).slice(0,10).map(e=>({label:label(e),message:e.validationMessage})),frames:queryAll('iframe').length,notice:'Input values are excluded. Use frames to target child documents; choose local files manually.'};
 }
 globalThis.FridayBrowserPage={documentId,build,dispose(){chrome.runtime.onMessage.removeListener?.(onMessage);elements.clear();}};
 const observations=globalThis.FridayObservations?.create({queryAll,visible,label,sensitive,documentId,elements,fingerprint,roots,invalidateRoots:()=>{rootCache=null;}});
 const onMessage=(message,_sender,respond)=>{
  if(message.type!=='friday-page')return;
  rootCache=null;
  try{
   if(message.operation==='extract_records'){
    const rows=queryAll(message.rowSelector).filter(e=>visible(e)&&!e.closest('[data-private]')),offset=message.offset||0,limit=message.limit||20,source={url:safeURL(location.href),title:document.title,capturedAt:new Date().toISOString()};
    const publicText=node=>{const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),parts=[];let next,size=0;while((next=walker.nextNode())&&size<2000){const parent=next.parentElement;if(!parent||!visible(parent)||parent.closest('script,style,noscript,input,textarea,select,[contenteditable],[data-private],[aria-hidden="true"]'))continue;const text=next.textContent.trim();parts.push(text);size+=text.length;}return parts.join(' ').slice(0,2000)||null;};
    const values=rows.slice(offset,offset+limit).map((row,index)=>{const result={};for(const field of message.fields){const e=field.selector?row.querySelector(field.selector):row;result[field.name]=!e||!visible(e)||e.closest('[data-private],input,textarea,select,[contenteditable]')||sensitive(e)?null:field.kind==='link'?(e.href||e.closest('a')?.href?safeURL(e.href||e.closest('a')?.href):null):field.kind==='image'?(e.currentSrc||e.src?safeURL(e.currentSrc||e.src):null):publicText(e);}result._sourceURL=source.url;result._sourceRow=offset+index;return result;});respond({ok:true,result:{rows:values,source,totalLoaded:rows.length,nextOffset:offset+values.length<rows.length?offset+values.length:null,partial:true,notice:'Observed loaded rows only. Missing/private fields remain null.'}});return;
   }
   if(['assert_state','wait_for','grid_read'].includes(message.operation)){if(!observations)throw Error('Observation helper is unavailable.');if(message.operation==='wait_for'){observations.wait(message).then(result=>respond({ok:true,result}));return true;}respond({ok:true,result:message.operation==='grid_read'?observations.readGrid(message):observations.result(message.checks)});return;}
   if(message.operation==='cancel-bulk'){bulkCancelled.add(message.batchId);if(bulkCancelled.size>64)bulkCancelled.delete(bulkCancelled.values().next().value);respond({ok:true,result:{cancelled:true}});return;}
   if(message.operation==='prepare-form'){const targets=formTargets(message);respond({ok:true,result:{label:'Fill '+targets.length+' fields · no submission',fields:targets.map(t=>({label:t.label,name:t.field.name,...(t.field.name==='check'?{checked:t.field.checked}:{value:t.field.text??t.field.value})}))}});return;}
   if(message.operation==='fill-form'){
    if(typeof message.batchId!=='string'||message.batchId.length>100)throw Error('Invalid batch identity.');
    const identity=JSON.stringify([message.documentId,message.fields]),prior=bulkRuns.get(message.batchId);if(prior&&prior.identity!==identity)throw Error('Batch identity belongs to a different proposal. No action repeated.');
    if(!prior){const work=fillForm(message);bulkRuns.set(message.batchId,{identity,work});if(bulkRuns.size>32)bulkRuns.delete(bulkRuns.keys().next().value);}
    bulkRuns.get(message.batchId).work.then(result=>respond({ok:true,result:{...result,reused:!!prior}})).catch(error=>respond({ok:false,error:error.message}));return true;
   }
   if(message.operation==='cursor'){globalThis.FridayCursor?.configure(message.enabled);if(message.hide)globalThis.FridayCursor?.hide();else globalThis.FridayCursor?.show(message);respond({ok:true,result:{visualOnly:true}});return;}
   if(message.operation==='overlay-visibility'){
    const overlay=globalThis.FridayDrawingOverlay;
    if(message.hidden&&message.includeMarks&&(!overlay?.inspect().visible||!overlay.inspect().count)){
     throw Error('Draw or restore page annotations before capturing them.');
    }
    globalThis.FridayCursor?.captureMode(message.hidden===true);
    if(!message.includeMarks)overlay?.visibility(message.hidden===true);
    respond({ok:true});return;
   }
   if(message.operation==='drawing-highlight-selection'){
    if(new URL(location.href).href!==message.pageURL)throw Error('The page changed. Select text again.');
    if(!globalThis.FridayDrawingOverlay)throw Error('Page highlights are unavailable. Reload the page and try again.');
    const result=globalThis.FridayDrawingOverlay.highlightSelection(message.selectionText,message.color);
    respond({ok:true,result});return;
   }
   if(['drawing-save-page','drawing-restore-page','drawing-hide-page'].includes(message.operation)){
    if(new URL(location.href).href!==message.pageURL)throw Error('The page changed. Open Page annotations again.');
    const overlay=globalThis.FridayDrawingOverlay;
    if(!overlay)throw Error('Page annotations are unavailable. Reload the page and try again.');
    const eligible=e=>e?.isConnected&&visible(e)&&!sensitive(e)&&!e.closest('[data-private],[aria-hidden="true"], [data-friday-overlay]');
    const describe=e=>eligible(e)?{tag:e.tagName.toLowerCase(),id:(e.id||'').slice(0,160),label:label(e)}:null;
    const findAnchor=anchor=>{
     if(!anchor||!/^[a-z][a-z0-9-]{0,60}$/.test(anchor.tag))return null;
     const selector=anchor.id?anchor.tag+'#'+CSS.escape(anchor.id):anchor.tag;
     const matches=queryAll(selector).filter(e=>eligible(e)&&label(e)===anchor.label);
     return matches.length===1?matches[0]:null;
    };
    let result;
    if(message.operation==='drawing-save-page')result=overlay.snapshot(describe);
    if(message.operation==='drawing-restore-page'){rootCache=null;result=overlay.restore(message.snapshot,findAnchor);}
    if(message.operation==='drawing-hide-page')result=overlay.clear();
    respond({ok:true,result});return;
   }
   if(message.operation==='drawing-clear'){respond({ok:true,result:globalThis.FridayDrawingOverlay?.clear()||{cleared:true}});return;}
   if(message.operation==='drawing-context'){respond({ok:true,result:{documentId,url:location.href,viewport:{width:globalThis.innerWidth||0,height:globalThis.innerHeight||0,scrollX:globalThis.scrollX||0,scrollY:globalThis.scrollY||0,devicePixelRatio:globalThis.devicePixelRatio||1}}});return;}
   if(message.operation==='drawing-set'){if(message.documentId!==documentId||lastReadURL!==location.href)throw Error('Drawing page receipt expired. Read the page again.');if(!globalThis.FridayDrawingOverlay)throw Error('Drawing layer unavailable.');const anchors=new Map();for(const s of message.shapes||[])if(s.elementId)anchors.set(s.elementId,resolve({...message,elementId:s.elementId}));respond({ok:true,result:globalThis.FridayDrawingOverlay.set(message.shapes,id=>anchors.get(id))});return;}
   if(message.operation==='native-permit'){globalThis.FridayCursor?.nativePermit(message);respond({ok:true,result:{prepared:true}});return;}
   if(message.operation==='read'){globalThis.FridayCursor?.show({status:'Reading'});respond({ok:true,result:read(message)});return;}
   if(message.operation==='extract_products'||message.operation==='extract_table'){
    const source={url:safeURL(location.href||location.origin+location.pathname),title:document.title,capturedAt:new Date().toISOString()},offset=message.offset||0,limit=message.limit||50;let rows=[],total=0;
    if(message.operation==='extract_table'){
     const tables=queryAll('table,[role="table"],[role="grid"]').filter(visible),table=tables[message.tableIndex||0];if(!table)throw Error('No accessible table found. Canvas cells cannot be extracted as DOM data.');
     const all=[...table.querySelectorAll('tr,[role="row"]')].filter(visible),header=all.find(row=>row.querySelector('th,[role="columnheader"]'));
     const headers=header?[...header.querySelectorAll('th,[role="columnheader"]')].map((e,i)=>e.innerText.trim()||'Column '+(i+1)):[];
     const data=all.filter(row=>row!==header);total=data.length;
     rows=data.slice(offset,offset+limit).map((row,rowIndex)=>{const record={};[...row.querySelectorAll('td,[role="cell"],[role="gridcell"]')].forEach((e,i)=>{if(!e.querySelector('input,textarea,[contenteditable]')&&!e.closest('[data-private]'))record[(headers[i]||'Column '+(i+1))+' ['+(i+1)+']']=e.innerText.trim().slice(0,4000);});record._sourceURL=source.url;record._sourceRow=offset+rowIndex;return record;});
    }else{
     const cards=[...new Set(queryAll('[data-asin]:not([data-asin=""]),[data-product-id],[itemtype$="/Product"],.product-card,[data-testid="product-card"]'))].filter(e=>visible(e)&&!e.closest('[data-private]'));
     total=cards.length;rows=cards.slice(offset,offset+limit).map(e=>{const text=selector=>e.querySelector(selector)?.textContent?.trim().slice(0,2000)||null;const link=e.querySelector('a[href]'),image=e.querySelector('img');return {productId:e.getAttribute('data-asin')||e.getAttribute('data-product-id')||null,title:text('[itemprop="name"],h2,h3,.product-title,[data-testid="product-title"]')||link?.textContent?.trim().slice(0,2000)||null,price:text('[itemprop="price"],.a-price .a-offscreen,.price,[data-testid="price"]'),rating:text('[itemprop="ratingValue"],.a-icon-alt,[data-testid="rating"]'),url:link?safeURL(link.href):null,image:image?safeURL(image.currentSrc||image.src):null,availability:text('[itemprop="availability"],[data-testid="availability"],.a-color-success'),seller:text('[itemprop="seller"],[data-testid="seller"]'),delivery:text('[data-testid="delivery"]')};});
    }
    respond({ok:true,result:{source,rows,totalLoaded:total,nextOffset:offset+rows.length<total?offset+rows.length:null,partial:true,notice:'Observed loaded DOM only. Missing fields are null. Follow page navigation/scroll then extract again; never claim all pages were collected.'}});return;
   }
   if(message.operation==='scroll'){
    const target=message.elementId?resolve(message):window,horizontal=['left','right'].includes(message.direction),sign=['up','left'].includes(message.direction)?-1:1;
    const before={x:target===window?scrollX:target.scrollLeft,y:target===window?scrollY:target.scrollTop};
    globalThis.FridayCursor?.show({status:'Scrolling',x:innerWidth/2,y:innerHeight/2});
    const distance=sign*(horizontal?(target.clientWidth||innerWidth):(target.clientHeight||innerHeight))*.75,reduce=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches,steps=reduce?1:4;let step=0;
    const move=()=>{target.scrollBy({[horizontal?'left':'top']:distance/steps,behavior:'instant'});if(++step<steps){setTimeout(move,25);return;}elements.clear();respond({ok:true,result:{scrolled:true,before,after:{x:target===window?scrollX:target.scrollLeft,y:target===window?scrollY:target.scrollTop}}});};move();return true;
   }
   if(message.operation==='verify-focus'){
    const target=elements.get(message.elementId)?.e,active=target?.getRootNode?.().activeElement||document.activeElement;
    if(message.documentId!==documentId||!target?.isConnected||sensitive(target)||!visible(target)||target.disabled||target.readOnly||(active!==target&&!target.contains(active)))throw Error('The observed editing target lost focus or changed document. No further text was sent.');
    respond({ok:true,result:{verified:true}});return;
   }
   if(message.operation==='diagnostics'){respond({ok:true,result:globalThis.FridayPageDiagnostics?.()||{errors:[],resources:[],notice:'Diagnostics observer was not installed for earlier page activity.'}});return;}
   if(message.operation==='invalidate'){elements.clear();respond({ok:true});return;}
   const e=resolve(message);
   if(message.operation==='verify-target'){
    const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    if(x<0||y<0||x>=innerWidth||y>=innerHeight)throw Error('Target moved outside the viewport. No input sent.');
    let hit=document.elementFromPoint(x,y);while(hit?.shadowRoot?.elementFromPoint){const next=hit.shadowRoot.elementFromPoint(x,y);if(!next||next===hit)break;hit=next;}
    if(hit!==e&&!e.contains(hit))throw Error('Target is covered by another element. No input sent.');
    const active=e.getRootNode?.().activeElement||document.activeElement;
    if(message.focus&&active!==e&&!e.contains(active))throw Error('Target lost focus. No input sent.');
    globalThis.FridayCursor?.show({x,y,status:message.focus?'Typing':message.action==='hover'?'Reading':'Clicking',pulse:message.action==='click'});
    respond({ok:true,result:{x,y,verified:true}});return;
   }
   if(message.operation==='verify-fill'){respond({ok:true,result:{matches:(e.isContentEditable?e.innerText:e.value)===message.text,valid:e.validity?.valid!==false}});return;}
   if(message.operation==='prepare'){
    if(message.focus){e.focus();const active=e.getRootNode?.().activeElement||document.activeElement;if(active!==e&&!e.contains(active))throw Error('The target field could not take focus. No input sent.');}
    e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();
    globalThis.FridayCursor?.show({x:r.x+r.width/2,y:r.y+r.height/2,status:message.focus?'Typing':'Working',pulse:false});
    respond({ok:true,result:{x:r.x+r.width/2,y:r.y+r.height/2,label:label(e),requiresApproval:risk(e),tag:e.tagName,type:e.type,editable:e.isContentEditable,keyboard:keyboardTarget(e),role:e.getAttribute('role')||'',href:e.tagName==='A'?e.href:null}});return;
   }
   if(message.operation==='invalidate'){elements.clear();respond({ok:true});return;}
   if(message.operation==='click'){
    if(typeof document.elementFromPoint==='function'){
     const box=e.getBoundingClientRect();let hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
     while(hit?.shadowRoot?.elementFromPoint){const next=hit.shadowRoot.elementFromPoint(box.x+box.width/2,box.y+box.height/2);if(!next||next===hit)break;hit=next;}
     if(hit!==e&&!e.contains(hit))throw Error('Click target is covered. Nothing was clicked.');
    }
    const r=e.getBoundingClientRect();globalThis.FridayCursor?.show({x:r.x+r.width/2,y:r.y+r.height/2,status:'Clicking',pulse:true});
    if(e.type==='file')throw Error('Choose files yourself using the website file picker.');
    if(e.tagName==='A'&&e.href&&!/^https?:/.test(e.href))throw Error('Only web links are supported.');
    e.scrollIntoView({block:'center'});e.click();elements.clear();respond({ok:true,result:{clicked:true,label:label(e),notice:'Click dispatched once; read the resulting page to verify completion.'}});return;
   }
   if(message.operation==='hover'){e.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));e.dispatchEvent(new MouseEvent('mouseenter',{bubbles:false}));elements.clear();respond({ok:true,result:{hovered:true,notice:'Synthetic pointer events dispatched; inspect the after snapshot.'}});return;}
   if(message.operation==='check'){
    const custom=['switch','checkbox'].includes(e.getAttribute('role'))&&['true','false'].includes(e.getAttribute('aria-checked')),state=()=>custom?e.getAttribute('aria-checked')==='true':e.checked;
    if(!custom&&!['checkbox','radio'].includes(e.type)||typeof message.checked!=='boolean')throw Error('Not a checkbox/radio/switch.');const changed=state()!==message.checked;
    if(changed){if(e.type==='radio'&&!message.checked)throw Error('Choose another radio option instead.');e.click();}
    const checked=state();elements.clear();respond({ok:true,result:{checked,matches:checked===message.checked,uncertain:changed&&checked!==message.checked,label:label(e)}});return;
   }
   if(message.operation==='select'||message.operation==='fill'){
    if(message.operation==='select'&&e.tagName!=='SELECT')throw Error('This element is not a select field.');
    if(!['INPUT','TEXTAREA','SELECT'].includes(e.tagName)&&!e.isContentEditable)throw Error('This field type is not supported.');
    if(['file','checkbox','radio','submit','button'].includes(e.type))throw Error('Use a suitable field or click action.');
    if(e.tagName==='SELECT'){
     const value=message.operation==='select'?message.value:message.text;
     if(![...e.options].some(o=>o.value===value))throw Error('Select option does not exist.');
     e.value=value;
    }else if(e.isContentEditable){
     e.focus();const selection=getSelection(),range=document.createRange();range.selectNodeContents(e);selection.removeAllRanges();selection.addRange(range);if(!document.execCommand('insertText',false,message.text))throw Error('Editable field rejected text.');
    }else{
     const proto=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
     Object.getOwnPropertyDescriptor(proto,'value').set.call(e,message.text);
    }
    e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));const matches=(e.isContentEditable?e.innerText:e.value)===(message.operation==='select'?message.value:message.text);elements.clear();respond({ok:true,result:{filled:true,matches,label:label(e),notice:'Field changed once; form was not submitted.'}});return;
   }
   throw Error('Unknown page operation.');
  }catch(error){respond({ok:false,error:error.message});}
 };
 chrome.runtime.onMessage.addListener(onMessage);
})();

