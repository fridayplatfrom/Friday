// Keep provider renderers mounted and painting underneath the opaque native UI.
// Only an explicit native dock selection may place a provider above that UI.
export function presentedDock(dock,revealed){return dock&&{...dock,visible:!!(dock.visible&&revealed?.site===dock.site&&revealed?.sessionId===dock.sessionId)};}
// Status publication must not turn every saved conversation into a live
// renderer. Opening/claiming a task, explicit focus and readiness probes still
// load their target; an already-loaded background task remains mounted.
export function providerMessageNeedsLoad(message){return !['harness-listen','harness-connection-notice'].includes(message?.type);}
const visibility=new WeakMap(),orders=new WeakMap();
function showView(view,shown){if(view&&visibility.get(view)!==shown){view.setVisible(shown);visibility.set(view,shown);}}
export function arrangeBackgroundViews({contentView,harness,pages,dock,healthy,width,height}){
 pages=[...pages];
 harness?.setBounds({x:0,y:0,width,height});showView(harness,healthy);
 let revealed;
 for(const page of pages){
  const show=healthy&&dock?.visible===true&&dock.pageId===page.id;
  if(show){page.view.setBounds(dock.bounds);revealed=page.view;}
  // The recovery shell must stay opaque too if the native interface fails.
  showView(page.view,healthy);
 }
 const previous=orders.get(contentView),current=[harness,revealed,...pages.map(p=>p.view)];
 if(!previous||previous.length!==current.length||current.some((view,i)=>view!==previous[i])){
  if(harness)contentView.addChildView(harness);
  if(revealed)contentView.addChildView(revealed);
  orders.set(contentView,current);
 }
}
