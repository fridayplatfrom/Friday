import test from 'node:test';import assert from 'node:assert/strict';import {taskNotStarted} from '../task-ack.mjs';
const message=text=>({role:'user',source:{kind:'user'},content:[{type:'text',text}]});
const base={tools:[{name:'write'}],messages:[message('Implement the dashboard now.')]};
test('only an unstarted direct action request gets readiness recovery',()=>{
 assert.equal(taskNotStarted('I’m ready to implement the dashboard.',base),true);
 assert.equal(taskNotStarted('I’m inspecting the existing project first. I’ll preserve existing files and continue the build.',base),true);
 assert.equal(taskNotStarted('I’ll inspect the existing backend, frontend, and managed server state first, then make targeted fixes without touching existing user or order records.',base),true);
 for(const options of [{...base,purpose:'compact'},{...base,tools:[]},{...base,toolChoice:'none'},{...base,messages:[message('Are you ready to implement it?')]},{...base,messages:[...base.messages,{role:'tool',content:[]}]},{...base,messages:[message('Continue explaining the plan.')]}])assert.equal(taskNotStarted('I am ready to continue.',options),false);
 assert.equal(taskNotStarted('The dashboard is complete.',base),false);assert.equal(taskNotStarted('I need your approval before proceeding.',base),false);
});
