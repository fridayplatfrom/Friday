import assert from 'node:assert/strict';

export async function stopExtensionWorker(context,panel){
 const workerURL=new URL('worker.mjs',panel.url()).href;
 const instance=context.serviceWorkers().find(worker=>worker.url()===workerURL);
 assert.ok(instance,'Expected one running extension worker');
 const marker=await instance.evaluate(()=>globalThis.__fridayWorkerRestartFixture=crypto.randomUUID());
 const devtools=await context.newCDPSession(panel);
 const versions=new Map(),changes=[];
 devtools.on('ServiceWorker.workerVersionUpdated',({versions:updates})=>{
  for(const version of updates){
   versions.set(version.versionId,version);
   if(version.scriptURL===workerURL)changes.push(version.runningStatus);
  }
 });
 try{
  await devtools.send('ServiceWorker.enable');
  let version;
  for(let attempt=0;attempt<50&&!version;attempt++){
   version=[...versions.values()].find(value=>value.scriptURL===workerURL&&value.runningStatus==='running');
   if(!version)await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(version,'DevTools did not report the running extension worker');
  await devtools.send('ServiceWorker.stopWorker',{versionId:version.versionId});
  for(let attempt=0;attempt<100&&!changes.includes('stopped')&&context.serviceWorkers().includes(instance);attempt++){
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(changes.includes('stopped')||!context.serviceWorkers().includes(instance),'Worker did not stop: '+changes.join(', '));
 }finally{await devtools.detach();}
 return {workerURL,marker};
}

export async function assertExtensionWorkerRestarted(context,{workerURL,marker}){
 const worker=context.serviceWorkers().find(candidate=>candidate.url()===workerURL);
 assert.ok(worker,'Expected the reactivated extension worker');
 assert.notEqual(await worker.evaluate(()=>globalThis.__fridayWorkerRestartFixture),marker,'Worker did not initialize a new JavaScript context');
}
