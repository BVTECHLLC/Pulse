// One-use recipient for an offline-prepared, deployment-only enrollment.
// No HTTP write path. Only the public recipient key can leave the host.
import {generateKeyPairSync,createPublicKey} from 'node:crypto'
import {existsSync,writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
export function recipient(dir){
 const file=join(dir,'winter-enrollment.pem')
 if(!existsSync(file)){
   const {privateKey}=generateKeyPairSync('rsa',{modulusLength:3072})
   writeFileSync(file,privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600,flag:'wx'})
 }
 return createPublicKey(readFileSync(file)).export({type:'spki',format:'der'}).toString('base64')
}
