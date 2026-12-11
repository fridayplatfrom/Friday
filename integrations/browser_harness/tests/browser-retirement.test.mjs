import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {WorkspaceBrowserState,workspaceIdentity,argumentDigest} from '../workspace-browser-state.mjs';
test('owner retirement preserves uncertainty and blocks replay across sessions and restarts while releasing unrelated work',t=>{
 const root=mkdtempSync(join(tmpdir(),'friday-retire-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const identity=workspaceIdentity(root);let s=new WorkspaceBrowserState(root,identity);
 const old={id:'old',sessionId:'old-session',tool:'browser_select_option',digest:argumentDigest({target:'sort',values:['price-asc-rank']})};s.begin(old);s.settle(old.id,false);
 assert.throws(()=>s.retire(old.id,s.state.revision-1),/changed/);s.retire(old.id,s.state.revision);
 s=new WorkspaceBrowserState(root,identity);assert.equal(s.pending().length,0);assert.equal(s.summary().retired[0].status,'retired-uncertain');
 assert.throws(()=>s.begin(old),/not replayed/);assert.throws(()=>s.begin({...old,id:'different-id',sessionId:'new-session'}),/must not be replayed/);
 s.begin({id:'new-navigation',sessionId:'new-session',tool:'browser_navigate',digest:argumentDigest({url:'http://localhost:8000'})});assert.equal(s.pending().length,1);
});
test('retirement cannot clear an active action, submit, click or purchase-like uncertainty',t=>{
 const root=mkdtempSync(join(tmpdir(),'friday-retire-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const s=new WorkspaceBrowserState(root,workspaceIdentity(root));
 const a={id:'click',sessionId:'s',tool:'browser_click',digest:argumentDigest({target:'buy'})};s.begin(a);assert.throws(()=>s.retire(a.id,s.state.revision));s.settle(a.id,false);assert.throws(()=>s.retire(a.id,s.state.revision));assert.equal(s.pending().length,1);
});
