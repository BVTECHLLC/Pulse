// Online only. The browser talks directly to OpsPilot on the same origin.
// Lumina receives a fresh empty POST after sign-in, never a Portal credential.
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
