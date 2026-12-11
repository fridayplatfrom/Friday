import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,utimesSync,symlinkSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {attachBrowserScreenshot} from '../browser-screenshot.mjs';
import {WorkspaceBrowserManager} from '../workspace-browser-manager.mjs';import {argumentDigest} from '../workspace-browser-state.mjs';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aG3sAAAAASUVORK5CYII=','base64');
const result=path=>({content:[{type:'text',text:'### Result\n- [Screenshot of viewport]('+path+')'}]});
function fixture(t){const root=mkdtempSync(join(tmpdir(),'friday-shot-')),workspace=join(root,'workspace');mkdirSync(workspace);t.after(()=>rmSync(root,{recursive:true,force:true}));return {root,workspace};}
test('the just-saved screenshot is attached once without another browser action or losing its file link',async t=>{
 const {root,workspace}=fixture(t),file=join(workspace,'shot.png');writeFileSync(file,png);const original=result('./shot.png');
 const attached=await attachBrowserScreenshot(original,{filename:'shot.png'},workspace,Date.now());assert.deepEqual(attached.content[0],original.content[0]);assert.equal(attached.content[1].mimeType,'image/png');assert.deepEqual(Buffer.from(attached.content[1].data,'base64'),png);assert.equal(original.content.length,1);
 assert.equal(await attachBrowserScreenshot(attached,{filename:'shot.png'},workspace),attached);
 let calls=0;const manager=new WorkspaceBrowserManager({root:join(root,'receipts'),origins:[],upstream:async()=>({callTool:async()=>{calls++;writeFileSync(file,png);return original;},close:async()=>{}})});
 const args={filename:'shot.png'};for(const [i,inlineImages]of [false,true].entries()){
  manager.select({directory:workspace,id:'shot-'+i,sessionId:'s',tool:'browser_take_screenshot',digest:argumentDigest(args),inlineImages});
  const got=await manager.call('browser_take_screenshot',args);manager.release('shot-'+i);assert.equal(got.content.some(b=>b.type==='image'),inlineImages);
 }
 assert.equal(calls,2);await manager.close();
});
test('screenshot attachment rejects outside roots, filename mismatches, stale files, remote URLs and wrong content',async t=>{
 const {root,workspace}=fixture(t),outside=join(root,'private.png'),file=join(workspace,'shot.png');writeFileSync(outside,png);writeFileSync(file,'PRIVATE');
 for(const [link,args]of [[outside,{filename:outside}],['https://example.invalid/shot.png',{}],['./shot.png',{filename:'other.png'}],['./shot.png',{filename:'shot.png'}]]){const input=result(link);assert.equal(await attachBrowserScreenshot(input,args,workspace,Date.now()),input);}
 writeFileSync(file,png);utimesSync(file,1,1);const stale=result('./shot.png');assert.equal(await attachBrowserScreenshot(stale,{filename:'shot.png'},workspace,Date.now()),stale);
 const err={...stale,isError:true};assert.equal(await attachBrowserScreenshot(err,{filename:'shot.png'},workspace),err);
});
test('a screenshot symlink cannot attach another folder’s image',async t=>{
 const {root,workspace}=fixture(t),outside=join(root,'private.png'),file=join(workspace,'shot.png');writeFileSync(outside,png);
 try{symlinkSync(outside,file);}catch(e){if(e.code==='EPERM'){t.skip('Windows symlink privilege unavailable');return;}throw e;}
 const input=result('./shot.png');assert.equal(await attachBrowserScreenshot(input,{filename:'shot.png'},workspace),input);
});
