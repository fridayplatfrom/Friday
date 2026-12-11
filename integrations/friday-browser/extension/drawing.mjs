import {STICKERS,FONTS,arrowGeometry,markerPoints,dashPattern,sparklinePoints} from './drawing-style.mjs';
// A bounded declarative scene, never arbitrary SVG, HTML, scripts or remote assets.
const num={type:'number',minimum:0,maximum:16384},str={type:'string'},id={type:'string',maxLength:100};
export const shapeSchema={type:'object',additionalProperties:false,required:['type','x','y'],properties:{type:{enum:['rect','highlight','redact','ellipse','line','arrow','text','path','marker','sticker','phrase_highlight','sparkline']},x:num,y:num,rotation:{type:'number',minimum:-180,maximum:180},bend:{type:'number',minimum:-2048,maximum:2048},dash:{enum:['solid','dashed','dotted']},font:{enum:['sans','serif','handwritten']},emoji:{enum:STICKERS},values:{type:'array',minItems:2,maxItems:80,items:{type:'number',minimum:-1e12,maximum:1e12}},occurrence:{type:'integer',minimum:1,maximum:100},width:num,height:num,x2:num,y2:num,text:{type:'string',maxLength:500},color:str,fill:str,strokeWidth:{type:'number',minimum:1,maximum:32},fontSize:{type:'number',minimum:8,maximum:160},points:{type:'array',minItems:2,maxItems:500,items:{type:'array',minItems:2,maxItems:2,items:num}},elementId:{type:'string',pattern:'^e[0-9]{1,8}$'}}};
const shapes={type:'array',maxItems:100,items:shapeSchema},size={type:'integer',minimum:16,maximum:4096};
const tool=(description,properties,required)=>({description,arguments:Object.fromEntries(required.map(k=>[k,k])),parameters:{type:'object',additionalProperties:false,properties,required}});
export const DRAWING_TOOLS={
 annotate_screenshot:tool('Create a saved annotated COPY of an owned screenshot. Coordinates are source image pixels; inspect screenshot dimensions first. Supports marker highlights, stickers, curved or dashed arrows, handwritten or serif labels, and redaction. Original is unchanged. Not automatically shared with the model.',{captureId:id,title:str,shapes},['captureId','title','shapes']),
 drawing_create:tool('Create vector artwork/diagrams from bounded shapes on a blank canvas. Pixel coordinates. Saves PNG preview and editable scene. No arbitrary SVG or image generation.',{title:str,width:size,height:size,background:str,shapes},['title','width','height','background','shapes']),
 draw_on_page:tool('Replace Friday’s visual drawing overlay on this task page. Use documentId from a fresh read. Coordinates are CSS pixels in document space (follow window scroll). Optional elementId attaches that shape to an observed element; x/y are offsets from its top-left. Use phrase_highlight with exact text and optional 1-based occurrence for wrapping phrase highlights. x/y are required but ignored for this shape. Marker, sticker, curved and dashed arrow styles also work. Sparkline draws a small chart from supplied real values. Hidden on URL changes; missing anchors are hidden.',{tabId:{type:'integer',minimum:0},documentId:id,shapes},['tabId','documentId','shapes']),
 clear_drawing:tool('Remove Friday’s page drawing overlay. Does not undo website changes or remove saved artwork.',{tabId:{type:'integer',minimum:0}},['tabId']),
 export_drawing:tool('Save this workspace’s drawing to Space as PNG or self-contained SVG. Does not automatically start a browser download. SVG includes the screenshot when applicable.',{drawingId:id,format:{enum:['png','svg']}},['drawingId','format'])
};
export function color(value,fallback='#a9dec3'){if(value===undefined)return fallback;if(typeof value!=='string'||!(/^(#[a-f0-9]{3}|#[a-f0-9]{6}|#[a-f0-9]{8})$/i.test(value)||value==='none'))throw Error('Use a hex color or none.');return value;}
export function validateShapes(shapes,{anchors=false}={}){
 if(!Array.isArray(shapes)||shapes.length>100)throw Error('Draw at most 100 shapes.');let count=0;
 for(const s of shapes){if(!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).some(k=>!Object.hasOwn(shapeSchema.properties,k))||!shapeSchema.properties.type.enum.includes(s.type))throw Error('Unsupported drawing shape.');
  for(const k of ['x','y','width','height','x2','y2'])if((['x','y'].includes(k)||s[k]!==undefined)&&(!Number.isFinite(s[k])||s[k]<0||s[k]>16384))throw Error('Drawing coordinates must be finite pixels between 0 and 16384.');
  if(['rect','highlight','redact','ellipse','marker','sparkline'].includes(s.type)&&(!s.width||!s.height))throw Error('A shape needs a positive width and height.');
  if(['line','arrow'].includes(s.type)&&(s.x2===undefined||s.y2===undefined))throw Error('A line needs its endpoint.');
  if(['text','phrase_highlight'].includes(s.type)&&(typeof s.text!=='string'||!s.text.trim()||s.text.length>500))throw Error('Use 1–500 characters of drawing text.');
  if(s.text!==undefined&&(typeof s.text!=='string'||s.text.length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s.text)))throw Error('Invalid drawing text.');
  for(const [k,min,max] of [['strokeWidth',1,32],['fontSize',8,160]])if(s[k]!==undefined&&(!Number.isFinite(s[k])||s[k]<min||s[k]>max))throw Error('Invalid '+k+'.');
  if(s.type==='phrase_highlight'&&!anchors)throw Error('Phrase highlights require a live browser page. Use a marker on a screenshot.');
  if(s.type==='sparkline'&&(!Array.isArray(s.values)||s.values.length<2||s.values.length>80||s.values.some(value=>!Number.isFinite(value)||Math.abs(value)>1e12)))throw Error('A sparkline needs 2–80 finite data values.');
  if(s.type==='sticker'&&!STICKERS.includes(s.emoji))throw Error('Choose a sticker from the offered set.');
  if(s.font!==undefined&&!['sans','serif','handwritten'].includes(s.font))throw Error('Invalid drawing font.');
  if(s.dash!==undefined&&!['solid','dashed','dotted'].includes(s.dash))throw Error('Invalid line style.');
  if(s.occurrence!==undefined&&(s.type!=='phrase_highlight'||!Number.isInteger(s.occurrence)||s.occurrence<1||s.occurrence>100))throw Error('Invalid phrase occurrence.');
  for(const [key,limit] of [['rotation',180],['bend',2048]])if(s[key]!==undefined&&(!Number.isFinite(s[key])||Math.abs(s[key])>limit))throw Error('Invalid '+key+'.');
  color(s.color);color(s.fill,'none');
  if(s.elementId!==undefined&&(!anchors||typeof s.elementId!=='string'||!/^e\d{1,8}$/.test(s.elementId)))throw Error('Element anchors require a current page observation.');
  if(s.type==='path'||s.points!==undefined){if(!Array.isArray(s.points)||s.points.length<2||s.points.length>500||s.points.some(p=>!Array.isArray(p)||p.length!==2||p.some(n=>!Number.isFinite(n)||n<0||n>16384)))throw Error('Invalid freehand points.');count+=s.points.length;}
 }if(count>5000)throw Error('Use at most 5000 freehand points.');return structuredClone(shapes);
}
export function validateDrawing(call){if(!DRAWING_TOOLS[call.name])return;const a=call.arguments;if(a.shapes)validateShapes(a.shapes,{anchors:call.name==='draw_on_page'});else if(['drawing_create','annotate_screenshot','draw_on_page'].includes(call.name))throw Error('Shapes are required.');
 if(['drawing_create','annotate_screenshot'].includes(call.name)&&typeof a.title!=='string')throw Error('Drawing title is required.');
 if('title'in a&&(typeof a.title!=='string'||!a.title.trim()||a.title.length>100))throw Error('Use a drawing title of 1–100 characters.');
 for(const key of ['captureId','drawingId','documentId'])if(key in a&&(typeof a[key]!=='string'||!a[key]||a[key].length>100))throw Error('Invalid drawing reference.');
 if(call.name==='drawing_create'){if(!Number.isInteger(a.width)||!Number.isInteger(a.height)||a.width<16||a.height<16||a.width>4096||a.height>4096||a.width*a.height>8388608)throw Error('Canvas is limited to 4096 pixels per side and 8 megapixels.');color(a.background);}
 if(call.name==='export_drawing'&&!['png','svg'].includes(a.format))throw Error('Choose PNG or SVG.');
}
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function shapeNodes(s){
 const c=color(s.color),w=s.strokeWidth||3,base={stroke:c,'stroke-width':w,'stroke-linecap':'round','stroke-linejoin':'round',fill:color(s.fill,'none')},node=(tag,attrs,text)=>({tag,attrs,text});
 if(['rect','highlight','redact'].includes(s.type))return [node('rect',{...base,x:s.x,y:s.y,width:s.width,height:s.height,...s.type==='highlight'?{fill:c,'fill-opacity':.28,stroke:'none'}:s.type==='redact'?{fill:'#000000',stroke:'none'}:{rx:6}})];
 if(s.type==='ellipse')return [node('ellipse',{...base,cx:s.x+s.width/2,cy:s.y+s.height/2,rx:s.width/2,ry:s.height/2})];
 if(s.type==='marker')return [node('polygon',{points:markerPoints(s).map(p=>p.join(',')).join(' '),fill:c,'fill-opacity':.42})];
 if(s.type==='text'||s.type==='sticker'){
  const sticker=s.type==='sticker';
  return [node('text',{x:s.x,y:s.y,fill:sticker?'#ffffff':c,'font-family':FONTS[sticker?'emoji':s.font||'sans'],'font-size':s.fontSize||(sticker?44:24),'font-weight':sticker?400:600,'dominant-baseline':'text-before-edge',...(s.rotation?{transform:'rotate('+s.rotation+' '+s.x+' '+s.y+')'}:{})},sticker?s.emoji:s.text)];
 }
 if(s.type==='sparkline')return [node('polyline',{...base,fill:'none',points:sparklinePoints(s).map(p=>p.join(',')).join(' ')})];
 if(s.type==='path')return [node('polyline',{...base,points:s.points.map(p=>p.join(',')).join(' ')})];
 const lineStyle={...base,fill:'none'};
 const dash=dashPattern(s.dash,w);if(dash.length)lineStyle['stroke-dasharray']=dash.join(' ');
 if(s.type==='line')return [node('line',{...lineStyle,x1:s.x,y1:s.y,x2:s.x2,y2:s.y2})];
 const {cx,cy,head}=arrowGeometry(s);
 return [node('path',{...lineStyle,d:'M '+s.x+' '+s.y+' Q '+cx+' '+cy+' '+s.x2+' '+s.y2}),
  node('polyline',{...base,fill:'none',points:head.map(p=>p.join(',')).join(' ')})];
}
export function drawingSVG(scene,backgroundImage){validateShapes(scene.shapes);if(!Number.isInteger(scene.width)||!Number.isInteger(scene.height)||scene.width<1||scene.height<1||scene.width>8192||scene.height>8192||scene.width*scene.height>16777216)throw Error('Invalid SVG dimensions.');if(backgroundImage&&!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(backgroundImage))throw Error('Only an embedded owned PNG is allowed.');return `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}" viewBox="0 0 ${scene.width} ${scene.height}">`+(backgroundImage?`<image width="${scene.width}" height="${scene.height}" href="${backgroundImage}"/>`:`<rect width="100%" height="100%" fill="${color(scene.background,'#202324')}"/>`)+scene.shapes.flatMap(shapeNodes).map(n=>`<${n.tag} ${Object.entries(n.attrs).map(([k,v])=>`${k}="${escape(v)}"`).join(' ')}>${n.text===undefined?'':escape(n.text)}</${n.tag}>`).join('')+'</svg>';}
export function paintShapes(ctx,shapes){for(const s of shapes){ctx.save();ctx.strokeStyle=color(s.color)==='none'?'transparent':color(s.color);ctx.fillStyle=color(s.fill,'none')==='none'?'transparent':s.fill;ctx.lineWidth=s.strokeWidth||3;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
 if(['rect','highlight','redact'].includes(s.type)){if(s.type==='highlight'){ctx.globalAlpha=.28;ctx.fillStyle=color(s.color);}if(s.type==='redact'){ctx.fillStyle='#000';ctx.globalAlpha=1;}ctx.rect(s.x,s.y,s.width,s.height);ctx.fill();if(s.type==='rect')ctx.stroke();}
 else if(s.type==='ellipse'){ctx.ellipse(s.x+s.width/2,s.y+s.height/2,s.width/2,s.height/2,0,0,Math.PI*2);ctx.fill();ctx.stroke();}
 else if(s.type==='marker'){ctx.fillStyle=color(s.color);ctx.globalAlpha=.42;markerPoints(s).forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();}
 else if(s.type==='text'||s.type==='sticker'){const sticker=s.type==='sticker';ctx.fillStyle=sticker?'#fff':color(s.color);ctx.translate(s.x,s.y);ctx.rotate((s.rotation||0)*Math.PI/180);ctx.font=`${sticker?400:600} ${s.fontSize||(sticker?44:24)}px ${FONTS[sticker?'emoji':s.font||'sans']}`;ctx.textBaseline='top';ctx.fillText(sticker?s.emoji:s.text,0,0);}
 else if(s.type==='path'||s.type==='sparkline'){(s.type==='path'?s.points:sparklinePoints(s)).forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();}
 else{
  ctx.setLineDash(dashPattern(s.dash,ctx.lineWidth));ctx.moveTo(s.x,s.y);
  if(s.type==='arrow'){const {cx,cy,head}=arrowGeometry(s);ctx.quadraticCurveTo(cx,cy,s.x2,s.y2);ctx.stroke();ctx.beginPath();ctx.setLineDash([]);head.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));}
  else ctx.lineTo(s.x2,s.y2);
  ctx.stroke();
 }ctx.restore();}}
