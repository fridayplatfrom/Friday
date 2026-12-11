// Explicit user preference, independent of page content or model arguments.
export function actionApprovals(state){return state.askBeforeActions===true;}
export function skipsActionApproval(state,task){return !actionApprovals(state)&&!task.uncertain;}
