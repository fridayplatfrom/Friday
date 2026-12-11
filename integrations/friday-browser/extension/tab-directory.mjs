// Chrome owns the tabs and logins. Friday owns only task references to them.
export function cleanURL(value){try{const u=new URL(value);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.origin+u.pathname:null;}catch{return null;}}
export function tabInfo(tab,protectedTab=false){const value=tab.pendingUrl||tab.url;let route=2166136261;for(const char of String(value||''))route=Math.imul(route^char.charCodeAt(0),16777619)>>>0;return {tabId:tab.id,windowId:tab.windowId,title:String(tab.title||'').slice(0,200),url:cleanURL(value),routeKey:route.toString(16),active:!!tab.active,loading:tab.status==='loading',protected:protectedTab,incognito:!!tab.incognito};}
export function relevantTabs(tabs,query,{activeId,windowId}={}){
 const tokens=(String(query||'').toLowerCase().match(/[\p{L}\p{N}.-]{2,}/gu)||[]).map(t=>t.replace(/^[.-]+|[.-]+$/g,'').replace(/^www\./,''));
 const stop=new Set(['the','this','that','and','for','find','open','search','please','tab','website','www','https','com','with','from','some','help']);
 const useful=tokens.filter(t=>!stop.has(t));
 return tabs.filter(t=>t.url&&!t.protected&&!t.incognito).map(t=>{
  const u=new URL(t.url),host=u.hostname.replace(/^www\./,''),hay=(t.title+' '+host+' '+u.pathname).toLowerCase();
  const matched=useful.filter(token=>hay.includes(token));
  const score=matched.reduce((n,token)=>n+(host.includes(token)?12:3),0)+(t.tabId===activeId?2:0)+(t.windowId===windowId?1:0);
  return {...t,relevance:score,matched:matched.length};
 }).filter(t=>!useful.length||t.matched>0).sort((a,b)=>b.relevance-a.relevance||a.tabId-b.tabId);
}
export class TabDirectory{
 constructor(chrome,isProtected){this.chrome=chrome;this.isProtected=isProtected;this.opening=new Map();}
 async inventory(){return (await this.chrome.tabs.query({})).filter(t=>!t.incognito).map(t=>tabInfo(t,this.isProtected(t.pendingUrl||t.url))).filter(t=>t.url);}
 async context(){const all=await this.inventory();let current;try{current=(await this.chrome.tabs.query({active:true,lastFocusedWindow:true}))[0];}catch{}return {active:current?tabInfo(current,this.isProtected(current.url)):null,tabs:all};}
 async openOrReuse(value,{windowId,isActive=()=>true}={}){
  const target=cleanURL(value);if(!target)throw Error('Unsupported website URL.');
  // Full URL comparison prevents dropping task-relevant searches. Query strings
  // stay local and are not included in discovery results sent to the model.
  const key=new URL(value).href;
  if(this.opening.has(key))return this.opening.get(key);
  const operation=(async()=>{
   const all=await this.chrome.tabs.query({});
   if(!isActive())throw Error('Tab opening was cancelled before dispatch. No tab was created.');
   const requested=new URL(value),root=requested.pathname==='/'&&!requested.search&&!requested.hash;
   const match=all.filter(t=>!t.incognito&&!this.isProtected(t.url)&&([t.pendingUrl,t.url].includes(key)||root&&[t.pendingUrl,t.url].some(u=>{try{return new URL(u).origin===requested.origin;}catch{return false;}}))).sort((a,b)=>Number([b.pendingUrl,b.url].includes(key))-Number([a.pendingUrl,a.url].includes(key))||Number(b.windowId===windowId)-Number(a.windowId===windowId)||Number(b.active)-Number(a.active))[0];
   if(match)return {tab:match,reused:true};
   const tab=await this.chrome.tabs.create({url:value,active:false,...(Number.isInteger(windowId)?{windowId}:{})});return {tab,reused:false};
  })();this.opening.set(key,operation);
  try{return await operation;}finally{this.opening.delete(key);}
 }
}
