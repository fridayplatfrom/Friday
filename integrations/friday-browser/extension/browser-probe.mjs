import {browserRead} from './vendor/tab-manager.js';

// For read-only liveness probes only. Never wrap submission, navigation or input.
// A slow Chrome response may be sampled once more without repeating an action.
export async function probeRead(action,timeoutMs=5000){
 try{return await browserRead(action,timeoutMs);}
 catch(error){if(error.code!=='FRIDAY_BROWSER_READ_TIMEOUT')throw error;}
 return browserRead(action,timeoutMs);
}
