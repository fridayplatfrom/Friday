// Hints from committed native messages only. Never skip or cache tool execution.
export const FILE_WORKFLOW_INSTRUCTION='For file work, collect up to eight independent reads or searches into ONE HARNESS_TOOL_CALL array, inspect their results, then batch independent native write/edit calls for distinct files in ONE reply. Harness still validates every call and schedules writes under its existing permissions; batches are not atomic. Never batch dependent edits to the same file, read-after-write verification, or actions that depend on a prior result. Reuse current-version tool schemas. Consult previouslyRead before rereading files: reuse complete supplied contents when still relevant, read only missing sections for excerpts, and reread when a file may have changed. This hint is not a freshness guarantee. Prefer readable multiline source; long minified lines can be truncated by native read/search tools. After a partial failure inspect receipts and repair only unfinished work; never resubmit the whole batch.';
const key=p=>String(p||'').replaceAll('\\','/').toLowerCase();
export function previouslyRead(messages=[]){
 const calls=new Map(),reads=new Map();
 for(const message of messages){
  for(const b of message.role==='assistant'?message.content||[]:[])if(b.type==='tool-call'){
   try{calls.set(b.id,{name:b.name,args:typeof b.arguments==='string'?JSON.parse(b.arguments):b.arguments});}catch{}
  }
  if(message.role!=='tool')continue;
  const call=calls.get(message.toolCallId||message.source?.callId);if(!call)continue;
  const text=(message.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('\n');
  // Shell/program effects cannot be inferred reliably from their prose.
  if(!['read','glob','grep','friday_tools','todo_write','get_goal','create_goal','update_goal','mcp__browser__browser_snapshot','mcp__browser__browser_tabs','mcp__browser__browser_console_messages','mcp__browser__browser_find'].includes(call.name)){reads.clear();continue;}
  if(call.name!=='read'||message.isError||/^Error:/.test(text)||!call.args?.file_path)continue;
  const {file_path:path,offset=1,limit}=call.args;
  reads.set(key(path),{path,offset,...(limit===undefined?{}:{limit}),excerpt:/truncat|pruned|Earlier tool output excerpt/i.test(text),callId:message.toolCallId||message.source?.callId});
 }
 return [...reads.values()].slice(-12);
}
