// No dependency installation. Only the explicit module graph below is bundled.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {resolve} from 'node:path'
import {Script} from 'node:vm'
const file=name=>read(new URL('../vale/'+name,import.meta.url))
const text=name=>file(name).toString('utf8')
const media=(name,mime)=>'data:'+mime+';base64,'+file(name).toString('base64')
const modules=['release','lookout','wayfinder','iona-kit','kin','geometry','shoreBook','classes','archipelago','tides','frontier','districtArt','districtUI','trail','luminaConfig','hearth','fieldwork','atlas','points','navigation','interface','catalog','wardrobe','portrait','actors','interiors','beasts','land','village','winter','harbor','isles','realms','radiance','light','gallery','renderer','sfx','sound','treasures','journal','produce','weather','terrace','almanac','targeting','../realm/economy.mjs','../realm/settlements.mjs','../realm/crew.mjs','../realm/rules.mjs','../ops/solo-entry.js','game']
const defined=new Set()
const idOf=path=>path.split('/').at(-1).replace(/\.m?js$/,'').replaceAll('-','_')
function bundle(path){
 const id=idOf(path),names=[]
 const js=text(path.includes('/')?path:path+'.js')
  .replace(/\/\* @network \*\/[\s\S]*?\/\* @end \*\//g,'')
  .replace(/^import \{randomInt\} from 'node:crypto';/m,
    'function randomInt(n){const k=new Uint32Array(1);do{crypto.getRandomValues(k)}while(k[0]>=4294967296-4294967296%n);return k[0]%n}')
  .replace(/^import (\* as \w+|\{[^}]+\}) from '([^']+)';?/gm,(_,s,mod)=>{
    const dep=idOf(mod)
    if(!defined.has(dep))throw Error('Missing dependency '+mod)
    return 'const '+s.replace('* as ','').replaceAll(' as ',':')+'=lib_'+dep+';'
  })
  .replace(/^export \{(.+)\};?/gm,(_,s)=>{names.push(s);return ''})
  .replace(/^export (function|const) (\w+)/gm,(_,kind,name)=>{names.push(name);return kind+' '+name})
  .replace(/async function loadClips\(\) \{[\s\S]*?\n\}\n/,'async function loadClips(){}\n')
 if(/(^import |^export |import\.meta|<\/script)/m.test(js))throw Error('Unexpected module syntax in '+id)
 defined.add(id)
 return 'const lib_'+id+'=(()=>{\n'+js+'\nreturn {'+names.join(',')+'}\n})();'+(id==='solo_entry'?'\nconst {startLocal}=lib_solo_entry;':'')
}
const js="(()=>{'use strict';\n"+modules.map(bundle).join('\n')+'\n})();'
// Solo may retain one accessibility preference. Game state and credentials
// must never be written by the offline simulator.
const checked=js.replaceAll("localStorage.getItem('lumina.autoStrike')","null")
 .replaceAll("localStorage.setItem('lumina.autoStrike',enabled?'on':'off')","undefined")
if(/\b(fetch|WebSocket|XMLHttpRequest|localStorage|sessionStorage|indexedDB)\b/.test(checked))throw Error('Network or storage present in solo file')
new Script(js)
const styles=['style.css','journal.css','dawn.css','almanac.css','honeybell.css','terrace.css','solstice.css','dawnstar.css','release.css','starfall.css','wayfinder.css'].map(text).join('\n').replace(/url\(\.\/(fonts\/[\w.-]+\.ttf)\)/g,(_,s)=>'url('+media(s,'font/ttf')+')')
 .replace(/url\(\.\/(art\/[\w.-]+\.webp)\)/g,(_,s)=>'url('+media(s,'image/webp')+')')
const csp="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'"
const licenses=['jost','cormorant-garamond'].map(f=>text('fonts/'+f+'-LICENSE.txt')).join('\n')
const page=text('index.html')
 .replace(/<!-- network -->[\s\S]*?<!-- end network -->/,'')
 .replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'">')
 .replaceAll('./crest.svg',media('crest.svg','image/svg+xml'))
 .replace(/<link rel="stylesheet"[^>]+>/g,'')
 .replace('</head>',()=>'<style>'+styles+'</style></head>')
 .replace('<script type="module" src="./game.js"></script>',()=>'<script>'+js+'\n</script><pre hidden>'+licenses.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre>')
 .replace('BVTech Arcade</title>','Solo</title>')
const out=resolve(process.argv[2]||'Lumina_Honeybell.html')
write(out,page,{flag:'wx'})
console.log('Built standalone playable HTML, '+Buffer.byteLength(page)+' bytes.')
