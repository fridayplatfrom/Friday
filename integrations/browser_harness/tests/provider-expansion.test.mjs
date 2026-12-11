import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {PROVIDERS} from '../providers.mjs';import {websiteURL,SessionStore} from '../session-store.mjs';
import {desktopProviders,siteForURL,providerURL,navigationAllowed} from '../desktop/policy.mjs';import {setupSites,FirstRunSetup} from '../desktop/onboarding.mjs';
import {BrowserAdapter} from '../index.mjs';import {TOOL_PREFIX} from '../protocol.mjs';
const added=['claude-web','grok-web','qwen-web','mistral-web','zai-web','minimax-web','meta-web','copilot-web','perplexity-web'];
const samples={'claude-web':'https://claude.ai/chat/saved','grok-web':'https://grok.com/c/saved','qwen-web':'https://chat.qwen.ai/c/saved','mistral-web':'https://chat.mistral.ai/work/saved','zai-web':'https://chat.z.ai/c/saved','minimax-web':'https://agent.minimax.io/chat/saved','meta-web':'https://www.meta.ai/prompt/saved','copilot-web':'https://copilot.com/chats/saved','perplexity-web':'https://www.perplexity.ai/search/saved'};
const marks=JSON.parse(readFileSync(new URL('../assets/provider-marks.json',import.meta.url),'utf8'));
test('all requested provider platforms are integrated with exact origins, isolated setup choices and local logos',()=>{
 assert.equal(Object.keys(PROVIDERS).length,13);assert.equal(new Set(Object.values(PROVIDERS).map(p=>p.name)).size,13);
 assert.deepEqual(desktopProviders.map(p=>p.id),Object.keys(PROVIDERS));assert.deepEqual(setupSites,Object.keys(PROVIDERS));
 for(const id of added){const p=PROVIDERS[id];assert.ok(p.experimental);assert.equal(p.verification,'awaiting-live-test');assert.ok(marks[id]?.includes('<path')||marks[id]?.includes('<circle'));assert.doesNotMatch(marks[id],/<script|<foreignObject|\son\w+=|(?:href|src)=["']https?:/i);assert.equal(p.capabilities.toolProtocol,true);assert.equal(p.capabilities.fileTransfer,false);assert.equal(p.capabilities.twoWay,false);assert.equal(p.selectors.correlation,'ordered-user-message');assert.ok(p.selectors.users.length);assert.ok(p.selectors.stop.length&&p.selectors.complete.length);}
});
test('manifest and isolated desktop preload cover every exact provider host without wildcards or account access',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../extension/manifest.json',import.meta.url),'utf8'));
 const expected=[...new Set(Object.values(PROVIDERS).flatMap(p=>p.selectors.hosts))];
 assert.deepEqual(manifest.content_scripts[0].matches,expected.map(h=>'https://'+h+'/*'));assert.ok(!manifest.permissions.includes('cookies'));assert.ok(!manifest.permissions.includes('debugger'));
 const preload=readFileSync(new URL('../desktop/provider-preload.cjs',import.meta.url),'utf8');for(const host of expected)assert.ok(preload.includes(JSON.stringify(host)),host);
 const popup=readFileSync(new URL('../extension/popup.html',import.meta.url),'utf8');assert.match(popup,/provider-icons\.js/);
});
test('new saved chat URLs retain identity while stripping credentials, query secrets and foreign hosts',()=>{
 for(const [site,url]of Object.entries(samples)){assert.equal(websiteURL(site,url+'?token=SECRET#fragment'),url);assert.equal(providerURL(url,site),url);assert.equal(siteForURL(url),site);assert.match(new URL(url).pathname,new RegExp(PROVIDERS[site].conversationPath));assert.equal(websiteURL(site,url.replace('https:','http:')),null);assert.equal(websiteURL(site,url.replace('https://','https://user:password@')),null);assert.equal(websiteURL(site,url.replace(new URL(url).hostname,new URL(url).hostname+'.evil.test')),null);}
 assert.equal(siteForURL('https://copilot.microsoft.com/chats/old'),'copilot-web');assert.equal(siteForURL('https://meta.ai/prompt/saved'),'meta-web');
 assert.ok(navigationAllowed('https://accounts.x.ai/sign-in','grok-web'));assert.equal(navigationAllowed('https://accounts.x.ai/sign-in','claude-web'),false);assert.equal(navigationAllowed('https://accounts.x.ai.evil.test/sign-in','grok-web'),false);
 assert.ok(navigationAllowed('https://account.minimax.io/login','minimax-web'));
 assert.equal(navigationAllowed('https://account.minimax.io.evil.test/login','minimax-web'),false);
 assert.equal(navigationAllowed('https://account.minimax.io/login','claude-web'),false);
});
for(const site of added)test(site+': native tool round trip, complete reply and per-provider checkpoint stay scoped',async()=>{
 let calls=0;const bridge={sessions:new SessionStore(),async *request(actual,_prompt,_signal,meta){assert.equal(actual,site);assert.equal(meta.sessionId,'new-'+site);calls++;yield {type:'done',text:calls===1?TOOL_PREFIX+'```json\n'+JSON.stringify({name:'read',arguments:{path:'synthetic.txt'}})+'\n```':'FRIDAY_PROVIDER_START\nVerified fixture result.\nFRIDAY_PROVIDER_END'};}};
 const adapter=new BrowserAdapter(bridge,{introduction:false}),base={sessionId:'new-'+site,model:site,tools:[{name:'read',parameters:{type:'object',properties:{path:{type:'string'}},required:['path']}}],messages:[{id:'human',role:'user',content:[{type:'text',text:'Inspect the authorized synthetic file'}]}]};
 const events=[];for await(const e of adapter.stream(base))events.push(e);const call=events.find(e=>e.type==='block-end').block;assert.equal(call.name,'read');assert.deepEqual(JSON.parse(call.arguments),{path:'synthetic.txt'});
 const next={...base,messages:[...base.messages,{role:'assistant',content:[call]},{role:'tool',toolCallId:call.id,content:[{type:'text',text:'Verified fixture result.'}]}]};
 const reply=[];for await(const e of adapter.stream(next))reply.push(e);assert.equal(calls,2);assert.equal(reply.filter(e=>e.type==='tool-call-delta').length,0);assert.equal(reply.find(e=>e.type==='block-end').block.text,'FRIDAY_PROVIDER_START\nVerified fixture result.\nFRIDAY_PROVIDER_END');assert.ok(bridge.sessions.get(base.sessionId).providerContexts[site]);
});
test('existing users keep setup completion and default provider when all new providers become available',async()=>{
 let saves=0;const state={data:{onboarding:{version:1,status:'completed',defaultProvider:'chatgpt-web',site:'chatgpt-web',providers:{}}},save(){saves++;}};
 const opened=[];const setup=new FirstRunSetup({state,existing:true,open:async site=>opened.push(site),test:async()=>({ok:true})});assert.equal(setup.visible,false);assert.equal(state.data.onboarding.defaultProvider,'chatgpt-web');
 await setup.action({action:'show'});for(const site of added)await setup.action({action:'select',site});assert.deepEqual(opened,added);assert.equal(state.data.onboarding.defaultProvider,'chatgpt-web');assert.equal(state.data.onboarding.status,'completed');assert.ok(saves>0);
});
