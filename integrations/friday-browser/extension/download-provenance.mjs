import {boundedMap} from './bulk.mjs';

export function downloadState(item){
 if(!item||item.incognito)return 'unavailable';
 if(item.state==='complete'&&item.exists===false)return 'unavailable';
 return ['in_progress','interrupted','complete'].includes(item.state)?item.state:null;
}

// A saved Chrome ID is the ownership boundary. Status recovery never searches
// by filename, scans browser history, or starts a download.
export async function refreshDownloadRecords(chrome,records){
 if(!records.length||!chrome.downloads?.search||!await chrome.permissions.contains({permissions:['downloads']}))return records;
 const {results}=await boundedMap(records,async record=>{
  if(!Number.isInteger(record.id))return record;
  const [item]=await chrome.downloads.search({id:record.id});
  const state=downloadState(item)||record.state;
  const name=(!item?.incognito&&item?.filename?.split(/[\\/]/).at(-1))||record.name;
  return state===record.state&&name===record.name?record:{...record,state,name};
 });
 return results.map((row,index)=>row.status==='completed'?row.result:records[index]);
}

// A matching CDN/download origin alone does not establish task ownership.
export function attributeDownload(item,task){
 if(!task||item.incognito)return null;
 const started=Date.parse(item.startTime||'');
 const last=[...(task.receipts||[])].reverse().find(r=>['click','press'].includes(r.name)&&['started','completed','uncertain'].includes(r.status)&&r.at);
 if(!last||!Number.isFinite(started)||started<last.at||started-last.at>15000)return null;
 const source=(task.tabBindings||[]).find(t=>t.tabId===last.arguments?.tabId);
 if(!source||!item.referrer)return null;
 try{const page=new URL(source.url),ref=new URL(item.referrer);if(page.origin!==ref.origin||page.pathname!==ref.pathname)return null;}catch{return null;}
 return {callId:last.id,tabId:source.tabId,confidence:'referrer-and-action',notice:'Attributed by page referrer and recent action; download contents are not imported.'};
}
