// Run in the package's tests/ folder or pass LUMINA_TEST_VALE=.../vale.
// No network or real accounts. Exercise Vale's actual entry and retry handlers.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {runInNewContext} from 'node:vm'
import {kinNames} from '../vale/kin.js'

const file=name=>readFileSync(process.env.LUMINA_TEST_VALE
    ?resolve(process.env.LUMINA_TEST_VALE,name):new URL('../vale/'+name,import.meta.url),'utf8')
const html=file('index.html'), game=file('game.js')
const portico=file('portico.js').replace(/^export /gm,'')
const part=(a,b)=>game.slice(game.indexOf(a),game.indexOf(b,game.indexOf(a)))
const source=[
 portico,
 part('let status=','function notice('),
 part('function chooseSaved(','/* @end */'),
 part('async function api(','function leave('),
 'usePortal(); globalThis.c={enterPortal, status:()=>status}'
].join('\n')
const account='person@example.test', secret='synthetic test string'
const main='/arcade/lumina/', result={player:{name:'Tern',hp:100,level:3,job:0,hero:0,maxHp:120,keys:0}}
const forbidden=[401,{portal:true,error:'Needs Portal session'}]
const ok=[200,{ok:true,home:'/dashboard'}]
const submit=()=>({preventDefault(){}})
function fake(...responses){
 let focus='', requests=[], events={}, errors=[], proofCount=0, now=0
 const d={}
 for(const [,id] of html.matchAll(/\bid="([\w-]+)"/g)){
   d[id]={id,hidden:true,value:'',textContent:'',required:false,style:{},
     addEventListener(type,fn){this[type]=fn},
     focus(){focus=id},scrollIntoView(){},reportValidity(){return true},
     setAttribute(name,value){this[name]=value},querySelector(){return{}},closest(){return{}}
   }
 }
 d.age.checked=true
 const base=new URL('https://lumina.test'+main)
 const context={base,location:base,URL,AbortController,setTimeout,clearTimeout,
   fetch:async(path,options)=>{
     const url=new URL(path,base)
     requests.push({path:url.pathname,body:JSON.parse(options.body),options})
     const response=responses.shift()
     if(!response){errors.push('unexpected request');throw Error('unexpected request')}
     if(response==='offline')throw Error('Offline')
     const [status,data]=await response
     return {status,ok:status===200,json:async()=>data}
   },
   el:id=>d[id],show:(id,on)=>d[id].hidden=!on,text:(id,s)=>d[id].textContent=s,
   document:{getElementById:id=>d[id],addEventListener(key,fn){events[key]=fn},body:{}},
   addEventListener(key,fn){events[key]=fn},
   kinNames,avatar:{job:0,hero:0,race:0},CLASSES:[{name:'Test'}],HEROES:[{name:'Traveler'}],ZONES:{},
   Date:{now:()=>now},window:{bvHuman:{ready:()=>true,token:async()=>"unit-test-token-"+(++proofCount)}},join(){events.joined=true},
   offline:false,joining:false,register:false,journal:{close(){}},dress(){},
   selection(){return {job:0,hero:0,skin:1,hair:0,palette:1}}
 }
 runInNewContext(source,context)
 return {d,events,requests,errors,...context.c,advance:ms=>{now+=ms},
  focus:()=>focus,
  fill(){d.bvEmail.value=account;d.bvPassword.value=secret},
  submit:()=>d.portico.onsubmit(submit()),
  check(){
   assert.deepEqual(errors,[])
   for(const {path,body,options} of requests){
    if(path==='/api/auth/login'){
     assert.equal(options.credentials,'same-origin')
     assert.equal(options.mode,'same-origin')
     assert.equal(options.redirect,'error')
     assert.equal(options.method,'POST')
     assert.equal(options.cache,'no-store')
     assert.equal(body.password,secret)
     assert.equal(body.email,account)
    }else{
     assert.equal(path,main+'api/portal')
     assert(!JSON.stringify(body).includes(secret))
     assert(!JSON.stringify(body).includes(account))
     assert.equal(body.password,undefined)
    }
   }
  }}
}

