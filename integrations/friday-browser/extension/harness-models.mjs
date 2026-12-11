import {openApiSettings} from './api-settings.mjs';
// Minimal UI around the existing provider bindings. Checks never send a prompt.
import './vendor/provider-icons.js';
import './vendor/provider-catalog.js';
export function modelIcon(site){const icon=document.createElement('span');icon.className='friday-provider-mark';icon.innerHTML='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'+(globalThis.FridayProviderMarks[site]||'<path d="M4 5h16v14H4zM8 9l-2 3 2 3m8-6 2 3-2 3m-5-7-2 8" fill="none" stroke="currentColor" stroke-width="1.5"/>')+'</svg>';return icon;}
const websiteStatus={busy:'Answer in progress',loading:'Website loading','needs-attention':'Sign in or open the chat editor','permission-required':'Website access needed',unavailable:'Connection unavailable','not-open':'Not connected'};
export async function installHarnessModels({request,onSelect=()=>{}}){
 const dialog=document.createElement('dialog');dialog.className='models-dialog';dialog.setAttribute('aria-label','Models');document.body.append(dialog);
 let busy=false,localError='';
 function updateBusy(){
  dialog.setAttribute('aria-busy',String(busy));
  for(const button of dialog.querySelectorAll('.model-row,.model-api,.check-connection'))button.disabled=busy;
 }
 async function run(action){
  if(busy)return;
  busy=true;localError='';dialog.querySelector('[role="alert"]')?.remove();updateBusy();
  try{await action();}catch(error){showError(error.message);}
  finally{
   try{await draw();}catch(error){showError(error.message);}
   finally{busy=false;updateBusy();}
  }
 }
 async function draw(){
  const state=await request('state');
  const scrollTop=dialog.querySelector('.model-rows')?.scrollTop||0;
  dialog.replaceChildren();
  const header=document.createElement('div');header.className='models-heading';const heading=document.createElement('h1');heading.textContent='Models';const close=document.createElement('button');close.className='icon';close.textContent='×';close.setAttribute('aria-label','Back to Friday');close.onclick=()=>{dialog.close();void request('setup',{action:'skip'});};header.append(heading,close);dialog.append(header);
  const rows=document.createElement('div');rows.className='model-rows';dialog.append(rows);const addApi=document.createElement('button');addApi.type='button';addApi.className='text-button model-api';addApi.textContent='API connections';addApi.onclick=()=>void openApiSettings(request,async event=>{await onSelect();if(event?.selected)dialog.close();else await draw();});dialog.append(addApi);
  for(const provider of state.providers){
   const button=document.createElement('button');button.className='model-row';button.type='button';button.setAttribute('aria-label',provider.name);button.setAttribute('aria-pressed',String(state.provider===provider.id));button.disabled=busy;
   const label=document.createElement('span');label.textContent=provider.name;const dot=document.createElement('i'),health=state.modelHealth?.[provider.id];dot.className='model-health'+(health?.ready?' ready':'');
   dot.title=provider.api
    ?(health?.ready?'Configured — use Send test to verify':'API key or configuration needed')
    :websiteStatus[health?.state]||(health?.ready?'Ready':'Open to connect');
   button.setAttribute('aria-description',dot.title);button.append(modelIcon(provider.id),label,dot);
   button.onclick=()=>void run(async()=>{
    if(provider.api){await request('select-provider',{site:provider.id});await onSelect();dialog.close();return;}
    button.classList.add('loading');
    if(!await chrome.permissions.request({origins:provider.hosts.map(host=>'https://'+host+'/*')}))throw Error('Access needed.');
    const selected=await request('setup',{action:'select',site:provider.id});
    if(selected.health?.ready)dialog.close();
    await onSelect();
   });rows.append(button);
  }
  const check=document.createElement('button');check.type='button';check.className='text-button check-connection';check.textContent='Check connection';check.onclick=()=>void run(async()=>{check.textContent='Checking…';await onSelect(await request('connection-check'));});
  dialog.append(check);rows.scrollTop=scrollTop;updateBusy();if(localError)showError(localError);
 }
 function showError(value){localError=value;let error=dialog.querySelector('[role="alert"]');if(!error){error=document.createElement('p');error.setAttribute('role','alert');dialog.append(error);}error.textContent=value;}
 dialog.addEventListener('cancel',()=>{void request('setup',{action:'skip'});});
 return {async show(){await request('setup',{action:'show'});await draw();if(!dialog.open)dialog.showModal();},dispose(){dialog.remove();}};
}
