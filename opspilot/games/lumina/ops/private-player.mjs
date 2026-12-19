// Stop the realm first. Run as the realm service user, using its existing DATA_DIR.
// node ops/private-player.mjs create|rotate|disable
// For create/rotate pipe the password through stdin from a hidden prompt.
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {randomBytes,scryptSync} from 'node:crypto'
import {openStore} from '../realm/store.mjs'
import {privateName,privateIssuer,cost} from '../realm/private-player.mjs'
const dir=process.env.DATA_DIR,action=process.argv[2]
if(!dir||!existsSync(join(dir,'vesper.sqlite'))||!['create','disable','rotate'].includes(action)||process.argv.length!==3)
 throw Error('Set DATA_DIR to an existing realm and choose create, rotate or disable.')
const salt=randomBytes(24)
let hash=Buffer.alloc(64)
if(action!=='disable'){
 if(process.stdin.isTTY)throw Error('Supply password through a hidden prompt piped to stdin.')
 const password=readFileSync(0,'utf8').replace(/\r?\n$/,'')
 if(password.length<12||password.length>128||/[\r\n]/.test(password))throw Error('Expected a single password of 12–128 characters.')
 hash=scryptSync(password,salt,64,cost)
}
const store=openStore(dir)
try{
 store.atomic(()=>{
   const id=store.portalId(privateIssuer,privateName)
   if(action==='create'){
     if(id||!store.linkPortal(privateIssuer,privateName,privateName,hash,salt,1,Date.now(),{}))
       throw Error('Name already in use. No account changed.')
   }else{
     if(!id)throw Error('No private character.')
     store.resetPrivate(id,hash,salt)
   }
 })
 console.log('Lumina private player • '+action+' completed.')
}finally{store.close()}
