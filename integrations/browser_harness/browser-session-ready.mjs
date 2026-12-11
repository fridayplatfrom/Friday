const sessionPattern=/^session-[a-f0-9-]{36}$/i;

/** Confirm the on-screen native dock before attaching, never select a chat. */
export async function confirmBrowserSession({sessionId,currentSession,confirm,attempts=40,wait=()=>new Promise(resolve=>setTimeout(resolve,50))}){
 if(!sessionPattern.test(sessionId||''))throw Error('Invalid task conversation. No browser action was dispatched.');
 for(let attempt=0;attempt<attempts;attempt++){
  if(currentSession()===sessionId){
   const acknowledged=await confirm(sessionId);
   if(acknowledged?.sessionId!==sessionId||currentSession()!==sessionId)throw Error('The active Friday conversation changed during browser attachment. No browser action was dispatched.');
   return acknowledged;
  }
  if(attempt+1<attempts)await wait();
 }
 throw Error('The requested Friday conversation is not on screen. Select its chat to use its Browser. No browser action was dispatched.');
}

/** Readiness can repeat; a browser operation is called at most once. */
export async function withBrowserSession(options,operation){
 await confirmBrowserSession(options);
 return operation();
}
