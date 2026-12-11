const crcTable=Uint32Array.from({length:256},(_,byte)=>{
 let value=byte;
 for(let bit=0;bit<8;bit++)value=(value>>>1)^((value&1)?0xedb88320:0);
 return value;
});

export function crc32(bytes){
 let crc=0xffffffff;
 for(const byte of bytes)crc=(crc>>>8)^crcTable[(crc^byte)&0xff];
 return (crc^0xffffffff)>>>0;
}

// PNG files already use compression. Browser exports can store them without recompressing.
export function zipParts(entries){
 const body=[],directory=[],encode=new TextEncoder();
 let offset=0,directorySize=0;
 for(const {name,bytes,compressed} of entries){
  const filename=encode.encode(name),data=compressed??bytes,crc=crc32(bytes),method=compressed?8:0;
  const local=new DataView(new ArrayBuffer(30));
  local.setUint32(0,0x04034b50,true);
  local.setUint16(4,20,true);
  local.setUint16(6,0x800,true); // UTF-8 paths
  local.setUint16(8,method,true);
  local.setUint16(12,0x5021,true);
  local.setUint32(14,crc,true);
  local.setUint32(18,data.length,true);
  local.setUint32(22,bytes.length,true);
  local.setUint16(26,filename.length,true);
  body.push(new Uint8Array(local.buffer),filename,data);
  const central=new DataView(new ArrayBuffer(46));
  central.setUint32(0,0x02014b50,true);
  central.setUint16(4,20,true);
  central.setUint16(6,20,true);
  central.setUint16(8,0x800,true);
  central.setUint16(10,method,true);
  central.setUint16(14,0x5021,true);
  central.setUint32(16,crc,true);
  central.setUint32(20,data.length,true);
  central.setUint32(24,bytes.length,true);
  central.setUint16(28,filename.length,true);
  central.setUint32(42,offset,true);
  directory.push(new Uint8Array(central.buffer),filename);
  offset+=local.byteLength+filename.length+data.length;
  directorySize+=central.byteLength+filename.length;
 }
 const end=new DataView(new ArrayBuffer(22));
 end.setUint32(0,0x06054b50,true);
 end.setUint16(8,entries.length,true);
 end.setUint16(10,entries.length,true);
 end.setUint32(12,directorySize,true);
 end.setUint32(16,offset,true);
 return [...body,...directory,new Uint8Array(end.buffer)];
}
