// Fixed Chrome DevTools commands only. The model cannot submit scripts or CDP.
const bounded=async(promise,label)=>{let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' timed out. Input outcome may be uncertain; do not retry it.')),8000);})]);}finally{clearTimeout(timer);}};
export class NativeInput{
 constructor(chrome,{enabled=()=>true,onProgress=()=>{}}={}){this.chrome=chrome;this.enabled=enabled;this.onProgress=onProgress;this.owners=new Map();}
 exclusive(tabId,operation){if(this.owners.has(tabId))return Promise.reject(Error('Native browser control is busy on this tab. No new action ran.'));const pending=Promise.resolve().then(operation);this.owners.set(tabId,pending);return pending.finally(()=>{if(this.owners.get(tabId)===pending)this.owners.delete(tabId);});}
 async available(){return this.enabled()&&!!this.chrome.debugger&&await this.chrome.permissions.contains({permissions:['debugger']});}
 run(tabId,call,prepared,options={}){return this.exclusive(tabId,()=>this.runOwned(tabId,call,prepared,options));}
 async runOwned(tabId,call,prepared,{isActive=()=>true,validateTarget=async()=>prepared,validateFocus=async()=>{},beforeInput=async()=>{}}={}){
  if(!await this.available())throw Error('Enable advanced browser controls for native keyboard input.');
  if(call.arguments.frameId)throw Error('Native input in child frames is not supported; use the DOM controls there.');
  const keys={Enter:13,Tab:9,Escape:27,ArrowDown:40,ArrowUp:38,ArrowLeft:37,ArrowRight:39,Home:36,End:35,F2:113,Backspace:8,Delete:46,a:65};
  if(call.name==='press'&&!Object.hasOwn(keys,call.arguments.key))throw Error('Unsupported native key.');
  if(call.name==='type'&&(typeof call.arguments.text!=='string'||!call.arguments.text||call.arguments.text.length>1000||/[\u0000-\u001f\u007f]/.test(call.arguments.text)))throw Error('Invalid native typing text.');
  const modifiers=call.arguments.modifiers||[];
  if(!Array.isArray(modifiers)||modifiers.some(m=>!['Control','Shift','Alt'].includes(m))||new Set(modifiers).size!==modifiers.length)throw Error('Unsupported keyboard modifiers.');
  if(!isActive())throw Error('Native action cancelled before attachment. No input sent.');
  const target={tabId};this.onProgress('Attaching');await bounded(this.chrome.debugger.attach(target,'1.3'),'Debugger attachment');
  const send=async(method,params)=>{
   // Release a key/button already pressed even if Stop arrived in between.
   // Every new input still needs the original action to own execution.
   if(method==='Input.insertText'||method==='Input.dispatchKeyEvent'&&params.type==='keyDown')await validateFocus();
   if(!isActive()&&!['keyUp','mouseReleased'].includes(params.type))throw Error('Native action cancelled. No further input sent.');
   await beforeInput(method,params);
   if(!isActive()&&!['keyUp','mouseReleased'].includes(params.type))throw Error('Native action cancelled before dispatch.');
   this.onProgress(method+':'+(params.type||''));return bounded(this.chrome.debugger.sendCommand(target,method,params),method);
  };
  try{
   const {x,y}=await validateTarget();if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0)throw Error('Invalid element position.');
   await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
   const current=await validateTarget();if(Math.abs(current.x-x)>1||Math.abs(current.y-y)>1)throw Error('Target moved before input. No click or text was sent.');
   if(call.name==='hover')return {native:true,hovered:true};
   if(call.name==='click'){
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
   }
   if(call.name==='fill'){
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
    await send('Input.insertText',{text:call.arguments.text});
   }else if(call.name==='type'){
    // Canvas editors often enter editing only after a trusted printable key.
    // insertText alone and Ctrl+A can leave a sheet unchanged or select its grid.
    for(const character of call.arguments.text){
     await send('Input.dispatchKeyEvent',{type:'keyDown',key:character,text:character,unmodifiedText:character});
     await send('Input.dispatchKeyEvent',{type:'keyUp',key:character});
    }
   }else if(call.name==='press'){
    const key=call.arguments.key,code=keys[key],mask=modifiers.reduce((value,m)=>value|{Control:2,Shift:8,Alt:1}[m],0);
    const base={key,code:key==='a'?'KeyA':key,windowsVirtualKeyCode:code,modifiers:mask};
    await send('Input.dispatchKeyEvent',{type:'keyDown',...base,...(key==='Enter'&&!mask?{text:'\r',unmodifiedText:'\r'}:{})});
    await send('Input.dispatchKeyEvent',{type:'keyUp',...base});
   }
   return {native:true,dispatched:true,notice:'Input sent once. The after snapshot determines the visible result.'};
  }finally{this.onProgress('Detaching');await bounded(this.chrome.debugger.detach(target),'Debugger detach').catch(()=>{});}
 }
 screenshot(tabId,options={}){return this.exclusive(tabId,()=>this.screenshotOwned(tabId,options));}
 async screenshotOwned(tabId,{format='jpeg'}={}){
  if(!['jpeg','png'].includes(format))throw Error('Unsupported screenshot format.');
  const target={tabId};await bounded(this.chrome.debugger.attach(target,'1.3'),'Debugger attachment');
  try{const image=await bounded(this.chrome.debugger.sendCommand(target,'Page.captureScreenshot',{format,...(format==='jpeg'?{quality:65}:{})}),'Screenshot capture');return 'data:image/'+format+';base64,'+image.data;}
  finally{await bounded(this.chrome.debugger.detach(target),'Debugger detach').catch(()=>{});}
 }
}
