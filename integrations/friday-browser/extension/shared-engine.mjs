import {Activity} from './vendor/activity.browser.mjs';
import {registerFridayTools,toolBootstrap,malformedToolFeedback} from './vendor/tool-discovery.browser.mjs';
import {interactionFact,mergeInteraction} from './vendor/interactions.mjs';
import {prepareHash} from './crypto-adapter.mjs';
import {TOOLS,OPTIONAL} from './core.mjs';
const string={type:'string'},integer={type:'integer',minimum:0};
function schema(name,tool){
 if(tool.parameters)return {name,description:tool.description,parameters:tool.parameters};
 if(name==='ask_user_question')return {name,description:tool.description,parameters:{type:'object',properties:{questions:{type:'array',minItems:1,maxItems:3,items:{type:'object',required:['id','question'],properties:{id:string,question:string,header:string,options:{type:'array',items:{type:'object',required:['label'],properties:{label:string,description:string}}}},additionalProperties:false}}},required:['questions'],additionalProperties:false}};
 const properties=Object.fromEntries(Object.keys(tool.arguments).map(key=>[key,key==='tabId'?integer:key==='checked'?{type:'boolean'}:string]));
 for(const key of OPTIONAL[name]||[])properties[key]=['shareWithModel','includeBounds'].includes(key)?{type:'boolean'}:['offset','limit','tableIndex','timeoutMs'].includes(key)?integer:string;
 if(['read','extract_products','extract_table','wait','click','fill','type','check','select','hover','press','scroll'].includes(name))properties.frameId=integer;
 if(name==='press')properties.modifiers={type:'array',maxItems:3,uniqueItems:true,items:{type:'string',enum:['Control','Shift','Alt']}};
 if(name==='find_tabs')properties.offset=integer;
 return {name,description:tool.description,parameters:{type:'object',properties,required:Object.keys(tool.arguments),additionalProperties:false}};
}
export class SharedEngine{
 constructor(getState){
  this.state=getState;this.definition=null;
  this.activity=new Activity({get:id=>this.state().activitySessions?.[id]||null,update:(id,changes)=>{const state=this.state();state.activitySessions||={};state.activitySessions[id]={...state.activitySessions[id],...changes};}});
  registerFridayTools({tools:{register:definition=>{this.definition=definition;return ()=>{};},schemas:()=>this.schemas,resolveExecution:name=>this.schemas.some(t=>t.name===name)}});
 }
 async prepare(){
  this.schemas=Object.entries(TOOLS).filter(([name])=>name!=='friday_tools').map(([name,t])=>schema(name,t));
  this.schemas.push({name:this.definition.name,description:this.definition.description,parameters:this.definition.parameters});
  await prepareHash(this.schemas);await prepareHash([]);return toolBootstrap(this.schemas);
 }
 async discover(args,task){await this.prepare();return this.definition.execute(args,{agent:{id:task.id}});}
 async bootstrap(){await this.prepare();return toolBootstrap(this.schemas);}
 async repair(error){await this.prepare();return malformedToolFeedback(error,this.schemas);}
 fact(task,type,data){
  task.factSeq=(task.factSeq||0)+1;const event={seq:task.factSeq,time:Date.now(),type,data};
  this.activity.native(task.id,event);task.interactions=mergeInteraction(task.interactions||[],interactionFact(event));task.activity=this.activity.snapshot(task.id);return event;
 }
 status(task){this.activity.status(task.id,task.phase,task.status,task.job?.id);task.activity=this.activity.snapshot(task.id);}
}
