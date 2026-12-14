// Reuses the checked-in engine and actor layers. No external requests at run time.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const require=createRequire(import.meta.url);
const {build}=require('esbuild');
const R=s=>readFileSync(new URL(s,import.meta.url),'utf8');
const js=await build({entryPoints:[fileURLToPath(new URL('ui.mjs',import.meta.url))],
  bundle:true,platform:'browser',target:'es2022',format:'iife',write:false,
  legalComments:'inline',minify:true,charset:'utf8'});
const code=js.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const file=R('lab.html').replace('/*CSS*/',()=>R('lab.css')).replace('/*JS*/',()=>code);
const target=resolve(process.argv[2]||'white-sword-lab.html');
writeFileSync(target,file);
console.log(target,Buffer.byteLength(file));
