// Verification is scoped to observed state, never inferred from dispatch alone.
export function outcomeEvidence(name,result,{readOnly=false}={}){
 if(result.uncertain)return {state:'uncertain',failed:false};
 if(['assert_state','wait_for'].includes(name))return {state:result.passed===true?'verified-result':'mismatch',failed:result.passed!==true};
 if(result.isError)return {state:'reported-error',failed:true};
 if(name==='fill_form'){const complete=Number.isInteger(result.total)&&result.total>0&&Number.isInteger(result.completed)&&result.completed===result.total;return {state:complete?'verified-state':'mismatch',failed:!complete};}
 const matches=result.field?.matches??result.matches;
 if(['fill','type','check','select'].includes(name)&&typeof matches==='boolean')return {state:matches?'verified-state':'mismatch',failed:!matches};
 return {state:readOnly?'observed':'dispatched',failed:false};
}
