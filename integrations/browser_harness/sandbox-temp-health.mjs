import {lstatSync,watch} from 'node:fs';
import {resolve,relative,basename,isAbsolute} from 'node:path';
import {tmpdir} from 'node:os';

// Compatibility seam for the inspected native LocalSandboxProvider. All grants
// and runner arguments are still created by that provider; no command is retried.
export function guardSandboxTemps(provider,{platform=process.platform,record=()=>{}}={}){
 if(platform!=='win32'||!(provider.tempCapabilities instanceof Map)||typeof provider.materializeAclGrant!=='function'||typeof provider.removeTempDir!=='function')return ()=>{};
 const materialize=provider.materializeAclGrant,remove=provider.removeTempDir;
 const observed=new WeakMap(),watchers=new Map(),failed=new Set();
 const note=data=>{try{record({at:Date.now(),...data});}catch{}};
 note({type:'sandbox-temp-guard-installed'});
 const stat=path=>{try{return lstatSync(path);}catch(e){if(e.code==='ENOENT')return null;throw e;}};
 const identity=s=>`${s.dev}:${s.ino}:${s.birthtimeMs}`;
 function owned(path){const part=relative(resolve(tmpdir()),resolve(path));return part&&!isAbsolute(part)&&!part.startsWith('..')&&!part.includes('\\')&&!part.includes('/')&&/^dsh-[a-zA-Z0-9]{6}$/.test(basename(path));}
 const guardedRemove=function(path){note({type:'native-temp-cleanup',directory:path});return remove.call(this,path);};
 const guardedMaterialize=function(sessionId,workspaceRoot){
  const key=JSON.stringify([String(sessionId),workspaceRoot]),old=this.tempCapabilities.get(key);
  if(failed.has(key))throw Error('Sandbox temp grant recovery failed; restart the native provider. No command was started.');
  if(old){
   const current=stat(old.dir);
   if(!current){
    note({type:'missing-cached-temp',sessionId,directory:old.dir});
    // Free native SID allocations without attempting ACL edits on an absent
    // path. Only the inspected one-path revocable grant shape is supported.
    if(!owned(old.dir)||!Array.isArray(old.grant?.revocablePaths)||old.grant.revocablePaths.length!==1||old.grant.revocablePaths[0]!==old.dir||typeof old.grant.dispose!=='function')throw Error('Unsupported missing sandbox grant; no command was started.');
    // Detach first: native dispose isn't idempotent and frees SID pointers even
    // on failure, so provider teardown must never dispose this grant twice.
    this.tempCapabilities.delete(key);watchers.get(old.dir)?.close();watchers.delete(old.dir);
    old.grant.revocablePaths=[];
    try{old.grant.dispose();}catch(e){failed.add(key);throw e;}
   }else if(!current.isDirectory()||current.isSymbolicLink()||observed.has(old)&&observed.get(old)!==identity(current)){
    throw Error('Sandbox temp directory was replaced; no command was started. Restart the native provider.');
   }
  }
  const capability=materialize.call(this,sessionId,workspaceRoot),current=stat(capability.dir);
  if(!current?.isDirectory()||current.isSymbolicLink())throw Error('Native sandbox did not establish a private temp directory. No command was started.');
  if(!observed.has(capability))note({type:'native-temp-observed',sessionId,directory:capability.dir});
  observed.set(capability,identity(current));
  if(!watchers.has(capability.dir))try{
   const watcher=watch(capability.dir,()=>{try{if(!stat(capability.dir))note({type:'temp-disappeared',sessionId,directory:capability.dir});}catch{}});watcher.on('error',()=>{});watcher.unref();watchers.set(capability.dir,watcher);
  }catch(e){note({type:'temp-watch-unavailable',code:e.code});}
  if(old&&old!==capability)note({type:'native-temp-renewed',sessionId,directory:capability.dir});
  return capability;
 };
 provider.removeTempDir=guardedRemove;provider.materializeAclGrant=guardedMaterialize;
 return ()=>{note({type:'sandbox-temp-guard-detached'});if(provider.materializeAclGrant===guardedMaterialize)provider.materializeAclGrant=materialize;if(provider.removeTempDir===guardedRemove)provider.removeTempDir=remove;for(const watcher of watchers.values())watcher.close();};
}
