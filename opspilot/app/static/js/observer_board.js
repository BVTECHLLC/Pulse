// Owner-only observer records. No external tiles, geocoding or email lookups.
const calendar='https://www.guadalupetx.gov/page/open/7446/0/2027%20Judge%20Old%20Final%20Revised.pdf';
const holdPath='/api/campaigns/outbound/review/observers/hold';
const labels={
  all:'All records',discovered:'Discovered',queued:'Queued',contacted:'Contacted',
  responded:'Responded',waiting:'Waiting',no_response:'No response',blocked:'Do not contact',
  bounced:'Bounced',held:'On hold',uncertain:'Unconfirmed'
};
const reasons={
  directory_paused:'The permission directory is paused',observer_paused:'Invitations are paused',
  reply_sync_pending:'Waiting for a mailbox check',legacy_record:'Earlier outreach record',
  permission_recorded:'Opt-in recorded',intake:'Public intake channel found',no_intake:'No matching intake channel',
  provider_accepted:'Accepted by the mail provider',event_closed:'The invitation period has closed',
  off:'Sending is paused',test:'Internal tests only',mailbox_mismatch:'Check the configured sender',
  missing_history:'Mailbox history has not been verified',incomplete_history:'Mailbox history is incomplete',
  stale_history:'Mailbox history needs a fresh check',history_unavailable:'Mailbox history unavailable',
  mailbox_restricted:'Microsoft reported a sender restriction',daily_limit:'Daily limit reached',
  send_spacing:'Waiting between messages',outside_send_window:'Outside sending hours',
  provider_unconfirmed:'Check Sent Items before taking action',no_transport:'Mail service unavailable'
};
const ct=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Chicago'});
const day=new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
const stamp=value=>value&&Number.isFinite(Date.parse(value))?ct.format(new Date(value))+' CT':'No record';
const count=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'—';
const phrase=k=>String(k||'').replaceAll('_',' ');
const describe=k=>Object.hasOwn(reasons,k)?reasons[k]:phrase(k);
const label=k=>Object.hasOwn(labels,k)?labels[k]:phrase(k);
const groups={
  research:['Research','#99afff'],queued:['Queued','#c6aaff'],sent:['Contacted','#69e3fa'],
  reply:['Responded','#69eabf'],stop:['Stopped or held','#ffa3bc'],review:['Unconfirmed','#ffce77']
};
function group(status){
  if(['blocked','bounced','held'].includes(status))return 'stop';
  if(['contacted','no_response','waiting'].includes(status))return 'sent';
  if(status==='responded')return 'reply';
  if(status==='uncertain')return 'review';
  return status==='queued'?'queued':'research';
}
function add(parent,tag,text,cls){
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  if(cls)el.className=cls;
  parent.append(el);return el;
}
const box=(p,c)=>add(p,'div',null,c);
const note=(p,t)=>add(p,'div',t,'ob-sub');
function button(p,t,fn,c='ob-btn'){
  const b=add(p,'button',t,c);b.type='button';b.onclick=fn;return b;
}
function source(p,url,title){
  try{
    const target=new URL(url);
    if(target.protocol!=='https:'||target.username||target.password)return;
    const el=add(p,'a',title||target.hostname+' ↗');
    el.href=target.href;el.target='_blank';el.rel='noopener noreferrer';
  }catch{}
}
function svg(p,tag,attrs,text){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
  if(text!=null)el.textContent=text;
  p.append(el);return el;
}
function introduction(parent,data){
  const ev=data.event||{},header=box(parent,'oc-header ob-box'),copy=box(header,'oc-scope');
  add(copy,'div','Court observers  /  Private CRM','ob-cap');
  add(copy,'h3',ev.location||'Public observation');
  note(copy,'Quiet, independent observation only. Remain neutral and avoid contact with participants.');
  const date=box(header,'oc-date');
  const valid=ev.date&&Number.isFinite(Date.parse(ev.date));
  const left=ev.closed?'Closed':!Number.isFinite(ev.days_left)?'':ev.days_left===0?'Today':
    ev.days_left>0?count(ev.days_left)+(ev.days_left===1?' day away':' days away'):'Past date';
  const line=box(date,'ob-chips');
  add(line,'b',valid?day.format(new Date(ev.date)):'Date pending');
  if(left)add(line,'span',left,'ob-tag');
  note(date,'Jury week begins at 8:30 a.m. Central. Confirm the specific proceeding, time and access before traveling.');
  source(date,calendar,'County calendar ↗');
}
function health(p,data){
  const {enabled,reason,checked_at,last_mail_check,mail_current,remaining}=data;
  const closed=data.event?.closed;
  const current=Boolean(mail_current&&last_mail_check);
  const clear=enabled&&!reason&&!closed&&current&&remaining>0;
  const line=box(p,'ob-line');
  add(line,'h3','Invitation checks');
  add(line,'span',closed?'Closed':!enabled?'Paused':clear?'Checks passed':'Check required',
    'ob-tag ob-led '+(clear?'good':'warn'));
  const sender=box(p,'oc-sender');
  add(sender,'div','Sender & replies','ob-cap');
  add(sender,'b',data.mailbox||'help@bvtech.org');
  note(sender,closed?'The invitation period has closed.':reason?describe(reason):
    !enabled?'Invitations are paused.':!current?'Check the mailbox before interpreting replies.':
    remaining===0?'No sends remaining.':'Only eligible invitations can proceed.');
  const snapshot=data.research;
  if(snapshot&&typeof snapshot==='object'){
    const review=box(p,'oc-review');
    const last=box(review,'ob-line');add(last,'b','Program research');
    const state=snapshot.status||'pending', run=snapshot.pages;
    const known=n=>Number.isSafeInteger(n)&&n>=0;
    const total=n=>known(n)?count(n):'—';
    const recent=known(run?.sites_reached)&&known(snapshot.evaluated);
    add(last,'span',phrase(state),'ob-tag'+(state==='complete'?' good':['unavailable','partial'].includes(state)?' warn':''));
    if(recent){
      add(review,'div',state==='running'?'Previous run':'Latest run','ob-cap');
      const tally=box(review,'oc-tally');
      for(const [n,title] of [[snapshot.evaluated,'Sites checked'],[run.sites_reached,'Reached'],
        [run.new_organizations,'New records'],[run.explicit_intake,'Intake found']]){
        const tile=box(tally,'');add(tile,'strong',total(n));note(tile,title);
      }
      const areas=[['San Antonio area',run.checked_metro,'#67cdff'],
        ['Guadalupe area',run.checked_county,'#69eabf'],['Other areas',run.checked_nearby,'#bea9ff']];
      if(snapshot.evaluated>0&&areas.every(([,n])=>known(n))&&
         areas.reduce((sum,[,n])=>sum+n,0)===snapshot.evaluated){
        const bar=box(review,'oc-segments'),legend=box(review,'oc-legend');
        bar.setAttribute('aria-hidden','true');
        for(const [area,n,ink] of areas){
          if(n){const band=box(bar,'');band.style.flex=String(n);band.style.background=ink}
          add(legend,'span',area+' '+count(n)).style.setProperty('--oc-color',ink);
        }
      }
      const details=add(review,'details',null,'oc-details');
      const feeds=known(run.feeds_checked)&&known(run.feeds_ok)?
        ' · '+count(run.feeds_ok)+' of '+count(run.feeds_checked)+' sources available':'';
      add(details,'summary','Search details'+feeds);
      const facts=box(details,'ob-copy');
      const metric=(key,title,single)=>known(run[key])?
        count(run[key])+' '+(run[key]===1&&single?single:title):'';
      const row=(...items)=>{const message=items.filter(Boolean).join(' · ');if(message)note(facts,message)};
      row(run.map_available===0?'Map unavailable':metric('map_listed','map listings','map listing'),
        metric('directory_candidates','partner listings','partner listing'),
        metric('catalog_candidates','saved sources','saved source'));
      row(metric('pages_reviewed','pages read','page read'),metric('deeper_pages','two or more links deep'),
        metric('sites_unavailable','sites unavailable','site unavailable'));
      row(metric('excluded','organizations excluded','organization excluded'),
        metric('feeds_skipped','sources skipped','source skipped'));
      row(...[['disallowed','pages disallowed','page disallowed'],['robots_unavailable','crawl rules unavailable'],
        ['rate_limited','rate limits','rate limit'],['timeout','timeouts','timeout'],['http_error','HTTP errors','HTTP error']]
        .map(([key,title,single])=>run[key]>0&&metric(key,title,single)));
      note(facts,'Listings may overlap. New records include organizations awaiting a website check.');
    }else if(known(snapshot.evaluated)){
      note(review,(state==='running'?'Previous run':'Latest run')+' · '+count(snapshot.evaluated)+
        ' sites checked. Detailed counts were not recorded.');
    }else{
      note(review,checked_at?'Only earlier records are available.':'No recorded search yet.');
    }
    if(known(snapshot.evaluated)||snapshot.discovered>0||snapshot.checked>0){
      const currentCounts=[['checked','checked'],['matched','verified intake'],['unreviewed','awaiting review'],
        ['expired','expired'],...(!recent?[['failed','unavailable']]:[])].filter(([key])=>known(snapshot[key]));
      if(currentCounts.length)note(review,'Current records · '+
        currentCounts.map(([key,title])=>count(snapshot[key])+' '+title).join(' · '));
    }
    note(review,'A listing alone stays in research. Invitations require verified intake or an opt-in.');
  }
  const checks=box(p,'oc-checks');
  for(const [name,at,ok] of [['Discovery check',checked_at,!!checked_at&&snapshot?.status==='complete'],
    [current?'Mail sync current':'Mail sync incomplete',last_mail_check,current]]){
    const line=box(checks,'');
    add(line,'b',name,'ob-led '+(ok?'good':'warn'));note(line,stamp(at));
  }
  if(!current)note(p,'Response counts may be incomplete until the mailbox syncs.');
  const contacted=data.rows.filter(r=>r.flags?.includes('contacted')||r.status==='contacted');
  const activity=box(p,'oc-outcome');
  add(activity,'strong',count(contacted.length)+' contacted');
  if(!contacted.length){
    note(activity,'Response history will appear after an invitation is recorded.');
    return;
  }
  const chart=box(activity,'oc-segments'),legend=box(activity,'oc-legend');
  const outcomes={responded:0,waiting:0,no_response:0,other:0};
  for(const r of contacted)outcomes[Object.hasOwn(outcomes,r.status)?r.status:'other']++;
  for(const [key,ink] of [['responded','#6be9bf'],['waiting','#67cdff'],['no_response','#bea9ff'],['other','#ecb0c9']]){
    if(!outcomes[key])continue;
    const band=box(chart,'');
    band.style.flex=String(outcomes[key]);band.style.background=ink;
    const tag=add(legend,'span',label(key==='other'?'Other':key)+' '+count(outcomes[key]));
    tag.style.setProperty('--oc-color',ink);
  }
}

