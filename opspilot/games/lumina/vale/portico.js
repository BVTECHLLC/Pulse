// Online only. The browser talks directly to OpsPilot on the same origin.
// Lumina receives a fresh age confirmation after sign-in, never a Portal credential.
const gameLink=()=>location.protocol==='https:'&&location.pathname==='/arcade/lumina/'

// Only a previously joined, disconnected player may need a cookie refresh.
// The Portal alone rotates its HttpOnly refresh cookie. The realm must then
// confirm the original player again before this tab continues the session.
export async function refreshPortico(){
 if(!gameLink())return false
 const request=new AbortController()
 const timer=setTimeout(()=>request.abort(),10000)
 try{
   const response=await fetch('/api/auth/refresh',{
     method:'POST',mode:'same-origin',credentials:'same-origin',
     redirect:'error',cache:'no-store',signal:request.signal
   })
   return response.ok&&(await response.json())?.ok===true
 }catch{return false}
 finally{clearTimeout(timer)}
}

export function createPortico(page,retry){
 const el=id=>document.getElementById(id)
 const form=el('portico'), name=el('bvEmail'), password=el('bvPassword'), otp=el('bvCode')
 const show=el('bvReveal'), submit=el('bvSubmit'), back=el('bvBack'), other=el('bvOther')
 const say=msg=>{el('message').textContent=msg}
 let pending=null

 function reveal(on){
   password.type=on?'text':'password'
   show.setAttribute('aria-pressed',String(on))
   show.textContent=on?'Hide':'Show'
 }
 function busy(on){
   name.readOnly=password.readOnly=otp.readOnly=on
   back.disabled=show.disabled=submit.disabled=el('bvCheck').disabled=on
   other.inert=on
   form.setAttribute('aria-busy',String(on))
   submit.textContent=on?'Signing in…':otp.required?'Verify and continue':'Sign in to Lumina'
 }
 function clearFactors(){
   password.value=otp.value=''
   reveal(false)
   otp.required=false
   el('bvFactor').hidden=true
 }
 function close(){
   clearFactors()
   name.value=''
   form.hidden=true
   el('bvReturn').hidden=true
   page('landing')
   say('')
   el('begin').focus()
 }
 function resume(){
   close()
   return retry()
 }
 function cancel(){
   pending?.abort()
   pending=null
   clearFactors()
   busy(false)
   say('')
 }
 function error(message,target){
   busy(false)
   say(message)
   target.focus()
   el('message').scrollIntoView({block:'nearest'})
 }

 show.onclick=()=>reveal(password.type==='password')
 back.onclick=close
 el('bvCheck').onclick=resume
 other.addEventListener('click',e=>{
   if(!e.target.closest('a'))return
   clearFactors()
   busy(false)
   say('')
   el('bvReturn').hidden=false
 })
 form.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!pending){e.preventDefault();close()}
 })
 password.addEventListener('input',()=>{if(otp.required)otp.value=''})
 name.addEventListener('input',()=>{
   if(otp.required){clearFactors();busy(false);say('')}
 })
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reveal(false)})
 addEventListener('pagehide',()=>{if(!form.hidden){cancel();name.value=''}})

 form.onsubmit=async event=>{
   event.preventDefault()
   if(form.hidden||pending||!gameLink()||!form.reportValidity())return
   const request=pending=new AbortController()
   const timer=setTimeout(()=>request.abort(),18000)
   busy(true)
   reveal(false)
   say('')
   try{
     const response=await fetch('/api/auth/login',{
       method:'POST',mode:'same-origin',credentials:'same-origin',cache:'no-store',redirect:'error',
       headers:{'Content-Type':'application/json'},signal:request.signal,
       body:JSON.stringify({email:name.value.trim(),password:password.value,mfa_code:otp.value.trim()||null})
     })
     const result=await response.json().catch(()=>null)
     if(pending!==request)return
     if(response.ok&&result?.ok===true){
       return resume()
     }
     if(response.status===401&&result?.detail==='MFA code required'){
       el('bvFactor').hidden=false
       otp.required=true
       otp.value=''
       error('Enter the current code from your authenticator.',otp)
       return
     }
     clearFactors()
     if(response.status===429)error('Too many attempts. Wait before signing in again.',name)
     else if(response.status===401||response.status===422)
       error('Check your sign-in details and try again.',password)
     else error('BVTech could not confirm sign-in. Please try again later.',name)
   }catch{
     if(pending===request){
       clearFactors()
       error('No confirmation received. Check your connection and try again.',name)
     }
   }finally{
     clearTimeout(timer)
     if(pending===request){pending=null;busy(false)}
   }
 }
 return function open(){
   if(!gameLink()){
     say('Open Lumina on the secure BVTech site to sign in.')
     return
   }
   page('identity')
   cancel()
   form.hidden=false
   name.focus()
 }
}

