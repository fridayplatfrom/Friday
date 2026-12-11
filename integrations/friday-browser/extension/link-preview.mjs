// Preview metadata is display-only. Never execute page markup or send cookies.
export function previewURL(value,base){
 if(typeof value!=='string'||!value.trim())return null;
 try{const u=new URL(value,base),host=u.hostname.toLowerCase().replace(/\.$/,'');
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port&&!['80','443'].includes(u.port))return null;
  if(!host.includes('.')||host==='localhost'||/^[\d.]+$/.test(host)||host.includes(':')||/\.(localhost|local|internal|test|invalid)$/.test(host))return null;
  if(/(?:^|[/.?&=_-])(logout|signout|delete|checkout|unsubscribe|payment|confirm)(?:[/.?&=_-]|$)/i.test(u.pathname+u.search))return null;
  for(const key of u.searchParams.keys())if(/token|secret|password|session|auth|code|signature/i.test(key))return null;
  u.hash='';return u.href;
 }catch{return null;}
}
const decode=text=>String(text||'').replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[a-f\d]+);/gi,part=>{const known={'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>'};if(known[part.toLowerCase()])return known[part.toLowerCase()];const hex=/^&#x/i.test(part),n=parseInt(part.slice(hex?3:2,-1),hex?16:10);return Number.isFinite(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';}).replace(/\s+/g,' ').trim();
export function parsePreview(html,url){
 const meta=new Map();for(const tag of String(html).match(/<meta\b[^>]{0,6000}>/gi)||[]){const attrs={};for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[m[1].toLowerCase()]=decode(m[2]??m[3]??m[4]);const key=(attrs.property||attrs.name||'').toLowerCase();if(key&&attrs.content&&!meta.has(key))meta.set(key,attrs.content);}
 const title=(meta.get('og:title')||meta.get('twitter:title')||decode(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1])||new URL(url).hostname).slice(0,180);
 return {url,title,description:(meta.get('og:description')||meta.get('description')||'').slice(0,300),image:previewURL(meta.get('og:image')||meta.get('twitter:image'),url),site:(meta.get('og:site_name')||new URL(url).hostname.replace(/^www\./,'')).slice(0,80)};
}
export class LinkPreviews{
 constructor(chrome,{fetcher=(...args)=>globalThis.fetch(...args),clock=Date.now}={}){Object.assign(this,{chrome,fetcher,clock});this.cache=new Map();this.pending=new Map();}
 async resolve(value){
  const url=previewURL(value);if(!url)return {url:value,state:'unavailable',reason:'Preview unavailable for this link.'};
  const cached=this.cache.get(url);if(cached&&this.clock()-cached.at<3600000)return cached.data;
  if(this.pending.has(url))return this.pending.get(url);
  if(this.pending.size>=4)return {url,state:'unavailable'};
  const operation=this.load(url).catch(()=>({url,state:'unavailable'})).then(data=>{this.cache.set(url,{at:this.clock(),data});while(this.cache.size>100)this.cache.delete(this.cache.keys().next().value);return data;}).finally(()=>this.pending.delete(url));this.pending.set(url,operation);return operation;
 }
 async load(url){
  const origin=new URL(url).origin+'/*';if(!await this.chrome.permissions.contains({origins:[origin]}))return {url,state:'permission-required'};
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
  try{
   const response=await this.fetcher(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,headers:{Accept:'text/html'}});
   if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))return {url,state:'unavailable'};
   const reader=response.body.getReader(),decoder=new TextDecoder();let html='',size=0;
   try{while(size<262144){const part=await reader.read();if(part.done)break;const remaining=262144-size;size+=part.value.byteLength;html+=decoder.decode(part.value.subarray(0,remaining),{stream:true});if(/<\/head>/i.test(html))break;}}finally{await reader.cancel();}
   return {...parsePreview(html,url),state:'ready'};
  }finally{clearTimeout(timer);}
 }
}