// Simplified Texas outline in geographic coordinates, shared with the business map.
const border=[[-106.52,31.78],[-106.46,32],[-103.05,32],[-103.04,36.5],[-100,36.5],[-100,34.56],[-99.7,34.4],[-99.2,34.21],[-98.9,34.21],[-98.63,34.16],[-98.13,34.15],[-97.95,33.89],[-97.58,33.92],[-97.4,33.81],[-97.14,33.9],[-96.92,33.94],[-96.65,33.82],[-96.35,33.7],[-96.12,33.84],[-95.82,33.85],[-95.59,33.91],[-95.28,33.87],[-94.91,33.66],[-94.49,33.64],[-94.04,33.56],[-94.04,31.99],[-93.6,31.34],[-93.52,30.98],[-93.73,30.37],[-93.71,30.03],[-93.84,29.69],[-94.68,29.45],[-94.97,29.6],[-94.8,29.28],[-95.2,29.05],[-96.1,28.67],[-96.72,28.4],[-97.14,27.88],[-97.38,27.12],[-97.28,26.38],[-97.14,25.96],[-97.56,25.91],[-98.2,26.1],[-98.82,26.36],[-99.21,26.54],[-99.5,27.46],[-99.88,27.8],[-100.52,28.67],[-100.77,29.17],[-101.25,29.6],[-101.93,29.8],[-102.4,29.76],[-102.78,29.19],[-103.14,28.98],[-103.8,29.29],[-104.53,29.68],[-104.85,30.44],[-105.55,31.01],[-106.52,31.78]];
const references=[
  ['Austin',-97.74,30.27],['San Antonio',-98.49,29.42],['Houston',-95.37,29.76],
  ['Dallas',-96.8,32.78],['El Paso',-106.48,31.76],['Amarillo',-101.83,35.22],
  ['Lubbock',-101.86,33.58],['Corpus Christi',-97.4,27.8],['Laredo',-99.5,27.5],
  ['Waco',-97.15,31.55],['Victoria',-97,28.81],['Kerrville',-99.14,30.05]
];
const county=[-97.95,29.58]; // Approximate county center, never a courtroom or street address.
const width=490,height=324;
function locationOf(row){
  const {lat,lng,city}=row;
  if(!city?.trim()||!Number.isFinite(lat)||!Number.isFinite(lng)||lat<25.8||lat>36.6||lng< -106.6||lng> -93.4)return '';
  return city.trim();
}
function cityGroups(rows){
  const cities=new Map();
  for(const r of rows){
    const city=locationOf(r);
    if(!city)continue;
    if(!cities.has(city))cities.set(city,{city,lng:r.lng,lat:r.lat,total:0,kinds:{}});
    const entry=cities.get(city),key=group(r.status);
    entry.total++;entry.kinds[key]=(entry.kinds[key]||0)+1;
  }
  return [...cities.values()].sort((a,b)=>b.total-a.total||a.city.localeCompare(b.city));
}
function projection(local){
  // Equirectangular projection with a local standard parallel. One pixel
  // scale for both axes keeps the county's distance rings meaningful.
  const [lon,lat,scale]=local==='sa'?[-98.434,29.525,12]:
    local==='county'?[-98.043,29.575,8.1]:local==='central'?[-98.15,29.68,3.05]:[-100.05,31.2,.39];
  return {scale,xy:(x,y)=>[width/2+(x-lon)*69.1*scale*Math.cos(lat*Math.PI/180),height/2+(lat-y)*69.1*scale]};
}
function visible([x,y]){return x>16&&x<width-16&&y>15&&y<height-15}
function drawMap(parent,local,cities,selected,choose,hint){
  const {xy,scale}=projection(local);
  const state=local==='state',metro=local==='sa';
  const description={sa:'San Antonio',county:'Guadalupe area',central:'Central Texas',state:'Statewide'}[local];
  parent.replaceChildren();
  const map=svg(parent,'svg',{viewBox:'0 0 '+width+' '+height,role:'group',
    'aria-label':description+' organization locations. Choose a marker or use the city filter.'});
  const path='M'+border.map(([lon,lat])=>xy(lon,lat).map(v=>v.toFixed(1)).join(',')).join('L')+'Z';
  svg(map,'path',{d:path,transform:'translate(0 5)',fill:'#0b182f',stroke:'#265378'});
  svg(map,'path',{d:path,fill:'#12365a',stroke:'#6094b7','stroke-width':1.4});
  const mesh=svg(map,'g',{stroke:'#98dcff','stroke-opacity':.10});
  const spacing=Math.max(23,Math.min(36,scale*3));
  for(let i=spacing;i<width;i+=spacing){
    const x=i;svg(mesh,'path',{d:'M'+x+' 0v'+height});
  }
  for(let j=spacing;j<height;j+=spacing){
    const y=j;svg(mesh,'path',{d:'M0 '+y+'h'+width});
  }
  const [cx,cy]=xy(...(metro?[-98.494,29.424]:county));
  const rings=svg(map,'g',{transform:'translate('+cx+' '+cy+')'});
  for(const miles of metro?[15,10,5]:state?[300,150]:local==='county'?[20,10,5]:[50,25,10]){
    svg(rings,'circle',{r:miles*scale,fill:'#49e7ff','fill-opacity':.035,stroke:'#73dafa',
      'stroke-dasharray':'3 5','stroke-opacity':.4});
  }
  if(!metro)svg(rings,'path',{d:'M0 -8L8 0L0 8L-8 0Z',fill:'#ffd683',stroke:'#594934','stroke-width':2});
  svg(map,'text',{x:16,y:22,class:'oc-axis'},description.toUpperCase());
  svg(map,'text',{x:width-19,y:22,'text-anchor':'middle',class:'oc-axis'},'N');
  svg(map,'path',{d:'M471 29l-5 14 5-3 5 3Z',fill:'#abd6f5'});
  const miles=metro?5:state?150:local==='county'?8:20;
  svg(map,'path',{d:'M16 304v5h'+miles*scale+'v-5',stroke:'#94c9ea',fill:'none','stroke-width':2});
  svg(map,'text',{x:16,y:297,class:'oc-axis'},'≈ '+miles+' mi');
  const pins=cities.filter(c=>!state&&local!=='central'||c.total).map(entry=>({...entry,at:xy(entry.lng,entry.lat)})).filter(pin=>visible(pin.at));
  // Keep names clear of other labels and points. Every city remains available
  // in the select even when close neighbors cannot both fit at state scale.
  const areas=[[0,0,148,27],[445,0,width,48],[0,280,90,height],[cx-8,cy-8,cx+8,cy+8]];
  // Offset crowded badges with short leaders to the projected city centers.
  const taken=metro?[]:[[cx,cy]];
  for(const pin of pins){
    const [u,v]=pin.at;
    for(let i=0;i<80;i++){
      const r=i?34+15*Math.floor((i-1)/12):0,angle=(i-1)*Math.PI/6+Math.atan2(v-cy,u-cx);
      const x=u+r*Math.cos(angle),y=v+r*Math.sin(angle);
      if(!visible([x,y])||areas.slice(0,3).some(([a,b,c,d])=>x>a-14&&x<c+14&&y>b-14&&y<d+14)||taken.some(([a,b])=>Math.hypot(x-a,y-b)<31))continue;
      if(i){
        svg(map,'path',{d:'M'+u+' '+v+'L'+x+' '+y,stroke:'#aed9f5','stroke-width':1.4,opacity:.8});
        svg(map,'circle',{cx:u,cy:v,r:2.5,fill:'#f5fbff'});
      }
      pin.at=[x,y];break;
    }
    const [x,y]=pin.at;
    areas.push([x-14,y-14,x+14,y+14]);taken.push(pin.at);
  }
  function caption(text,x,y,cls=''){
    const size=text.length*7.8+8;
    for(const [l,t] of [[x+15,y-9],[x-size-15,y-9],[x-size/2,y-35],[x-size/2,y+16]]){
      if(l<5||l+size>width-5||t<4||t+18>height-4||
        areas.some(([a,b,c,d])=>l<c&&l+size>a&&t<d&&t+18>b))continue;
      areas.push([l,t,l+size,t+18]);
      svg(map,'text',{x:l+3,y:t+14,class:'oc-name '+cls},text);return;
    }
  }
  if(!metro)caption('Guadalupe Co.',cx,cy,'oc-county');
  for(const {city,at:[x,y],total} of pins)caption(city,x,y,total?'oc-mapped':'oc-search-city');
  for(const [name,lon,lat] of references){
    const at=xy(lon,lat),[x,y]=at;
    if(!visible(at)||pins.some(p=>p.city.toLowerCase()===name.toLowerCase()||
      Math.hypot(x-p.at[0],y-p.at[1])<14))continue;
    if(areas.some(([a,b,c,d])=>x>=a-3&&x<=c+3&&y>=b-3&&y<=d+3))continue;
    svg(map,'circle',{cx:x,cy:y,r:2.3,fill:'#88adc7'});caption(name,x,y);
  }
  for(const city of pins.reverse()){
    const [x,y]=city.at;
    const info=city.city+' · '+(city.total?Object.entries(city.kinds).map(([key,n])=>count(n)+' '+groups[key][0].toLowerCase()).join(' · '):'Search area · 0 CRM records');
    const pin=svg(map,'g',{class:'oc-pin',role:'button',tabindex:0,'aria-label':info,
      'aria-pressed':String(city.city===selected),transform:'translate('+x+' '+y+')'});
    svg(pin,'title',{},info);
    svg(pin,'circle',{r:15,class:'oc-halo'});
    svg(pin,'circle',{r:10,fill:'#091c31',stroke:city.total?'none':'#9cc9df','stroke-dasharray':'3 3'});
    let start=0;
    for(const [key,n] of Object.entries(city.kinds)){
      const pct=100*n/city.total;
      svg(pin,'circle',{r:10,pathLength:100,fill:'none',stroke:groups[key][1],'stroke-width':4,
        'stroke-dasharray':pct+' 100','stroke-dashoffset':-start,transform:'rotate(-90)'});
      start+=pct;
    }
    svg(pin,'text',{x:0,y:4,'text-anchor':'middle',fill:'white','font-size':city.total<100?11:8,'font-weight':700},city.total>99?'99+':city.total);
    pin.onmouseenter=pin.onfocus=()=>hint.textContent=info;
    pin.onmouseleave=pin.onblur=()=>hint.textContent=hint.dataset.summary;
    pin.onclick=()=>choose(city.city);
    pin.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pin.onclick()}};
  }
  return pins.length;
}
function geography(p,rows,coverage,choose){
  const head=box(p,'ob-line');add(head,'h3','Organization map');
  const toggle=box(head,'oc-toggle');
  const cities=cityGroups(rows),mapped=cities.reduce((n,c)=>n+c.total,0);
  const records=cities.length;
  const known=new Set(cities.map(r=>r.city));
  for(const center of coverage){
    const city=locationOf(center);
    if(city&&!known.has(city)){cities.push({...center,city,total:0,kinds:{}});known.add(city)}
  }
  cities.sort((a,b)=>Number(b.city==='San Antonio')-Number(a.city==='San Antonio')||b.total-a.total||a.city.localeCompare(b.city));
  let local='sa',selected=null;
  const modes=new Map();
  for(const [key,name] of [['sa','San Antonio'],['county','Guadalupe'],['central','Central Texas'],['state','Statewide']]){
    modes.set(key,button(toggle,name,()=>{local=key;draw()},''));
  }
  const area=box(p,'oc-chart'),hint=note(p,''),legend=box(p,'oc-legend');
  const center=add(legend,'span','◆ County center','oc-key');
  const search=add(legend,'span','Search area · No records','oc-search-key');
  for(const key of Object.keys(groups)){
    if(!cities.some(c=>c.kinds[key]))continue;
    const tag=add(legend,'span',groups[key][0]);
    tag.style.setProperty('--oc-color',groups[key][1]);
  }
  add(legend,'span','Reference city','oc-ref');
  const links=box(p,'oc-places');
  const places=new Map();
  for(const [key,name,total] of [[null,'All',rows.length],...cities.map(c=>[c.city,c.city,c.total]),['','Unmapped',rows.length-mapped]]){
    const b=button(links,name,()=>choose(key),'oc-place');
    add(b,'strong',count(total));places.set(key,b);
  }
  function draw(){
    for(const [key,b] of modes)b.setAttribute('aria-pressed',String(local===key));
    center.hidden=local==='sa';
    search.hidden=!['sa','county'].includes(local)||!cities.some(c=>!c.total&&visible(projection(local).xy(c.lng,c.lat)));
    const here=drawMap(area,local,cities,selected,choose,hint);
    hint.dataset.summary=here?count(here)+' centers in view · '+count(records)+' cities with CRM records overall. Select a city to filter the directory.':
      records?'No mapped cities in this view. Select Statewide to see recorded cities.':'No mapped records. New programs appear at city level.';
    hint.textContent=hint.dataset.summary;
    for(const [key,b] of places)b.setAttribute('aria-pressed',String(key===selected));
  }
  draw();
  return city=>{
    selected=city;
    const match=cities.find(c=>c.city===city);
    if(match&&!visible(projection(local).xy(match.lng,match.lat))){
      local=['sa','county','central','state'].find(k=>visible(projection(k).xy(match.lng,match.lat)))||'state';
    }
    draw();
    hint.textContent=city===null?hint.dataset.summary:'CRM filter · '+(city||'Unmapped')+' · Select All to include every location.';
  };
}

