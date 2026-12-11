/** Literal editor input only: no submit, navigation, script evaluation or OS focus. */
export async function insertProviderText(page,input,{restoreFocus=()=>{}}={}){
 if(!page?.ready||page.site==='chatgpt-web'||!input||page.assignedJob!==input.id||!input.id||!/^[-a-f0-9]{36}$/i.test(input.targetKey||'')||typeof input.text!=='string'||!input.text.length||input.text.length>200000)throw Error('Unowned or invalid provider editor insertion. Nothing submitted.');
 try{
  page.view.webContents.focus?.();
  // Only our isolated preload can label the selected editor for this job.
  // The literal text is never interpolated into executable code.
  await page.view.webContents.executeJavaScript(`(()=>{const e=document.querySelector('[data-friday-insert-target="${input.targetKey}"]');if(!e?.isConnected||!e.isContentEditable)throw Error('Provider editor changed');e.focus();const r=document.createRange();r.selectNodeContents(e);const s=window.getSelection();s.removeAllRanges();s.addRange(r);if(document.activeElement!==e)throw Error('Provider editor could not focus');})()`);
  await page.view.webContents.insertText(input.text);
 }finally{restoreFocus();}
 return {ok:true};
}
