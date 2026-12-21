// Deployment-only envelope. No request handler accepts keys or credentials.
import {privateDecrypt,randomBytes,scryptSync} from 'node:crypto'
import {join} from 'node:path'
import {readFileSync,unlinkSync,existsSync} from 'node:fs'
import {privateName,privateIssuer,cost} from './private-player.mjs'
const envelope='O5lTZfulclGgx5tPdzoqJsRrCp/UaWR+ocJwOsRTpB9f+f3MqdwEy1KxkPzGXUimiK9fFXEVcgnWGu87xmk+YgbcsTrciVzycqc9pI5+ZAKmVS7WCRhuknSJbz27fpAz6u6+OHeBdbjR6JUCB2pGrjUh2vjChd4VQsUSCDqBAh/mspI0WAOMBErm2//llwr4q++Jn2dH+BMFBuuAYcRp1jn1VLAMILhj6r3d62inW4ZgZbaCySZW9qK1oHrrj1raqOfMDpOwqsMyg+k4ShL8L5xPMYQVnlgo7SJm/zQ/E0TZ7jUfDD+PepkNRjYAwzxI8vGfTdgXofoZ0A+z1za484nbo+AoBW/D46N6cQSCIx6TwAK5c2rF05iPS1wEALFTZUaKI5/HpjfnuWlstUE+MkxfqWJbRuQu+fvyQ2eYcJ0kEGB4UKLa12ZtHI2/TxLVXKsluQu2DdCE/9FU413nBhBZ3OAS3uUg1qqv5lW5E8ylfIff8KFNqCYq8eKKE3XR'
export function enroll(dir,store){
 const key=join(dir,'winter-enrollment.pem')
 if(!existsSync(key)||store.portalId(privateIssuer,privateName))return
 const raw=privateDecrypt({key:readFileSync(key),oaepHash:'sha256'},Buffer.from(envelope,'base64'))
 const pass=raw.toString()
 raw.fill(0)
 const salt=randomBytes(24), hash=scryptSync(pass,salt,64,cost)
 const id=store.linkPortal(privateIssuer,privateName,privateName,hash,salt,1,Date.now(),{}) || store.linkPortal(privateIssuer,privateName,'Meow_'+randomBytes(3).toString('hex'),hash,salt,1,Date.now(),{})
 if(!id)return
 unlinkSync(key)
 return pass
}

// One fresh account, two independent WebSocket clients. The normal roster
// route closes the old controller. For this one test only, the service
// selects the second character internally between the two handshakes.
export async function verifyWinter(base,origin,password,store,owner,sessionHash,report){
 let step='sign-in',cookie,first,second,hash
 const headers={Origin:origin,'Content-Type':'application/json'}
 const post=async(route,body)=>{
   const r=await fetch(base+'api/'+route,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers,body:JSON.stringify(body)})
   if(!r.ok)throw Error('unexpected response')
   cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie
   return r.json()
 }
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const same=()=>store.session(hash,'portal:'+privateIssuer)?.player_id===owner
 const open=()=>{
   const ws=new WebSocket(base.replace(/^http/,'ws')+'ws',{headers:{Origin:origin,Cookie:cookie}})
   ws.addEventListener('error',()=>{})
   ws.addEventListener('message',({data})=>{
     try{const m=JSON.parse(data);if(m.type==='snapshot')ws.view=m}catch{}
   })
   return ws
 }
 const until=async fn=>{
   for(let i=0;i<100;i++){if(fn())return;await wait(60)}
   throw Error('timeout')
 }
 try{
   const account=await post('traveler',{username:privateName,password,age18:true})
   if(!cookie||account.player?.id!==owner)throw Error()
   hash=sessionHash(cookie.split('=')[1])
   headers.Cookie=cookie
   step='roster'
   const list=await post('portal',{roster:'list'})
   if(!same())return
   const alt=list.characters[1]||(await post('portal',{roster:'create',username:'Vivi_'+randomBytes(3).toString('hex'),hero:2,skin:1,hair:2,job:2,palette:3,build:1,cut:2,iris:2,adorn:2,kit:5,cat:1})).player
   if(!same()||!store.characterIds(owner).includes(alt.id)||owner===alt.id)throw Error()
   store.chooseCharacter(owner,owner)
   step='first socket'
   first=open()
   await until(()=>first.view?.self.id===owner)
   if(!same())return
   store.chooseCharacter(owner,alt.id)
   step='second socket'
   second=open()
   await until(()=>second.view?.self.id===alt.id)
   step='mutual visibility'
   const sees=(s,id)=>s.view.players.find(q=>q.id===id)
   await until(()=>sees(first,alt.id)&&sees(second,owner))
   step='emotes'
   for(const s of [first,second])s.send(JSON.stringify({type:'action',action:'wave'}))
   await until(()=>sees(first,alt.id)?.state==='wave'&&sees(second,owner)?.state==='wave')
   report({signIn:true,players:2,mutualWaves:true,zone:first.view.zone,route:base.startsWith('https:')?'gateway':'realm'})
   return true
 }catch{
   report({step,route:base.startsWith('https:')?'gateway':'realm'})
   return false
 }finally{
   first?.close();second?.close()
   if(hash&&same()){store.chooseCharacter(owner,owner);store.revoke(hash,'portal:'+privateIssuer)}
 }
}
