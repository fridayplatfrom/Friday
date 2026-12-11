import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EventEmitter} from 'node:events';
import {WorkspaceBrowserState,workspaceIdentity,argumentDigest,restorableTab} from '../workspace-browser-state.mjs';
import {WorkspaceBrowserManager} from '../workspace-browser-manager.mjs';
import {installWorkspaceBrowser} from '../workspace-browser-control.mjs';
import {upstreamConnection} from '../workspace-browser-upstream.mjs';
import {workspaceBrowserProfile} from '../workspace-browser-config.mjs';
function fixture(t){const root=mkdtempSync(join(tmpdir(),'friday-workspace-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const a=join(root,'a'),b=join(root,'b');mkdirSync(a);mkdirSync(b);return {root,a,b};}
const call=(directory,id='native-1',tool='browser_click',args={ref:'x'})=>({directory,id,sessionId:'native-session',tool,digest:argumentDigest(args)});

test('identical submitted text in one native task cannot execute twice under different call IDs, including after reload',async t=>{
 const {root,a}=fixture(t);let dispatched=0;const args={target:'search',text:'school bags',submit:true};
 const manager=new WorkspaceBrowserManager({root,origins:[],upstream:async()=>({callTool:async()=>{dispatched++;return {content:[]};},close:async()=>{}})});
 manager.select({...call(a,'first-search','browser_type',args),taskId:'human-one'});await manager.call('browser_type',args);manager.release('first-search');
 const workspace=manager.workspace(a);workspace.state.acknowledge('first-search','native-session');
 workspace.state=new WorkspaceBrowserState(root,workspaceIdentity(a));
 manager.select({...call(a,'same-search-new-id','browser_type',args),taskId:'human-one'});
 await assert.rejects(manager.call('browser_type',args),/FRIDAY_DUPLICATE_SUBMISSION/);manager.release('same-search-new-id');assert.equal(dispatched,1);assert.equal(workspace.state.pending().length,0);assert.equal(workspace.state.state.actions.length,1);
 manager.select({...call(a,'explicit-new-task','browser_type',args),taskId:'human-two'});await manager.call('browser_type',args);manager.release('explicit-new-task');assert.equal(dispatched,2);workspace.state.acknowledge('explicit-new-task','native-session');
 const fill={...args,submit:false};manager.select({...call(a,'fill-only','browser_type',fill),taskId:'human-two'});await manager.call('browser_type',fill);assert.equal(dispatched,3);manager.release('fill-only');await manager.close();
});

test('completed receipt explains pre-delivery pending state without weakening native acknowledgement or replay guards',async t=>{
 const {root,a}=fixture(t);let dispatched=0;
 const manager=new WorkspaceBrowserManager({root,origins:[],upstream:async()=>({callTool:async()=>{dispatched++;return {content:[]};},close:async()=>{}})});
 const args={action:'new'};manager.select(call(a,'opened-once','browser_tabs',args));
 const result=await manager.call('browser_tabs',args),state=manager.workspace(a).state;
 const receipt=JSON.parse(result.content.find(block=>block.text?.startsWith('Friday workspace browser receipt: ')).text.split('Friday workspace browser receipt: ')[1]);
 assert.equal(receipt.status,'completed');assert.equal(receipt.pending,1);assert.equal(receipt.awaitingAcknowledgement,true);assert.equal(receipt.needsReview,0);
 assert.match(result.content.at(-1).text,/BEFORE Harness saved this result/);
 manager.release('opened-once');manager.select(call(a,'blocked-before-ack','browser_tabs',args));await assert.rejects(manager.call('browser_tabs',args),/interrupted/);manager.release('blocked-before-ack');assert.equal(dispatched,1);
 state.acknowledge('opened-once','native-session');assert.equal(state.pending().length,0);
 manager.select(call(a,'fresh-list','browser_tabs',{action:'list'}));const fresh=await manager.call('browser_tabs',{action:'list'});manager.release('fresh-list');
 const cleared=JSON.parse(fresh.content.find(block=>block.text?.startsWith('Friday workspace browser receipt: ')).text.split('Friday workspace browser receipt: ')[1]);assert.equal(cleared.pending,0);assert.equal(cleared.awaitingAcknowledgement,false);
 manager.select(call(a,'opened-once','browser_tabs',args));await assert.rejects(manager.call('browser_tabs',args),/not replayed/);manager.release('opened-once');assert.equal(dispatched,2);await manager.close();
});

test('an outside-workspace upload fails before launch, file dispatch or an uncertain action receipt',async t=>{
 const {root,a,b}=fixture(t);const outside=join(b,'secret.json');writeFileSync(outside,'{}');let calls=0;
 const manager=new WorkspaceBrowserManager({root,origins:[],nativeDesktop:true,launch:()=>{calls++;},upstream:()=>{calls++;}}),args={paths:[outside]};
 manager.select(call(a,'outside-upload','browser_file_upload',args));await assert.rejects(manager.call('browser_file_upload',args),/No file was uploaded/);
 assert.equal(calls,0);assert.equal(manager.workspace(a).state.pending().length,0);assert.equal(manager.workspace(a).state.state.actions.length,0);manager.release('outside-upload');await manager.close();
});

test('malformed tab actions fail before launch, dispatch and receipts, without blocking a later valid call',async t=>{
 const {root,a}=fixture(t);let dispatched=0;
 const manager=new WorkspaceBrowserManager({root,origins:[],launch:()=>{throw Error('Must not launch');},upstream:async()=>({callTool:async()=>{dispatched++;return {content:[]};},close:async()=>{}})});
 for(const [i,args]of [{},{action:'invented'},{action:null}].entries()){
  const id='bad-tabs-'+i;manager.select(call(a,id,'browser_tabs',args));
  await assert.rejects(manager.call('browser_tabs',args),/No browser action was dispatched/);manager.release(id);
  assert.equal(manager.workspace(a).state.state.actions.length,0);assert.equal(dispatched,0);
 }
 manager.select(call(a,'valid-list','browser_tabs',{action:'list'}));await manager.call('browser_tabs',{action:'list'});manager.release('valid-list');
 assert.equal(dispatched,1);assert.equal(manager.workspace(a).state.pending().length,0);await manager.close();
});
test('an exact native stale-click rejection permits a fresh call but cannot replay the rejected call ID',async t=>{
 const {root,a}=fixture(t);const args={target:'f1e10'};
 const manager=new WorkspaceBrowserManager({root,origins:[],launch:()=>{throw Error('unused');},upstream:async()=>({callTool:async()=>({isError:true,content:[{type:'text',text:'### Error\nError: Ref f1e10 not found in the current page snapshot. Try capturing new snapshot.'}]}),close:async()=>{}})});
 manager.select(call(a,'stale-click','browser_click',args));const result=await manager.call('browser_click',args);assert.equal(result.isError,true);assert.equal(manager.workspace(a).state.pending().length,0);assert.equal(manager.workspace(a).state.state.actions[0].status,'confirmed-not-applied');
 await assert.rejects(manager.call('browser_click',args),/not replayed/);manager.release('stale-click');manager.select(call(a,'fresh-call','browser_click',{target:'f2e10'}));assert.equal(manager.lease.id,'fresh-call');
});
test('evaluation errors and multi-field failures cannot masquerade as a pre-input click rejection',async t=>{
 const {clickRejectedBeforeInput}=await import('../workspace-browser-manager.mjs');const error={isError:true,content:[{type:'text',text:'### Error\nError: Ref f1e10 not found in the current page snapshot. Try capturing new snapshot.'}]};
 assert.equal(clickRejectedBeforeInput('browser_evaluate',{target:'f1e10'},error),false);assert.equal(clickRejectedBeforeInput('browser_fill_form',{target:'f1e10'},error),false);assert.equal(clickRejectedBeforeInput('browser_click',{target:'f1e10'},{...error,content:[...error.content,{type:'text',text:'Other output'}]}),false);
});
test('missing tab selection preserves selection, permits recovery, and cannot replay its receipt',async t=>{
 const {root,a}=fixture(t),args={action:'select',index:8};let calls=0;
 const manager=new WorkspaceBrowserManager({root,origins:[],upstream:async()=>({callTool:async()=>{calls++;return {isError:true,content:[{type:'text',text:'### Error\nError: Tab 8 not found'}]};},close:async()=>{}})});
 manager.select(call(a,'missing-tab','browser_tabs',args));assert.equal((await manager.call('browser_tabs',args)).isError,true);
 const state=manager.workspace(a).state;assert.equal(state.pending().length,0);assert.equal(state.state.activeIndex,0);assert.equal(state.state.actions[0].rejection,'native-tab-not-found');
 await assert.rejects(manager.call('browser_tabs',args),/not replayed/);assert.equal(calls,1);manager.release('missing-tab');
 manager.select(call(a,'new-selection','browser_tabs',{action:'select',index:0}));assert.equal(manager.lease.id,'new-selection');await manager.close();
});

test('tab timeouts, close errors and extra output retain the uncertain-action protection',async()=>{
 const {tabRejectedBeforeActivation}=await import('../workspace-browser-manager.mjs'),args={action:'select',index:8},error={isError:true,content:[{type:'text',text:'### Error\nError: Tab 8 not found'}]};
 assert.equal(tabRejectedBeforeActivation('browser_tabs',args,error),true);
 assert.equal(tabRejectedBeforeActivation('browser_tabs',{...args,action:'close'},error),false);
 assert.equal(tabRejectedBeforeActivation('browser_tabs',{...args,index:7},error),false);
 assert.equal(tabRejectedBeforeActivation('browser_tabs',args,{...error,content:[{type:'text',text:'Timeout after activation'}]}),false);
 assert.equal(tabRejectedBeforeActivation('browser_tabs',args,{...error,content:[...error.content,{type:'text',text:'other output'}]}),false);
 assert.equal(tabRejectedBeforeActivation('browser_evaluate',args,error),false);
});

test('missing native Desktop fails before an action receipt and never launches a fallback',async t=>{
 const {root,a}=fixture(t);let dispatched=0;
 const manager=new WorkspaceBrowserManager({root,origins:['https://example.com'],nativeDesktop:true,launch:async()=>{throw Error('Desktop offline');},upstream:async()=>{dispatched++;}});
 manager.select(call(a,'desktop-offline','browser_navigate',{url:'https://example.com'}));
 await assert.rejects(manager.call('browser_navigate',{url:'https://example.com'}),/Desktop offline/);
 assert.equal(manager.workspace(a).state.state.actions.length,0);assert.equal(dispatched,0);
});
test('encoded sign-out and callback routes are never automatically restored',()=>{
 const origins=['https://example.com'];
 for(const route of ['/%6cogout','/%256cogout','/%5clogout','/logout.php','/signout;session=abc','/oauth2/callback','/logout%00'])assert.equal(restorableTab('https://example.com'+route,origins),null,route);
 assert.equal(restorableTab('https://example.com/feed',origins),'https://example.com/feed');
});
test('valid JSON containing malformed or duplicate receipts fails closed without replacing the saved file',t=>{
 const {root,a}=fixture(t),identity=workspaceIdentity(a),state=new WorkspaceBrowserState(root,identity);state.begin(call(a));state.settle('native-1',true);state.acknowledge('native-1','native-session');
 const valid=structuredClone(state.state);
 for(const mutate of [s=>{s.actions[0].status='unknown';},s=>s.actions.push({...s.actions[0]}),s=>{s.revision=-1;},s=>{s.actions[0].digest='broken';}]){
  const damaged=structuredClone(valid);mutate(damaged);const bytes=JSON.stringify(damaged);writeFileSync(state.file,bytes);
  assert.throws(()=>new WorkspaceBrowserState(root,identity),/invalid/);assert.equal(readFileSync(state.file,'utf8'),bytes);
 }
});
test('workspace identity isolates profiles and persists only safe tab locations',t=>{
 const {root,a,b}=fixture(t),one=new WorkspaceBrowserState(root,workspaceIdentity(a)),two=new WorkspaceBrowserState(root,workspaceIdentity(b));assert.notEqual(one.profile,two.profile);
 const origins=['https://example.com'];assert.equal(restorableTab('https://example.com/feed?token=PRIVATE#draft',origins),'https://example.com/feed');
 for(const url of ['https://example.com/logout','https://example.com/oauth/callback','https://evil.test/feed','javascript:alert(1)'])assert.equal(restorableTab(url,origins),null);
 one.tabs(['https://example.com/feed'],0);assert.deepEqual(new WorkspaceBrowserState(root,workspaceIdentity(a)).state.tabs,['https://example.com/feed']);
});
test('crash after website commits blocks replay and other writes until explicit outcome review',t=>{
 const {root,a}=fixture(t);let state=new WorkspaceBrowserState(root,workspaceIdentity(a)),posts=0;
 state.begin(call(a));posts++; // The site committed, then the transport died before acknowledging.
 state=new WorkspaceBrowserState(root,workspaceIdentity(a));assert.equal(state.pending()[0].status,'uncertain');
 assert.throws(()=>state.begin(call(a)),/receipt/);assert.throws(()=>state.begin(call(a,'native-2')),/interrupted/);assert.equal(posts,1);
 assert.throws(()=>state.review('native-1','confirmed-applied',state.state.revision-1),/changed/);
 state.review('native-1','confirmed-applied',state.state.revision);assert.equal(posts,1);assert.throws(()=>state.begin(call(a)),/receipt/);
 assert.ok(!readFileSync(state.file,'utf8').includes('password'));assert.ok(!readFileSync(state.file,'utf8').includes('"ref"'));
});
test('a duplicate dispatch cannot corrupt a successful receipt; read-only inspection remains available',async t=>{
 const {root,a}=fixture(t);let writes=0;const manager=new WorkspaceBrowserManager({root,origins:['https://example.com'],launch:()=>{throw Error('unused');},upstream:async()=>({callTool:async()=>{writes++;return {content:[]};},close:async()=>{}})});
 manager.select(call(a));await manager.call('browser_click',{ref:'x'});manager.release('native-1');
 manager.select(call(a));await assert.rejects(manager.call('browser_click',{ref:'x'}),/receipt/);manager.release('native-1');assert.equal(writes,1);assert.equal(manager.workspace(a).state.state.actions[0].status,'completed');
 manager.workspace(a).state.acknowledge('native-1','native-session');manager.workspace(a).state.begin(call(a,'crashed'));manager.workspace(a).state.settle('crashed',false);
 manager.select(call(a,'read','browser_snapshot',{}));await manager.call('browser_snapshot',{});manager.release('read');assert.equal(writes,2);
 manager.select(call(a,'blocked'));await assert.rejects(manager.call('browser_click',{ref:'x'}),/interrupted/);assert.equal(writes,2);manager.release('blocked');await manager.close();
});
test('native hook uses original workspace and original permission-controlled implementation',async()=>{
 let hook;const calls=[];installWorkspaceBrowser({on:(name,fn)=>{assert.equal(name,'tools/execute');hook=fn;}},async(action,input)=>calls.push({action,input}));
 const exec={name:'mcp__browser__browser_click',arguments:{ref:'x'},callId:'native-1',agent:{session:{id:'session',header:{cwd:'C:/workspace'}}}};
 assert.equal(await hook(exec,async()=>{calls.push({action:'native-tool'});return 'result';}),'result');
 assert.deepEqual(calls.map(c=>c.action),['select','native-tool','release']);assert.equal(calls[0].input.directory,'C:/workspace');assert.equal(calls[0].input.tool,'browser_click');
 assert.equal(await hook({name:'pwsh'},async()=>42),42);await assert.rejects(hook({...exec,agent:null},async()=>{}),/identity/);
});
test('public upstream discovery retains native schemas without launching a browser',async()=>{
 const client=await upstreamConnection(()=>{throw Error('Discovery launched a browser');},{browser:{isolated:false}});
 try{const {tools}=await client.listTools();assert.equal(tools.length,24);assert.ok(tools.some(t=>t.name==='browser_take_screenshot'));assert.ok(tools.find(t=>t.name==='browser_click').inputSchema.properties.target);}finally{await client.close();}
});
test('migration retains extension transport, origin policy, model choice and permissions',()=>{
 const source=`- insert:\n    - id: harness-browser-provider\n      config:\n        browserMode: extension\n    - id: harness-playwright\n      config:\n        args: ["C:/node_modules/@playwright/mcp/cli.js", "--isolated", "--executable-path", "C:/chrome.exe", "--allowed-origins", "https://example.com", "--image-responses", "allow"]\n- id: model\n  model: gemini-web\n  permissions: native\n`;
 const result=workspaceBrowserProfile(source,'C:/workspace-browser-mcp.mjs');assert.match(result,/workspaceBrowser: true/);assert.match(result,/browserMode: extension/);assert.match(result,/gemini-web/);assert.match(result,/permissions: native/);assert.match(result,/https:\/\/example.com/);assert.ok(!result.includes('--isolated'));assert.equal(workspaceBrowserProfile(result,'C:/workspace-browser-mcp.mjs'),result);
});
test('successful browser action without committed native result needs review after restart',t=>{
 const {root,a}=fixture(t);let state=new WorkspaceBrowserState(root,workspaceIdentity(a));state.begin(call(a));state.settle('native-1',true);
 state=new WorkspaceBrowserState(root,workspaceIdentity(a));assert.equal(state.pending().length,1);
 state.review('native-1','confirmed-applied',state.state.revision);state.begin(call(a,'native-2'));state.settle('native-2',true);state.acknowledge('native-2','wrong-session');
 assert.equal(state.state.actions.at(-1).delivered,undefined);state.acknowledge('native-2','native-session');
 state=new WorkspaceBrowserState(root,workspaceIdentity(a));assert.equal(state.pending().length,0);assert.equal(state.state.actions.at(-1).delivered,true);
});
test('receipt save failure prevents dispatch rather than posting without a record',async t=>{
 const {root,a}=fixture(t);let dispatched=0;const manager=new WorkspaceBrowserManager({root,origins:[],upstream:async()=>{dispatched++;},launch:()=>{}});
 const state=manager.workspace(a).state;state.save=()=>{throw Error('disk full');};manager.select(call(a));await assert.rejects(manager.call('browser_click',{ref:'x'}),/disk full/);assert.equal(dispatched,0);manager.release('native-1');
});
test('native queue preserves workspace across concurrent sessions and releases on a tool failure',async()=>{
 let hook;const events=[];let finish;const wait=new Promise(r=>{finish=r;});
 installWorkspaceBrowser({on:(_name,fn)=>{hook=fn;}},async(action,input)=>events.push(action+':'+input.id));
 const exec=id=>({name:'mcp__browser__browser_snapshot',arguments:{},callId:id,agent:{session:{id,header:{cwd:id}}}});
 const first=hook(exec('a'),async()=>{events.push('tool:a');await wait;throw Error('native error');});const failed=assert.rejects(first,/native error/);
 const second=hook(exec('b'),async()=>events.push('tool:b'));await new Promise(r=>setImmediate(r));assert.deepEqual(events,['select:a','tool:a']);finish();await failed;await second;
 assert.deepEqual(events,['select:a','tool:a','release:a','select:b','tool:b','release:b']);
});
test('lost scope acknowledgement releases only that native execution and never dispatches the action',async()=>{
 let hook;const events=[];installWorkspaceBrowser({on:(_name,fn)=>{hook=fn;}},async(action,input)=>{events.push(action+':'+input.id);if(action==='select')throw Error('connection lost');});
 await assert.rejects(hook({name:'mcp__browser__browser_click',arguments:{target:'button'},callId:'uncertain-select',agent:{session:{id:'session',header:{cwd:'C:/workspace'}}}},async()=>{throw Error('must not dispatch');}),/connection lost/);
 assert.deepEqual(events,['select:uncertain-select','release:uncertain-select']);
});

test('native dispatch carries the adapter task identity without replacing permission-controlled execution',async()=>{
 let hook;const controls=[];
 installWorkspaceBrowser({on:(_name,fn)=>{hook=fn;}},async(action,input)=>controls.push({action,input}),{taskScope:id=>id==='session'?'native-user-message-id':undefined});
 let executions=0;await hook({name:'mcp__browser__browser_type',arguments:{target:'search',text:'bags',submit:true},callId:'call',agent:{session:{id:'session',header:{cwd:'C:/workspace'}}}},async()=>{executions++;});
 assert.equal(executions,1);assert.equal(controls[0].input.taskId,'native-user-message-id');assert.deepEqual(controls.map(c=>c.action),['select','release']);
});

test('only an image-capable native browser-model route requests screenshot attachment',async()=>{
 for(const [provider,model,expected]of [['browser-web','chatgpt-web',true],['browser-web','gemini-web',false],['other','chatgpt-web',false]]){
  let hook;const controls=[];installWorkspaceBrowser({on:(_n,fn)=>{hook=fn;}},async(action,input)=>controls.push({action,input}));
  await hook({name:'mcp__browser__browser_take_screenshot',arguments:{},callId:'shot',agent:{session:{id:'session',header:{cwd:'C:/workspace'},requestHeader:()=>({config:{provider,model}})}}},async()=>{});
  assert.equal(controls[0].input.inlineImages===true,expected);
 }
});
class FakePage extends EventEmitter{
 constructor(context,url='about:blank'){super();this.owner=context;this.address=url;this.closed=false;}
 url(){return this.address;}async goto(url){this.address=url;this.emit('framenavigated',this);}
 async close(){this.closed=true;this.emit('close');}async bringToFront(){this.owner.active=this;}
 async title(){return 'Existing tab';}async screenshot(){return Buffer.from('fixture-jpeg');}
}
class FakeContext extends EventEmitter{
 constructor(){super();this.all=[new FakePage(this)];}pages(){return this.all.filter(p=>!p.closed);}
 async newPage(){const page=new FakePage(this);this.all.push(page);this.emit('page',page);return page;}
 async close(){for(const page of this.pages())await page.close();this.emit('close');}
}
test('lost native readiness resets only the connection before any write receipt or dispatch',async t=>{
 const {root,a}=fixture(t);let launches=0,dispatches=0;
 const manager=new WorkspaceBrowserManager({root,origins:[],nativeDesktop:true,launch:async()=>{
  const context=new FakeContext(),first=++launches===1;context.fridayInteractionMode=async active=>{if(first&&active)throw Error('Exact native connection closed; no input dispatched');};return context;
 },upstream:async()=>({callTool:async()=>{dispatches++;return {content:[]};},close:async()=>{}})});
 const args={target:'search',values:['price-asc-rank']};manager.select(call(a,'not-dispatched','browser_select_option',args));
 await assert.rejects(manager.call('browser_select_option',args),/no input dispatched/);manager.release('not-dispatched');
 const workspace=manager.workspace(a);assert.equal(dispatches,0);assert.equal(workspace.state.state.actions.length,0);assert.equal(workspace.state.pending().length,0);assert.equal(workspace.context,null);
 manager.select(call(a,'reconnect-read-only','browser_tabs',{action:'list'}));await manager.call('browser_tabs',{action:'list'});manager.release('reconnect-read-only');assert.equal(dispatches,1);assert.equal(launches,2);await manager.close();
});
test('cleanup connection failure preserves a completed result and receipt instead of inviting a duplicate action',async t=>{
 const {root,a}=fixture(t);let dispatches=0;
 const manager=new WorkspaceBrowserManager({root,origins:[],nativeDesktop:true,launch:async()=>{const context=new FakeContext();context.fridayInteractionMode=async active=>{if(!active)throw Error('connection closed after result');};return context;},upstream:async()=>({callTool:async()=>{dispatches++;return {content:[{type:'text',text:'Original successful result'}]};},close:async()=>{}})});
 const args={target:'submit'};manager.select(call(a,'committed-once','browser_click',args));const got=await manager.call('browser_click',args);manager.release('committed-once');
 assert.equal(got.isError,undefined);assert.equal(got.content[0].text,'Original successful result');assert.match(got.content.at(-1).text,/do not repeat a completed action/);assert.equal(dispatches,1);
 const workspace=manager.workspace(a);assert.equal(workspace.context,null);assert.equal(workspace.state.state.actions[0].status,'completed');workspace.state.acknowledge('committed-once','native-session');assert.equal(workspace.state.pending().length,0);
 manager.select(call(a,'committed-once','browser_click',args));await assert.rejects(manager.call('browser_click',args),/not replayed/);manager.release('committed-once');assert.equal(dispatches,1);await manager.close();
});
test('an old connection close cannot erase a replacement context or its native client',async t=>{
 const {root,a}=fixture(t);const manager=new WorkspaceBrowserManager({root,origins:[],launch:async()=>new FakeContext()});
 const workspace=manager.workspace(a);await manager.context(workspace);const old=workspace.context,newContext=new FakeContext();let closed=0;const newClient={close:async()=>{closed++;}};
 workspace.context=newContext;workspace.client=newClient;old.emit('close');assert.equal(workspace.context,newContext);assert.equal(workspace.client,newClient);assert.equal(closed,0);await manager.close();
});
test('browser lifecycle restores saved pages, limits open profiles and does not save credential queries',async t=>{
 const {root,a,b}=fixture(t),profiles=[];const manager=new WorkspaceBrowserManager({root,origins:['https://example.com'],maxOpen:1,launch:async profile=>{profiles.push(profile);return new FakeContext();}});
 const one=manager.workspace(a),two=manager.workspace(b);let context=await manager.context(one);await context.pages()[0].goto('https://example.com/feed?token=SECRET');await context.newPage().then(p=>p.goto('https://example.com/account'));
 await manager.context(two);assert.equal(one.context,null);assert.deepEqual(one.state.state.tabs,['https://example.com/feed','https://example.com/account']);
 context=await manager.context(one);assert.equal(two.context,null);assert.deepEqual(context.pages().map(p=>p.url()),one.state.state.tabs);assert.equal(profiles[0],profiles[2]);assert.notEqual(profiles[0],profiles[1]);
 await context.close();assert.equal(one.context,null);assert.equal(one.state.state.tabs.length,2);await manager.close();
});
test('workspace preview uses existing pages, excludes login routes and never creates replacement tabs',async t=>{
 const {root,a}=fixture(t);let launches=0;const manager=new WorkspaceBrowserManager({root,origins:['https://example.com'],launch:async()=>{launches++;return new FakeContext();}});const workspace=manager.workspace(a);
 const closed=await manager.inspect(workspace);assert.equal(closed.live,false);assert.equal(launches,0);
 const context=await manager.context(workspace);await context.pages()[0].goto('https://example.com/feed?token=SECRET');const second=await context.newPage();await second.goto('https://example.com/account');await context.newPage().then(p=>p.goto('https://example.com/login'));
 const preview=await manager.inspect(workspace);assert.equal(preview.tabDetails.length,2);assert.ok(preview.image.startsWith('data:image/jpeg;base64,'));assert.ok(preview.tabDetails.every(p=>!p.url.includes('?')));const ids=preview.tabDetails.map(p=>p.id);
 await manager.inspect(workspace,{tabId:ids[1],focus:true});assert.equal(context.active,second);assert.equal(context.pages().length,3);assert.equal(launches,1);
 assert.deepEqual((await manager.inspect(workspace)).tabDetails.map(p=>p.id),ids);
 await assert.rejects(manager.inspect(workspace,{tabId:'stale-id',focus:true}),/changed/);manager.select(call(a));assert.equal((await manager.inspect(workspace)).busy,true);await assert.rejects(manager.inspect(workspace,{tabId:ids[0],focus:true}),/active/);manager.release('native-1');await manager.close();
});
