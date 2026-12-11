// SessionStore is instantiated with directory=null. Disk/media APIs are not
// browser capabilities and fail explicitly if a future caller tries them.
const unsupported=()=>{throw Error('Local filesystem access is unavailable in Friday Browser.');};
export const mkdirSync=unsupported,readFileSync=unsupported,writeFileSync=unsupported,renameSync=unsupported,existsSync=unsupported,join=unsupported;
