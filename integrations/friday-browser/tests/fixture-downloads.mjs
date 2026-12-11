import fs from 'node:fs';
import {join} from 'node:path';

export function isolateFixtureDownloads(profile) {
 const downloadsPath=join(profile,'downloads');
 const preferences=join(profile,'Default');
 fs.mkdirSync(preferences,{recursive:true});
 fs.writeFileSync(join(preferences,'Preferences'),JSON.stringify({
  download:{default_directory:downloadsPath,prompt_for_download:false,directory_upgrade:true}
 }));
 return downloadsPath;
}
