import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {pathToFileURL} from 'node:url';
import {WorkspacePreview,webTarget} from '../workspace-preview.mjs';import {WorkspaceBrowserManager} from '../workspace-browser-manager.mjs';import {argumentDigest,restorableTab} from '../workspace-browser-state.mjs';
const fixture=t=>{const root=mkdtempSync(join(tmpdir(),'friday-task-panel-')),dir=join(root,'workspace');mkdirSync(dir);t.after(()=>rmSync(root,{recursive:true,force:true}));return {root,dir};};
test('ordinary public websites work while dangerous protocols fail before dispatch',()=>{assert.equal(webTarget('amazon.in'),'https://amazon.in/');assert.match(webTarget('school bags'),/^https:\/\/www.google.com\/search/);for(const url of ['file:///C:/secret','javascript:alert(1)','data:text/html,hi','https://name:password@example.com'])assert.throws(()=>webTarget(url));assert.equal(restorableTab('https://www.amazon.in/s?k=school+bag&token=PRIVATE',['*']),'https://www.amazon.in/s?k=school+bag');assert.equal(restorableTab('https://example.com/logout',['*']),null);});
test('local HTML is served through a private localhost preview limited to its workspace',async t=>{const {root,dir}=fixture(t);writeFileSync(join(dir,'index.html'),'<h1>Local preview</h1>');writeFileSync(join(root,'outside.html'),'private');writeFileSync(join(dir,'.env'),'private');const preview=new WorkspacePreview(dir);t.after(()=>preview.close());const url=await preview.url(pathToFileURL(join(dir,'index.html')).href);assert.match(url,/^http:\/\/127\.0\.0\.1:/);assert.match(await (await fetch(url)).text(),/Local preview/);assert.equal((await fetch(new URL('/index.html',url))).status,404);await assert.rejects(preview.url(pathToFileURL(join(root,'outside.html')).href));await assert.rejects(preview.url(pathToFileURL(join(dir,'.env')).href));});
test('a rejected navigation cannot leave a pending receipt or launch a browser',async t=>{const {root,dir}=fixture(t);let calls=0;const manager=new WorkspaceBrowserManager({root,origins:['https://example.com'],launch:()=>{calls++;},upstream:()=>{calls++;}});const args={url:'javascript:alert(1)'};manager.select({directory:dir,sessionId:'session',id:'rejected',tool:'browser_navigate',digest:argumentDigest(args)});await assert.rejects(manager.call('browser_navigate',args),/HTTP/);assert.equal(calls,0);assert.equal(manager.workspace(dir).state.pending().length,0);manager.release('rejected');await manager.close();});

test('live preview is opt-in, carries stable content tags and detects real file changes',async t=>{
 const {dir}=fixture(t),file=join(dir,'index.html');writeFileSync(file,'<h1>Scaffold</h1>');
 const preview=new WorkspacePreview(dir);t.after(()=>preview.close());const source=pathToFileURL(file);
 const ordinary=await preview.url(source.href);assert.doesNotMatch(await(await fetch(ordinary)).text(),/data-friday-live-preview/);
 source.search='?friday-live=1';const live=await preview.url(source.href);assert.match(live,/\?friday-live=1$/);
 const response=await fetch(live),tag=response.headers.get('etag');assert.match(await response.text(),/data-friday-live-preview/);
 const head=await fetch(live,{method:'HEAD'});assert.equal(head.headers.get('etag'),tag);assert.equal(await head.text(),'');
 writeFileSync(file,'<h1>Finished</h1>');assert.notEqual((await fetch(live,{method:'HEAD'})).headers.get('etag'),tag);
});

test('workspace preview keeps its origin and capability across server recreation and prewarms without tools',async t=>{
 const {root,dir}=fixture(t),file=join(dir,'index.html'),stateFile=join(root,'preview.json');writeFileSync(file,'<h1>Persistent</h1>');
 const first=new WorkspacePreview(dir,{stateFile}),url=await first.url(pathToFileURL(file).href);await first.close();
 const second=new WorkspacePreview(dir,{stateFile});t.after(()=>second.close());await second.start();assert.equal(await second.url(pathToFileURL(file).href),url);assert.match(await(await fetch(url)).text(),/Persistent/);
 const third=new WorkspacePreview(dir,{stateFile});await assert.rejects(third.start(),error=>error.code==='EADDRINUSE');assert.equal(await second.url(pathToFileURL(file).href),url);
});

test('manager startup reopens saved preview servers without opening browser contexts or replaying actions',async t=>{
 const {root,dir}=fixture(t),file=join(dir,'index.html');writeFileSync(file,'<h1>Prewarmed</h1>');
 const initial=new WorkspaceBrowserManager({root,origins:[],launch:()=>{throw Error('No browser should open');}}),workspace=initial.workspace(dir),url=await workspace.preview.url(pathToFileURL(file).href);await initial.close();
 const restored=new WorkspaceBrowserManager({root,origins:[],launch:()=>{throw Error('No browser should open');}});t.after(()=>restored.close());assert.deepEqual(await restored.restorePreviews(),[]);assert.equal((await fetch(url)).status,200);assert.equal(restored.workspace(dir).state.state.actions.length,0);
});
