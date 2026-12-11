// Bounded concurrency for independent work. Mutations report partial outcomes.
const integer={type:'integer',minimum:0},string={type:'string'};
const request={type:'object',required:['tabId'],additionalProperties:false,properties:{tabId:integer,frameId:integer,query:string,offset:integer,limit:{type:'integer',minimum:1,maximum:100}}};
const field={oneOf:Object.entries({fill:'text',check:'checked',select:'value'}).map(([name,key])=>({type:'object',required:['name','elementId',key],additionalProperties:false,properties:{name:{type:'string',const:name},elementId:string,[key]:key==='checked'?{type:'boolean'}:{type:'string',maxLength:4000}}}))};
const define=(description,properties,required)=>({description,arguments:Object.fromEntries(required.map(k=>[k,k])),parameters:{type:'object',properties,required,additionalProperties:false}});
export const BULK_TOOLS={
 read_many:define('Read up to 8 independent task tabs/frames in one model turn, at most 3 simultaneously. Each item has its own result. No actions or model tabs.',{requests:{type:'array',minItems:1,maxItems:8,items:request}},['requests']),
 open_many:define('Open/reuse up to 8 URLs together, at most 3 simultaneously. Returns a per-URL receipt; never navigates unrelated tabs. Inspect uncertain results before retrying.',{urls:{type:'array',minItems:1,maxItems:8,items:string}},['urls']),
 extract_many:define('Extract products or tables from up to 8 task tabs in one model turn. Saves conversation-owned datasets; returns dataset IDs and partial-coverage summaries.',{requests:{type:'array',minItems:1,maxItems:8,items:{...request,properties:{...request.properties,kind:{type:'string',enum:['products','table']},datasetId:string,tableIndex:integer},required:['tabId','kind']}}},['requests']),
 fill_form:define('Fill up to 20 observed standard fields on one document in one batch under the user action setting. fields contain name fill/check/select and elementId plus text/checked/value. Prevalidates every target, never submits, verifies each update, and stops on uncertainty. Do not use for passwords, payment, canvas grids or dependent controls.',{tabId:integer,documentId:string,frameId:integer,fields:{type:'array',minItems:1,maxItems:20,items:field}},['tabId','documentId','fields'])
};
const exact=(value,required,optional=[])=>value&&typeof value==='object'&&!Array.isArray(value)&&required.every(k=>Object.hasOwn(value,k))&&Object.keys(value).every(k=>required.includes(k)||optional.includes(k));
export function validateBulk(call){
 const a=call.arguments;
 if(call.name==='open_many'){
  if(!Array.isArray(a.urls)||!a.urls.length||a.urls.length>8||new Set(a.urls).size!==a.urls.length)throw Error('Open 1–8 distinct web URLs.');
  const canonical=new Set();for(const value of a.urls){if(typeof value!=='string'||value.length>4000)throw Error('Invalid bulk URL.');const u=new URL(value);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error('Invalid bulk URL.');if(canonical.has(u.href))throw Error('Bulk URLs resolve to the same page.');canonical.add(u.href);}
 }
 if(['read_many','extract_many'].includes(call.name)){
  if(!Array.isArray(a.requests)||!a.requests.length||a.requests.length>8)throw Error('Choose 1–8 independent pages.');const seen=new Set();
  for(const r of a.requests){if(!exact(r,call.name==='read_many'?['tabId']:['tabId','kind'],['frameId','query','offset','limit',...(call.name==='extract_many'?['datasetId','tableIndex']:[])])||!Number.isInteger(r.tabId)||r.tabId<0||r.frameId!==undefined&&(!Number.isInteger(r.frameId)||r.frameId<0))throw Error('Invalid bulk page.');const key=r.tabId+':'+(r.frameId||0);if(seen.has(key))throw Error('Read each tab/frame once per batch.');seen.add(key);
   for(const k of ['offset','tableIndex'])if(r[k]!==undefined&&(!Number.isInteger(r[k])||r[k]<0||r[k]>10000))throw Error('Invalid bulk offset.');if(r.limit!==undefined&&(!Number.isInteger(r.limit)||r.limit<1||r.limit>100))throw Error('Invalid bulk limit.');if(r.query!==undefined&&(typeof r.query!=='string'||r.query.length>1000))throw Error('Invalid bulk query.');if(call.name==='extract_many'&&!['products','table'].includes(r.kind))throw Error('Choose products or table.');if(r.datasetId!==undefined&&(typeof r.datasetId!=='string'||!/^ds-[a-f0-9-]{36}$/.test(r.datasetId)))throw Error('Invalid dataset.');
  }
 }
 if(call.name==='fill_form'){
  if(typeof a.documentId!=='string'||!a.documentId||a.documentId.length>100||!Array.isArray(a.fields)||!a.fields.length||a.fields.length>20)throw Error('Choose 1–20 fields from the same observed document.');const seen=new Set();
  for(const f of a.fields){const key={fill:'text',select:'value',check:'checked'}[f?.name];if(!key||!exact(f,['name','elementId',key])||!/^e\d{1,8}$/.test(f.elementId)||seen.has(f.elementId))throw Error('Invalid or repeated bulk field.');seen.add(f.elementId);if(key==='checked'?typeof f[key]!=='boolean':typeof f[key]!=='string'||f[key].length>4000)throw Error('Invalid bulk field value.');}
  if(a.fields.reduce((n,f)=>n+(f.text?.length||f.value?.length||0),0)>12000)throw Error('Form batch text exceeds 12,000 characters. Split independent sections.');
 }
}
export async function boundedMap(items,run,{concurrency=3,isActive=()=>true,stopOnError=false,onProgress=()=>{}}={}){
 const results=Array(items.length);let next=0,stopped=false,completed=0;
 await Promise.all(Array.from({length:Math.min(concurrency,items.length)},async()=>{while(next<items.length){const index=next++;if(stopped||!isActive()){results[index]={index,status:'not-executed',executed:false};continue;}try{results[index]={index,status:'completed',result:await run(items[index],index)};}catch(error){results[index]={index,status:'failed',error:error.message};if(stopOnError)stopped=true;}completed++;await onProgress({completed,total:items.length});}}));
 return {results,completed:results.filter(r=>r.status==='completed').length,total:items.length,partial:results.some(r=>r.status!=='completed')};
}
