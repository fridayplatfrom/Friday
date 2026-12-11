const CHUNK=384*1024;
export const MAX_CAPTURE_BYTES=8*1024*1024;
export class CaptureStore{
 constructor(indexedDB=globalThis.indexedDB){this.idb=indexedDB;this.memory=new Map();}
 async open(){if(!this.idb)return null;if(!this.db)this.db=new Promise((resolve,reject)=>{const r=this.idb.open('friday-captures',1);let abandoned=false;r.onupgradeneeded=()=>r.result.createObjectStore('captures',{keyPath:'id'});r.onsuccess=()=>{if(abandoned){r.result.close();return;}r.result.onversionchange=()=>{r.result.close();this.db=null;};resolve(r.result);};r.onerror=()=>reject(r.error);r.onblocked=()=>{abandoned=true;reject(Error('Close older Friday views to upgrade image storage.'));};}).catch(error=>{this.db=null;throw error;});return this.db;}
 async put(blob,source){if(blob.type!=='image/png'||!blob.size||blob.size>MAX_CAPTURE_BYTES)throw Error('The selected image is too large. Select a smaller area.');const bytes=await blob.arrayBuffer(),sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');const meta={id:crypto.randomUUID(),name:'Friday-selection.png',mime:'image/png',size:blob.size,next:Math.ceil(blob.size/CHUNK),sha256,source,createdAt:Date.now()};const row={...meta,blob},db=await this.open();if(!db)this.memory.set(meta.id,row);else await new Promise((resolve,reject)=>{const tx=db.transaction('captures','readwrite');tx.objectStore('captures').put(row);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});return meta;}
 async get(id){const db=await this.open();if(!db)return this.memory.get(id);return new Promise((resolve,reject)=>{const r=db.transaction('captures').objectStore('captures').get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
 async ingest(dataURL,source){const blob=await(await fetch(dataURL)).blob();if(blob.type==='image/png')return this.put(blob,source);const image=await createImageBitmap(blob);try{const canvas=new OffscreenCanvas(image.width,image.height);canvas.getContext('2d').drawImage(image,0,0);return this.put(await canvas.convertToBlob({type:'image/png'}),source);}finally{image.close();}}
 async chunk(id,index){const row=await this.get(id);if(!row||!Number.isInteger(index)||index<0||index>=row.next)throw Error('Image chunk unavailable.');return {data:toBase64(new Uint8Array(await row.blob.slice(index*CHUNK,(index+1)*CHUNK).arrayBuffer()))};}
 async preview(id){const row=await this.get(id);if(!row)throw Error('Image unavailable.');return 'data:image/png;base64,'+toBase64(new Uint8Array(await row.blob.arrayBuffer()));}
 async thumbnail(id,{width,height}){
  const row=await this.get(id);if(!row)throw Error('Image unavailable.');
  const ratio=Math.min(1,168/width,120/height);
  const resizeWidth=Math.max(1,Math.round(width*ratio)),resizeHeight=Math.max(1,Math.round(height*ratio));
  const bitmap=await createImageBitmap(row.blob,{resizeWidth,resizeHeight,resizeQuality:'high'});
  try{
   const canvas=new OffscreenCanvas(resizeWidth,resizeHeight);
   canvas.getContext('2d').drawImage(bitmap,0,0);
   const png=await canvas.convertToBlob({type:'image/png'});
   return 'data:image/png;base64,'+toBase64(new Uint8Array(await png.arrayBuffer()));
  }finally{bitmap.close();}
 }
 async clear(){const db=await this.open();if(!db){this.memory.clear();return;}await new Promise((resolve,reject)=>{const tx=db.transaction('captures','readwrite');tx.objectStore('captures').clear();tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});}
}
function toBase64(bytes){let text='';for(let offset=0;offset<bytes.length;offset+=8192)text+=String.fromCharCode(...bytes.subarray(offset,offset+8192));return btoa(text);}
export function cropBounds(rect,viewport,image){
 const values=[rect?.x,rect?.y,rect?.width,rect?.height,viewport?.width,viewport?.height,image?.width,image?.height];if(values.some(n=>!Number.isFinite(n))||rect.x<0||rect.y<0||rect.width<8||rect.height<8||viewport.width<1||viewport.height<1||image.width<1||image.height<1||rect.x+rect.width>viewport.width+1||rect.y+rect.height>viewport.height+1)throw Error('Select an area inside the page.');
 const sx=image.width/viewport.width,sy=image.height/viewport.height,x=Math.floor(rect.x*sx),y=Math.floor(rect.y*sy);return {x,y,width:Math.min(image.width-x,Math.ceil(rect.width*sx)),height:Math.min(image.height-y,Math.ceil(rect.height*sy))};
}
export async function cropCapture(dataURL,rect,viewport){const blob=await (await fetch(dataURL)).blob(),image=await createImageBitmap(blob);try{const b=cropBounds(rect,viewport,image),canvas=new OffscreenCanvas(b.width,b.height);canvas.getContext('2d').drawImage(image,b.x,b.y,b.width,b.height,0,0,b.width,b.height);return await canvas.convertToBlob({type:'image/png'});}finally{image.close();}}