test('solo strips all portal fields, login calls and module imports',()=>{
 const solo=html.replace(/<!-- network -->[\s\S]*?<!-- end network -->/,'').replace(/<link rel="stylesheet"[^>]+>/g,'')
 const local=game.replace(/\/\* @network \*\/[\s\S]*?\/\* @end \*\//g,'')
 assert.doesNotMatch(solo+local,/portico|bvEmail|bvCode|bvPassword|\/api\/auth\/login/i)
 assert.doesNotMatch(portico,/document\.cookie|localStorage|sessionStorage|indexedDB|console\./)
 assert.match(html,/href="\/login" target="_blank" rel="noopener noreferrer"/)
})
test('valid Portal session goes straight to the saved character',async()=>{
 const s=fake([200,result])
 await s.enterPortal()
 assert.equal(s.status(),'roster')
 assert.equal(s.d.resumeName.textContent,'Tern')
 assert.match(s.d.rosterRole.textContent,/Human$/)
 assert.equal(s.d.savedHp.textContent,'100 / 120')
 assert.equal(s.requests.length,1)
 s.check()
})
test('inline MFA and password success retry a clean gateway request, including new character gate',async()=>{
 const s=fake(forbidden,[401,{detail:'MFA code required'}],ok,[200,{needsCharacter:true}])
 await s.enterPortal()
 assert.equal(s.status(),'identity')
 assert.equal(s.focus(),'bvEmail')
 s.fill()
 await s.submit()
 assert.equal(s.focus(),'bvCode')
 assert.equal(s.d.bvCode.required,true)
 assert.equal(s.d.bvFactor.hidden,false)
 s.d.bvCode.value='123456'
 await s.submit()
 assert.equal(s.status(),'auth')
 assert.equal(s.d.authLook.textContent,'Human  ·  Test')
 assert.equal(s.d.age.required,true)
 assert.equal(s.d.password.disabled,true)
 assert.equal(s.d.bvCode.value,'')
 assert.equal(s.d.bvPassword.value,'')
 assert.equal(s.d.bvEmail.value,'')
 assert.deepEqual(s.requests.map(r=>r.body),[{age18:true},
  {email:account,password:secret,mfa_code:null},
  {email:account,password:secret,mfa_code:'123456'},{age18:true}])
 s.check()
})
test('expired Portal during character creation returns to sign-in without submitting a password to the game',async()=>{
 const s=fake([200,{needsCharacter:true}],forbidden,ok,[200,result])
 await s.enterPortal()
 assert.equal(s.status(),'auth')
 s.d.username.value='Fern'
 s.d.age.checked=true
 await s.d.gate.onsubmit(submit())
 assert.equal(s.status(),'identity')
 s.fill()
 await s.submit()
 assert.equal(s.status(),'roster')
 assert.equal(s.requests[1].body.username,'Fern')
 assert.equal(s.requests[1].body.age18,true)
 assert.deepEqual(s.requests[3].body,{age18:true})
 s.check()
})
test('login success never bypasses the gateway or loops on signed-out responses',async()=>{
 const s=fake(forbidden,ok,forbidden)
 await s.enterPortal()
 s.fill()
 await s.submit()
 assert.equal(s.status(),'landing')
 assert.match(s.d.message.textContent,/could not confirm/)
 assert.equal(s.requests.length,3)
 s.check()
})
test('single sign-on alternative keeps credentials out of the game and resumes on demand',async()=>{
 const s=fake(forbidden,[200,result])
 await s.enterPortal()
 s.fill()
 s.d.bvOther.click({target:{closest:()=>true}})
 assert.equal(s.d.bvPassword.value,'')
 assert.equal(s.d.bvReturn.hidden,false)
 s.d.bvCheck.onclick()
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(s.status(),'roster')
 assert.deepEqual(s.requests.map(r=>r.body),[{age18:true},{age18:true}])
 s.check()
})
test('server failures, rate limits and unexpected payloads do not show a password form',async()=>{
 for(const item of [[429,{portal:true,error:'Wait'}],[401,{error:'Unavailable'}],[500,{error:'Unavailable'}]]){
   const s=fake(item)
   await s.enterPortal()
   assert.equal(s.status(),'landing')
   assert.equal(s.d.message.textContent,item[1].error)
   s.check()
 }
})
test('cancel, denied login, throttling, network failure, or HTML challenge clear sensitive fields',async()=>{
 const s=fake(forbidden,[401,{detail:'untrusted'}],[429,{}],'offline',[200,null])
 await s.enterPortal()
 for(const message of [/details/,/Too many/,/connection/,/could not confirm/]){
   s.fill()
   s.d.bvReveal.onclick()
   assert.equal(s.d.bvPassword.type,'text')
   await s.submit()
   assert.match(s.d.message.textContent,message)
   assert.equal(s.d.bvPassword.value,'')
   assert.equal(s.d.bvPassword.type,'password')
   assert.equal(s.d.bvSubmit.disabled,false)
 }
 s.fill()
 s.d.bvBack.onclick()
 assert.equal(s.status(),'landing')
 assert.equal(s.d.bvPassword.value,'')
 assert.equal(s.focus(),'begin')
 s.check()
})
test('duplicate submit suppressed and late responses ignored on page exit',async()=>{
 let release
 const response=new Promise(resolve=>release=resolve)
 const s=fake(forbidden,response)
 await s.enterPortal()
 s.fill()
 const attempt=s.submit()
 await s.submit()
 assert.equal(s.requests.length,2)
 s.events.pagehide()
 assert.equal(s.d.bvPassword.value,'')
 assert.equal(s.requests[1].options.signal.aborted,true)
 release(ok)
 await attempt
 assert.equal(s.requests.length,2)
 s.check()
})

// Run the real WebSocket retry and same-origin refresh logic under synthetic
// expiry, revocation and account-switch responses. No ambient browser cookies.
function reconnect({responses=[],active=true,portal=true,protocol='https:'}={}){
 const paths=[],sockets=[],timeouts=new Map(),exits=[]
 let timer=0
 const base=new URL(protocol+'//lumina.test'+main)
 const context={
  location:base,base,URL,AbortController,portal,epoch:1,retry:0,wsURL:'wss://lumina.test'+main+'ws',
  world:active?{self:{id:7}}:null,performance,socket:null,received:0,
  resetKeys(){},show(){},text(){},leave(message){exits.push(message)},
  setTimeout(fn,delay){timeouts.set(++timer,{fn,delay});return timer},
  clearTimeout(id){timeouts.delete(id)},
  WebSocket:class {constructor(){sockets.push(this)}},
  fetch:async(route,options)=>{
    const path=new URL(route,base).pathname
    paths.push({path,options})
    const [status,payload]=await responses.shift()
    return {status,ok:status===200,json:async()=>payload}
  }
 }
 const network=[portico,part('async function api(','function locking('),part('function connect(','/* @end */'),'connect(epoch)']
 runInNewContext(network.join('\n'),context)
 return {
   context,exits,sockets,paths,
   close:()=>sockets.at(-1).onclose({code:1006}),
   retry(){
     const pending=[...timeouts.values()]
     assert.equal(pending.length,1)
     assert(pending[0].delay<10000)
     timeouts.clear()
     pending[0].fn()
   }
 }
}
const expired=[200,{player:null,portal:true}],session=id=>[200,{player:{id},portal:true}]
const me=main+'api/me',refresh='/api/auth/refresh'
test('an expired active Portal session refreshes once and rechecks the same traveler',async()=>{
 const s=reconnect({responses:[expired,[200,{ok:true}],session(7),expired]})
 await s.close()
 assert.deepEqual(s.paths.map(x=>x.path),[me,refresh,me])
 const options=s.paths[1].options
 assert.equal(options.method,'POST')
 assert.equal(options.body,undefined)
 assert.equal(options.mode,'same-origin')
 assert.equal(options.credentials,'same-origin')
 assert.equal(options.cache,'no-store')
 assert.equal(options.redirect,'error')
 assert.deepEqual(s.exits,[])
 s.retry()
 assert.equal(s.sockets.length,2)
 await s.close()
 assert.deepEqual(s.paths.map(x=>x.path),[me,refresh,me,me])
 assert.equal(s.exits.length,1,'No second rotation without a successful join')
})
test('signed-out, local and insecure contexts never rotate credentials',async()=>{
 for(const opts of [{portal:false},{protocol:'http:'},{active:false}]){
   const s=reconnect({...opts,responses:[expired]})
   await s.close()
   assert.deepEqual(s.paths.map(x=>x.path),[me])
   assert.equal(s.exits.length,1)
 }
})
test('a revoked session, a missing game cookie or an account switch requires a new sign-in',async()=>{
 for(const responses of [
   [expired,[401,{}]],
   [expired,[200,{ok:false}]],
   [expired,[200,{ok:true}],expired],
   [expired,[200,{ok:true}],session(9)],
   [session(9)]
 ]){
   const s=reconnect({responses})
   await s.close()
   assert.equal(s.exits.length,1)
   assert.equal(s.sockets.length,1)
 }
 const swapped=reconnect({responses:[session(7)]})
 await swapped.close()
 swapped.retry()
 swapped.sockets[1].onmessage({data:JSON.stringify({type:'welcome',player:{id:9}})})
 assert.equal(swapped.exits.length,1,'account changed between recheck and websocket upgrade')
})
test('leaving the game during refresh never reconnects the previous traveler',async()=>{
 let release
 const hold=new Promise(resolve=>release=resolve)
 const s=reconnect({responses:[expired,hold]})
 const pending=s.close()
 await new Promise(resolve=>setImmediate(resolve))
 assert.deepEqual(s.paths.map(x=>x.path),[me,refresh])
 s.context.epoch++
 release([200,{ok:true}])
 await pending
 assert.deepEqual(s.paths.map(x=>x.path),[me,refresh])
 assert.equal(s.sockets.length,1)
 assert.deepEqual(s.exits,[])
})

test('a new game tab displaces the previous controller without a reconnect race',()=>{
 const s=reconnect()
 s.sockets[0].onmessage({data:JSON.stringify({type:'replaced'})})
 assert.deepEqual(s.exits,['Your character entered on another screen.'])
 assert.deepEqual(s.paths,[])
})

test('private login sends credentials only to Lumina and clears them before Portal setup',async()=>{
 const f=fake([200,result],[200,{needsCharacter:true}])
 f.d.signin.onclick()
 f.d.username.value='Meow69420'
 f.d.password.value=secret
 await f.d.gate.onsubmit(submit())
 assert.equal(f.requests[0].path,main+'api/traveler')
 assert.equal(f.requests[0].body.password,secret)
 assert.equal(f.d.password.value,'')
 await f.enterPortal()
 assert.equal(f.d.password.disabled,true)
 assert.equal(f.requests[1].path,main+'api/portal')
 assert.deepEqual(f.requests[1].body,{age18:true})
})

const challenge=[200,{ok:true,challenge:'opaque-id'}]
async function startEmail(s){
 const {d}=s
 d.begin.onclick()
 assert.equal(s.focus(),'mailAddress')
 d.mailAddress.value='anybody@example.test'
 d.mailAge.checked=true
 await d.mailGate.onsubmit(submit())
}
function verifyEmail(s){
 s.d.mailDigits.value='012345'
 return s.d.mailGate.onsubmit(submit())
}
test('new player email, code and age flow stays in Lumina and binds only the verified game identity',async()=>{
 const s=fake(challenge,[200,{needsCharacter:true,email:true}],[200,result])
 const {d}=s
 await startEmail(s)
 assert.equal(s.focus(),'mailDigits')
 assert.equal(d.mailResend.disabled,true)
 assert.equal(s.requests[0].path,main+'api/email/start')
 assert.deepEqual(s.requests[0].body,{email:'anybody@example.test',age18:true,hp_url:'',pow:'unit-test-token-1'})
 await verifyEmail(s)
 assert.equal(s.requests[1].path,main+'api/email/verify')
 assert.deepEqual(s.requests[1].body,{challenge:'opaque-id',code:'012345',age18:true})
 assert.equal(s.status(),'auth')
 assert.equal(d.mailAddress.value,'')
 assert.equal(d.mailDigits.value,'')
 assert.equal(d.password.disabled,true)
 assert.equal(d.age.checked,true)
 d.username.value='Fern'
 await d.gate.onsubmit(submit())
 assert.equal(s.requests[2].path,main+'api/portal')
 assert.equal(s.requests[2].body.email,true)
 assert.equal(s.requests[2].body.age18,true)
 assert.equal(s.requests[2].body.password,undefined)
 // One roster takes the selected player into Lumina after signup.
 assert.equal(s.status(),'roster')
 assert.equal(s.d.resumeName.textContent,result.player.name)
 assert.match(html,/id="resume".*Enter Lumina/)
 assert.doesNotMatch(html,/Continue Nine Shores|accordLaunch/)
 assert.equal(s.events.joined,undefined)
 d.resume.onclick()
 assert.equal(s.events.joined,true)
 for(const {options} of s.requests){
   assert.equal(options.mode,'same-origin')
   assert.equal(options.credentials,'same-origin')
   assert.equal(options.redirect,'error')
   assert.equal(options.cache,'no-store')
 }
})
test('returning email player can retry a wrong code without losing the challenge',async()=>{
 const s=fake(challenge,[400,{error:'Try again'}],[200,result])
 await startEmail(s)
 await verifyEmail(s)
 assert.equal(s.d.mailDigits.value,'')
 assert.equal(s.d.message.textContent,'Try again')
 await verifyEmail(s)
 assert.equal(s.status(),'roster')
 assert.equal(s.d.resumeName.textContent,'Tern')
 assert.match(s.d.rosterRole.textContent,/Human$/)
 assert.equal(s.d.savedHp.textContent,'100 / 120')
 assert.equal(s.requests.length,3)
 assert.equal(s.requests[2].body.challenge,'opaque-id')
})
test('email delivery failure, cooldown and explicit Portal fallback keep the paths separate',async()=>{
 for(const code of [429,503]){
   const s=fake([code,{}],forbidden)
   await startEmail(s)
   assert.equal(s.d.mailSend.disabled,code===429)
   assert.ok(s.d.message.textContent)
   await s.d.mailPortal.onclick()
   assert.equal(s.d.mailAddress.value,'')
   assert.equal(s.focus(),'bvEmail')
   assert.deepEqual(s.requests[1].body,{age18:true})
 }
})
test('pending email signup cannot fall through to an existing Portal when expired',async()=>{
 const s=fake(challenge,[200,{needsCharacter:true,email:true}],[401,{error:'Expired'}])
 await startEmail(s)
 await verifyEmail(s)
 s.d.username.value='Fern'
 await s.d.gate.onsubmit(submit())
 assert.equal(s.requests.length,3)
 assert.match(s.d.message.textContent,/expired/)
 assert.equal(s.focus(),'mailAddress')
 assert.equal(s.d.portico.hidden,true)
})
test('email controls and proof provider stay out of the offline client',()=>{
 const solo=html.replace(/<!-- network -->[\s\S]*?<!-- end network -->/,'')
 const local=game.replace(/\/\* @network \*\/[\s\S]*?\/\* @end \*\//g,'')
 assert.doesNotMatch(solo+local,/mailGate|mailDigits|createMailGate|api\/email|mailAddress/)
 assert.doesNotMatch(html,/BVTech email/)
})
test('resend waits a minute, requests a fresh proof and uses only the most recent challenge',async()=>{
 const s=fake(challenge,[200,{ok:true,challenge:'next-id'}],[200,result])
 await startEmail(s)
 await s.d.mailResend.onclick()
 assert.equal(s.requests.length,1)
 s.advance(60100)
 await s.d.mailResend.onclick()
 assert.equal(s.requests[1].body.pow,'unit-test-token-2')
 await verifyEmail(s)
 assert.equal(s.requests[2].body.challenge,'next-id')
 assert.equal(s.status(),'roster')
})
