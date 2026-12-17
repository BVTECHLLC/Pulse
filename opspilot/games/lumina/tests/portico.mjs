// Run in the package's tests/ folder or pass LUMINA_TEST_VALE=.../vale.
// No network or real accounts. Exercise Vale's actual entry and retry handlers.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {runInNewContext} from 'node:vm'

const file=name=>readFileSync(process.env.LUMINA_TEST_VALE
    ?resolve(process.env.LUMINA_TEST_VALE,name):new URL('../vale/'+name,import.meta.url),'utf8')
const html=file('index.html'), game=file('game.js')
const portico=file('portico.js').replace('export function createPortico','function createPortico')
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
 let focus='', requests=[], events={}, errors=[]
 const d={}
 for(const [,id] of html.matchAll(/\bid="([\w-]+)"/g)){
   d[id]={id,hidden:true,value:'',textContent:'',required:false,style:{},
     addEventListener(type,fn){this[type]=fn},
     focus(){focus=id},scrollIntoView(){},reportValidity(){return true},
     setAttribute(name,value){this[name]=value},querySelector(){return{}},closest(){return{}}
   }
 }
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
   avatar:{job:0,hero:0},CLASSES:[{name:'Test'}],HEROES:[{name:'Traveler'}],ZONES:{},
   offline:false,joining:false,register:false,journal:{close(){}},dress(){},
   selection(){return {job:0,hero:0,skin:1,hair:0,palette:1}}
 }
 runInNewContext(source,context)
 return {d,events,requests,errors,...context.c,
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
 assert.equal(s.d.age.required,true)
 assert.equal(s.d.password.disabled,true)
 assert.equal(s.d.bvCode.value,'')
 assert.equal(s.d.bvPassword.value,'')
 assert.equal(s.d.bvEmail.value,'')
 assert.deepEqual(s.requests.map(r=>r.body),[{},
  {email:account,password:secret,mfa_code:null},
  {email:account,password:secret,mfa_code:'123456'},{}])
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
 assert.equal(s.requests[1].body.age13,true)
 assert.deepEqual(s.requests[3].body,{})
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
 assert.deepEqual(s.requests.map(r=>r.body),[{},{}])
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
