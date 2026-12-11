import {siteForURL} from './policy.mjs';
export function focusPresentedProvider(page,shown){
 if(!page)return;
 if(!shown){page.inputPresented=false;return;}
 if(!page.inputPresented){page.inputPresented=true;page.view.webContents.focus();}
}
export function providerLoading(page,now=Date.now()){
 if(!page)return {state:'idle',message:'Choose an assistant'};
 if(page.loadError)return {state:'error',message:'Website failed to load. '+page.loadError};
 if(!page.documentLoaded&&page.loadStartedAt&&now-page.loadStartedAt>45000)return {state:'error',message:'The website is taking too long to open. Reload the sign-in page to try again.'};
 if(!page.documentLoaded)return page.hasPresentedDocument?{state:'navigating',message:'Opening the next page…'}:{state:'loading',message:'Loading the provider website…'};
 if(!siteForURL(page.view.webContents.getURL()))return {state:'sign-in',message:'Complete sign-in on the right. Your login stays in this provider’s saved profile.'};
 if(!page.ready)return {state:'initializing',message:'Website opened; connecting Friday…'};
 return {state:'ready',message:'Website loaded. Sign in if requested, then test the connection.'};
}