// Lumina-only sessions. Only the opaque challenge and the one-time code
// leave this form for verification. A Portal sign-in always uses its own path.
export function createMailGate(page,verified,portalLogin){
 const el=id=>document.getElementById(id)
 const form=el('mailGate'),address=el('mailAddress'),age=el('mailAge'),digits=el('mailDigits')
 const send=el('mailSend'),verify=el('mailVerify'),resend=el('mailResend')
 const back=el('mailBack'),change=el('mailChange'),portal=el('mailPortal')
 const say=msg=>{el('message').textContent=msg}
 const hint=msg=>{el('mailStatus').textContent=msg}
 let challenge='',pending=null,tick,readyAt=0,loading
 function update(){
   clearTimeout(tick)
   const wait=Math.max(0,Math.ceil((readyAt-Date.now())/1000))
   const locked=!!pending
   form.setAttribute('aria-busy',String(locked))
   address.readOnly=digits.readOnly=locked
   age.disabled=locked||!!challenge
   back.disabled=change.disabled=portal.disabled=locked
   send.disabled=locked||!!challenge||wait>0
   verify.disabled=locked||!challenge
   resend.disabled=locked||!challenge||wait>0
   send.textContent=!challenge&&wait?'Send again in '+wait+'s':'Email me a code'
   resend.textContent=wait?'Resend in '+wait+'s':'Resend code'
   if(wait&&!form.hidden){tick=setTimeout(update,1000);tick.unref?.()}
 }
 function stage(next=''){
   challenge=next
   el('mailFirst').hidden=!!challenge
   el('mailSecond').hidden=!challenge
   form.setAttribute('aria-labelledby',challenge?'mailHeading':'mailTitle')
   address.disabled=!!challenge
   digits.required=!!challenge
   digits.disabled=!challenge
   digits.value=''
   el('mailDestination').textContent=challenge?'Enter the code sent to '+address.value.trim()+'.':''
   el('intro').scrollTop=0
   hint('');say('');update()
 }
 function clear(){
   pending?.abort()
   pending=null
   form.hidden=true
   age.checked=el('age').checked
   address.value=el('mailTrap').value=''
   stage()
 }
 function cancel(){
   clear()
   page('landing')
   el('begin').focus()
 }
 // Load the same human check as public Portal forms, only on demand.
 function prepare(){
   if(window.bvHuman)return Promise.resolve(window.bvHuman)
   if(loading)return loading
   loading=new Promise((resolve,reject)=>{
     const script=document.createElement('script')
     script.src='./api/email/human.js'
     script.onload=()=>window.bvHuman?resolve(window.bvHuman):reject(Error())
     script.onerror=()=>{script.remove();reject(Error())}
     document.head.append(script)
   }).catch(()=>{loading=null;return null})
   return loading
 }
 async function submit(confirm){
   if(form.hidden||pending||!gameLink())return
   if((!challenge||confirm)&&!form.reportValidity())return
   if(!confirm&&(readyAt>Date.now()||!age.checked))return
   if(confirm&&(!challenge||!/^\d{6}$/.test(digits.value)))return
   const request=pending=new AbortController()
   const timeout=setTimeout(()=>request.abort(),24000)
   update();say('');hint(confirm?'Verifying your code…':'Preparing your code…')
   try{
     let body
     if(confirm){
       body={challenge,code:digits.value,age18:age.checked}
       digits.value=''
     }else{
       const check=await prepare()
       if(pending!==request)return
       if(!check?.ready()){
         say(check?'Complete the verification puzzle to continue.':'Verification unavailable. Please reopen sign-in.')
         return
       }
       const pow=await check.token()
       if(!pow||request.signal.aborted||pending!==request)throw Error()
       body={email:address.value.trim(),age18:true,hp_url:el('mailTrap').value,pow}
       hint('Sending your code…')
     }
     const response=await fetch('./api/email/'+(confirm?'verify':'start'),{
       method:'POST',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',
       headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:request.signal
     })
     const data=await response.json().catch(()=>null)
     if(pending!==request)return
     if(!response.ok){
       if(response.status===429)readyAt=Date.now()+60000
       const fallback=response.status===429?'Too many attempts. Please wait a minute.':
         response.status===503?'Email sign-in is temporarily unavailable. Try again later.':
         confirm?'Check the code or request another one.':'Unable to send a code. Check your address and try again.'
       say(typeof data?.error==='string'?data.error:fallback)
       return
     }
     if(confirm){
       if(!data?.player&&!data?.needsCharacter)throw Error()
       clear();verified(data)
     }else{
       if(data?.ok!==true||typeof data.challenge!=='string'||!data.challenge)throw Error()
       readyAt=Date.now()+60000
       stage(data.challenge)
     }
   }catch{
     if(pending===request)say('No confirmation received. Check your connection and try again.')
   }finally{
     clearTimeout(timeout)
     if(pending===request){
       pending=null;hint('');update()
       ;(challenge?digits:address).focus()
       if(el('message').textContent)el('message').scrollIntoView({block:'nearest'})
     }
   }
 }
 form.onsubmit=e=>{e.preventDefault();return submit(!!challenge)}
 digits.oninput=()=>{digits.value=digits.value.replace(/\D/g,'').slice(0,6)}
 // Do not rely on a hidden, disabled submit button for mobile Enter.
 digits.addEventListener('keydown',e=>{
   if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit(true)}
 })
 back.onclick=cancel
 change.onclick=()=>{stage();address.focus()}
 portal.onclick=()=>{cancel();return portalLogin()}
 resend.onclick=()=>submit(false)
 form.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!pending){e.preventDefault();cancel()}
 })
 addEventListener('pagehide',()=>{if(!form.hidden)cancel()})
 return function open(){
   if(!gameLink()){say('Open Lumina on the secure BVTech site to sign in.');return}
   page('identity')
   age.checked=el('age').checked
   form.hidden=false
   stage()
   el('modeLabel').textContent='Traveler sign-in'
   address.focus()
   prepare().then(check=>{
     if(!check&&!form.hidden&&!pending)say('The verification puzzle did not load. Reopen sign-in to try again.')
   })
 }
}
