// This preload and the existing connector run only in Electron's isolated world.
// No bridge token, Node API, or IPC function is exposed to website JavaScript.
const {ipcRenderer}=require('electron');
if(process.isMainFrame&&["chatgpt.com","chat.deepseek.com","gemini.google.com","www.kimi.ai","www.kimi.com","kimi.com","claude.ai","grok.com","chat.qwen.ai","chat.mistral.ai","chat.z.ai","agent.minimax.io","www.meta.ai","meta.ai","copilot.com","copilot.microsoft.com","www.perplexity.ai","perplexity.ai"].includes(location.hostname)){
  const listeners=[];
  const nativeStorage=globalThis.sessionStorage;
  const initial=ipcRenderer.sendSync('friday-receipts',{action:'read'});
  for(const [key,value]of Object.entries(initial||{}))nativeStorage.setItem(key,value);
  const storage={getItem:key=>nativeStorage.getItem(key),setItem:(key,value)=>{
    if(/^(harness-job:|harness-pending-files:|harness-captures:)/.test(key)){
      const result=ipcRenderer.sendSync('friday-receipts',{action:'write',key,value:String(value)});
      if(!result?.ok)throw new Error('Could not persist Friday submission receipt. Nothing was sent.');
    }
    nativeStorage.setItem(key,String(value));
  }};
  Object.defineProperty(globalThis,'sessionStorage',{value:storage});
  globalThis.chrome={runtime:{sendMessage:message=>ipcRenderer.invoke('friday-page-message',message),onMessage:{addListener:fn=>listeners.push(fn)}}};
  globalThis.FridayDesktopFill=async(id,element,text)=>{
    if(!element?.isConnected||!element.isContentEditable||typeof text!=='string')throw Error('Provider editor changed. Nothing submitted.');
    element.focus();
    const range=document.createRange();range.selectNodeContents(element);
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    // A concealed WebContents may not report document focus until the owned
    // host inserts text. The host restores the prior focused view afterward.
    if(!element.isConnected)throw Error('Provider editor changed. Nothing submitted.');
    const targetKey=crypto.randomUUID();element.setAttribute('data-friday-insert-target',targetKey);
    let result;
    try{result=await ipcRenderer.invoke('friday-editor-insert',{id,text,targetKey});}
    finally{if(element.getAttribute('data-friday-insert-target')===targetKey)element.removeAttribute('data-friday-insert-target');}
    if(!result?.ok)throw Error('Provider editor insertion was not admitted. Nothing submitted.');
    return result;
  };
  globalThis.FridayDesktopSubmit=async(id,button)=>{
    if(!button?.isConnected||button.disabled||button.getAttribute('aria-disabled')==='true')throw Error('Send control is unavailable. Nothing was sent.');
    const r=button.getBoundingClientRect();
    const admission=await ipcRenderer.invoke('friday-submit',{id,x:r.x+r.width/2,y:r.y+r.height/2});
    if(!admission?.ok)throw Error('Background submission was not admitted. Nothing was sent.');
    // A disappeared/replaced control after admission is uncertain: never fall
    // back to mouse input, refocus the window, or request a second admission.
    if(!button.isConnected||button.disabled||button.getAttribute('aria-disabled')==='true')throw Error('Send control changed after admission. Inspect the saved chat before retrying.');
    button.click();return {ok:true};
  };
  ipcRenderer.on('friday-command',(_event,{nonce,message})=>{
    let answered=false;
    const respond=result=>{if(!answered){answered=true;ipcRenderer.send('friday-command-result',{nonce,result});}};
    try{for(const listener of listeners)listener(message,{},respond);}catch(error){respond({ok:false,error:error.message});}
  });
  window.addEventListener('DOMContentLoaded',()=>ipcRenderer.send('friday-page-ready'),{once:true});
}
