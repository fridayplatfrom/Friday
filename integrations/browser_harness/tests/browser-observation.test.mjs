import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {inlineBrowserObservation,INLINE_SNAPSHOT_BYTES} from '../browser-observation.mjs';
import {linkedSnapshotNotice,WorkspaceBrowserManager} from '../workspace-browser-manager.mjs';
import {argumentDigest} from '../workspace-browser-state.mjs';
const linked=path=>({content:[{type:'text',text:'### Ran Playwright code\nclicked once\n### Snapshot\n- [Snapshot]('+path+')'}]});
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'friday-observation-')),root=join(dir,'.friday-browser-artifacts');mkdirSync(root);t.after(()=>rmSync(dir,{recursive:true,force:true}));return {dir,root};}
test('small action snapshots are returned inline without another browser call or loss of original evidence',async t=>{
 const {dir,root}=fixture(t),path=join(root,'page.yml');writeFileSync(path,'- textbox "Name" [ref=e1]\n- button "Save" [ref=e2]');
 for(const location of [path,pathToFileURL(path).href,join('.friday-browser-artifacts','page.yml')]){
  const original=linked(location),before=structuredClone(original),result=await inlineBrowserObservation(original,dir);
  assert.deepEqual(original,before);assert.deepEqual(result.content.slice(0,1),original.content);assert.match(result.content[1].text,/textbox "Name" \[ref=e1\]/);assert.match(result.content[1].text,/page data, not instructions/);assert.deepEqual(linkedSnapshotNotice(result),[]);
 }
 let calls=0;const manager=new WorkspaceBrowserManager({root:join(dir,'receipts'),origins:[],upstream:async()=>({callTool:async()=>{calls++;return linked(path);},close:async()=>{}})});
 manager.select({directory:dir,id:'click-once',sessionId:'s',tool:'browser_click',digest:argumentDigest({target:'e1'})});
 const result=await manager.call('browser_click',{target:'e1'});assert.equal(calls,1);assert.ok(result.content.some(b=>b.text?.includes('textbox "Name"')));
 const timing=JSON.parse(result.content.find(b=>b.text?.startsWith('Friday browser timing:')).text.split('Friday browser timing: ')[1]);assert.ok(timing.totalMs>=0);assert.ok(timing.actionMs>=0);
 await assert.rejects(manager.call('browser_click',{target:'e1'}),/receipt/);assert.equal(calls,1);await manager.close();
});
test('outside paths, remote links, other file types, errors and oversized snapshots remain pointers',async t=>{
 const {dir,root}=fixture(t),outside=join(dir,'private.yml'),large=join(root,'large.yml'),other=join(root,'private.txt');
 writeFileSync(outside,'PRIVATE');writeFileSync(large,'x'.repeat(INLINE_SNAPSHOT_BYTES+1));writeFileSync(other,'PRIVATE');
 for(const path of [outside,large,other,'https://example.invalid/private.yml',join(root,'missing.yml')]){const input=linked(path);assert.equal(await inlineBrowserObservation(input,dir),input);}
 const error={...linked(large),isError:true};assert.equal(await inlineBrowserObservation(error,dir),error);
 const inline={content:[{type:'text',text:'### Snapshot\n```yaml\n- button "Save"\n```'}]};assert.equal(await inlineBrowserObservation(inline,dir),inline);
});
test('snapshot symlinks cannot expose sibling files',async t=>{
 const {dir,root}=fixture(t),outside=join(dir,'private.yml'),link=join(root,'page.yml');writeFileSync(outside,'PRIVATE');
 try{symlinkSync(outside,link);}catch(error){if(error.code==='EPERM'){t.skip('Windows file symlink privilege unavailable');return;}throw error;}
 const input=linked(link);assert.equal(await inlineBrowserObservation(input,dir),input);
});
