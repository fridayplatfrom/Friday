import {FILE_CHUNK,FILE_MAX,bytesBase64} from './file-store.mjs';
const interrupted=error=>/file transfer was interrupted|message (?:port|channel) closed|receiving end does not exist|Friday is unavailable/i.test(error?.message||'');
async function retryTransfer(file,operation,status){
 for(let attempt=0;;attempt++){
  try{return await operation();}
  catch(error){
   if(attempt>=2||!interrupted(error))throw error;
   status('Retrying '+file.name+' · '+(attempt+1)+' of 2');
   await new Promise(resolve=>setTimeout(resolve,200*(attempt+1)));
  }
 }
}

export async function uploadFiles(selected,{request,prompt=()=>'',attach=true,folderId='',status=()=>{},scope={}}){
 if(selected.length>100)throw Error('Choose at most one hundred files per batch.');
 if(selected.reduce((n,f)=>n+f.size,0)>128*1024*1024)throw Error('Keep an upload batch below 128 MB.');
 const saved=[];
 for(const file of selected){
  if(!file.size||file.size>FILE_MAX)throw Error('Choose files between 1 byte and 32 MB.');
  const descriptor={id:crypto.randomUUID(),name:file.name,size:file.size,folderId};
  const id=descriptor.id;
  let record;
  try{
   record=await retryTransfer(file,async()=>{
    const existing=await request('files-begin',{file:descriptor,workspaceId:scope.workspaceId});
    if(existing.file)return existing.file;
    for(let index=existing.next,offset=existing.received;offset<file.size;index++){
     const bytes=new Uint8Array(await file.slice(offset,offset+FILE_CHUNK).arrayBuffer());
     await request('files-chunk',{id,index,data:bytesBase64(bytes),workspaceId:scope.workspaceId});
     offset+=bytes.length;
     status('Saving '+file.name+' · '+Math.round(offset/file.size*100)+'%');
    }
    return request('files-finish',{id,workspaceId:scope.workspaceId});
   },status);
  }catch(error){
   await request('files-abort',{id,workspaceId:scope.workspaceId}).catch(()=>{});
   const retained=saved.length?' '+saved.length+(saved.length===1?' earlier file is saved.':' earlier files are saved.'):'';
   throw Error('Couldn’t save '+file.name+'. '+(interrupted(error)?'Choose this file again.':error.message)+retained);
  }
  saved.push(record);
  if(attach&&saved.length<=8){
   const text=prompt();
   try{
    await retryTransfer(file,()=>request('files-attach',{id:record.id,prompt:text,conversationId:scope.conversationId}),status);
   }catch(error){throw Error(file.name+' is saved in Space. Attach it from there. '+error.message);}
  }
 }
 status('');
 return saved;
}
export function installUploads({button,dropTarget,request,prompt,scope=()=>({}),onSaved=()=>{},onBusy=()=>{},status=()=>{}}){
 const picker=document.createElement('input');picker.type='file';picker.multiple=true;picker.hidden=true;picker.setAttribute('aria-label','Choose attachments');document.body.append(picker);let busy=false;
 const take=async files=>{if(busy)throw Error('Files are still being saved.');busy=true;onBusy(true);try{const saved=await uploadFiles([...files],{request,prompt,status,scope:scope()});await onSaved(saved);}finally{busy=false;onBusy(false);status('');picker.value='';}};
 button.onclick=()=>picker.click();picker.onchange=()=>void take(picker.files).catch(e=>status(e.message));
 dropTarget.addEventListener('dragover',event=>{if([...event.dataTransfer.types].includes('Files')){event.preventDefault();dropTarget.classList.add('file-dragover');}});dropTarget.addEventListener('dragleave',()=>dropTarget.classList.remove('file-dragover'));dropTarget.addEventListener('drop',event=>{if(!event.dataTransfer.files.length)return;event.preventDefault();dropTarget.classList.remove('file-dragover');void take(event.dataTransfer.files).catch(e=>status(e.message));});dropTarget.addEventListener('paste',event=>{if(!event.clipboardData.files.length)return;event.preventDefault();void take(event.clipboardData.files).catch(e=>status(e.message));});return {take,picker};
}
