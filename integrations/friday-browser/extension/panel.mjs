import {openLibrary,browserInspector} from './library-ui.mjs';
import {openDrawingEditor,openDrawings} from './drawing-ui.mjs';
import {openPageAnnotations} from './page-annotations-ui.mjs';
import {renderQueue} from './queue-ui.mjs';
import {installUploads} from './uploads-ui.mjs';
import {drawSpace} from './space-ui.mjs';
import {drawWorkflows} from './workflows-ui.mjs';
import {renderRecovery} from './recovery-card.mjs';
import {openMcpSettings} from './mcp-settings.mjs';
import {installHarnessModels,modelIcon} from './harness-models.mjs';
import {renderMarkdown,statusLabel} from './chat-render.mjs';
import {renderChat,imageCard,fileCard,taskAssets} from './chat-cards.mjs';
import {PresentationStore,elapsedTime,patchContent} from './presentation.mjs';
import {dataTable,previewDialog} from './data-table.mjs';
import {openLocalPreview} from './file-preview.mjs';
const presentation=new PresentationStore(chrome.storage.local);await presentation.load();
let state,view='work',lastKey='',lastQuestion='',lastDraft='',sending=false,uploading=false,approving=false,autoTried='',models,refreshSeq=0;
const previews=new Map(),$=id=>document.getElementById(id);
let scrollEpoch=0;const main=document.querySelector('main');main.addEventListener('wheel',()=>{scrollEpoch++;},{passive:true});main.addEventListener('pointerdown',()=>{scrollEpoch++;});
let messageLimit=60,lastConversation=null,restoringScroll=false,streamValue='',streamAt=0,streamTimer,historyRows=[],lastApproval=null;
main.addEventListener('scroll',()=>{if(view==='work')$('jump-latest').hidden=main.scrollHeight-main.scrollTop-main.clientHeight<120;if(view==='work'&&state?.task&&!restoringScroll)presentation.remember('scroll',state.task.id,main.scrollTop);},{passive:true});
$('jump-latest').onclick=()=>{main.scrollTo({top:main.scrollHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});};
const text=(tag,value,cls='')=>{const node=document.createElement(tag);node.textContent=value;node.className=cls;return node;};
async function request(type,data={}){const response=await chrome.runtime.sendMessage({type,...data});if(!response?.ok)throw Error(response?.error||'Friday is unavailable.');return response.result;}
function notice(value){$('notice').hidden=!value;$('notice').textContent=value?.message||value||'';}
function show(next){view=next;document.querySelector('footer').hidden=['space','workflows'].includes(next);if(next!=='work')$('jump-latest').hidden=true;for(const node of document.querySelectorAll('.view'))node.hidden=node.id!==next;for(const b of document.querySelectorAll('nav button'))b.classList.toggle('selected',b.dataset.view===next);}
async function action(fn){try{notice('');await fn();await refresh();}catch(error){notice(error);}}
async function attachDraftFile(id){
 await request('files-attach',{id,prompt:$('prompt').value});
 show('work');
 await refresh();
}
async function preview(id){if(!previews.has(id))previews.set(id,(id.startsWith('file:')?request('files-preview',{id:id.slice(5)}).then(f=>'data:'+f.mime+';base64,'+f.data):request('capture-preview',{id})).catch(error=>{previews.delete(id);throw error;}));while(previews.size>24)previews.delete(previews.keys().next().value);return previews.get(id);}
function addImage(container,id,follow=()=>false){container.append(imageCard({id,name:'Screen selection',subtitle:'Attached'},{preview,onImageLoad:()=>{if(follow())main.scrollTop=main.scrollHeight;}}));}
const linkCache=new Map();
const captureInfoCache=new Map();
function captureInfo(id){if(!captureInfoCache.has(id))captureInfoCache.set(id,request('capture-info',{id}));return captureInfoCache.get(id);}
function linkPreview(url,refresh=false){if(refresh)linkCache.delete(url);if(!linkCache.has(url))linkCache.set(url,request('link-preview',{url,refresh}).catch(()=>({url,state:'unavailable'})));while(linkCache.size>100)linkCache.delete(linkCache.keys().next().value);return linkCache.get(url);}
function renderConversation(container,task,follow=()=>false){
 renderChat(container,task,{preview,captureInfo,editImage:id=>openDrawingEditor(request,{captureId:id,taskId:task.id,attachFile:attachDraftFile}),libraryPreview:previewLibraryFile,attachImage:id=>action(()=>request('attach-capture',{id,prompt:$('prompt').value})),messageLimit:container.id==='timeline'?messageLimit:60,onEarlier:()=>{messageLimit+=60;lastKey='';void refresh();},expanded:presentation.value.expanded,onExpansion:keys=>presentation.set('expanded',keys.slice(-100)),selected:presentation.value.selected||[],onSelection:items=>presentation.set('selected',items),onImageLoad:()=>{if(follow())main.scrollTop=main.scrollHeight;},
  ...(state?.showLinkPreviews!==false?{linkPreview,retryPreview:url=>linkPreview(url,true),allowPreview:async url=>{const allowed=await chrome.permissions.request({origins:[new URL(url).origin+'/*']});if(!allowed)return {url,state:'unavailable'};return linkPreview(url,true);}}:{}),
  filePreview:async file=>{const saved=await request('file-preview',{taskId:task.id,snapshotId:file.snapshotId});const content=dataTable(saved.rows,{title:saved.truncated?'First 1,000 of '+saved.total+' rows':'Saved file data'});previewDialog(saved.filename,content);},
  openDownload:id=>action(()=>request('download-show',{id,taskId:task.id}))});
}
function renderStream(value){streamValue=value;streamAt=Date.now();const following=main.scrollHeight-main.scrollTop-main.clientHeight<100;patchContent($('stream'),renderMarkdown(value.length>30000?value.slice(0,30000)+'\n\nFull reply will appear when complete.':value));if(following)main.scrollTop=main.scrollHeight;}
async function refresh(){
 const sequence=++refreshSeq,next=await request('state');if(sequence!==refreshSeq)return;state=next;const task=state.task,provider=state.providers.find(p=>p.id===state.provider);const spaces=await request('workspaces');if(JSON.stringify(spaces)!==$('workspace-select').dataset.rows){$('workspace-select').replaceChildren(...spaces.map(w=>Object.assign(document.createElement('option'),{value:w.id,textContent:w.name})));$('workspace-select').dataset.rows=JSON.stringify(spaces);}$('workspace-select').value=state.workspaceId||'personal';$('workspace-select').disabled=uploading||!!task&&!['complete','stopped'].includes(task.phase);
 if(lastConversation!==state.conversationId){lastConversation=state.conversationId;messageLimit=60;lastKey='';if(!state.composerDraft)$('prompt').value=presentation.value.drafts[state.conversationId]||'';}
 $('retention-days').value=String(state.retentionDays||0);
 $('show-cursor').checked=state.showCursor!==false;
 $('protect-page').checked=state.protectPage!==false;
 $('ask-before-actions').checked=state.askBeforeActions===true;
 $('show-link-previews').checked=state.showLinkPreviews!==false;
 $('connection-label').replaceChildren(modelIcon(state.provider),document.createTextNode(provider.name+' ⌄'));$('connection-label').setAttribute('aria-label','Select model, current '+provider.name);
 $('pause-task').hidden=!task||!!task.interruptedActionId||['complete','stopped'].includes(task.phase);$('pause-task').textContent=task?.userPaused?'Resume':'Pause';$('pause-task').disabled=!!task?.resuming||!!task?.userPaused&&(task.phase==='executing'||task.uncertain||task.receipts?.some(r=>r.status==='started'));
 renderRecovery($('recovery-card'),task,{inspect:()=>action(()=>request('inspect-current')),resume:()=>action(()=>request('resume-task'))});
 $('welcome').hidden=!!task;$('task-head').hidden=!task;$('stop').hidden=!task||['complete','stopped'].includes(task.phase);const duration=elapsedTime(task?.job?.startedAt),progress=task?.bulkProgress;$('status-text').textContent=statusLabel(task)+(progress&&task?.phase==='executing'?' · '+progress.completed+'/'+progress.total:!['complete','stopped'].includes(task?.phase)&&duration?' · '+duration:'');$('status-dot').classList.toggle('busy',!!task&&!['complete','stopped','interrupted','approval','question','permission'].includes(task.phase));
 $('approval').hidden=task?.phase!=='approval'||!!task?.userPaused;$('approve').disabled=approving||task?.phase!=='approval';$('approve').dataset.callId=task?.phase==='approval'?task.pendingCall?.id||'':'';$('permission').hidden=task?.phase!=='permission';$('resume').hidden=task?.phase!=='interrupted'||!!task?.interruptedActionId;$('resume').textContent=task?.pendingCall?.approved?'Continue approved action':'Reconnect';$('question-card').hidden=task?.phase!=='question';
 $('enable-debugger').setAttribute('aria-pressed',String(!!state.advanced));
 $('connection-detail').textContent=[task?.status||state.modelHealth?.[state.provider]?.message||'No active request.',task?.draftBlock?JSON.stringify(task.draftBlock):''].filter(Boolean).join('\n');
 if(task){
  const key=task.id+':'+(task.messages?.length||task.events.length)+':'+task.events.filter(e=>e.kind==='screenshot').length+':'+(task.receipts||[]).map(r=>r.id+r.status).join(',')+':'+(task.downloads||[]).map(d=>d.id+d.state).join(',')+':'+(task.artifacts||[]).map(f=>f.id).join(',')+':'+(task.imageWarning||'')+':'+state.showLinkPreviews;
  if(key!==lastKey){const first=!lastKey,follow=main.scrollHeight-main.scrollTop-main.clientHeight<100,epoch=scrollEpoch,shouldFollow=()=>follow&&epoch===scrollEpoch&&view==='work';renderConversation($('timeline'),task,shouldFollow);lastKey=key;if(first&&presentation.value.scroll[task.id]!==undefined){restoringScroll=true;main.scrollTop=presentation.value.scroll[task.id];queueMicrotask(()=>{restoringScroll=false;});}else if(follow)queueMicrotask(()=>{if(shouldFollow())main.scrollTop=main.scrollHeight;});}
  if(task.pendingQuestion&&lastQuestion!==task.pendingQuestion.id){
   lastQuestion=task.pendingQuestion.id;$('question-fields').replaceChildren();
   for(const q of task.pendingQuestion.questions){const label=text('label',q.question,'question-label'),input=document.createElement('input');input.required=true;input.maxLength=2000;input.dataset.questionId=q.id;input.setAttribute('aria-label',q.question);label.append(input);$('question-fields').append(label);
    if(q.options?.length){const choices=text('div','','question-options');for(const option of q.options){const button=text('button',option.label);button.type='button';button.onclick=()=>{input.value=option.label;choices.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));};choices.append(button);}$('question-fields').append(choices);}
   }
  }
  if(task.pendingCall){const call=task.pendingCall,verbs={type:'Type this text?',fill:'Fill this field?',click:'Click this?',use_tab:'Use this page?',reload:'Reload this page?',press:'Press this key?',check:'Change this option?',select:'Choose this option?'};
   $('approval-title').textContent=call.name==='fill_form'?'Fill '+call.arguments.fields.length+' fields?':call.name==='screenshot'?(call.arguments.shareWithModel?'Share a screenshot with the model?':'Save a screenshot?'):call.name==='export_dataset'?'Download '+call.arguments.format.toUpperCase()+' file?':verbs[call.name]||'Allow this action?';
   $('approval-element').textContent=call.preview?.label||'';
   $('approval-detail').textContent=call.name==='screenshot'?(call.arguments.shareWithModel?'The captured page will be uploaded to your selected model.':'The image stays in Friday.'):call.name==='export_dataset'?(call.arguments.filename||'Friday-products')+'.'+call.arguments.format:call.arguments.text||call.arguments.value||call.arguments.key||call.arguments.url||'';
   $('approval-detail').hidden=!$('approval-detail').textContent;
   if(lastApproval!==call.id){lastApproval=call.id;$('approval').querySelector('.bulk-review')?.remove();if(call.name==='fill_form'){const review=text('div','','bulk-review');call.arguments.fields.forEach((field,index)=>{const label=text('label',call.preview?.fields?.[index]?.label||'Field '+(index+1)),input=document.createElement('input');input.type=field.name==='check'?'checkbox':'text';if(field.name==='check')input.checked=field.checked;else input.value=field.text??field.value;input.onchange=()=>{const fields=structuredClone(state.task?.pendingCall?.id===call.id?state.task.pendingCall.arguments.fields:call.arguments.fields),key=field.name==='check'?'checked':field.name==='select'?'value':'text';fields[index][key]=field.name==='check'?input.checked:input.value;$('approve').disabled=true;void action(async()=>{await request('amend-form',{callId:call.id,fields});}).finally(()=>{$('approve').disabled=false;});};label.append(input);review.append(label);});$('approval-detail').after(review);}}
  }
  $('permission-site').textContent=(task.permissions||[task.permission]).filter(Boolean).map(url=>new URL(url.replace('/*','/')).hostname).join(', ');
  $('stream').hidden=!task.streaming;if(task.streaming!==streamValue){clearTimeout(streamTimer);if(Date.now()-streamAt>80||!task.streaming)renderStream(task.streaming||'');else streamTimer=setTimeout(()=>{if(state.task?.id===task.id)renderStream(state.task.streaming||'');},80);}
  if(task.uncertain)notice('An action may have run. Check the page before retrying.');
  else if(task.phase==='interrupted'){notice(task.status||'Couldn’t finish this request. Reconnect when ready.');}
 }else{$('timeline').replaceChildren();$('stream').hidden=true;lastKey='';}
 if(state.captureError)notice(state.captureError);
 const draft=state.composerDraft;$('selection-draft').hidden=!draft;
 if(draft&&lastDraft!==draft.id){lastDraft=draft.id;$('selection-content').replaceChildren();if(draft.text)$('selection-content').append(text('blockquote',draft.text));for(const id of draft.assetIds||[])addImage($('selection-content'),id);for(const id of draft.fileIds||[]){const row=document.createElement('div');row.className='attachment-row';const info=await request('files-info',{id});row.append(info.mime.startsWith('image/')?imageCard({id:'file:'+id,name:info.name,subtitle:'Selected file'},{preview}):fileCard(info,{libraryPreview:previewLibraryFile}));const remove=text('button','×','text-button');remove.type='button';remove.setAttribute('aria-label','Remove '+info.name);remove.onclick=()=>action(()=>request('files-detach',{id}));row.append(remove);$('selection-content').append(row);}$('prompt').value=draft.prompt||'';}
 if(!draft)lastDraft='';
 $('send').disabled=sending||uploading;$('send').setAttribute('aria-label',task&&!['complete','stopped'].includes(task.phase)?'Queue task':'Start task');await renderQueue($('queue-list'),{request,onError:notice});$('connection-label').disabled=!!task&&!['complete','stopped'].includes(task.phase);
 if(draft?.autoSend&&autoTried!==draft.id&&!$('send').disabled){autoTried=draft.id;queueMicrotask(()=>void submit());}
}
async function submit(){
 if(sending||uploading)return;sending=true;$('send').disabled=true;
 try{
  notice('');state=await request('state');const draft=state.composerDraft,question=$('prompt').value.trim(),expected={conversationId:state.conversationId,workspaceId:state.workspaceId||'personal',provider:state.provider};if(!question&&!draft?.assetIds?.length&&!draft?.fileIds?.length)throw Error('Add a question.');
  if(state.task&&!['complete','stopped'].includes(state.task.phase)){}
  else if(state.providers.find(p=>p.id===state.provider)?.api){const health=await request('connection-check');if(!health.ready){await models.show();throw Error(health.message);}}
  else if(state.providerTabs[state.provider]){const health=await request('connection-check');if(!health.ready){await models.show();throw Error('Connect your model to continue.');}}
  else if(state.conversationId==='friday-browser'){await models.show();throw Error('Connect a model to continue.');}
  const submissionKey=JSON.stringify([state.conversationId,state.workspaceId,state.provider,question,draft?.assetIds||[],draft?.fileIds||[]]),previous=(await chrome.storage.local.get('fridayPendingSubmission')).fridayPendingSubmission,requestId=previous?.conversationId===state.conversationId&&previous?.question===question&&(!draft||previous?.key===submissionKey)?previous.id:crypto.randomUUID();await chrome.storage.local.set({fridayPendingSubmission:{key:submissionKey,id:requestId,conversationId:state.conversationId,question}});await request('submit',{requestId,expected,prompt:question,consent:true,pageContext:$('consent').checked,automatic:$('automatic').checked,intentId:draft?.id,assetIds:draft?.assetIds||[],fileIds:draft?.fileIds||[]});await chrome.storage.local.remove('fridayPendingSubmission');if(state.conversationId===expected.conversationId){if($('prompt').value.trim()===question)$('prompt').value='';presentation.remember('drafts',expected.conversationId,$('prompt').value);show('work');}
 }catch(error){notice(error);}finally{sending=false;await refresh();}
}
document.querySelectorAll('nav button').forEach(button=>button.addEventListener('click',()=>{if(button.dataset.view==='connect'){void models.show();return;}show(button.dataset.view);if(view==='history')void action(loadHistory);if(view==='space')void action(()=>drawSpace($('space-content'),{request,prompt:()=>$('prompt').value,onBusy:setUploadBusy,onAttach:async()=>{await refresh();show('work');}}));if(view==='workflows')void action(()=>drawWorkflows($('workflows-content'),{request,state,onStart:()=>show('work')}));}));
$('compose').addEventListener('submit',event=>{event.preventDefault();void submit();});
$('prompt').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();$('compose').requestSubmit();}});
$('pause-task').onclick=()=>action(()=>request(state.task?.userPaused?'resume-task':'pause-task'));
$('stop').onclick=()=>action(()=>request('stop'));$('reject').onclick=()=>action(()=>request('stop'));
$('approve').onclick=()=>{const callId=$('approve').dataset.callId;if(approving||!callId)return;void action(async()=>{approving=true;$('approve').disabled=true;try{await request('approve',{callId});}finally{approving=false;}});};
$('grant-site').onclick=()=>{const origins=state.task.permissions||[state.task.permission];const access=chrome.permissions.request({origins});void action(async()=>{if(await access)await request('continue-access');});};
$('resume').onclick=()=>{if(state.task?.pendingCall?.approved){void action(()=>request('resume'));return;}const provider=state.providers.find(p=>p.id===(state.task?.provider||state.provider));if(!provider){notice('Connect a model first.');return;}if(provider.api){void action(()=>request('resume'));return;}const access=chrome.permissions.request({origins:provider.hosts.map(host=>'https://'+host+'/*')});void action(async()=>{if(!await access)throw Error('Allow this model website to reconnect. Nothing was sent.');await request('resume');});};
$('new-chat').onclick=()=>action(async()=>{await request('new-session');lastKey='';lastQuestion='';notice('');show('work');});
$('question-form').onsubmit=event=>{event.preventDefault();const callId=state.task.pendingQuestion.id,answers=[...$('question-fields').querySelectorAll('[data-question-id]')].map(input=>({id:input.dataset.questionId,answer:input.value}));void action(()=>request('answer-question',{callId,answers}));};
$('remove-selection').onclick=()=>action(()=>request('dismiss-draft'));
$('select-screen').onclick=()=>{const source=state.browserContext?.url?state.browserContext:state.lastWebsite;const access=source?.url?chrome.permissions.request({origins:[new URL(source.url).origin+'/*']}):Promise.resolve(false);void action(async()=>{if(!await access)throw Error('Allow this page to select an area.');await request('begin-capture',{prompt:$('prompt').value});});};
let draftTimer;$('prompt').addEventListener('input',()=>{$('prompt').style.height='auto';$('prompt').style.height=Math.min($('prompt').scrollHeight,170)+'px';if(state?.conversationId)presentation.remember('drafts',state.conversationId,$('prompt').value);clearTimeout(draftTimer);draftTimer=setTimeout(()=>{if(state.composerDraft)void request('draft-update',{prompt:$('prompt').value}).catch(()=>{});},250);});
window.addEventListener('pagehide',()=>void presentation.flush().catch(()=>{}));
$('ask-before-actions').onchange=()=>action(()=>request('approval-setting',{enabled:$('ask-before-actions').checked}));
$('protect-page').onchange=()=>action(()=>request('protect-setting',{enabled:$('protect-page').checked}));
$('all-websites').onclick=()=>{const granted=chrome.permissions.request({origins:['https://*/*','http://*/*']});void action(async()=>{if(!await granted)throw Error('Website access was not granted.');$('all-websites').textContent='Task websites allowed';});};
$('mcp-settings').onclick=()=>{ $('controls').hidden=true;void action(()=>openMcpSettings(request));};
$('preferences').onclick=()=>{$('controls').hidden=!$('controls').hidden;};
$('enable-debugger').onclick=()=>action(()=>request('advanced',{enabled:!state.advanced}));
$('show-cursor').onchange=()=>action(()=>request('cursor-setting',{enabled:$('show-cursor').checked}));
$('show-link-previews').onchange=()=>action(async()=>{linkCache.clear();lastKey='';await request('preview-setting',{enabled:$('show-link-previews').checked});});
$('enable-downloads').onclick=()=>{void chrome.permissions.request({permissions:['downloads']});};
async function loadHistory(){
 historyRows=await request('history');renderHistory();
}
function renderHistory(full=false,results=[]){const query=$('history-search').value.trim().toLowerCase();$('history-list').replaceChildren();for(const row of (full?results:historyRows.filter(r=>(r.prompt+' '+(r.provider||'')).toLowerCase().includes(query)))){const entry=text('div','','history-entry'),button=text('button',row.prompt,'history-row'),remove=text('button','×','history-delete');button.type=remove.type='button';remove.setAttribute('aria-label','Delete saved chat '+row.prompt);remove.disabled=state.task?.id===row.id;remove.onclick=()=>{if(confirm('Delete this saved chat? This does not change website logins.'))void action(async()=>{await request('history-delete',{id:row.id});await loadHistory();});};button.onclick=()=>action(async()=>{const saved=await request('read-session',{id:row.id}),resume=text('button','Continue this chat');resume.type='button';resume.onclick=()=>action(async()=>{await request('restore-session',{id:saved.id});lastKey='';show('work');});const history=document.createElement('div');renderConversation(history,saved);$('history-preview').replaceChildren(resume,history);});entry.append(button,remove);$('history-list').append(entry);}}
let historyTimer,historyQuery=0;$('history-search').oninput=()=>{renderHistory();clearTimeout(historyTimer);const sequence=++historyQuery,query=$('history-search').value.trim();if(query.length>=2)historyTimer=setTimeout(async()=>{try{const rows=await request('history-search',{query});if(sequence!==historyQuery)return;const known=new Set(historyRows.map(r=>r.id));historyRows.push(...rows.filter(r=>!known.has(r.id)));renderHistory(true,rows);}catch(error){notice(error);}},200);};
$('retention-days').onchange=()=>{const days=Number($('retention-days').value);if(days&&!confirm('Delete saved chats older than '+days+' days, keeping the current chat?')){$('retention-days').value=String(state.retentionDays||0);return;}void action(()=>request('retention',{days}));};
$('export-diagnostics').onclick=()=>action(async()=>{const report=await request('diagnostics'),url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='Friday-support.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
$('task-assets').onclick=()=>{if(!state.task)return;const task=state.task;previewDialog('Task files',taskAssets(task,{preview,captureInfo,libraryPreview:previewLibraryFile,filePreview:async file=>{const saved=await request('file-preview',{taskId:task.id,snapshotId:file.snapshotId});previewDialog(saved.filename,dataTable(saved.rows,{title:'Saved file data'}));},openDownload:id=>action(()=>request('download-show',{id,taskId:task.id}))}));};
$('preview-local-file').onclick=()=>{const picker=document.createElement('input');picker.type='file';picker.accept='.pdf,.csv,.tsv,.xlsx,.txt,.md,.json,.log';picker.onchange=()=>{if(picker.files[0])void action(()=>openLocalPreview(picker.files[0]));};picker.click();};
$('clear-images').onclick=()=>{if(confirm('Remove all saved image previews? Images in saved chats will become unavailable. Website logins and downloaded files stay unchanged.'))void action(async()=>{await request('media-clear');previews.clear();captureInfoCache.clear();lastKey='';$('history-preview').replaceChildren();});};
chrome.runtime.onMessage.addListener(message=>{if(['friday-state-changed','friday-tabs-changed'].includes(message.type))void refresh().catch(notice);if(message.type==='friday-history-changed'&&view==='history')void loadHistory().catch(notice);});
models=await installHarnessModels({request,onSelect:async()=>{autoTried='';await refresh();}});
const picker=document.createElement('div');picker.className='friday-model-picker';picker.setAttribute('role','menu');picker.setAttribute('aria-label','Choose model');picker.hidden=true;document.body.append(picker);
$('connection-label').onclick=()=>{picker.replaceChildren();for(const provider of state.providers){const button=document.createElement('button');button.type='button';button.className='friday-setup-choice';button.setAttribute('role','menuitem');button.append(modelIcon(provider.id),document.createTextNode(provider.name));button.onclick=()=>{if(provider.api){picker.hidden=true;void action(()=>request('select-provider',{site:provider.id}));return;}const access=chrome.permissions.request({origins:provider.hosts.map(host=>'https://'+host+'/*')});picker.hidden=true;void action(async()=>{if(!await access)throw Error('Allow the model page to connect.');await request('setup',{action:'select',site:provider.id});autoTried='';});};picker.append(button);}picker.hidden=!picker.hidden;};
document.addEventListener('keydown',event=>{if(event.key==='Escape'){picker.hidden=true;$('controls').hidden=true;}});
document.addEventListener('click',event=>{if(!picker.contains(event.target)&&!$('connection-label').contains(event.target))picker.hidden=true;if(!$('controls').contains(event.target)&&!$('preferences').contains(event.target))$('controls').hidden=true;});
new ResizeObserver(()=>document.documentElement.style.setProperty('--composer-height',document.querySelector('footer').getBoundingClientRect().height+'px')).observe(document.querySelector('footer'));
await action(refresh);setInterval(()=>void refresh().catch(notice),20000);
setInterval(()=>{const task=state?.task;if(!task||['complete','stopped'].includes(task.phase))return;const progress=task.bulkProgress,duration=elapsedTime(task.job?.startedAt);$('status-text').textContent=statusLabel(task)+(progress&&task.phase==='executing'?' · '+progress.completed+'/'+progress.total:duration?' · '+duration:'');},1000);


async function previewLibraryFile(file){const value=await request('files-preview',{id:file.id}),blob=new Blob([Uint8Array.from(atob(value.data),c=>c.charCodeAt(0))],{type:value.mime});await openLocalPreview(new File([blob],value.name,{type:value.mime}));}
installUploads({button:$('attach-files'),dropTarget:$('compose'),request,prompt:()=>$('prompt').value,scope:()=>({workspaceId:state?.workspaceId,conversationId:state?.conversationId}),onSaved:refresh,onBusy:setUploadBusy,status:value=>{$('upload-status').hidden=!value;$('upload-status').textContent=value;}});
$('workspace-select').onchange=()=>action(async()=>{await request('workspace-select',{id:$('workspace-select').value});lastDraft='';lastKey='';show('work');});
$('workspace-new').onclick=()=>{const name=globalThis.prompt('Workspace name');if(name)void action(async()=>{const w=await request('workspace-save',{workspace:{name}});await request('workspace-select',{id:w.id});show('work');});};

function setUploadBusy(value){uploading=value;const blocked=!!state?.task&&!['complete','stopped'].includes(state.task.phase);$('workspace-select').disabled=value||blocked;$('workspace-new').disabled=value;$('send').disabled=value||sending;}

$('open-library').onclick=()=>action(()=>openLibrary(request));
$('live-browser').onclick=()=>browserInspector(request,{preview});
$('drawing-studio').onclick=()=>{
 $('controls').hidden=true;
 const {conversationId,task}=state,workspaceId=state.workspaceId||'personal';
 void action(()=>openDrawings(request,{
  workspaceId,taskId:task?.id,attachFile:attachDraftFile,
  sortBy:presentation.value.drawingSort,onSort:value=>presentation.set('drawingSort',value),
  saveDrawings:(ids,folderId)=>request('drawing-save-to-space',{ids,folderId,workspaceId}),
  attachDrawings:async ids=>{
   await request('drawing-attach',{ids,workspaceId,conversationId,prompt:$('prompt').value});
   show('work');
   await refresh();
  }
 }));
};
$('page-annotations').onclick=()=>{
 $('controls').hidden=true;
 void action(()=>openPageAnnotations(request,{preview,attachFile:attachDraftFile}));
};
$('record-workflow').onclick=()=>action(async()=>{await request('workflow-from-task',{});notice('Saved in Tasks. Edit the instructions before using the template.');});
$('save-checkpoint').onclick=()=>action(async()=>{await request('checkpoint-save',{});notice('Checkpoint saved in History. Restoring it does not replay actions.');});
$('handoff-model').onclick=()=>{const body=document.createElement('section'),select=document.createElement('select'),button=text('button','Continue with selected model'),message=text('p','The new model receives the committed conversation and tool results.');select.setAttribute('aria-label','Handoff model');for(const provider of state.providers)select.append(new Option(provider.name,provider.id));select.value=state.provider;body.append(message,select,button);const dialog=previewDialog('Hand off task',body);button.onclick=()=>void action(async()=>{await request('handoff-task',{site:select.value});dialog.close();});};

$('clear-page-drawing').onclick=()=>action(()=>request('drawing-clear-page'));
