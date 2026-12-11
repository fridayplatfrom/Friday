// Display-only recovery of prior results carried in the canonical conversation.
// Current execution receipts remain authoritative; nothing here dispatches work.
export function receiptMap(task){
 const receipts=new Map((task.receipts||[]).map(r=>[r.id,r])),calls=new Map();
 for(const message of task.messages||[]){
  if(message.role==='assistant')for(const block of message.content||[])if(block.type==='tool-call')calls.set(block.id,block);
  if(message.role!=='tool'||receipts.has(message.toolCallId))continue;const call=calls.get(message.toolCallId);if(!call)continue;
  const text=(message.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('\n');if(text.length>2*1024*1024)continue;
  try{const result=JSON.parse(text);if(!result||typeof result!=='object')continue;receipts.set(message.toolCallId,{id:message.toolCallId,name:call.name,arguments:typeof call.arguments==='string'?JSON.parse(call.arguments):call.arguments,status:result.uncertain?'uncertain':message.isError?'failed':'recorded',historical:true,result});}catch{}
 }
 return receipts;
}
