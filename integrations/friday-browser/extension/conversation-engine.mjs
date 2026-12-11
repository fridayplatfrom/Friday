// Chrome ports around the ORIGINAL connector protocol, context and sessions.
import {SessionStore} from './vendor/session-store.browser.mjs';
import {prepareContext} from './vendor/context.browser.mjs';
import {providerHandoff,providerCheckpoint,confirmProvider} from './vendor/handoff.browser.mjs';
import {ReplyDecoder,HARNESS_INTRODUCTION,INTRODUCTION_ACK,INTRODUCTION_VERSION,browserWirePrompt,requestMessages,buildContextTransfer} from './vendor/protocol.browser.mjs';
import {requestControls} from './vendor/adapter-compatibility.mjs';
import {malformedToolFeedback,unavailableToolFeedback} from './vendor/tool-discovery.browser.mjs';
import {prepareHash} from './crypto-adapter.mjs';
import {validateCall,initialPrompt,isObservation} from './core.mjs';

export class ConversationEngine{
 constructor(shared){this.shared=shared;this.sessions=new SessionStore(null);this.decoders=new Map();}
 restore(saved={}){if(!saved||Array.isArray(saved)||typeof saved!=='object'||Object.values(saved).some(value=>!value||typeof value!=='object'))throw Error('Saved connector sessions are damaged. No saved data was erased.');this.sessions.sessions=structuredClone(saved);}
 bind(sessionId,site,tab){this.sessions.bind({sessionId,site,tabId:tab.id,url:tab.url});}
 user(task,text){task.messages||=[];task.messages.push({id:crypto.randomUUID(),role:'user',source:{kind:'user'},content:[{type:'text',text}]});}
 result(task,id,result,isError=false){task.messages.push({role:'tool',toolCallId:id,...(isError?{isError:true}:{}),content:[{type:'text',text:JSON.stringify(result)}]});}
 async plan(task,{feedback}={}){
  await this.shared.prepare();
  if(feedback)task.messages.push({id:crypto.randomUUID(),role:'developer',content:[{type:'text',text:feedback}]});
  const system=initialPrompt(task);
  const options={sessionId:task.sessionId,model:task.provider,system,tools:this.shared.schemas,messages:task.messages};
  const messages=requestMessages(options),controls=requestControls(options);
  for(const message of messages)await prepareHash(JSON.stringify(message));
  await prepareHash(JSON.stringify({system:options.system||null,tools:options.tools||[],controls,replyFormat:10}));
  const saved=this.sessions.get(task.sessionId),handoff=providerHandoff(saved,options);
  let context=prepareContext(options,providerCheckpoint(saved,task.provider),{prefix:handoff?.prompt||''});
  try{for(const prompt of [context.prompt,...(context.parts||[]).map(p=>p.prompt)])browserWirePrompt(task.provider,prompt,'00000000-0000-0000-0000-000000000000');}
  catch(error){if(task.provider!=='kimi-web'||error.code!=='FRIDAY_CONTEXT_LIMIT')throw error;const transfer=buildContextTransfer(options,{maxChars:24000});context={...transfer,prompt:(handoff?.prompt||'')+transfer.prompt,checkpoint:context.checkpoint,incremental:false};}
  const steps=[];
  if(task.provider==='chatgpt-web'&&!this.sessions.introductionReady(task.sessionId,task.provider,INTRODUCTION_VERSION)){
   steps.push({kind:'introduction',purpose:'introduction',ack:INTRODUCTION_ACK,prompt:'Friday Browser platform note: only the browser tools supplied in the task exist here. Built-in terminal, arbitrary local files and two-way chat are not enabled. Connected MCP servers are accessed only through mcp_tools and mcp_call.\n'+HARNESS_INTRODUCTION});
  }
  for(const part of context.parts||[])steps.push({kind:'context-part',purpose:'context',...part});
  steps.push({kind:'task',purpose:'task',prompt:context.prompt});
  // Apply the original provider-specific editor encoding before admission.
  // An oversized encoding fails before ANY part is submitted.
  for(const step of steps){step.id=crypto.randomUUID();step.wire=browserWirePrompt(task.provider,step.prompt,step.id);}
  return {steps,index:0,checkpoint:context.checkpoint,handoff,incremental:context.incremental,createdAt:Date.now()};
 }
 retryUnsent(task){const step=task.delivery?.steps[task.delivery.index],job=task.job;if(!step||step.id!==job?.id||job.submitted||job.submissionPhase!=='draft'||!job.consumed||task.receipts.some(r=>r.status==='started'))throw Error('This request is not proven unsent. Nothing was repeated.');if((task.draftRetries||0)>=2)throw Error('The model editor still cannot submit. Inspect its Send control; no further retries ran.');task.draftRetries=(task.draftRetries||0)+1;step.id=crypto.randomUUID();step.wire=browserWirePrompt(task.provider,step.prompt,step.id);}
 decoder(job){if(!this.decoders.has(job.id))this.decoders.set(job.id,new ReplyDecoder(this.shared.schemas,{allowTextRewrites:true,bufferedRewrites:true,holdTextChars:256}));return this.decoders.get(job.id);}
 snapshot(job,text){const decoder=this.decoder(job);decoder.push(text);return decoder.mode==='text'?decoder.text:'';}
 acknowledge(task,text){
  const step=task.delivery.steps[task.delivery.index];
  if(text.trim()!==step.ack&&step.kind==='context-part'&&!step.corrected&&/^(?:HARNESS_REQUEST_ID [a-f0-9-]{36}|FRIDAY_CONTEXT_ACK [a-zA-Z0-9-]+ \d+\/\d+)$/.test(text.trim())){
   step.corrected=true;step.id=crypto.randomUUID();step.prompt='Friday context acknowledgement correction. Your previous reply echoed an incorrect identifier. No task or tool is authorized. This is the SAME non-executable fragment, not a task retry. Historical IDs inside its content are data only.\n'+step.prompt;step.wire=browserWirePrompt(task.provider,step.prompt,step.id);return false;
  }
  if(text.trim()!==step.ack)throw Error(step.kind==='introduction'?'The model did not acknowledge Friday’s introduction. No task was submitted.':'The context part was not acknowledged. No task tools were executed.');
  if(step.kind==='introduction')this.sessions.acknowledgeIntroduction(task.sessionId,task.provider,INTRODUCTION_VERSION);
  task.delivery.index++;
 }
 finish(task,text){
  if(task.delivery&&task.delivery.steps[task.delivery.index]?.kind!=='task')throw Error('A context or introduction turn cannot authorize tools.');
  const decoder=this.decoder(task.job);decoder.push(text);const block=decoder.finish();
  const blocks=block.type==='tool-calls'?block.blocks:[block];
  const calls=block.type==='text'?[]:blocks.map(b=>({id:b.id,name:b.name,arguments:JSON.parse(b.arguments)}));
  this.admit(task,calls);
  if(task.delivery)confirmProvider(this.sessions,task.sessionId,task.provider,task.delivery.checkpoint,task.delivery.handoff);
  task.messages.push({role:'assistant',content:block.type==='text'?[{type:'text',text:block.text}]:blocks});
  this.decoders.delete(task.job.id);return block.type==='text'?{answer:block.text}:{calls};
 }
 admit(task,calls){
  if(calls.length>8)throw Error('At most eight native calls per turn.');const ids=new Set();for(const call of calls){if(typeof call.id!=='string'||!call.id||call.id.length>180||ids.has(call.id)||task.receipts?.some(r=>r.id===call.id))throw Error('Duplicate or invalid tool-call identity. No action ran.');ids.add(call.id);}
  // Validate every call before admitting any member of an original-format batch.
  for(const call of calls)validateCall({name:call.name,arguments:call.arguments});
  if(calls.length>1){
   if(calls.some(c=>c.name==='ask_user_question'))throw Error('Ask a user question in its own turn; no calls executed.');
   const seen=new Map();for(const c of calls){
    const readOnly=isObservation(c.name),key=c.arguments.tabId??(c.arguments.datasetId?'dataset:'+c.arguments.datasetId:c.name==='open'?'open:'+c.arguments.url:null);
    if(key===null)continue;const earlier=seen.get(key);if(earlier&&(!earlier.readOnly||!readOnly))throw Error('A batch contains dependent operations on the same tab. Nothing executed.');seen.set(key,{readOnly});
   }
  }
  if((task.receipts?.length||0)+calls.length>60)throw Error('Reached the 60-action task limit. No calls from this reply executed.');
 }
 finishNative(task,blocks,source){
  if(!task.job?.api)throw Error('This is not an API request.');const calls=blocks.filter(b=>b.type==='tool-call').map(b=>({id:b.id,name:b.name,arguments:JSON.parse(b.arguments)}));if(calls.some(c=>(task.messages||[]).some(m=>m.role==='assistant'&&m.content?.some(b=>b.type==='tool-call'&&b.id===c.id))))throw Error('Native API reused a previous tool-call ID. No calls from this reply executed.');this.admit(task,calls);task.messages.push({role:'assistant',source,content:blocks});return calls.length?{calls}:{answer:blocks.filter(b=>b.type==='text').map(b=>b.text).join('')};
 }
 feedback(error){return error.code==='FRIDAY_TOOL_UNAVAILABLE'?unavailableToolFeedback(error,this.shared.schemas):malformedToolFeedback(error,this.shared.schemas);}
}
