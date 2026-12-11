// A provider can finish loading after its preload's ready notification was
// missed. Both signals share one injection promise per trusted document.
export class ProviderInjection {
 constructor({siteForURL,loadScripts,onReady=()=>{},onFailure=()=>{}}){Object.assign(this,{siteForURL,loadScripts,onReady,onFailure});this.documents=new WeakMap();}
 ensure(page){
  if(this.siteForURL(page.view.webContents.getURL())!==page.site)return Promise.resolve(false);
  if(page.ready)return Promise.resolve(true);
  const generation=page.documentGeneration||0,old=this.documents.get(page);
  if(old?.generation===generation)return old.promise;
  const record={generation};this.documents.set(page,record);
  record.promise=Promise.resolve().then(async()=>{
   try{
    await page.view.webContents.executeJavaScriptInIsolatedWorld(999,this.loadScripts());
    if((page.documentGeneration||0)!==generation||this.siteForURL(page.view.webContents.getURL())!==page.site)return false;
    page.ready=true;this.onReady(page);return true;
   }catch(error){if((page.documentGeneration||0)===generation)this.onFailure(page,error);return false;}
  });
  return record.promise;
 }
}
