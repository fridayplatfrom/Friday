import {activeRequest} from './protocol.mjs';

// Recognize only a complete, short tool-shaped answer to an action request.
// This asks for a fresh protocol-correct reply; it NEVER executes bare JSON.
export function unprefixedToolRequest(text,options={}){
  if(options.purpose||!options.tools?.length||options.toolChoice==='none'||options.toolChoice?.kind==='none'||text.length>256)return false;
  const request=activeRequest(options)?.text||'';
  if(!/^(?:Friday isolated compatibility test:[^.]+\.\s*)?(?:please\s+)?(?:use|read|write|open|test|build|create|implement|fix|continue|resume|run)\b/i.test(request.trim()))return false;
  if(/\b(?:explain|example|do not execute|don't execute|do not run|don't run|without executing)\b/i.test(request))return false;
  let body=text.trim().replace(/^JSON\s+/i,'');
  const fence=body.match(/^```json\s*\n([\s\S]*?)\n```$/i);if(fence)body=fence[1];
  try{
    const call=JSON.parse(body);
    return !!call&&!Array.isArray(call)&&Object.keys(call).length===2&&Object.hasOwn(call,'name')&&Object.hasOwn(call,'arguments')&&options.tools.some(t=>t.name===call.name)&&!!call.arguments&&typeof call.arguments==='object'&&!Array.isArray(call.arguments);
  }catch{return false;}
}
