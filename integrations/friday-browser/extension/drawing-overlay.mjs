import {preparePhraseRanges,phraseRects,selectedPhrase} from './drawing-phrases.mjs';
import {validateShapes,shapeNodes,color} from './drawing.mjs';
// Passive visual layer; never takes focus or intercepts website input.
if(!globalThis.FridayDrawingOverlay){
 let host,root,scene=[],url='',hidden=false,resolver,scheduled=false,observer,timer,ranges=[],phraseKeys=[];
 const ns='http://www.w3.org/2000/svg';
 function clear(){host?.remove();host=root=null;scene=[];ranges=[];phraseKeys=[];resolver=null;observer?.disconnect();observer=null;clearInterval(timer);timer=null;}
 function render(){scheduled=false;if(!host)return;if(location.href!==url){clear();return;}const display=hidden?'none':'block';if(host.style.display!==display)host.style.setProperty('display',display,'important');
  for(const [index,shape] of scene.entries()){const group=root.children[index];
   if(ranges[index]){
    const rects=phraseRects(ranges[index],shape.text);
    const geometry=rects.map(r=>[r.x,r.y+r.height*.1,r.width,r.height*.84]);
    const key=JSON.stringify(geometry);
    if(phraseKeys[index]!==key){
     phraseKeys[index]=key;
     group.replaceChildren(...geometry.map(([x,y,width,height])=>{
      const rect=document.createElementNS(ns,'rect');
      for(const [k,v] of Object.entries({x,y,width,height,rx:3,fill:color(shape.color),'fill-opacity':.36}))rect.setAttribute(k,String(v));
      return rect;
     }));
    }
    continue;
   }
   let x=-scrollX,y=-scrollY;if(shape.elementId){const e=resolver(shape.elementId);if(!e?.isConnected||!e.getClientRects().length){group.setAttribute('display','none');continue;}const r=e.getBoundingClientRect();x=r.x;y=r.y;}group.removeAttribute('display');const transform=`translate(${x},${y})`;if(group.getAttribute('transform')!==transform)group.setAttribute('transform',transform);
  }
 }
 function schedule(){if(host&&!scheduled){scheduled=true;requestAnimationFrame(render);}}
 addEventListener('scroll',schedule,true);addEventListener('resize',schedule);addEventListener('popstate',schedule);addEventListener('hashchange',schedule);
 // Detect SPA navigation and moving anchors, without forcing a permanent animation loop.
 globalThis.FridayDrawingOverlay={set(shapes,resolve,preparedRanges){validateShapes(shapes,{anchors:true});for(const s of shapes)if(s.elementId&&!resolve(s.elementId)?.isConnected)throw Error('Drawing anchor expired. Read the page again.');const prepared=preparedRanges||preparePhraseRanges(shapes,resolve);clear();url=location.href;scene=structuredClone(shapes);resolver=resolve;ranges=prepared;
  host=document.createElement('div');host.id='friday-drawing-overlay';host.setAttribute('aria-hidden','true');host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;z-index:2147483500!important;pointer-events:none!important;overflow:hidden!important;';const shadow=host.attachShadow({mode:'closed'});root=document.createElementNS(ns,'svg');root.setAttribute('width','100%');root.setAttribute('height','100%');root.style.cssText='display:block;overflow:hidden;pointer-events:none';for(const shape of scene){const group=document.createElementNS(ns,'g');for(const n of shape.type==='phrase_highlight'?[]:shapeNodes(shape)){const node=document.createElementNS(ns,n.tag);for(const [k,v] of Object.entries(n.attrs))node.setAttribute(k,String(v));if(n.text!==undefined)node.textContent=n.text;group.append(node);}root.append(group);}shadow.append(root);document.documentElement.append(host);observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});timer=setInterval(schedule,250);render();return {drawn:true,count:scene.length,visualOnly:true,coordinateSpace:'document-css-pixels',url:location.origin+location.pathname};},
  highlightSelection(expectedText,fill){
   const {text,occurrence,range}=selectedPhrase(expectedText);
   const shape={type:'phrase_highlight',x:0,y:0,text,occurrence,color:fill};
   validateShapes([shape],{anchors:true});
   if(!host?.isConnected||location.href!==url){
    this.set([shape],()=>null,[range]);
    return {count:1};
   }
   const previous=ranges.findIndex((r,index)=>r&&scene[index].text===text&&
     r.startContainer.getRootNode()===range.startContainer.getRootNode()&&
     r.compareBoundaryPoints(Range.START_TO_START,range)===0&&
     r.compareBoundaryPoints(Range.END_TO_END,range)===0);
   if(previous>=0){
    scene[previous].color=fill;
    phraseKeys[previous]=undefined;
   }else{
    if(scene.length>=100)throw Error('This page has 100 marks. Save or hide the current overlay first.');
    scene.push(shape);
    ranges.push(range);
    root.append(document.createElementNS(ns,'g'));
   }
   render();
   return {count:scene.length};
  },
  snapshot(describe){
   if(!host?.isConnected||location.href!==url||!scene.length)throw Error('There are no visible page annotations to save.');
   const entries=[];
   for(const shape of scene){
    const {elementId,...rest}=shape;
    const anchor=elementId?describe(resolver(elementId)):null;
    if(elementId&&!anchor)continue;
    entries.push({shape:structuredClone(rest),anchor});
   }
   return {entries,viewportWidth:innerWidth,skipped:scene.length-entries.length};
  },
  restore(snapshot,findAnchor){
   const targets=new Map(),candidate=[];
   for(const [index,{shape,anchor}] of snapshot.entries.entries()){
    if(!anchor){
     if(shape.type==='phrase_highlight'||snapshot.viewportWidth===innerWidth)candidate.push(shape);
     continue;
    }
    const target=findAnchor(anchor);
    if(!target)continue;
    const elementId='e'+(index+1);targets.set(elementId,target);candidate.push({...shape,elementId});
   }
   const resolve=id=>targets.get(id);
   validateShapes(candidate,{anchors:true});
   const found=preparePhraseRanges(candidate,resolve,true);
   const shapes=candidate.filter((_,index)=>found[index]!==undefined);
   const skipped=snapshot.entries.length-shapes.length;
   if(!shapes.length)return {restored:0,skipped};
   this.set(shapes,resolve,found.filter(range=>range!==undefined));
   return {restored:shapes.length,skipped};
  },
  clear(){clear();return {cleared:true,visualOnly:true};},visibility(value){hidden=value;render();},inspect(){return {count:scene.length,visible:!!host&&!hidden,url};}};
}
