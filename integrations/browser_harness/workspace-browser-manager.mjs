import {WorkspacePreview,webTarget,checkTaskOrigin} from './workspace-preview.mjs';
import {WorkspaceBrowserState,workspaceIdentity,argumentDigest,readOnlyBrowserCall,restorableTab} from './workspace-browser-state.mjs';
import {randomUUID} from 'node:crypto';
import {workspaceUploadPaths} from './workspace-upload-paths.mjs';
import {existsSync,readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {inlineBrowserObservation} from './browser-observation.mjs';
import {attachBrowserScreenshot} from './browser-screenshot.mjs';

// Only the single-target native click resolver's exact rejection proves that
// input was never dispatched. Never infer this from page text, evaluation errors,
// multi-field actions, timeouts or truncated logs.
export function clickRejectedBeforeInput(name,args,result){
 if(name!=='browser_click'||!result?.isError||!/^f\d+e\d+$/.test(args.target||''))return false;
 const blocks=result.content||[];if(blocks.length!==1||blocks[0].type!=='text')return false;
 return String(blocks[0].text).trim()===`### Error\nError: Ref ${args.target} not found in the current page snapshot. Try capturing new snapshot.`;
}

// Upstream validates the index before bringToFront; no input or activation
// occurs on this exact rejection. Never infer this from timeouts or page text.
export function tabRejectedBeforeActivation(name,args,result){
 if(name!=='browser_tabs'||args.action!=='select'||!Number.isInteger(args.index)||args.index<0||!result?.isError)return false;
 const blocks=result.content||[];
 return blocks.length===1&&blocks[0].type==='text'&&String(blocks[0].text).trim()===`### Error\nError: Tab ${args.index} not found`;
}

// Current upstream mutations save snapshots to a file instead of including the
// DOM. Make that evidence boundary explicit without adding any browser action.
export function linkedSnapshotNotice(result){
 if(result?.isError)return [];
 if((result.content||[]).some(block=>block.type==='text'&&/^### Snapshot\r?\n```/m.test(block.text||'')))return [];
 return (result.content||[]).some(block=>block.type==='text'&&/^### Snapshot\r?\n- \[Snapshot\]\([^\r\n]+\)\s*$/m.test(block.text||''))?
 [{type:'text',text:'Friday browser observation: the new snapshot is linked as a file, not included above. The action result alone does not verify the new UI. Request browser_snapshot or read the linked snapshot before choosing new refs or reporting a UI assertion. Do not repeat the action to obtain evidence.'}]:[];
}

export class WorkspaceBrowserManager{
 constructor({root,origins,launch,upstream,maxOpen=2,nativeDesktop=false}){Object.assign(this,{root,origins,launch,upstream,maxOpen,nativeDesktop});this.workspaces=new Map();this.lease=null;this.running=false;this.closing=false;}
 workspace(directory){const identity=workspaceIdentity(directory);if(!this.workspaces.has(identity.key)){const state=new WorkspaceBrowserState(this.root,identity);this.workspaces.set(identity.key,{state,context:null,lastUsed:0,preview:new WorkspacePreview(identity.directory,{stateFile:join(state.directory,'preview.json')})});}return this.workspaces.get(identity.key);}
 async restorePreviews(){
  const failures=[];if(!existsSync(this.root))return failures;
  for(const key of readdirSync(this.root)){
   if(!/^[a-f0-9]{64}$/.test(key)||!existsSync(join(this.root,key,'preview.json')))continue;
   try{
   const saved=JSON.parse(readFileSync(join(this.root,key,'preview.json'),'utf8'));
   if(workspaceIdentity(saved.directory).key!==key)throw Error('Preview workspace identity mismatch.');
   await this.workspace(saved.directory).preview.start();
   }catch(error){failures.push({key,code:error.code||'PREVIEW_RECOVERY_FAILED'});}
  }
  return failures;
 }
 async context(workspace,scope=this.lease){
  workspace.lastUsed=Date.now();if(workspace.context)return workspace.proxy;
  const open=[...this.workspaces.values()].filter(w=>w.context&&w!==workspace).sort((a,b)=>a.lastUsed-b.lastUsed);
  while(open.length>=this.maxOpen)await this.closeWorkspace(open.shift());
  const context=await this.launch(workspace.state.profile,workspace,scope);workspace.context=context;workspace.nativeSession=scope?.sessionId;
  const save=()=>{if(workspace.closing||workspace.restoring||workspace.context!==context)return;const tabs=context.pages().map(page=>restorableTab(page.url(),this.origins)).filter(Boolean);if(tabs.length)workspace.state.tabs(tabs,workspace.state.state.activeIndex);};
  const watch=page=>{page.on('framenavigated',()=>{clearTimeout(workspace.timer);workspace.timer=setTimeout(save,150);});page.on('close',()=>{clearTimeout(workspace.timer);workspace.timer=setTimeout(save,150);});};
  context.on('page',watch);context.on('close',()=>{if(workspace.context!==context)return;clearTimeout(workspace.timer);workspace.context=null;const client=workspace.client;workspace.client=null;void client?.close().catch(()=>{});});context.pages().forEach(watch);
  workspace.restoring=true;
  try{
   const saved=this.nativeDesktop?[]:workspace.state.state.tabs.filter(url=>restorableTab(url,this.origins)===url);
   const available=context.pages().slice();for(const url of saved){let page=available.find(p=>p.url()===url);if(page){available.splice(available.indexOf(page),1);continue;}page=await context.newPage();try{await page.goto(url,{waitUntil:'domcontentloaded',timeout:15000});}catch{/* keep saved URL; never resubmit a form */}}
   if(saved.length){for(const page of context.pages())if(page.url()==='about:blank')await page.close();await context.pages()[workspace.state.state.activeIndex]?.bringToFront();}
  }finally{workspace.restoring=false;}
  workspace.proxy=new Proxy(context,{get:(target,key)=>key==='close'?()=>this.closeWorkspace(workspace):typeof target[key]==='function'?target[key].bind(target):target[key]});return workspace.proxy;
 }
 saveTabs(workspace){if(!workspace.context)return;const urls=workspace.context.pages().map(p=>restorableTab(p.url(),this.origins)).filter(Boolean);workspace.state.tabs(urls,workspace.state.state.activeIndex);}
 async inspect(workspace,{tabId,focus=false}={}){
  if(this.running||this.lease||this.inspectFocus){if(focus)throw new Error('A workspace browser action is active.');return {...workspace.state.summary(),busy:true,live:false,tabDetails:[]};}
  if(!workspace.context)return {...workspace.state.summary(),live:false,tabDetails:[]};
  if(focus)this.inspectFocus=true;
  try{
  this.pageIds||=new WeakMap();
  const pages=workspace.context.pages().filter(page=>restorableTab(page.url(),this.origins));
  const tabDetails=await Promise.all(pages.map(async page=>{if(!this.pageIds.has(page))this.pageIds.set(page,randomUUID());let title;try{title=await Promise.race([page.title(),new Promise(resolve=>{const timer=setTimeout(()=>resolve('Browser tab'),800);timer.unref?.();})]);}catch{title='Browser tab';}return {id:this.pageIds.get(page),url:restorableTab(page.url(),this.origins),title};}));
  const index=tabId?tabDetails.findIndex(tab=>tab.id===tabId):Math.min(workspace.state.state.activeIndex,Math.max(0,pages.length-1));
  if(tabId&&index<0)throw new Error('That browser tab has changed. Refresh the tab list; no navigation was performed.');
  if(focus&&pages[index]){await pages[index].bringToFront();workspace.state.state.activeIndex=index;this.saveTabs(workspace);}
  let image=null;if(!focus&&pages[index])try{image='data:image/jpeg;base64,'+(await pages[index].screenshot({type:'jpeg',quality:55,timeout:2500})).toString('base64');}catch{}
  return {...workspace.state.summary(),live:true,tabDetails,selectedTab:tabDetails[index]?.id||null,image};
  }finally{if(focus)this.inspectFocus=false;}
 }
 async closeWorkspace(workspace){if(!workspace.context)return;this.saveTabs(workspace);workspace.closing=true;clearTimeout(workspace.timer);try{await workspace.context.close();}finally{workspace.context=null;workspace.closing=false;}}
 async resetConnection(workspace){
  const context=workspace.context,client=workspace.client;workspace.context=null;workspace.client=null;workspace.proxy=null;clearTimeout(workspace.timer);
  await client?.close().catch(()=>{});await context?.close().catch(()=>{});
 }
 select(input){
  if(this.lease||this.running||this.inspectFocus)throw new Error('A workspace browser action is active.');
  if(typeof input.id!=='string'||!input.id||input.id.length>200||typeof input.sessionId!=='string'||typeof input.tool!=='string'||!/^browser_/.test(input.tool)||!/^([a-f0-9]{64})$/.test(input.digest))throw new Error('Invalid native browser execution scope.');
  if(input.taskId!==undefined&&(typeof input.taskId!=='string'||!input.taskId||input.taskId.length>200))throw Error('Invalid native browser task identity.');
  if(input.inlineImages!==undefined&&typeof input.inlineImages!=='boolean')throw Error('Invalid native browser image capability.');
  const workspace=this.workspace(input.directory);this.lease={...input,workspace};return workspace.state.summary();
 }
 release(id){if(this.lease?.id===id){if(this.running)this.lease.releaseRequested=true;else this.lease=null;}}
 async call(name,args,signal){
  const lease=this.lease;if(!lease||lease.tool!==name||lease.digest!==argumentDigest(args))throw new Error('Browser tool requires its exact native workspace execution scope.');
  if(this.running)throw new Error('Browser execution is already active.');
  const workspace=lease.workspace,write=!readOnlyBrowserCall(name,args);let begun=false,interacting=false,delivery;this.running=true;
  lease.submission=name==='browser_type'&&args.submit===true;
  const started=performance.now(),wallStarted=Date.now();let setupEnd,actionEnd;
  try{
   signal?.throwIfAborted();
   // This validation is independent of the page and runs before ownership,
   // launch, receipt creation or dispatch. An absent action cannot mutate tabs.
   if(name==='browser_tabs'&&!['list','new','close','select'].includes(args?.action))throw new Error('Invalid browser_tabs action: expected list, new, close or select. No browser action was dispatched.');
   let dispatchArgs=args;
   if(['browser_file_upload','browser_drop'].includes(name)&&args.paths!==undefined)dispatchArgs={...args,paths:workspaceUploadPaths(args.paths,workspace.state.state.directory)};
   if((name==='browser_navigate'||name==='browser_tabs'&&args.action==='new')&&args.url){
    const target=name==='browser_tabs'&&args.url==='about:blank'?'about:blank':args.url.startsWith('file:')?await workspace.preview.url(args.url):checkTaskOrigin(webTarget(args.url),this.origins);
    dispatchArgs={...args,url:target};
   }
   if(this.nativeDesktop&&workspace.context&&workspace.nativeSession!==lease.sessionId)await this.closeWorkspace(workspace);
   // Establish ownership before admitting an action. A missing Desktop/listener
   // cannot have executed a tool and must not create an uncertain write receipt.
   if(this.nativeDesktop){if(write)workspace.state.checkBegin(lease);await this.context(workspace);}
   if(write&&!this.nativeDesktop){workspace.state.begin(lease);begun=true;}
   if(!workspace.client)workspace.client=await this.upstream(()=>this.context(workspace),workspace.state.state.directory);
   try{await workspace.context?.fridayInteractionMode?.(true);interacting=true;}
   catch(error){await this.resetConnection(workspace);throw error;}
   signal?.throwIfAborted();
   // Connection/readiness failures above cannot have dispatched this operation.
   // Admit a write only immediately before the original native tool invocation.
   if(write&&!begun){workspace.state.begin(lease);begun=true;}
   setupEnd=performance.now();
   let result=await workspace.client.callTool({name,arguments:dispatchArgs},undefined,{signal,timeout:300000});
   actionEnd=performance.now();
   if(name.startsWith('browser_'))result=await inlineBrowserObservation(result,workspace.state.state.directory);
   if(name==='browser_take_screenshot'&&lease.inlineImages)result=await attachBrowserScreenshot(result,args,workspace.state.state.directory,wallStarted);
   if(name==='browser_close'&&!result.isError)await this.closeWorkspace(workspace);
   if(write){if(!signal?.aborted&&clickRejectedBeforeInput(name,args,result))workspace.state.rejectBeforeInput(lease.id);else if(!signal?.aborted&&tabRejectedBeforeActivation(name,args,result))workspace.state.rejectBeforeInput(lease.id,'native-tab-not-found');else workspace.state.settle(lease.id,!result.isError&&!signal?.aborted);}
   if(!result.isError&&name==='browser_tabs'&&args.action==='select'&&Number.isInteger(args.index))workspace.state.state.activeIndex=args.index;
   if(name==='browser_tabs'&&args.action==='new'&&workspace.context)workspace.state.state.activeIndex=workspace.context.pages().length-1;
   if(name!=='browser_close')this.saveTabs(workspace);
   const status=write?workspace.state.state.actions.find(action=>action.id===lease.id)?.status:'read-only';
   const pending=workspace.state.pending();
   const awaitingAcknowledgement=status==='completed'&&pending.some(action=>action.id===lease.id&&action.status==='completed'&&!action.delivered);
   const needsReview=pending.filter(action=>!(awaitingAcknowledgement&&action.id===lease.id)).length;
   const end=performance.now(),ms=n=>Math.round(n*100)/100;
   delivery={...result,...(signal?.aborted?{isError:true}:{}),content:[...(result.content||[]),...linkedSnapshotNotice(result),{type:'text',text:'Friday workspace browser receipt: '+JSON.stringify({workspace:workspace.state.state.key,actionId:lease.id,status,pending:pending.length,awaitingAcknowledgement,needsReview})},
    {type:'text',text:'Friday browser timing: '+JSON.stringify({setupMs:ms(setupEnd-started),actionMs:ms(actionEnd-setupEnd),observationMs:ms(end-actionEnd),totalMs:ms(end-started)})},
    ...(awaitingAcknowledgement?[{type:'text',text:'Friday receipt timing: captured BEFORE Harness saved this result. With needsReview:0, proceed to the next justified step; no extra tab-list poll is needed. The native acknowledgement barrier still blocks unsafe writes. Do not repeat this action. If needsReview is positive or the next write is blocked, inspect read-only and reconcile the outcome without clearing or replaying it.'}]:[])]};return delivery;
  }catch(error){if(begun)workspace.state.settle(lease.id,false);throw error;}
  finally{try{if(interacting)try{await workspace.context?.fridayInteractionMode?.(false);}catch{await this.resetConnection(workspace);delivery?.content.push({type:'text',text:'Friday Browser connection was reset after this result. The saved action receipt remains authoritative: do not repeat a completed action. Refresh a read-only tab list and snapshot before the next browser operation.'});}}finally{this.running=false;if(lease.releaseRequested&&this.lease===lease)this.lease=null;}}
 }
 async close(){this.closing=true;for(const w of this.workspaces.values()){await this.closeWorkspace(w);await w.client?.close().catch(()=>{});await w.preview?.close();}}
}
