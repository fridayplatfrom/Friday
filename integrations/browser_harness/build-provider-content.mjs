import {readFileSync,writeFileSync} from 'node:fs';
import {PROVIDERS} from './providers.mjs';
import {validateProviderCatalog,replaceExactlyOnce} from './provider-contract.mjs';
validateProviderCatalog(PROVIDERS);
// Standalone content entry remains usable if an older manifest did not load
// the new catalog script. Both copies are generated from the same contract.
const path=new URL('./extension/content.js',import.meta.url),source=readFileSync(path,'utf8');
const selectors=Object.fromEntries(Object.entries(PROVIDERS).map(([id,p])=>[id,p.selectors]));
const block='  // BEGIN FRIDAY GENERATED PRESETS\n  const presets = globalThis.FridayProviderCatalog ? Object.fromEntries(Object.entries(globalThis.FridayProviderCatalog).map(([id,p])=>[id,p.selectors])) : '+JSON.stringify(selectors)+';\n  // END FRIDAY GENERATED PRESETS';
if(!source.includes('// BEGIN FRIDAY GENERATED PRESETS'))throw new Error('Content contract build marker missing.');
const outputs=[[path,replaceExactlyOnce(source,/  \/\/ BEGIN FRIDAY GENERATED PRESETS[\s\S]*?  \/\/ END FRIDAY GENERATED PRESETS/,block,'content presets')]];
const turns=readFileSync(new URL('./provider-turns.mjs',import.meta.url),'utf8').replaceAll('export function ','function ');
outputs[0][1]=replaceExactlyOnce(outputs[0][1],/  \/\/ BEGIN GENERATED PROVIDER TURNS[\s\S]*?  \/\/ END GENERATED PROVIDER TURNS/,'  // BEGIN GENERATED PROVIDER TURNS\n'+turns+'  // END GENERATED PROVIDER TURNS','provider turn helpers');
const pairs=Object.values(PROVIDERS).map(p=>[p.id,p.name]);
const marks=JSON.parse(readFileSync(new URL('./assets/provider-marks.json',import.meta.url),'utf8'));
for(const id of Object.keys(PROVIDERS))if(!marks[id])throw Error('Provider logo is missing: '+id);
const client=new URL('./client.js',import.meta.url),clientSource=readFileSync(client,'utf8');
replaceExactlyOnce(clientSource,/const providers = \[[^\n]+;/,'','model list');
replaceExactlyOnce(clientSource,/const providerMarks = \{[\s\S]*?\};\s*\n\s*function Icon/,'','provider icons');
outputs.push([client,clientSource.replace(/const providers = \[[^\n]+;/,'const providers = '+JSON.stringify(pairs)+';').replace(/const providerMarks = \{[\s\S]*?\};\s*\n\s*function Icon/,'const providerMarks = '+JSON.stringify(marks,null,2)+';\n    function Icon')]);
const setup=new URL('./onboarding-client.mjs',import.meta.url),setupSource=readFileSync(setup,'utf8');
replaceExactlyOnce(setupSource,/const names=\[[^\n]+;/,'','setup choices');
outputs.push([setup,setupSource.replace(/const names=\[[^\n]+;/,'const names='+JSON.stringify(pairs)+';')]);
const hosts=[...new Set(Object.values(PROVIDERS).flatMap(p=>p.selectors.hosts))];
const preload=new URL('./desktop/provider-preload.cjs',import.meta.url),preloadSource=readFileSync(preload,'utf8');
replaceExactlyOnce(preloadSource,/if\(process\.isMainFrame&&\[[^\n]+?\]\.includes\(location\.hostname\)\)\{/,'','desktop hosts');
outputs.push([preload,preloadSource.replace(/if\(process\.isMainFrame&&\[[^\n]+?\]\.includes\(location\.hostname\)\)\{/,'if(process.isMainFrame&&'+JSON.stringify(hosts)+'.includes(location.hostname)){')]);
const manifest=new URL('./extension/manifest.json',import.meta.url),manifestSource=JSON.parse(readFileSync(manifest,'utf8'));
manifestSource.content_scripts[0].matches=hosts.map(host=>'https://'+host+'/*');
outputs.push([manifest,JSON.stringify(manifestSource,null,2)+'\n']);
outputs.push([new URL('./extension/provider-icons.js',import.meta.url),'// Vendored Lobe Icons 1.97.0 (MIT); assets/provider-icons-LICENSE.txt.\nglobalThis.FridayProviderMarks='+JSON.stringify(marks)+';\n']);
for(const [file,value]of outputs){if(process.argv.includes('--check')){if(readFileSync(file,'utf8')!==value)throw Error('Run node build-provider-content.mjs: '+file.pathname);}else writeFileSync(file,value);}
