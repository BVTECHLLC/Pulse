import {build} from 'esbuild'
import {readFileSync,mkdirSync,cpSync} from 'node:fs'
import {resolve} from 'node:path'
const to=resolve(process.argv[2]||'portal-output')
mkdirSync(to,{recursive:true})
const license=readFileSync('node_modules/ws/LICENSE','utf8').replaceAll('*/','* /')
await build({entryPoints:['backend/mount.mjs'],platform:'node',format:'esm',target:'node24',bundle:true,
 outfile:resolve(to,'mount.mjs'),legalComments:'inline',external:['bufferutil','utf-8-validate'],
 banner:{js:'/* ws\n'+license+'\n*/\nimport {createRequire as nodeRequire} from "node:module";const require=nodeRequire(import.meta.url);'}})
if(to!==resolve('.'))cpSync('dist',resolve(to,'dist'),{recursive:true})
