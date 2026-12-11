import {prepareHash} from './crypto-adapter.mjs';
const normalize=value=>String(value).replace(/\s+/g,' ').trim();
export async function transportFingerprint(job){
 if(job.site!=='chatgpt-web'||!['introduction','context'].includes(job.purpose)&&!/^(?:You are answering one request for a local Harness agent\.|Harness continuation:|FRIDAY MODEL HANDOFF:|Friday connector feedback)/.test(job.prompt))return null;
 return prepareHash(normalize('HARNESS_REQUEST_ID '+job.id+'\n\n'+job.prompt));
}
export function draftBlockReason(journal,probe,{tabId,site}){
 const owned=journal?.[probe?.requestId];
 if(!owned)return 'no-local-receipt';if(owned.site!==site)return 'different-provider';if(owned.tabId!==tabId)return 'changed-tab-id';if(owned.submitted)return 'already-submitted';if(owned.complete)return 'already-completed';if(probe.activeRequestId)return 'listener-still-active';if(probe.state!=='draft')return 'page-receipt-'+String(probe.state||'unknown');if(!probe.sameChat)return 'different-chat';if(!probe.unchanged)return 'draft-changing';if(!/^[a-f0-9]{64}$/.test(probe.fingerprint||'')||probe.fingerprint!==owned.fingerprint)return 'content-mismatch';return null;
}
export function draftReplacement(journal,probe,target){
 if(draftBlockReason(journal,probe,target))return null;
 const owned=journal[probe.requestId];
 return {id:probe.requestId,fingerprint:owned.fingerprint};
}

// Repair missing/old journal metadata only from the current durable job AND
// a matching page receipt. A HARNESS_REQUEST_ID prefix by itself grants nothing.
export async function recoverDraftRecord(journal,probe,job,{tabId,site}){
 if(!job||job.id!==probe?.requestId||job.submitted||journal?.[job.id]?.submitted||journal?.[job.id]?.complete||probe.state!=='draft'||!probe.sameChat||!probe.unchanged||probe.activeRequestId)return null;
 const fingerprint=await transportFingerprint({id:job.id,site,purpose:job.purpose,prompt:job.prompt});
 if(!fingerprint||fingerprint!==probe.fingerprint)return null;
 const record={tabId,site,fingerprint,at:Date.now()};
 return draftReplacement({[job.id]:record},probe,{tabId,site})?record:null;
}
