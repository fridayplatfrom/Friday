// The shared source expects synchronous SHA-256 catalog identity. Chrome's
// WebCrypto is asynchronous, so the current registry is hashed before use.
// No substitute hash algorithm and no model-supplied authority are introduced.
const hashes=new Map();
export const randomUUID=()=>crypto.randomUUID();
export async function prepareHash(value){
 const text=typeof value==='string'?value:JSON.stringify(value);
 if(!hashes.has(text)){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));hashes.set(text,[...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,'0')).join(''));}
 return hashes.get(text);
}
export function createHash(algorithm){
 if(algorithm!=='sha256')throw Error('Only shared catalog SHA-256 is supported.');let text='';
 return {update(value){if(typeof value!=='string')throw Error('Catalog hash requires a string.');text+=value;return this;},digest(format){if(format!=='hex'||!hashes.has(text))throw Error('The current catalog must be prepared before synchronous discovery.');return hashes.get(text);}};
}
