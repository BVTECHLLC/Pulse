/* The invoice view only displays state returned by the authenticated API. */
async function serviceHours(id) {
  const el=document.getElementById('service-hours');
  if(!el)return;
  const root='/api/service/invoice/'+Number(id);
  const local=slot=>new Date(slot).toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Chicago',timeZoneName:'short'});
  const create=(parent,tag,text)=>{
    const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;
  };
  let data;
  try {
    const r=await fetch(root,{cache:'no-store'});
    if([403,404,409].includes(r.status))return;
    if(!r.ok)throw Error();
    data=await r.json();
  }catch{
    el.textContent='Could not check service times. Reload or call (210) 538-3669.';return;
  }
  el.replaceChildren();
  const booked=data.windows.find(w=>w.ticket);
  if(!data.staff&&!data.windows.length){
    if(data.paid){
      create(el,'p','Need an appointment? Ask the service desk for available times.');
      create(el,'a','Open a support request').href='/portal#sec-requests';
    }
    return;
  }
  el.style.cssText='border-top:1px solid var(--line);margin-top:20px;padding-top:12px;overflow-wrap:anywhere';
  create(el,'h3',booked?'Appointment confirmed':'One-hour service appointment');
  if(booked){
    create(el,'p',local(booked.slot)+' · Ticket #'+booked.ticket);
    const link=create(el,'a','Save to calendar');link.className='btn';link.href=root+'/calendar.ics';
    create(el,'p','Need a different time? Reply in the ticket or call (210) 538-3669.');
    return;
  }
  const status=create(el,'p','');
  status.setAttribute('role','status');
  const action=(label,fn)=>{
    const b=create(el,'button',label);b.type='button';b.className='btn';b.style.cssText='margin:4px;min-height:44px;white-space:normal';b.onclick=fn;
  };
  async function change(kind,slot,review=false){
    el.querySelectorAll('button').forEach(b=>b.disabled=true);
    status.textContent='Checking availability…';
    try{
      const r=await fetch(root+'/'+kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slot,review})});
      const result=await r.json();
      if(r.ok){await serviceHours(id);return;}
      status.textContent=typeof result.detail==='string'?result.detail:'Check the time and retry.';
    }catch{status.textContent='Status unknown. Refresh before trying again.';}
    finally{el.querySelectorAll('button').forEach(b=>b.disabled=false);}
  }
  if(data.staff){
    create(el,'p','Offer up to five verified openings. Each reserves one hour on the intro calendar. Choose a weekday on the hour, 9 AM to 4 PM Central, 5 hours to 13 days ahead. Check personal calendar conflicts first.');
    const label=create(el,'label','Start in Central time ');
    const input=create(label,'input','');input.type='datetime-local';input.step=3600;input.required=true;
    input.style.cssText='min-height:44px;max-width:100%;font-size:16px';
    action('Offer this hour',()=>{if(input.reportValidity())change('offer',input.value);});
    data.windows.forEach(w=>action('Withdraw '+local(w.slot),()=>change('withdraw',w.slot)));
  }else if(!data.paid){
    create(el,'p','Choose a time after payment is recorded. Availability may change.');
    data.windows.forEach(w=>create(el,'p',local(w.slot)));
  }else{
    const label=create(el,'label','');
    const box=create(label,'input','');box.type='checkbox';box.style.width='auto';
    label.append(' Email me one optional Google review reminder after service.');
    create(el,'p','Select an hour to confirm your appointment.');
    data.windows.forEach(w=>action('Book '+local(w.slot),()=>change('book',w.slot,box.checked)));
  }
}
