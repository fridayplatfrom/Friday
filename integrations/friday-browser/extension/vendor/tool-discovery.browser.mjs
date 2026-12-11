import {createHash} from '../crypto-adapter.mjs';

const catalogVersion=tools=>createHash('sha256').update(JSON.stringify(tools)).digest('hex');
export const DISCOVERY_MAX_CHARS=7000;

// Reassert the scoped discovery entry point even on incremental/repair turns.
// Other schemas are fetched by exact name instead of flooding prunable results.
export function toolBootstrap(tools=[],messages=[],knownSchemaNames=[]) {
  // Cache hints name tools, never grant authority: schemas always come from the
  // CURRENT scoped registry. No model-supplied schema or cross-session cache.
  const used=[];
  for(const message of messages.slice(-16))for(const block of message.content||[]){
    if(block.type!=='tool-call')continue;
    used.push(block.name);
    if(block.name==='friday_tools')try{
      const args=typeof block.arguments==='string'?JSON.parse(block.arguments):block.arguments;
      used.push(...String(args?.query||'').split(/[\s,]+/));
    }catch{}
  }
  const browser=used.some(name=>name?.startsWith('mcp__browser__'));
  const candidates=[...new Set([...used.reverse(),...(browser?['mcp__browser__browser_snapshot','mcp__browser__browser_click','mcp__browser__browser_type','mcp__browser__browser_fill_form','mcp__browser__browser_tabs']:[])])];
  const schemas=[];
  for(const name of candidates){const tool=tools.find(tool=>tool.name===name&&name!=='friday_tools');if(!tool||knownSchemaNames.includes(name))continue;
    if(JSON.stringify([...schemas,tool]).length<=DISCOVERY_MAX_CHARS)schemas.push(tool);
  }
  return {version:catalogVersion(tools),names:tools.map(tool=>tool.name),
    discovery:tools.find(tool=>tool.name==='friday_tools')||null,...(knownSchemaNames.length?{reuseSchemas:tools.filter(t=>knownSchemaNames.includes(t.name)).map(t=>t.name)}:{}),...(schemas.length?{schemas}:{})};
}

// Read the calling agent's registry view each time; never keep a second catalog.
export function registerFridayTools(ctx) {
  return ctx.tools.register({
    name:'friday_tools',
    description:'Read-only discovery when a needed tool schema is missing. Reuse schemas already supplied for the current catalog version; do not rediscover known tools. {} returns a compact directory, not schemas. Use {"query":"exact_tool_name"} for complete schemas, and nextOffset for more pages. Does not execute tools or repair connections.',
    parameters:{type:'object',properties:{query:{type:'string'},offset:{type:'integer',description:'Non-negative page offset; default 0.'},limit:{type:'integer',description:'Page limit from 1 to 100.'}},additionalProperties:false},
    output:{schema:{type:'object',properties:{version:{type:'string'},mode:{type:'string',enum:['directory','schemas']},total:{type:'integer'},offset:{type:'integer'},nextOffset:{oneOf:[{type:'integer'},{type:'null'}]},tools:{type:'array',items:{type:'object',properties:{name:{type:'string'},description:{type:'string'},parameters:{}},required:['name'],additionalProperties:false}}},required:['version','mode','total','offset','nextOffset','tools'],additionalProperties:false},
      render:(_args,value)=>[{type:'text',text:JSON.stringify(value)}]},
    isConcurrencySafe:()=>true,
    async execute(args,exec) {
      exec.signal?.throwIfAborted();
      if(!exec.agent)throw Error('friday_tools requires a native agent session.');
      if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(key=>!['query','offset','limit'].includes(key))||args.query!==undefined&&typeof args.query!=='string'||args.offset!==undefined&&(!Number.isSafeInteger(args.offset)||args.offset<0)||args.limit!==undefined&&(!Number.isSafeInteger(args.limit)||args.limit<1||args.limit>100))throw Error('friday_tools accepts an optional string query, non-negative integer offset and integer limit from 1 to 100.');
      const tools=ctx.tools.schemas(exec.agent)
        .filter(tool=>!ctx.tools.resolveExecution||ctx.tools.resolveExecution(tool.name,exec.agent,false))
        .map(({name,description,parameters})=>({name,...(description===undefined?{}:{description}),parameters}));
      const version=catalogVersion(tools);
      const terms=args.query?.trim().toLowerCase().split(/[\s,]+/).filter(Boolean)||[];
      const exact=tools.filter(tool=>tool.name.toLowerCase()===args.query?.trim().toLowerCase());
      const matches=terms.length?tools.filter(tool=>terms.some(term=>(tool.name+' '+(tool.description||'')).toLowerCase().includes(term))):[];
      // A query such as "glob read grep edit" must surface those exact names
      // before unrelated tools whose descriptions merely contain "read".
      // Stable buckets keep offsets deterministic and preserve every match.
      const named=tool=>terms.includes(tool.name.toLowerCase());
      const selected=terms.length?(exact.length?exact:[...matches.filter(named),...matches.filter(tool=>!named(tool))]):tools.map(({name,description})=>({name,...(description?{description:description.slice(0,48)}:{})}));
      const offset=Math.min(args.offset||0,selected.length),limit=args.limit||(terms.length?8:100);
      const result={version,mode:terms.length?'schemas':'directory',total:selected.length,offset,nextOffset:null,tools:[]};
      for(const tool of selected.slice(offset,offset+limit)){
        result.tools.push(tool);
        result.nextOffset=offset+result.tools.length<selected.length?offset+result.tools.length:null;
        if(JSON.stringify(result).length>DISCOVERY_MAX_CHARS){
          result.tools.pop();
          if(!result.tools.length)throw Error('This tool schema exceeds the discovery page budget; no schema was truncated. Use the native tool catalog to inspect it.');
          result.nextOffset=offset+result.tools.length;break;
        }
      }
      return result;
    },
  });
}

export function unavailableToolFeedback(error,tools) {
  return 'Friday connector feedback — unavailable tool. No calls from that reply were emitted or executed. '+
    'Use the exact current names below and query friday_tools for the needed argument schema. Do not repeat any previously confirmed action. '+
    'You may call friday_tools only if it is listed. Return a corrected HARNESS_TOOL_CALL with a complete json code fence, or explain the blocker in ordinary text. '+
    'A missing browser listener or dependency needs repair; it is not fixed by trying another tool name.\n'+
    JSON.stringify({code:error.code,requestedTool:error.toolName,currentTools:toolBootstrap(tools)});
}

export function malformedToolFeedback(error,tools) {
  return 'Friday connector feedback — this turn failed\n'+error.message+
    '\nHarness executed NOTHING from that reply. Correct the same human task: return HARNESS_TOOL_CALL followed by a json code fence containing one COMPLETE JSON object with ONLY the keys name (a current tool name) and arguments (a JSON object), or an array of up to eight such independent call objects. Do not add id, type, function, tool_calls, or any other wrapper fields. Preserve literal command characters. Do not return the prefix alone or repeat any confirmed action. You may choose another available tool or approach. The current discovery schema and names follow; query friday_tools only if listed for exact arguments if needed. If blocked, explain in ordinary text.\n'+JSON.stringify({currentTools:toolBootstrap(tools)});
}
