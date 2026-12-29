import fs from 'node:fs'
import path from 'node:path'
import {build} from 'esbuild'
const dev=process.argv.includes('--qa')
const text=p=>fs.readFileSync(p,'utf8'), copy=fs.copyFileSync
const fonts='public/assets/fonts/'
fs.mkdirSync(fonts,{recursive:true})
for(const [face,weight] of [['cinzel',600],['cinzel',700],['nunito-sans',600],['nunito-sans',800]]){
 copy(`node_modules/@fontsource/${face}/files/${face}-latin-${weight}-normal.woff2`,fonts+face+weight+'.woff2')
}
fs.mkdirSync('dist',{recursive:true})
fs.cpSync('public/assets','dist/assets',{recursive:true})
const assets={}
const mime={jpg:'image/jpeg',glb:'model/gltf-binary',mp3:'audio/mpeg',webp:'image/webp',woff2:'font/woff2'}
for(const id of fs.readdirSync('public/assets',{recursive:true})){
 const p=path.join('public/assets',id)
 if(fs.statSync(p).isFile()){
  const type=mime[id.split('.').at(-1)]
  if(!type)throw Error('Missing MIME for '+id)
  assets[id.replaceAll('\\','/')] = 'data:'+type+';base64,'+fs.readFileSync(p).toString('base64')
 }
}
const result=await build({entryPoints:['src/client.js'],write:false,bundle:true,loader:{'.txt':'text'},define:{__DEV__:String(dev)},minify:!dev,legalComments:'none',target:['chrome105','safari16'],format:'iife'})
const sheets=['style.css','homestead.css','shipyard.css','challenges.css','frontier.css']
const extras=fs.readdirSync('src').filter(n=>n.endsWith('.css')&&!sheets.includes(n)).sort()
const js=result.outputFiles[0].text,css=[...sheets,...extras,'../../vale/release.css','../../vale/wayfinder.css'].map(n=>text('src/'+n)).join('\n')
const template=text('src/index.html')
fs.writeFileSync('dist/game.js',js)
fs.writeFileSync('dist/game.css',css)
fs.writeFileSync('dist/index.html',template.replace('<!--STYLE-->','<link rel="stylesheet" href="./game.css">').replace('<!--CODE-->','<script defer src="./game.js"></script>'))
const inlineCSS=css.replace(/\.\/assets\/([a-zA-Z0-9._/-]+)/g,(_,k)=>{const data=assets[k];if(!data)throw Error(k);return data})
for(const key of ['harbor.webp','starfall.webp','lagoon.webp'])delete assets[key]; for(const k in assets)if(k.startsWith('fonts/'))delete assets[k];
const script='globalThis.__luminaAssets='+JSON.stringify(assets)+';\n'+js
const solo=template.replace('<!--STYLE-->',()=>'<style>'+inlineCSS+'</style>').replace('<!--CODE-->',()=>'<script>'+script.replace(/<\/script/gi,'<\\/script')+'</script>')
fs.writeFileSync(dev?'../qa.html':'../Lumina_Tidebound.html',solo)
console.log('Hosted and single-file builds ready.',(solo.length/1048576).toFixed(2),'MiB',dev?'QA':'Release')

// Keep the executable one directory below the root, beside the backend.
// Both save directory guards and the public root resolve against import.meta.url.
if(!dev) {
 const wsLicense=text('node_modules/ws/LICENSE').replaceAll('*/','* /')
 await build({
  entryPoints:['server.mjs'],platform:'node',format:'esm',target:'node24',bundle:true,
  outfile:'host/lumina.mjs',legalComments:'inline',external:['bufferutil','utf-8-validate'],
  banner:{js:'/* ws\n'+wsLicense+'\n*/\nimport {createRequire as nodeRequire} from "node:module";const require=nodeRequire(import.meta.url);'}
 })
 console.log('Portable Node host ready at host/lumina.mjs')
}
