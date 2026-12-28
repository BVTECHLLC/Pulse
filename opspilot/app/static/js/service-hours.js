/* The invoice view only displays state returned by the authenticated API. */
async function serviceHours(id,previous={},message='',expectedTicket=null) {
  const el=document.getElementById('service-hours');
  if(!el)return;
  const current=Symbol();
  el.serviceRequest=current;
  const root='/api/service/invoice/'+Number(id);
  const local=slot=>new Date(slot).toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Chicago',timeZoneName:'short'});
  const create=(parent,tag,text)=>{
    const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;
  };
  const action=(label,fn)=>{
    const b=create(el,'button',label);b.type='button';b.className='btn';
    b.style.cssText='margin:4px 0;min-height:44px;max-width:100%;white-space:normal';b.onclick=fn;
    return b;
  };
  const active=()=>el.serviceRequest===current&&document.getElementById('service-hours')===el;
  const timeout=()=>globalThis.AbortSignal?.timeout?.(20000);
  let data;
  el.replaceChildren();
  create(el,'p','Checking service times…');
  try {
    const r=await fetch(root,{cache:'no-store',signal:timeout()});
    if(!active())return;
    if([403,404,409].includes(r.status)&&!previous.slot&&!expectedTicket){el.replaceChildren();return;}
    if(!r.ok)throw Error();
    data=await r.json();
    if(!active())return;
    if(!Array.isArray(data.windows)||typeof data.staff!=='boolean'||typeof data.paid!=='boolean'||
       data.windows.some(w=>!w||typeof w.slot!=='string'||!Number.isFinite(Date.parse(w.slot))||
         (w.ticket!==null&&!(Number.isSafeInteger(w.ticket)&&w.ticket>0))))throw Error();
    if(expectedTicket&&!data.windows.some(w=>w.ticket===expectedTicket))throw Error();
  }catch{
    if(!active())return;
    el.replaceChildren();
    create(el,'p',expectedTicket?'Booking received. Check your confirmation before making any changes.':
      'Could not verify service times. Check again or call (210) 538-3669 before trying to book.');
    action('Check appointment status',()=>active()&&serviceHours(id,previous,message,expectedTicket));
    return;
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
    if(!data.staff){
      create(el,'p','Confirm the service contact and scope in your ticket. Keep passwords and access codes out of messages.');
      create(el,'a','View my requests').href='/portal#my-requests';
      create(create(el,'p',''),'a','Open setup guides and software').href='/portal#client-start';
      create(el,'p','If you opted in, a Google review reminder may arrive by email at least 24 hours after both the appointment ends and your ticket is resolved.');
    }
    create(el,'p','Need a different time? Reply in the ticket or call (210) 538-3669.');
    // A fresh read must confirm both the ticket and the hour the client chose.
    if(!data.staff&&data.paid&&booked.ticket===expectedTicket&&booked.slot===previous.slot){
      try{globalThis.SiteSound?.play?.('complete')}catch{/* The confirmed booking stands. */}
    }
    return;
  }
  const status=create(el,'p',message);
  status.setAttribute('role','status');
  let busy=false;
  async function change(kind,slot,review=false){
    if(busy||!active()||!slot)return;
    busy=true;
    el.querySelectorAll('button,input').forEach(b=>b.disabled=true);
    status.textContent=kind==='book'?'Confirming your appointment…':'Checking availability…';
    let detail='We lost the confirmation. Check the latest times before confirming again.';
    let ticket=null;
    try{
      const r=await fetch(root+'/'+kind,{method:'POST',signal:timeout(),headers:{'Content-Type':'application/json'},body:JSON.stringify({slot,review})});
      const result=await r.json();
      if(r.ok&&(kind!=='book'||Number.isSafeInteger(result.ticket)&&result.ticket>0)){
        ticket=kind==='book'?result.ticket:null;
        detail='';
      }else if(!r.ok&&typeof result.detail==='string')detail=result.detail;
    }catch{/* Never replay a write after a lost response. Read the current state first. */}
    if(active())await serviceHours(id,detail||ticket?{slot,review,kind}:{},detail,ticket);
  }
  if(data.staff){
    create(el,'p','Offer up to five verified openings. Each reserves one hour on the intro calendar. Choose a weekday on the hour, 9 AM to 4 PM Central, 5 hours to 13 days ahead. Check personal calendar conflicts first.');
    const label=create(el,'label','Start in Central time ');
    const input=create(label,'input','');input.type='datetime-local';input.step=3600;input.required=true;
    if(previous.kind==='offer')input.value=previous.slot;
    input.style.cssText='min-height:44px;max-width:100%;font-size:16px';
    action('Offer this hour',()=>{if(input.reportValidity())return change('offer',input.value);});
    data.windows.forEach(w=>action('Withdraw '+local(w.slot),()=>change('withdraw',w.slot)));
  }else if(!data.paid){
    create(el,'p','Choose a time after payment is recorded. Availability may change.');
    data.windows.forEach(w=>create(el,'p',local(w.slot)));
  }else{
    const times=create(el,'fieldset','');
    times.style.cssText='border:0;padding:0;min-width:0;margin:12px 0';
    create(times,'legend','Choose a start time in Central time. Your selection is saved only when you confirm.');
    const option=(parent,type,text)=>{
      const label=create(parent,'label','');
      label.style.cssText='display:flex;align-items:center;gap:10px;min-height:44px;margin:4px 0;cursor:pointer;font-size:15px;color:var(--ink)';
      const input=create(label,'input','');input.type=type;input.autocomplete='off';input.checked=false;
      input.style.cssText='flex:none;width:20px;height:20px;margin:0';
      label.append(text);
      return input;
    };
    let selected='';
    for(const w of data.windows){
      const radio=option(times,'radio',local(w.slot));
      radio.name='service-time';radio.value=w.slot;
      if(previous.kind==='book'&&previous.slot===w.slot){radio.checked=true;selected=w.slot;}
      radio.onchange=()=>{if(!busy&&radio.checked){selected=w.slot;update();}};
    }
    const box=option(el,'checkbox','Email me one optional Google review reminder after service.');
    box.checked=!!selected&&previous.review===true;
    const summary=create(el,'p','');
    const confirm=action('Confirm appointment',()=>change('book',selected,box.checked));
    function update(){
      confirm.disabled=!selected;
      summary.textContent=selected?'Confirm one hour starting '+local(selected)+'. To change it later, contact BVTech.':'';
    }
    update();
  }
}
