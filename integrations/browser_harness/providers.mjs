import './extension/provider-catalog.js';
export const PROVIDERS=globalThis.FridayProviderCatalog;
export const SITES=Object.freeze(Object.fromEntries(Object.entries(PROVIDERS).map(([id,p])=>[id,{name:p.name,url:p.url}])));
export function publicProvider(id,health){if(!Object.hasOwn(PROVIDERS,id))throw new Error('Unknown provider.');const p=PROVIDERS[id];return {id,name:p.name,url:p.url,revision:p.revision,experimental:p.experimental,backup:p.backup,capabilities:p.capabilities,...(p.verification?{verification:p.verification}:{}),health:health||{state:'unchecked'}};}
export function safeProviderDOM(dom){
 if(!dom||typeof dom!=='object')return undefined;
 const node=value=>value&&typeof value==='object'?Object.fromEntries(['tag','classes','role','editable','testId'].map(key=>[key,typeof value[key]==='string'?value[key].slice(0,160):''])):null;
 const nodes=(key,limit)=>Array.isArray(dom[key])?dom[key].slice(0,limit).map(node).filter(Boolean):[];
 return {editor:node(dom.editor),editorCharacters:Number.isSafeInteger(dom.editorCharacters)&&dom.editorCharacters>=0?Math.min(dom.editorCharacters,500000):null,editables:nodes('editables',8),responseNodes:nodes('responseNodes',24),sendButtons:nodes('sendButtons',8)};
}
export function providerProbe(input){
 if(!Object.hasOwn(PROVIDERS,input.site))throw new Error('Unknown provider.');const p=PROVIDERS[input.site];
 const page=input.page||{},matched=page.provider===p.id,dom=matched?safeProviderDOM(page.dom):undefined;
 return {state:input.probeStatus==='missing-tab'?'needs-reconnect':input.notOpen?'not-open':!matched?'unavailable':page.hasEditor?page.isGenerating?'busy':'ready':'needs-attention',checkedAt:Date.now(),scopeSession:typeof input.scopeSession==='string'?input.scopeSession.slice(0,200):null,adapterRevision:p.revision,listenerResponded:!!input.page,reportedProvider:Object.hasOwn(PROVIDERS,page.provider)?page.provider:null,editorObserved:page.hasEditor===true,
  ...(dom?{dom}:{}),probeStatus:['no-paired-tab','responded','empty-response','missing-tab','listener-missing','probe-timeout','probe-failed'].includes(input.probeStatus)?input.probeStatus:'unchecked',hasEditor:matched&&page.hasEditor===true,isGenerating:matched&&page.isGenerating===true,scope:input.probeStatus==='missing-tab'?'Saved Chrome tab ID is missing; the saved chat URL may still be open under another ID. The next explicit task uses normal saved-chat recovery.':'Existing paired tab; readiness is not a verified task result'};
}