function record(parent,row,hold,busy){
  const card=add(parent,'article',null,'oc-entry');
  const name=box(card,'oc-identity');
  add(name,'strong',row.organization||'Organization not recorded');
  if(row.email)add(name,'div',row.email,'oc-mail');
  else note(name,'No mailbox recorded');
  note(name,[row.city||'City unknown',phrase(row.category)].filter(Boolean).join(' · '));
  const history=box(card,'oc-events'),tags=box(history,'ob-chips');
  const flags=new Set([row.status,...(row.flags||[])]);
  for(const key of flags){
    if(!key||key==='all'||(key!==row.status&&['discovered','contacted'].includes(key)))continue;
    const tag=add(tags,'span',label(key),'oc-badge');
    tag.style.setProperty('--oc-color',groups[group(key)][1]);
  }
  const timeline=[['Discovered',row.discovered_at],['Sent',row.sent_at],['Response',row.reply_at],
    ['Bounce',row.bounce_at],['Contact stopped',row.stop_at]].filter(([,value])=>value&&Number.isFinite(Date.parse(value)))
    .sort((a,b)=>Date.parse(b[1])-Date.parse(a[1]));
  if(timeline.length)note(history,timeline[0][0]+' · '+stamp(timeline[0][1]));
  if(row.reason&&describe(row.reason).toLowerCase()!==label(row.status).toLowerCase())note(history,describe(row.reason));
  const options=box(card,'oc-options');
  if(row.source_url)source(options,row.source_url,'Source ↗');
  if(row.can_block&&row.id!=null&&!flags.has('blocked')){
    button(options,'Do not contact',e=>hold(row,e.currentTarget),'ob-btn danger').disabled=busy;
  }
  if(timeline.length||row.evidence){
    const details=add(card,'details',null,'oc-details');
    add(details,'summary','History & evidence');
    const listing=box(details,'oc-audit');
    for(const [event,at] of timeline){
      const item=box(listing,'');add(item,'strong',event);note(item,stamp(at));
    }
    const items=Array.isArray(row.evidence)?row.evidence:[row.evidence];
    for(const item of items)if(typeof item==='string'&&item)note(details,phrase(item));
  }
}

