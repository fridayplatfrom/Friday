// Text-only DOM construction: model HTML is never inserted into the page.
import {previewURL} from './link-preview.mjs';
export function renderMarkdown(source,document=globalThis.document,options={}){
 const root=document.createElement('div');root.className='answer';const lines=String(source).replace(/\r\n/g,'\n').split('\n');let list=null,code=null;
 const inline=(node,text)=>{
  const pattern=/(!?\[[^\]]*\]\([^\s)]+\)|\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s<>"'`]+)/g;let last=0;
  for(const match of text.matchAll(pattern)){
   node.append(document.createTextNode(text.slice(last,match.index)));const token=match[0];let child;
   if(token.startsWith('**')){child=document.createElement('strong');child.textContent=token.slice(2,-2);}
   else if(token.startsWith('`')){child=document.createElement('code');child.textContent=token.slice(1,-1);}
   else{
    const m=token.match(/^!?\[([^\]]*)\]\((.+)\)$/),label=m?.[1]||token,target=m?.[2]||token,isImage=token.startsWith('![');child=document.createElement('span');child.textContent=label;
    try{const url=new URL(target);if(['https:','http:'].includes(url.protocol)&&!url.username&&!url.password&&(!isImage||previewURL(url.href))){
     child=document.createElement(isImage&&options.onImage?'button':'a');if(child.tagName==='BUTTON')child.type='button';else{child.href=url.href;child.target='_blank';child.rel='noopener noreferrer';child.referrerPolicy='no-referrer';}
     if(isImage){child.className='answer-image';const img=document.createElement('img');img.src=url.href;img.alt=label||'Image';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>{img.hidden=true;};const caption=document.createElement('span');caption.textContent=label||'Open image';caption.className='inline-image-label';child.append(img,caption);if(options.onImage)child.onclick=()=>options.onImage(url.href,label||'Image');}
     else child.textContent=label;
    }}catch{}
   }
   node.append(child);last=match.index+token.length;
  }node.append(document.createTextNode(text.slice(last)));
 };
 for(let i=0;i<lines.length;i++){const line=lines[i];if(line.startsWith('```')){list=null;if(code)code=null;else{const pre=document.createElement('pre');code=document.createElement('code');pre.append(code);root.append(pre);}continue;}if(code){code.append(document.createTextNode(line+'\n'));continue;}if(!line.trim()){list=null;continue;}
  const item=line.match(/^\s*(?:([-*])|(\d+)\.)\s+(.+)$/);if(item){const tag=item[2]?'ol':'ul';if(!list||list.tagName.toLowerCase()!==tag){list=document.createElement(tag);root.append(list);}const li=document.createElement('li');inline(li,item[3]);list.append(li);continue;}list=null;
  if(line.includes('|')&&/^\s*\|?\s*:?-{3,}/.test(lines[i+1]||'')){const table=document.createElement('table'),head=document.createElement('thead'),body=document.createElement('tbody');const cells=text=>text.replace(/^\s*\||\|\s*$/g,'').split('|');const row=(text,tag,parent)=>{const tr=document.createElement('tr');for(const value of cells(text)){const td=document.createElement(tag);inline(td,value.trim());tr.append(td);}parent.append(tr);};row(line,'th',head);i+=2;while(i<lines.length&&lines[i].includes('|')){row(lines[i],'td',body);i++;}i--;table.append(head,body);const wrap=document.createElement('div');wrap.className='table-wrap';wrap.append(table);root.append(wrap);continue;}
  const heading=line.match(/^(#{1,6})\s+(.+)$/),quote=line.match(/^>\s?(.*)$/);const node=document.createElement(heading?'h'+Math.min(heading[1].length+1,6):quote?'blockquote':'p');inline(node,heading?heading[2]:quote?quote[1]:line);root.append(node);
 }return root;
}
export function statusLabel(task){if(!task)return '';if(task.resuming)return 'Checking current page…';if(task.userPaused)return task.phase==='executing'?'Pausing…':'Paused';if(task.phase==='complete')return task.uncertain?'Review needed':'Done';if(task.phase==='stopped')return 'Stopped';if(task.phase==='interrupted')return 'Needs attention';if(task.phase==='approval')return 'Your approval';if(task.phase==='permission')return 'Website access';if(task.phase==='question')return 'Your answer';if(task.job?.offlineAt)return 'Offline · Waiting to reconnect…';if(task.status?.includes('Uploading'))return 'Sending…';if(task.status==='Saving generated image…')return task.status;if(task.imageProgress)return task.imageProgress.percent===null?'Creating image…':'Creating image · '+task.imageProgress.percent+'%';const name=task.pendingCall?.name;if(['read','read_many','extract_many','extract_products','extract_table','tabs','find_tabs','frames','wait','scroll'].includes(name))return 'Reading…';if(['fill','fill_form','type','check','select','press'].includes(name))return 'Filling…';if(['open','open_many','navigate','back','forward','click'].includes(name))return 'Opening…';return task.streaming?'Writing…':'Thinking…';}