export async function rasterDrawing(scene,baseBlob){const canvas=new OffscreenCanvas(scene.width,scene.height),ctx=canvas.getContext('2d');if(baseBlob){const image=await createImageBitmap(baseBlob);try{ctx.drawImage(image,0,0,scene.width,scene.height);}finally{image.close();}}else if(scene.background!=='none'){ctx.fillStyle=color(scene.background,'#202324');ctx.fillRect(0,0,scene.width,scene.height);}paintShapes(ctx,scene.shapes);return canvas.convertToBlob({type:'image/png'});}
export class DrawingStore{
 constructor(storage){this.storage=storage;this.lock=Promise.resolve();}
 async list(owner){return ((await this.storage.get('fridayDrawings')).fridayDrawings||[]).filter(r=>r.owner===owner);}
 async get(owner,id){const row=(await this.list(owner)).find(r=>r.id===id);if(!row)throw Error('Drawing is unavailable in this workspace.');return row;}
 update(change){
  const work=this.lock.then(async()=>{
   const rows=(await this.storage.get('fridayDrawings')).fridayDrawings||[];
   const result=change(rows);
   await this.storage.set({fridayDrawings:rows});
   return result;
  });
  this.lock=work.catch(()=>{});return work;
 }
 save(row){return this.update(rows=>{
  if(rows.filter(r=>r.owner===row.owner).length>=40)throw Error('Drawing library is full (40 per workspace).');
  rows.push(row);return row;
 });}
 rename(owner,id,title){
  if(typeof title!=='string'||!title.trim()||title.trim().length>100||/[\u0000-\u001f]/.test(title))throw Error('Enter a drawing title of 1–100 characters.');
  return this.updateDrawing(owner,id,{title:title.trim()});
 }
 setFavorite(owner,id,favorite){
  if(typeof favorite!=='boolean')throw Error('Invalid favorite setting.');
  return this.updateDrawing(owner,id,{favorite});
 }
 setArchived(owner,ids,archived,expected){
  if(typeof archived!=='boolean')throw Error('Invalid archive setting.');
  if(!Array.isArray(ids)||!ids.length||ids.length>8||new Set(ids).size!==ids.length)throw Error('Select up to eight distinct drawings.');
  return this.update(rows=>{
   const targets=ids.map(id=>rows.findIndex(row=>row.owner===owner&&row.id===id));
   if(targets.includes(-1))throw Error('A selected drawing is unavailable in this workspace.');
   if(expected!==undefined&&targets.some(index=>(rows[index].archived===true)!==expected))throw Error('The archive state changed. Reopen Drawings.');
   for(const index of targets)rows[index]={...rows[index],archived};
   return {archived};
  });
 }
 duplicate(owner,ids,operationId){
  if(!Array.isArray(ids)||!ids.length||ids.length>8||new Set(ids).size!==ids.length)throw Error('Select up to eight distinct drawings.');
  if(typeof operationId!=='string'||!operationId||operationId.length>100)throw Error('Invalid duplication request.');
  return this.update(rows=>{
   const owned=rows.filter(row=>row.owner===owner);
   const previous=owned.filter(row=>row.duplicateOperationId===operationId);
   if(previous.length){
    if(previous.length!==ids.length||previous.some((row,index)=>row.duplicateSourceId!==ids[index]))throw Error('Duplication request already used for another selection.');
    return previous;
   }
   const originals=ids.map(id=>owned.find(row=>row.id===id));
   if(originals.some(row=>!row))throw Error('A selected drawing is unavailable in this workspace.');
   if(owned.length+originals.length>40)throw Error('Drawing library is full (40 per workspace).');
   const titles=new Set(owned.map(row=>row.title.toLocaleLowerCase()));
   const copies=originals.map(original=>{
    let title,suffix=' copy',number=2;
    while(true){
     title=original.title.slice(0,100-suffix.length).trimEnd()+suffix;
     if(!titles.has(title.toLocaleLowerCase()))break;
     suffix=' copy '+number++;
    }
    titles.add(title.toLocaleLowerCase());
    return {id:'dr-'+crypto.randomUUID(),owner,title,scene:structuredClone(original.scene),
     captureId:original.captureId,baseCaptureId:original.baseCaptureId,createdAt:Date.now(),
     duplicateOperationId:operationId,duplicateSourceId:original.id};
   });
   rows.push(...copies);return copies;
  });
 }
 updateDrawing(owner,id,changes){
  return this.update(rows=>{
   const index=rows.findIndex(row=>row.owner===owner&&row.id===id);
   if(index<0)throw Error('Drawing is unavailable in this workspace.');
   rows[index]={...rows[index],...changes};
   return changes;
  });
 }
}
