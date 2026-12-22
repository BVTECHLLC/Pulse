// Run after npm ci. Share models, CSS, audio and the renderer between both
// portal entry points. Preserve previous hashed bundles for cached documents.
import {build} from 'vite';
import {readFile,writeFile,copyFile,readdir} from 'node:fs/promises';
process.env.VITE_BASE_PATH='/graveyard-shift/';
await build();
for(const file of await readdir('dist/assets',{withFileTypes:true})){
 if(file.isFile())await copyFile('dist/assets/'+file.name,'../graveyard-3d/assets/'+file.name);
}
const shell=await readFile('dist/index.html','utf8');
await writeFile('../graveyard-3d/index.html',shell);
const arena=shell.replace(/<link rel="manifest"[^>]*>/,'')
 .replaceAll('Graveyard Shift: Reanimated','Breach Protocol · Blood Moon')
 .replace('content="Graveyard Shift"','content="Breach Protocol"')
 .replace('<body>',`<body><div id="fallback" style="position:fixed;z-index:1000;inset:0;display:grid;place-content:center;background:linear-gradient(90deg,#040915,transparent),url('/arena/blood-moon.webp') center/cover;color:white;padding:8vw">
 <h1>Breach Protocol</h1><p id="state">Preparing the night…</p>
 <p><a style="color:#9fe" href="/arena/classic.html">Classic mode</a> · <a style="color:#9fe" href="https://bvtech.org/arcade/">Arcade</a></p>
 </div><script>
 const opening=document.getElementById('fallback');
 const guard=new MutationObserver(()=>{if(document.querySelector('#root-ui>*')){opening.remove();guard.disconnect()}});
 guard.observe(document.body,{subtree:true,childList:true});
 setTimeout(()=>{if(opening.isConnected)document.getElementById('state').textContent='Still loading. This game requires WebGL 2. Try Classic mode if your device cannot start it.'},12000);
 </script>`);
await writeFile('../arena-web/index.html',arena);
