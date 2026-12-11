// Detect a narrow, tool-free readiness acknowledgement, not semantic completion
// in general. Never reissue the task or infer that an uncertain action failed.
export function taskNotStarted(text,options){
 if(options.purpose||!options.tools?.length||options.toolChoice==='none'||options.toolChoice?.kind==='none')return false;
 if(text.trim().length>=256||!/^(?:(?:i['’]m|i am)\s+(?:ready\s+to|inspecting|checking|starting|preparing|beginning|going\s+to|working\s+on)|i['’]ll\s+(?:inspect|check|read|review|start|prepare|begin|build|implement|fix|update|write))\b[^\n]*$/i.test(text.trim()))return false;
 const messages=options.messages||[];
 let index=-1;
 for(let i=messages.length-1;i>=0;i--)if(messages[i].role==='user'&&(!messages[i].source||['user','external-user'].includes(messages[i].source.kind))){index=i;break;}
 if(index<0)return false;
 const task=(messages[index].content||[]).filter(b=>b.type==='text').map(b=>b.text).join('\n').trim();
 if(!/^(?:phase\s+\d+\s*:\s*)?(?:please\s+)?(?:build|implement|create|fix|edit|write|proceed|continue)\b/i.test(task)||/^(?:please\s+)?(?:continue|proceed)\s+(?:explaining|describing|discussing|without tools)\b/i.test(task))return false;
 return !messages.slice(index+1).some(m=>m.role==='tool'||m.role==='assistant'&&m.content?.some(b=>b.type==='tool-call'));
}