export function render(panel,data,post,reload){
  const root=add(panel,'section',null,'oc-board');
  root.setAttribute('aria-label','Court observer CRM');
  if(!Array.isArray(data?.rows)||!data.counts){
    note(root,'Observer records unavailable. Refresh to check the directory.');return;
  }
  const {rows,counts}=data;
  const coverage=Array.isArray(data.coverage)?data.coverage:[];
  introduction(root,data);
  const split=box(root,'oc-split');
  const map=box(split,'ob-box oc-map');
  health(box(split,'ob-box oc-health'),data);
  const crm=box(root,'ob-box oc-crm'),head=box(crm,'ob-line');
  add(head,'h3','Observer directory');
  note(head,'Updated '+stamp(data.now));
  const tabs=box(crm,'oc-filters');
  tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Filter observer records by status');
  const filters=new Map();
  let status='all',city=null,page=0;
  const size=8;
  for(const [key,name] of Object.entries(labels)){
    const b=button(tabs,name,()=>{status=key;update()},'oc-filter');
    b.style.setProperty('--oc-color',key==='all'?'#f1f6ff':groups[group(key)][1]);
    add(b,'strong',count(counts[key]));filters.set(key,b);
  }
  note(crm,'Status counts can overlap. No response requires a current mailbox check and at least seven days without a recorded reply.');
  const tools=box(crm,'ob-filter');
  const q=add(tools,'input');
  q.type='search';q.maxLength=254;q.autocomplete='off';
  q.placeholder='Search organization, email or city';q.setAttribute('aria-label',q.placeholder);
  const selected=add(tools,'select');
  selected.setAttribute('aria-label','Filter by city');
  selected.add(new Option('All cities',''));
  for(const city of [...new Set([...rows,...coverage].map(locationOf).filter(Boolean))].sort())selected.add(new Option(city,city));
  selected.add(new Option('Unmapped','*'));
  const reset=button(tools,'Clear filters',()=>{status='all';q.value='';changeCity(null)});
  const summary=box(crm,'ob-line');
  const results=note(summary,'');results.setAttribute('role','status');
  const message=note(crm,'');message.setAttribute('role','status');message.hidden=true;
  const list=box(crm,'oc-records');
  const pager=box(crm,'oc-pager');
  const prior=button(pager,'Previous',()=>changePage(-1));
  const pages=note(pager,'');
  const next=button(pager,'Next',()=>changePage(1));
  const sync=geography(map,rows,coverage,changeCity);
  function changeCity(value){
    city=value;
    selected.value=value===null?'':value||'*';
    sync(city);update();
  }
  function changePage(step){
    update(page+step);
    results.tabIndex=-1;
    results.focus({preventScroll:true});
    results.scrollIntoView({block:'nearest'});
  }
  const pending=new Set();
  async function hold(row,b){
    const target=row.organization||row.email||'this organization';
    const scope='This stops observer invitations to the organization and cancels any queued invitations.'+
      (row.email?' It also blocks further outreach to '+row.email+'.':'');
    if(pending.has(row.id)||!confirm('Mark '+target+' as do not contact?\n\n'+scope))return;
    pending.add(row.id);b.disabled=true;
    message.hidden=false;message.textContent='Saving the contact restriction…';
    try{
      const response=await post(holdPath,{id:row.id});
      if(!response.ok||!(await response.json()).ok)throw Error();
    }catch{
      message.textContent='Do not contact was not confirmed. Refresh to verify the record before retrying.';
      pending.delete(row.id);b.disabled=false;return;
    }
    message.textContent='Do not contact saved. Refreshing the directory…';
    try{await reload()}catch{message.textContent='Do not contact saved. Refresh to see the updated directory.'}
  }
  function update(index=0){
    const term=q.value.trim().toLowerCase();
    const filtered=rows.filter(r=>(status==='all'||r.status===status||r.flags?.includes(status))&&
      (city===null||city===locationOf(r))&&(!term||[r.organization,r.email,r.city,r.category]
        .some(v=>v&&v.toLowerCase().includes(term))));
    for(const [key,b] of filters)b.setAttribute('aria-pressed',String(status===key));
    reset.hidden=!(term||city!==null||status!=='all');
    const total=filtered.length,max=Math.ceil(total/size);
    page=Math.max(0,Math.min(index,max-1));
    const start=page*size,chunk=filtered.slice(start,start+size);
    results.textContent=(total?count(start+1)+'–'+count(start+chunk.length)+' of '+count(total):'0 records')+
      ' · '+label(status)+(city===null?'':' · '+(city||'Unmapped'));
    list.replaceChildren();
    if(!total)note(list,rows.length?'No records match these filters.':'No observer records yet. Discovery results and recorded permissions will appear here.');
    for(const row of chunk)record(list,row,hold,pending.has(row.id));
    pager.hidden=max<2;
    prior.disabled=page===0;next.disabled=page+1>=max;pages.textContent='Page '+(page+1)+' of '+max;
  }
  q.oninput=()=>update();
  selected.onchange=()=>changeCity(selected.value==='*'?'':selected.value||null);
  update();
}
