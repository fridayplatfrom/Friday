import test from 'node:test';import assert from 'node:assert/strict';
import {providerLoading,focusPresentedProvider} from '../desktop/provider-loading.mjs';
test('the loading screen appears only before the first document; later navigation has no loading state',()=>{
 const page={documentLoaded:false};assert.equal(providerLoading(page).state,'loading');
 page.hasPresentedDocument=true;assert.equal(providerLoading(page).state,'navigating');
});
test('a presented model receives focus once; background models and repeated layout never steal focus',()=>{
 let count=0;const p={view:{webContents:{focus(){count++;}}}};
 focusPresentedProvider(p,false);assert.equal(count,0);
 focusPresentedProvider(p,true);focusPresentedProvider(p,true);assert.equal(count,1);
 focusPresentedProvider(p,false);focusPresentedProvider(p,true);assert.equal(count,2);
});
import {dockBounds} from '../desktop/dock.mjs';import {PROVIDERS} from '../providers.mjs';
import {navigationAllowed} from '../desktop/policy.mjs';
test('observed provider auth redirects are scoped to their own provider',()=>{
 for(const [site,host]of [['mistral-web','auth.mistral.ai'],['grok-web','auth.grok.com'],['qwen-web','auth.qwen.ai']]){
  assert.equal(navigationAllowed('https://'+host+'/login',site),true);
  assert.equal(navigationAllowed('https://'+host+'/login','chatgpt-web'),false);
  assert.equal(navigationAllowed('https://'+host+'.evil.test/login',site),false);
 }
});
test('a stalled provider load becomes an actionable error instead of an endless spinner',()=>{
 const page={loadStartedAt:1000,documentLoaded:false};
 assert.equal(providerLoading(page,40000).state,'loading');
 assert.equal(providerLoading(page,47000).state,'error');
});
test('loading, sign-in and listener readiness remain distinct without exposing authentication URLs',()=>{
 const page={view:{webContents:{getURL:()=> 'https://accounts.google.com/signin?secret=PRIVATE'}}};
 assert.equal(providerLoading(page).state,'loading');page.documentLoaded=true;
 assert.equal(providerLoading(page).state,'sign-in');assert.ok(!JSON.stringify(providerLoading(page)).includes('PRIVATE'));
 page.view.webContents.getURL=()=> 'https://grok.com/';assert.equal(providerLoading(page).state,'initializing');page.ready=true;assert.equal(providerLoading(page).state,'ready');
 page.loadError='ERR_CONNECTION_REFUSED';assert.equal(providerLoading(page).state,'error');
});
test('all registered providers use the existing native dock, while unknown sites and foreign sessions fail',()=>{
 const sessionId='session-11111111-1111-4111-8111-111111111111';
 for(const site of Object.keys(PROVIDERS))assert.ok(dockBounds({sessionId,site,tabId:site,visible:true,x:10,y:10,width:200,height:200},sessionId,1000,800));
 assert.equal(dockBounds({sessionId,site:'evil-web',tabId:'x'},sessionId,1000,800),null);
});
