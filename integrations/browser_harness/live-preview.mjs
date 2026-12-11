// Opt-in development preview, isolated to the workspace's capability URL.
// Reload only on a changed file, never on a timer alone or a failed request.
export function livePreviewScript(initialTag) {
 return `<script data-friday-live-preview>(()=>{
const tags=new Map([[location.pathname,${JSON.stringify(initialTag)}]]);let dirty=false,running=false;
document.addEventListener('input',()=>{dirty=true;},true);
const paths=()=>[location.pathname,...[...document.querySelectorAll('script[src],link[rel="stylesheet"][href]')].map(el=>{try{const u=new URL(el.src||el.href,location.href);return u.origin===location.origin&&u.pathname.startsWith(location.pathname.split('/').slice(0,2).join('/')+'/')?u.pathname:null;}catch{return null;}}).filter(Boolean)];
async function check(){if(running||dirty)return;running=true;try{
for(const path of new Set(paths())){const response=await fetch(path,{method:'HEAD',cache:'no-store'});if(!response.ok)continue;const tag=response.headers.get('etag');if(!tag)continue;
if(tags.has(path)&&tags.get(path)!==tag){const active=document.activeElement;if(!dirty&&!active?.matches?.('input,textarea,select,[contenteditable="true"]'))location.reload();return;}tags.set(path,tag);}
}catch{}finally{running=false;}}
setInterval(check,1500);
})();</script>`;
}
