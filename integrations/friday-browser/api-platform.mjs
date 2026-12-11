// Browser ports for the small Harness runtime seams used by stream/replay.ts.
export const brandString=value=>value;
export class LlmError extends Error{constructor(message,code){super(message);this.code=code;}}
export const CONTEXT_WINDOW_EXCEEDED_CODE='CONTEXT_WINDOW_EXCEEDED',EMPTY_RESPONSE_CODE='EMPTY_RESPONSE',QUOTA_EXCEEDED_CODE='QUOTA_EXCEEDED';
export const isQuotaExceededError=value=>/quota|insufficient_quota|billing|credit.*(?:exhaust|balance)/i.test(String(value));
export const isContextWindowExceededError=value=>/context.*(?:length|window|exceed)|too many tokens|maximum.*tokens/i.test(String(value));
