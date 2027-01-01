// This module is loaded only in the authenticated owner's Outreach section.
const root='/api/campaigns/outbound/';
const parts=new URL('outbound_review.js',import.meta.url);
const observers=new URL('observer_board.js',import.meta.url);
observers.search=parts.search=new URL(import.meta.url).search;
const names={total:'All addresses',invited:'Verified requests',review:'Needs review',approved:'Owner approved',opt_in:'Email opt-in',sent:'Emailed',reply:'Replied',bounce:'Bounced',opt_out:'Opted out',blocked:'Do not contact',prior:'Prior contact or hold',unconfirmed:'Unconfirmed',other:'Other'};
const evidence={provider_accepted:'Provider accepted',submitted:'Submitted for crawling',repository_commit:'Repository commit',recorded:'Recorded',none:'No receipt'};
const logos={linkedin:'in',bvtech:'BV',autumn:'AP',jp:'JP',bing:'B',gbp:'G',txplants:'TX'};
const ct=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const time=x=>x&&Number.isFinite(Date.parse(x))?ct.format(new Date(x))+' CT':'No record';
const phrase=x=>String(x||'pending').replaceAll('_',' ');
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'—';
function add(p,tag,t,cls){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(t!=null)el.textContent=t;
  p.append(el);
  return el;
}
const box=(p,c='ob-box ob-col')=>add(p,'div',null,c);
const sub=(p,t)=>add(p,'div',t,'ob-sub');
const label=(p,t)=>add(p,'div',t,'ob-cap');
const title=(p,t)=>add(p,'h3',t);
const chip=(p,t,cl='')=>add(p,'span',t,'ob-tag '+cl);
function btn(p,t,fn,c='ob-btn'){
  const b=add(p,'button',t,c);b.type='button';b.onclick=fn;return b;
}
function link(p,t,href){
  try{
    const url=new URL(href);
    if(url.protocol!=='https:'||url.username||url.password)return;
    const l=add(p,'a',t);l.href=url.href;l.target='_blank';l.rel='noopener noreferrer';
  }catch{}
}
function kpi(p,n,t,detail,fn,color){
  const item=btn(p,'',fn,'ob-kpi');
  add(item,'span',t);add(item,'b',fmt(n));sub(item,detail);if(color)item.style.setProperty('--ink2',color);
}
function svg(p,tag,attrs={},t){
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  if(t!=null)n.textContent=t;
  p.append(n);return n;
}
function dayChart(p,days){
  title(p,'Email activity');
  const tracks=[['sent','Sent','#73d9ff'],['reply','Replies','#71e6ca'],['bounce','Bounces','#ffacc5'],['opt_out','Opt-outs','#bcb1ff']];
  const legend=box(p,'ob-legend');
  for(const [k,t,c] of tracks){
    const el=add(legend,'span',t+' '+fmt(days.reduce((s,d)=>s+(d[k]||0),0)),'ob-led');
    el.style.color=c;
  }
  const chart=svg(p,'svg',{viewBox:'0 0 474 190',role:'img','aria-label':'Daily CRM email events over the last fourteen Central dates'});
  const max=Math.max(2,...days.flatMap(d=>tracks.map(([k])=>d[k]||0)));
  const top=Math.ceil(max/2)*2;
  for(const value of [0,top/2,top]){
    const y=155-134*value/top;
    svg(chart,'path',{d:'M28 '+y+' H470',stroke:'#355171','stroke-dasharray':'3 4'});
    svg(chart,'text',{x:21,y:y+4,fill:'#a6bddd','font-size':11,'text-anchor':'end'},value);
  }
  days.forEach((d,i)=>{
    const x=32+i*31;
    const g=svg(chart,'g');
    const text=d.date+' · '+tracks.map(([k,t])=>t+' '+(d[k]||0)).join(' · ');
    svg(g,'title',{},text);
    svg(g,'rect',{x,y:10,width:29,height:146,fill:'transparent'});
    tracks.forEach(([k,t,c],j)=>{
      if(!d[k])return;
      const h=Math.max(3,134*d[k]/top);
      svg(g,'rect',{x:x+j*6,y:155-h,width:5,height:h,fill:c,rx:2});
    });
    if(i%3===0&&i<12||i===13)svg(g,'text',{x:x+9,y:177,'font-size':11,fill:'#bfcee7','text-anchor':'middle'},d.date.slice(5).replace('-','/'));
  });
  if(!days.some(d=>tracks.some(([k])=>d[k])))svg(chart,'text',{x:245,y:74,'text-anchor':'middle','font-size':14,fill:'#bee7ff'},'No events recorded in the last 14 days');
  sub(p,'14 days · CRM send records and recorded responses. Delivery is unverified.');
  const details=add(p,'details');add(details,'summary','Daily totals');
  for(const d of days)sub(details,d.date+' · '+tracks.map(([k,t])=>t+' '+(d[k]||0)).join(' · '));
}
const border=[[-106.52,31.78],[-106.46,32],[-103.05,32],[-103.04,36.5],[-100,36.5],[-100,34.56],[-99.7,34.4],[-99.2,34.21],[-98.9,34.21],[-98.63,34.16],[-98.13,34.15],[-97.95,33.89],[-97.58,33.92],[-97.4,33.81],[-97.14,33.9],[-96.92,33.94],[-96.65,33.82],[-96.35,33.7],[-96.12,33.84],[-95.82,33.85],[-95.59,33.91],[-95.28,33.87],[-94.91,33.66],[-94.49,33.64],[-94.04,33.56],[-94.04,31.99],[-93.6,31.34],[-93.52,30.98],[-93.73,30.37],[-93.71,30.03],[-93.84,29.69],[-94.68,29.45],[-94.97,29.6],[-94.8,29.28],[-95.2,29.05],[-96.1,28.67],[-96.72,28.4],[-97.14,27.88],[-97.38,27.12],[-97.28,26.38],[-97.14,25.96],[-97.56,25.91],[-98.2,26.1],[-98.82,26.36],[-99.21,26.54],[-99.5,27.46],[-99.88,27.8],[-100.52,28.67],[-100.77,29.17],[-101.25,29.6],[-101.93,29.8],[-102.4,29.76],[-102.78,29.19],[-103.14,28.98],[-103.8,29.29],[-104.53,29.68],[-104.85,30.44],[-105.55,31.01],[-106.52,31.78]];
const regions=[['houston','Houston'],['austin','Austin'],['san_antonio','San Antonio']];
const sum=(rows,k)=>rows.reduce((n,r)=>n+(Number.isFinite(r[k])?r[k]:0),0);
function serviceMarkets(d){
  const current=new Map(d.markets.map(r=>[r.id,r]));
  const areas=(d.intake?.coverage||[]).filter(r=>Number.isFinite(r.lat)&&Number.isFinite(r.lng));
  return areas.map(r=>({...current.get(r.id),...r,total:current.get(r.id)?.total||0}));
}
function diagnostics(p,d,action){
  const g=d.guard||{},diag=d.diagnostics||{},civic=!!d.event;
  const sent=diag.sent_24h;
  const gate=box(p,'ob-box ob-checkpoint'),area=box(gate,'ob-reason');
  const issue=diag.detail||(!d.enabled?'Sending paused':!civic&&!d.configured?'Sender or postal address missing':
    d.reason||g.reason?phrase(d.reason||g.reason):civic&&!d.counts.queued?'No invitations queued':
    !civic&&!d.intake?.pending?'No verified requests pending recheck':'Awaiting scheduled checks');
  label(area,(civic?'Observer':'Business')+' delivery  /  Last 24 hours');
  add(area,'b',Number.isFinite(sent)?fmt(sent)+(sent===1?' send recorded':' sends recorded'):'Delivery checks');
  sub(area,issue);
  if(diag.next_check)sub(area,'Next check · '+time(diag.next_check));
  if(action)btn(area,'Inspect discovery',action);
  const cap=box(gate,'ob-capacity');
  const h=box(cap,'ob-line');label(h,'Shared mailbox');
  const left=g.remaining??d.remaining,limit=g.daily_limit??d.daily_limit;
  add(h,'strong',fmt(left)+' / '+fmt(limit)+' left');
  if(Number.isFinite(left)&&limit>0){
    const bar=box(cap,'ob-meter');
    box(bar,'').style.width=Math.min(100,Math.max(0,100*left/limit))+'%';
  }
  sub(cap,'Rolling 24 hours'+(Number.isFinite(g.gap_minutes)?' · '+fmt(g.gap_minutes)+' min between attempts':'')+
    (Number.isFinite(g.ceiling)?' · Ceiling '+fmt(g.ceiling):''));
  if(g.ramp_reason||Number.isFinite(g.clean_attempts))sub(cap,[g.ramp_reason&&phrase(g.ramp_reason),
    Number.isFinite(g.clean_attempts)&&fmt(g.clean_attempts)+' clean attempts'].filter(Boolean).join(' · '));
}
function geography(p,d,open){
  const markets=d.markets,coverage=serviceMarkets(d),i=d.intake||{},windows=i.windows||[],runs=i.today||[];
  const head=box(p,'ob-line');title(head,'Texas coverage');
  const modes=box(head,'ob-modes');
  let active=coverage.length?'focus':'state';
  const tabs=new Map();
  for(const [key,name] of [['focus','Service area'],['state','CRM history']]){
    const b=btn(modes,name,()=>{active=key;draw()},'ob-mode');
    if(key==='focus'&&!coverage.length)b.disabled=true;
    tabs.set(key,b);
  }
  const list=box(p,'ob-regions');
  const keys=new Set(coverage.map(x=>x.id));
  const groups=regions.map(([id,name])=>{
    const rows=coverage.filter(r=>r.region===id);
    if(!rows.length)return null;
    const center=rows.find(r=>r.id===id)||rows[0];
    const slots=windows.length?windows.filter(w=>w.region===id).length:center.windows;
    const b=btn(list,'',()=>{active=active===id?'focus':id;draw()},'ob-region');
    tabs.set(id,b);add(b,'b',name);add(b,'span',fmt(slots)+' scheduled');
    add(b,'small',fmt(sum(rows,'total'))+' in CRM');
    return {...center,id,name,rows,total:sum(rows,'total'),sent:sum(rows,'sent'),blocked:sum(rows,'blocked')};
  }).filter(Boolean);
  list.hidden=!groups.length;
  const canvas=box(p,'ob-cartogram'),hint=sub(p,'');
  hint.setAttribute('aria-live','polite');
  const links=box(p,'ob-markets');
  const tags=box(p,'ob-line');
  const outside=markets.filter(m=>!keys.has(m.id));
  sub(tags,coverage.length?fmt(sum(outside,'total'))+' CRM addresses outside the search area.':'Current search coverage unavailable.');
  if(coverage.length&&outside.length)btn(tags,'Show history',()=>{active='state';draw()});
  function draw(){
    for(const [key,b] of tabs)b.setAttribute('aria-pressed',String(active===key));
    canvas.replaceChildren();links.replaceChildren();
    const focus=active==='focus',state=active==='state';
    const region=groups.find(g=>g.id===active);
    const rows=focus?groups:state?markets:region?.rows||[];
    const W=460,H=242;
    const m=svg(canvas,'svg',{viewBox:'0 0 '+W+' '+H,role:'group','aria-label':state?'Texas CRM records by market':focus?'Priority service areas. Choose a region to zoom.':region.name+' metro markets'});
    const defs=svg(m,'defs');
    const grad=svg(defs,'linearGradient',{id:'ob-land',x1:0,y1:0,x2:1,y2:1});
    for(const [offset,color] of [['0%','#243b68'],['60%','#113956'],['100%','#0d4751']])svg(grad,'stop',{offset,'stop-color':color});
    let lon=state?-100.05:-96.98,lat=state?31.2:29.76,scale=state ? .29 : 1.61;
    if(region){
      const xs=rows.map(r=>r.lng),ys=rows.map(r=>r.lat);
      lon=(Math.min(...xs)+Math.max(...xs))/2;lat=(Math.min(...ys)+Math.max(...ys))/2;
      scale=Math.min(5.2,5/(Math.max(...xs)-Math.min(...xs)),2/(Math.max(...ys)-Math.min(...ys)));
    }
    const project=(lo,la)=>[W/2+(lo-lon)*69.1*scale*Math.cos(lat*Math.PI/180),H/2+(lat-la)*69.1*scale];
    const path='M'+border.map(q=>project(...q).join(',')).join('L')+'Z';
    svg(m,'path',{d:path,transform:'translate(0 5)',fill:'#07162c',stroke:'#28537b'});
    svg(m,'path',{d:path,fill:'url(#ob-land)',stroke:'#669ac3','stroke-width':1.4});
    const mesh=svg(m,'g',{stroke:'#b6e7fe','stroke-opacity':.085});
    for(let v=0;v<W;v+=25)svg(mesh,'path',{d:'M'+v+' 0v'+H+' M0 '+v+'h'+W});
    const miles=state?200:focus?40:10;
    svg(m,'path',{d:'M17 222v4h'+miles*scale+'v-4',stroke:'#bbdbff',fill:'none','stroke-width':2});
    svg(m,'text',{x:16,y:215,class:'ob-geolabel'},'≈ '+miles+' mi');
    svg(m,'text',{x:16,y:22,class:'ob-geolabel'},(state?'ALL CRM MARKETS':focus?'DAILY SEARCHES':region.name.toUpperCase()));
    svg(m,'path',{d:'M439 10l-6 16 6-4 6 4Z',fill:'#b2cce5'});
    if(focus||region){
      const mid=region?[W/2,H/2]:project(groups[0].lng,groups[0].lat);
      for(const r of [24,49,75])svg(m,'circle',{cx:mid[0],cy:mid[1],r,fill:'#9ae6ff','fill-opacity':.027,stroke:'#8ae7f9','stroke-opacity':.27,'stroke-dasharray':'3 5'});
    }
    const pins=[],areas=[[0,0,165,31],[0,192,95,H],[420,0,W,36]];
    const overlaps=([l,t,r,b])=>areas.some(([x1,y1,x2,y2])=>l<x2&&r>x1&&t<y2&&b>y1);
    for(const r of rows){
      const [xx,yy]=project(r.lng,r.lat);
      let x=xx,y=yy;
      const radius=focus?12:state?6:8;
      for(let n=0;n<121;n++){
        const delta=n===0?0:(1+Math.floor((n-1)/16))*24;
        const a=n*Math.PI/8+Math.atan2(yy-H/2,xx-W/2);
        const u=xx+Math.cos(a)*delta,v=yy+Math.sin(a)*delta;
        const frame=[u-radius-4,v-radius-4,u+radius+4,v+radius+4];
        if(frame[0]<0||frame[1]<0||frame[2]>W||frame[3]>H||overlaps(frame))continue;
        x=u;y=v;
        if(n){svg(m,'path',{d:'M'+xx+' '+yy+'L'+x+' '+y,stroke:'#95cde1'});svg(m,'circle',{cx:xx,cy:yy,r:2,fill:'#baf2ff'})}
        break;
      }
      areas.push([x-radius-4,y-radius-4,x+radius+4,y+radius+4]);
      pins.push({r,x,y,radius});
    }
    hint.textContent=focus?'Select a metro to zoom in. The schedule counts planned searches for today.':
      state?'Full CRM history · Muted points are outside the current search area.':'Market centers · Open a city to inspect contact records.';
    const initial=hint.textContent;
    if(!rows.length)hint.textContent='No mapped contacts yet.';
    for(const {r,x,y,radius} of pins){
      const recent=runs.filter(e=>focus?e.region===r.id:e.market===r.id);
      const copy=r.name+' · '+fmt(r.total)+' addresses · '+fmt(r.sent||0)+' emailed · '+fmt(r.blocked||0)+' blocked'+
        (recent.length?' · '+fmt(sum(recent,'qualified'))+' verified today':'');
      const color=state&&!keys.has(r.id)?'#acbad7':focus&&r.id==='houston'?'#69f2ce':'#87dafa';
      const point=svg(m,'g',{role:'button',tabindex:0,'aria-label':copy,class:'ob-point',transform:'translate('+x+' '+y+')'});
      svg(point,'title',{},copy);
      svg(point,'circle',{r:radius+5,fill:color,opacity:.19});
      svg(point,'circle',{r:radius,fill:r.total?color:'#0e2541',stroke:color,'stroke-width':2});
      if(focus)svg(point,'text',{x:0,y:4,'text-anchor':'middle','font-size':11,'font-weight':700,fill:r.total?'#09223a':color},regions.findIndex(([id])=>id===r.id)+1);
      const size=r.name.length*(focus?9.1:8.1)+7;
      for(const [l,t] of [[x+radius+7,y-10],[x-radius-7-size,y-10],[x-size/2,y-radius-26],[x-size/2,y+radius+6]]){
        if(l<2||l+size>W-2||t<2||t+20>H-2||overlaps([l,t,l+size,t+20]))continue;
        areas.push([l,t,l+size,t+20]);
        svg(point,'text',{x:l-x+2,y:t-y+15,class:'ob-geoname'+(focus?' focus':'')},r.name);break;
      }
      const go=()=>{if(focus){active=r.id;draw()}else open('',r.id)};
      point.onclick=go;point.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}};
      const b=focus?tabs.get(r.id):btn(links,r.name,go,'ob-city');
      if(!focus)add(b,'b',fmt(r.total));
      b.title=copy;
      point.onfocus=point.onmouseenter=()=>hint.textContent=copy;
      point.onblur=point.onmouseleave=()=>hint.textContent=initial;
    }
    links.hidden=focus;
  }
  draw();
}

function overview(p,d,open,select){
  const n=d.counts,h=d.health,g=d.guard;
  const ks=box(p,'ob-kpis');
  kpi(ks,n.total,'CRM addresses','Unique business records',()=>open());
  kpi(ks,n.invited,'Verified requests',fmt(d.intake?.pending)+' pending recheck',()=>open('invited'),'var(--ice)');
  kpi(ks,n.reply,'Replied','Review conversations',()=>open('reply'),'var(--mint)');
  kpi(ks,n.blocked,'Do not contact',n.opt_out+' opt-outs · '+n.bounce+' bounces',()=>open('blocked'),'var(--rose)');
  diagnostics(p,d,()=>select('review'));
  if(d.partners){
    const s=d.partners, c=s.statuses||{}, report=d.report||{};
    const pair=box(p,'ob-split'), team=box(pair), daily=box(pair);
    label(team,'Houston IT partners');
    title(team,fmt(s.added)+' added from '+fmt(s.reviewed)+' reviewed');
    sub(team,phrase(s.state)+' · '+fmt((c.new||0)+(c.prospect||0)+(c.approved||0))+' awaiting checks · '+fmt(c.contacted||0)+' contacted · '+fmt(c.replied||0)+' replied');
    sub(team,'One introduction per business. Weekdays from 9 am to 6 pm Central. Shared sending limits and opt-outs apply.');
    label(daily,'Daily activity report');
    title(daily,(report.day||'First report')+' · '+phrase(report.state));
    sub(daily,'Previous Central day · help@bvtech.org · '+time(report.at));
    sub(daily,'Accepted means Microsoft took the submission. Check Outlook for delivery.');
  }
  const a=box(p,'ob-split');
  geography(box(a),d,open);
  const activity=box(a);dayChart(activity,d.days);
  const runs=d.intake?.today||[];
  const latest=box(activity,'ob-today');
  label(latest,'Discovery today');
  if(!runs.length)sub(latest,'No completed searches recorded today.');
  else for(const [key,name] of regions){
    const log=runs.filter(r=>r.region===key);
    const line=box(latest,'ob-line');add(line,'b',name);
    sub(line,log.length?fmt(sum(log,'evaluated'))+' checked · '+fmt(sum(log,'qualified'))+' verified':'No receipt yet');
  }
  btn(latest,'See search schedule',()=>select('review'));
  const funnel=box(p);
  const head=box(funnel,'ob-line');title(head,'Business outreach');chip(head,fmt(g.attempts_24h)+' / '+g.daily_limit+' attempts · rolling 24h');
  const flow=box(funnel,'ob-flow');
  const basis=box(flow,'ob-node ob-col');
  for(const k of ['invited','opt_in','approved']){
    btn(basis,fmt(n[k])+' · '+names[k],()=>open(k));
  }
  const gate=btn(flow,'',()=>select('review'),'ob-node');
  add(gate,'b',g.ready?'Passed':'Held');add(gate,'span','Mailbox checks');
  for(const k of ['sent','reply']){
    const node=btn(flow,'',()=>open(k),'ob-node');
    add(node,'b',fmt(n[k]));add(node,'span',names[k]);
  }
  sub(funnel,'Select a contact group to view its records. A verified service request covers one inquiry. Email opt-ins and owner approvals are tracked separately.');
  const research=box(funnel,'ob-line');
  sub(research,fmt(d.intake?.pending)+' pending recheck · '+fmt(n.review)+' other listings for review');
  btn(research,'Client discovery',()=>select('review'));
  const grids=box(p,'ob-split'),mb=box(grids),sc=box(grids);
  title(mb,'Microsoft 365');
  const reason=!d.enabled?(d.mode==='test'?'Internal tests only':'Sending paused'):!d.configured?'Missing sender or postal address':!g.ready?phrase(g.reason):!d.in_window?'Outside sending hours':'Mailbox checks passed';
  const badges=box(mb,'ob-chips');
  chip(badges,reason,g.ready&&d.enabled&&d.in_window&&d.configured?'good':'warn');
  chip(badges,'Mailbox check · '+time(g.checked_at));
  sub(mb,'Verified requests and opt-ins can run daily from 9 a.m. to 6 p.m. Central. The shared mailbox uses the current pacing rules above.');
  link(mb,'Open the public opt-out page','https://bvtech.org/optout/');
  title(sc,'Automatic scheduler');
  const line=box(sc,'ob-chips');
  chip(line,phrase(h.state),h.ticking&&h.state!=='degraded'?'good ob-led':'warn ob-led');
  if(h.in_progress_seconds!=null)chip(line,h.in_progress_seconds+'s elapsed');
  sub(sc,'Last completion · '+time(h.last_tick_completed_at));
  sub(sc,'Last duration · '+(h.last_tick_duration_ms==null?'Unknown':Math.round(h.last_tick_duration_ms/1000)+'s'));
  btn(sc,'Review publishing',()=>select('posts'));
}
function forms(p,d,post,open,initialKind,initialMarket){
  const f=add(p,'form',null,'ob-filter');
  const q=add(f,'input');q.placeholder='Find a company or address';q.setAttribute('aria-label',q.placeholder);q.type='search';q.maxLength=254;q.autocomplete='off';
  function choose(desc,items,v){
    const c=add(f,'select');c.setAttribute('aria-label',desc);
    for(const [k,n] of items)c.add(new Option(n,k));
    c.value=v||'';return c;
  }
  const kind=choose('Contact status',Object.entries(names).map(([k,v])=>[k==='total'?'':k,v+' · '+fmt(d.counts[k])]),initialKind);
  const options=new Map([...serviceMarkets(d),...d.markets].map(m=>[m.id,m.name]));
  const market=choose('Market',[['','All markets'],...options],initialMarket);
  add(f,'button','Search','ob-btn').type='submit';
  const status=sub(p,'Loading contacts…');status.setAttribute('role','status');
  const rows=box(p,'ob-entries'),pager=box(p,'ob-actions');
  let seq=0;
  async function load(offset=0){
    const id=++seq;
    rows.replaceChildren();pager.replaceChildren();status.textContent='Checking contacts…';
    try{
      const r=await post(root+'directory',{kind:kind.value,market:market.value,term:q.value,offset});
      if(!r.ok)throw Error();
      const body=await r.json();
      if(seq!==id||!p.isConnected)return;
      status.textContent=body.total? (offset+1)+'–'+(offset+body.rows.length)+' of '+fmt(body.total)+' matching addresses':'No matching records.';
      for(const row of body.rows){
        const item=box(rows,'ob-entry'),who=box(item,'ob-copy');
        add(who,'b',row.company);sub(who,row.email);sub(who,[row.city,row.score==null?'':'Fit '+row.score].filter(Boolean).join(' · '));
        const tags=box(item,'ob-chips');
        for(const k of row.flags)chip(tags,names[k],['blocked','bounce','opt_out','unconfirmed'].includes(k)?'warn':k==='reply'||k==='opt_in'||k==='invited'?'good':'');
        const recent=box(item,'ob-copy');sub(recent,fmt(row.touches)+' sent');sub(recent,time(row.last));
        const buttons=box(item,'ob-actions');
        if(row.id)btn(buttons,'CRM',()=>{window.tab('crm');window.crmOpen(row.id)});
        if(row.id&&!row.flags.includes('blocked')){
          btn(buttons,'Block',async e=>{
            if(!confirm('Block all further outreach to '+row.email+'?'))return;
            const b=e.currentTarget;b.disabled=true;
            try{
              const res=await post(root+'hold/'+row.id,{email:row.email});
              if(!res.ok||!(await res.json()).ok)throw Error();
              open(kind.value,market.value);
            }catch{b.disabled=false;status.textContent='Hold unconfirmed. Refresh before trying again.'}
          },'ob-btn danger');
        }
      }
      if(offset>0)btn(pager,'Previous',()=>load(Math.max(0,offset-body.page_size)));
      if(offset+body.rows.length<body.total)btn(pager,'Next',()=>load(offset+body.page_size));
    }catch{if(id===seq)status.textContent='CRM unavailable. Check your owner session and refresh.'}
  }
  f.onsubmit=e=>{e.preventDefault();load()};kind.onchange=market.onchange=()=>load();load();
}
const googleStatus={disabled:'Posting off',missing_credentials:'Connection needed',select_location:'Select a location',needs_reauth:'Reconnect Google',permission:'Access required',rate_limited:'Rate limited',unconfirmed:'Sending unconfirmed',processing:'Google is processing',rejected:'Rejected by Google',live:'Live on Google',ready:'Ready',queued:'Queued',unavailable:'Status unavailable',accepted:'Accepted by Google'};
function googleReceipt(p,r){
  const state=r.google_state||'unavailable';
  const card=box(p,'ob-box ob-google');
  const header=box(card,'ob-line'),brand=box(header,'ob-flag');
  add(brand,'span','G','ob-logo');title(brand,'Google Business Profile');
  chip(header,'Pulse API · '+(googleStatus[state]||phrase(state)),['live','queued','ready'].includes(state)?'good ob-led':'warn ob-led');
  if(Array.isArray(r.native_slots)&&r.native_slots.length){
    const line=box(card,'ob-line');
    label(line,'BVTech LLC · Google listing calendar');
    link(line,'Open Business Profile Manager ↗','https://business.google.com/');
    const dates=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'short',day:'numeric'});
    const grid=box(card,'ob-bid-grid');
    grid.style.gridTemplateColumns='repeat(auto-fit,minmax(min(100%,195px),1fr))';
    for(const slot of r.native_slots){
      const item=add(grid,'article',null,'ob-bid');
      const at=Date.parse(slot.at);
      label(item,Number.isFinite(at)?dates.format(at):'Date pending');
      add(item,'strong',slot.title);
      const live=slot.state==='live',pending=slot.state==='scheduled'&&at>Date.now();
      chip(box(item,'ob-bid-footer'),live?'Published':pending?'Scheduled':'Check listing',live?'good':pending?'':'warn');
    }
    sub(card,'Recorded in Google Business Profile Manager. Pulse skips reserved weeks. Confirm scheduled posts in Google after each date.');
  }
  const timing=box(card,'ob-google-meta');
  for(const [key,v] of [['Pulse schedule',r.cadence],['Last API check',time(r.checked_at)],['Next Pulse window',r.next_at?time(r.next_at):'No scheduled time']]){
    const panel=box(timing,'');label(panel,key);add(panel,'strong',v||'Unavailable');
  }
  if(r.blocker)add(card,'div',r.blocker,'warn');
  if(['missing_credentials','needs_reauth','permission','select_location'].includes(state))
    add(card,'a','Open Google publishing settings →').href='/dashboard?tab=settings&panel=gbp';
  if(['unconfirmed','processing','accepted'].includes(state))sub(card,'Public visibility is unconfirmed. Check the listing before retrying.');
  const events=box(card,'ob-chips');
  if(Number.isFinite(r.queued))chip(events,fmt(r.queued)+' waiting');
  if(r.renew_at)chip(events,'Authorization expires · '+time(r.renew_at));
  if(r.evidence)chip(events,(evidence[r.evidence]||phrase(r.evidence))+(r.last_at?' · '+time(r.last_at):''));
  if(r.last_title)sub(card,'Last record · '+r.last_title);
  if(r.next_title)sub(card,'Upcoming · '+r.next_title);
  try{
    const u=new URL(r.public_url);
    if((u.hostname==='google.com'||u.hostname.endsWith('.google.com')||u.hostname==='maps.app.goo.gl')&&!u.port)
      link(card,'Open Google listing ↗',u.href);
  }catch{}
}
const bidHosts=new Set(['publicdata.usac.org','opendata.usac.org','yesprep.ionwave.net','erate.esc12.net','nisd.bonfirehub.com']);
const dueTime=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
function procurement(p,feed){
  if(!feed)return;
  const items=Array.isArray(feed.items)?feed.items.filter(r=>r&&typeof r.title==='string'):[];
  const panel=box(p,'ob-box ob-col ob-bids'),head=box(panel,'ob-line');
  title(head,'Formal bids · no campaign email');
  const styles={current:'Current',partial:'Partial results',unavailable:'Sources unavailable',pending:'Check pending'};
  chip(head,styles[feed.state]||'Status unknown',feed.state==='current'?'good ob-led':'warn ob-led');
  const meta=box(panel,'ob-chips');
  add(meta,'b',fmt(items.length)+(items.length===1?' notice':' notices'));
  if(Number.isFinite(feed.feed_count))sub(meta,'· '+fmt(feed.feed_count)+' from USAC');
  sub(meta,feed.checked_at?'· Checked '+time(feed.checked_at):'· No check recorded');
  sub(panel,'No automatic submissions. Verify that each bid is still open and check the official deadline and instructions. USAC listings may omit the deadline.');
  if(!items.length){
    sub(panel,feed.state==='current'?'No matching notices in this check.':'No notices available to display.');
    return;
  }
  function notices(parent,rows){
    const grid=box(parent,'ob-bid-grid');
    for(const row of rows){
      const item=add(grid,'article',null,'ob-bid');
      const top=box(item,'ob-line');
      label(top,row.city||'City unknown');
      if(row.source)sub(top,row.source);
      add(item,'strong',row.title||'Untitled notice');
      if(row.scope)sub(item,row.scope);
      const footer=box(item,'ob-bid-footer'),due=Date.parse(row.due);
      if(Number.isFinite(due)){
        const passed=due<Date.now();
        add(footer,'span',(passed?'Past deadline · ':'Due ')+dueTime.format(due)+' CT',passed?'warn':'');
      }else add(footer,'span','Deadline unknown · Verify notice','ob-bid-unknown');
      try{
        const u=new URL(row.url);
        if(bidHosts.has(u.hostname)&&!u.port)link(footer,'Official notice ↗',u.href);
      }catch{}
      const official=footer.querySelector('a');
      if(official)official.setAttribute('aria-label','Official notice for '+row.title+' (opens in new tab)');
      else sub(footer,'Official link unavailable');
    }
  }
  notices(panel,items.slice(0,6));
  if(items.length>6){
    const extra=add(panel,'details');
    add(extra,'summary',fmt(items.length-6)+(items.length===7?' more notice':' more notices'));
    notices(extra,items.slice(6));
  }
}
const tradeHosts=new Set([
  'capital-site.com','fryarcontracting.co','conceptbuilders.com','highlandsconstruction.com',
  'forneyconstruction.com','wurzelbuilders.com','cltd.net','jagreene.com','estacado.construction',
  'buildgsd.com','structurainc.com','www.robinsongc.com','gcshtx.com','gagecc.com',
  'stonewallconstructors.com','www.odonnellsnider.com','becaustin.com','omega-gc.com'
]);
function tradePrograms(p,feed){
  if(!feed||!Array.isArray(feed.sources))return;
  const areaNames=new Map(regions),order=new Map(regions.map(([key],index)=>[key,index]));
  const rows=feed.sources.filter(r=>r&&typeof r.name==='string'&&areaNames.has(r.region));
  const states={current:'Checks current',partial:'Partial results',pending:'Checks pending',unavailable:'Sites unavailable',disabled:'Checks paused'};
  const labels={verified:'Program confirmed',pending:'Pending',unconfirmed:'Unconfirmed',expired:'Check expired',unavailable:'Unavailable'};
  const scope=r=>r.status==='verified'&&['Structured cabling','Low voltage','Network installation'].includes(r.scope);
  const rank=r=>scope(r)?0:r.status==='verified'?1:r.status==='pending'?2:3;
  rows.sort((a,b)=>rank(a)-rank(b)||order.get(a.region)-order.get(b.region)||a.name.localeCompare(b.name));
  const panel=box(p,'ob-box ob-col ob-bids'),head=box(panel,'ob-line');
  title(head,'Trade partner programs');
  chip(head,states[feed.status]||'Status unknown',feed.status==='current'?'good ob-led':'ob-led');
  sub(panel,'These companies publish vendor onboarding information. A program listing does not confirm an open project or authorize email. Pulse checks the pages weekly and never submits applications.');
  const strip=box(panel,'ob-google-meta');
  for(const [caption,value,detail] of [
    ['Source checks',fmt(feed.checked)+' / '+fmt(rows.length),feed.checked_at?'Latest · '+time(feed.checked_at):'No check recorded'],
    ['Confirmed programs',fmt(feed.available),fmt(feed.failed)+' unavailable · '+fmt(feed.unconfirmed)+' unconfirmed'],
    ['Service mentions',fmt(rows.filter(scope).length),'Cabling, low voltage or network installation']
  ]){
    const col=box(strip,'');label(col,caption);add(col,'strong',value);sub(col,detail);
  }
  const controls=box(panel,'ob-line'),picker=box(controls,'ob-modes'),buttons=new Map();
  picker.setAttribute('role','group');picker.setAttribute('aria-label','Trade programs by market');
  const notice=sub(controls,'');notice.setAttribute('role','status');
  const results=box(panel,'ob-col');
  function cards(parent,items){
    const grid=box(parent,'ob-bid-grid');
    for(const row of items){
      const card=add(grid,'article',null,'ob-bid'),top=box(card,'ob-line');
      label(top,areaNames.get(row.region));
      chip(top,labels[row.status]||'Unknown',row.status==='verified'?'good':row.status==='pending'?'':'warn');
      add(card,'strong',row.name);
      if(scope(row))add(card,'div',row.scope+' mentioned','good');
      sub(card,row.process);
      const foot=box(card,'ob-bid-footer');
      sub(foot,row.checked_at?'Checked '+time(row.checked_at):'Awaiting first check');
      try{
        const u=new URL(row.url);
        if(tradeHosts.has(u.hostname)&&!u.port&&!u.search&&!u.hash)link(foot,'View program ↗',u.href);
      }catch{}
      const source=foot.querySelector('a');
      if(source)source.setAttribute('aria-label','View program at '+row.name+' (opens in new tab)');
      else sub(foot,'Official link unavailable');
    }
  }
  function show(key){
    for(const [id,b] of buttons)b.setAttribute('aria-pressed',String(id===key));
    const items=rows.filter(r=>!key||r.region===key);
    notice.textContent=fmt(items.filter(r=>r.status==='verified').length)+' of '+fmt(items.length)+' programs confirmed';
    results.replaceChildren();
    if(!items.length){sub(results,'No programs listed for this market.');return}
    cards(results,items.slice(0,3));
    if(items.length>3){
      const more=add(results,'details');
      add(more,'summary',fmt(items.length-3)+(items.length===4?' more program':' more programs'));
      cards(more,items.slice(3));
    }
  }
  for(const [key,name] of [['','All areas'],...regions]){
    const count=rows.filter(r=>!key||r.region===key).length;
    buttons.set(key,btn(picker,name+' · '+fmt(count),()=>show(key),'ob-mode'));
  }
  show('');
}
const directoryIssues={
  transport_timeout:'The connection timed out.',connection_failed:'The directory connection failed.',
  query_timeout:'The directory ran out of time processing the query.',query_memory:'The query exceeded the provider’s memory limit.',
  query_syntax:'The provider could not parse the query.',provider_refusal:'The provider declined the request.',
  unexpected_markup:'The provider returned a web page instead of directory data.',provider_remark:'The directory reported an error.',
  server_error:'The directory reported a server error.',missing_elements:'The response lacked a listings array.',
  unexpected_document:'The response used an unexpected format.',unexpected_row_count:'The response contained too many listings.',
  empty_body:'The response was empty.',short_body:'The transfer ended early.',partial_http:'The provider returned only part of the response.',
  invalid_json:'The provider returned invalid JSON.',incomplete_json:'The JSON response was incomplete.',
  invalid_gzip:'The compressed response was invalid.',incomplete_gzip:'The compressed response was incomplete.',
  unexpected_encoding:'Unsupported response encoding.',wire_limit:'The transfer exceeded the size limit.',
  decoded_limit:'The expanded response exceeded the size limit.'
};
function scheduleSearches(p,i){
  if(!i.windows?.length)return;
  const card=box(p,'ob-box ob-col'),head=box(card,'ob-line'),runs=i.today||[];
  title(head,'Today’s searches');chip(head,fmt(i.windows.length)+' scheduled · Central time');
  const labels=new Map(i.coverage?.map(x=>[x.id,x.name]));
  const grid=box(card,'ob-slots');
  for(const slot of i.windows){
    const item=box(grid,'ob-slot');
    const h=Number(slot.hour),m=String(slot.minute).padStart(2,'0');
    add(item,'span',(h%12||12)+':'+m+(h>=12?' PM':' AM'),'ob-cap');
    add(item,'b',labels.get(slot.market)||phrase(slot.market));
    sub(item,regions.find(([key])=>key===slot.region)?.[1]+' area');
  }
  const line=box(card,'ob-line');
  title(line,'Search results');chip(line,fmt(runs.length)+' recorded');
  const measurements=runs.map(r=>r.intake_stats).filter(s=>s&&Object.keys(s).length);
  if(measurements.length){
    const activity=box(card,'ob-chips');
    chip(activity,fmt(sum(measurements,'pages_read'))+' pages read');
    chip(activity,fmt(sum(measurements,'procurement_pages'))+' procurement pages');
    chip(activity,fmt(sum(measurements,'nested_pages'))+' pages beyond the first link');
    chip(activity,fmt(sum(measurements,'invitations'))+' matching invitations');
    sub(card,'Counts cover recorded website checks. A matching invitation still needs CRM and mailbox checks.');
  }
  if(!runs.length)sub(card,'No receipts recorded for today yet.');
  for(const row of [...runs].sort((a,b)=>Date.parse(b.started_at)-Date.parse(a.started_at))){
    const item=box(card,'ob-search-log'),when=box(item,'');
    add(when,'b',labels.get(row.market)||phrase(row.market));sub(when,time(row.started_at));
    const stats=box(item,'');
    if(Number.isFinite(row.found))sub(stats,fmt(row.found)+' found · '+fmt(row.evaluated)+' checked · '+fmt(row.created)+' added · '+fmt(row.qualified)+' verified');
    else sub(stats,directoryIssues[row.directory_diagnostic]||'No reliable listing count for this search.');
    if(row.intake_stats?.pages_read)sub(stats,fmt(row.intake_stats.pages_read)+' website pages · '+fmt(row.intake_stats.nested_pages||0)+' nested');
    chip(item,phrase(row.reason),row.reason==='review_complete'?'good':'');
  }
}

function posts(p,d){
  const head=box(p,'ob-line');
  title(head,'Publishing calendar');btn(head,'Open publishing tools',()=>window.tab('content'));
  sub(p,'Upcoming times are projections in Central time. A commit, submission or provider receipt does not establish public visibility.');
  const google=d.channels.find(r=>r.key==='gbp');
  if(google)googleReceipt(p,google);
  const cards=box(p,'ob-sites');
  for(const r of d.channels){
    if(r===google)continue;
    const c=box(cards),a=box(c,'ob-line'),brand=box(a,'ob-flag');
    add(brand,'span',logos[r.key],'ob-logo');add(brand,'b',r.name);
    chip(a,phrase(r.state),r.state==='blocked'?'warn':['queued','scheduled'].includes(r.state)?'good':'');
    sub(c,r.cadence+' · '+r.queued+' waiting'+(r.builds_pending?' · '+r.builds_pending+' builds pending':''));
    if(r.blocker)add(c,'div',r.blocker,'warn');
    if(r.renew_at)sub(c,'Authorization expires · '+time(r.renew_at));
    const next=box(c,'ob-next ob-copy');
    label(next,r.key==='autumn'?'Moderation':'Next window');if(r.key!=='autumn')add(next,'b',r.next_at?time(r.next_at):'No scheduled time');
    if(r.next_title)sub(next,r.next_title);
    sub(c,(evidence[r.evidence]||phrase(r.evidence))+(r.last_at?' · '+time(r.last_at):''));
    if(r.last_title)add(c,'div',r.last_title);
  }
  const rec=box(p);title(rec,'Recent publishing records');
  if(!d.receipts.length)sub(rec,'No recent receipts on file.');
  for(const row of d.receipts){
    const l=box(rec,'ob-release');sub(l,time(row.at));add(l,'div',row.name+' · '+(row.title||'Record'));chip(l,evidence[row.evidence]||phrase(row.evidence));
  }
}
function intakeStats(p,d,open){
  const i=d.intake,c=box(p),head=box(c,'ob-line');
  title(head,'Automatic client discovery');
  if(!i){sub(c,'Discovery status unavailable. Refresh to check the latest search.');return}
  chip(head,i.enabled?'Discovery enabled':'Discovery paused',i.enabled?'good ob-led':'warn ob-led');
  sub(c,'Daily from 8 a.m. Central · '+fmt(i.coverage?.length??i.markets)+' service markets · '+fmt(i.sectors)+' sectors.');
  const stats=box(c,'ob-chips');
  chip(stats,fmt(i.qualified)+' verified requests');
  chip(stats,fmt(i.pending)+' pending recheck',i.pending?'good':'');
  chip(stats,fmt(i.expired)+' expired');chip(stats,fmt(i.blocked)+' blocked',i.blocked?'warn':'');
  const status=box(c,'ob-next ob-copy');
  const waiting=!i.enabled?'Discovery paused':!d.enabled?'Sending paused':!d.configured?'Sender or mailing address missing':
    !d.guard.ready?'Mailbox hold · '+phrase(d.guard.reason):!d.in_window?'Outside the sending window':
    !i.pending?'No current requests awaiting recheck':'Ready for final checks';
  add(status,'b',waiting);
  sub(status,'A company must explicitly invite an inquiry about a matching service at its published procurement address. The request expires within '+fmt(i.valid_hours)+' hours and is checked again before one email can go out.');
  const line=box(c,'ob-line');
  sub(line,'Shared mailbox · '+fmt(d.guard.remaining)+' of '+fmt(d.guard.daily_limit)+' attempts remaining');
  btn(line,'View verified requests',()=>open('invited'));
  const services=Object.entries(i.services||{}).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]);
  if(services.length){
    const bars=box(c,'ob-bars');
    for(const [service,n] of services){
      const row=box(bars,'');add(row,'span',service);add(row,'b',fmt(n));
      add(row,'i').style.setProperty('--w',Math.round(100*n/services[0][1])+'%');
    }
  }
}
function reviewStats(p,d){
  const r=d.intake?.last_result||d.business||{};
  const a=box(p,'ob-split'),l=box(a),b=box(a);
  title(l,'Latest business search');
  sub(l,time(r.started_at));
  if(r.reason){
    chip(l,phrase(r.reason),r.reason==='review_complete'?'good':'warn');
    if(r.market||r.industry)add(l,'b',[r.market&&phrase(r.market),r.industry].filter(Boolean).join(' · '));
    if(Number.isFinite(r.found))sub(l,[fmt(r.found)+' found',fmt(r.evaluated)+' checked',fmt(r.created)+' added'].join(' · '));
    else sub(l,'The search did not return a reliable listing count.');
    if(Number.isFinite(r.qualified))sub(l,fmt(r.qualified)+' verified · '+fmt(r.held)+' held');
    if(d.retry)sub(l,'Retry scheduled · '+time(d.retry));
    if(r.time_budget_reached)sub(l,'This search reached its time limit.');
  }else sub(l,'Waiting for the first recorded search.');
  if(r.directory_source)sub(l,'Directory provider · '+r.directory_source);
  if(r.previous_directory_detail)sub(l,'Previous attempt · '+phrase(r.previous_directory_detail));
  if(directoryIssues[r.previous_directory_diagnostic])sub(l,directoryIssues[r.previous_directory_diagnostic]);
  if(typeof r.directory_detail==='string'&&r.directory_detail.trim())sub(l,'Directory · '+phrase(r.directory_detail));
  if(directoryIssues[r.directory_diagnostic])add(l,'div',directoryIssues[r.directory_diagnostic],'warn');
  if(r.directory?.compact_retry)sub(l,'This attempt used a smaller directory query.');
  if(Number.isFinite(r.directory?.elapsed_ms))sub(l,'Directory time · '+fmt(r.directory.elapsed_ms)+' ms');
  const depth=r.intake_stats;
  if(depth&&Object.keys(depth).length){
    const checks=box(l,'ob-next ob-copy');
    add(checks,'b','Official website checks');
    sub(checks,fmt(depth.pages_read||0)+' pages read · '+fmt(depth.links_discovered||0)+' relevant links');
    sub(checks,fmt(depth.procurement_pages||0)+' procurement pages · '+fmt(depth.nested_pages||0)+' nested pages');
    sub(checks,fmt(depth.incomplete_sites||0)+' incomplete sites · '+fmt(depth.restricted_sites||0)+' restricted sites');
  }
  title(b,'Why listings were excluded');
  const bars=box(b,'ob-bars');
  const rejected=Object.entries(r.rejected||{}).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]);
  if(!rejected.length)sub(b,'No exclusion counts are available for this search.');
  for(const [why,n] of rejected){
    const row=box(bars,'');add(row,'span',phrase(why));add(row,'b',fmt(n));
    add(row,'i').style.setProperty('--w',Math.round(100*n/rejected[0][1])+'%');
  }
  for(const [name,info] of [['Source checks',r.pages],['Website discovery',r.intake_stats],['Screening',r.screening],['Directory',r.directory]]){
    if(!info||typeof info!=='object')continue;
    const details=add(b,'details');add(details,'summary',name);
    for(const [k,v] of Object.entries(info))if(['boolean','number','string'].includes(typeof v))sub(details,phrase(k)+' · '+v);
  }
}
function programs(p,board,observer,api,post,reload){
  const settings=box(p),header=box(settings,'ob-line'),actions=box(header,'ob-actions');
  const state=typeof board.active==='boolean';
  const setting=!state?'Automation status unavailable':!board.active?'Automation paused':
    board.event?.closed?'Invitation period closed':board.enabled?'Automation on':'Automation on · Sending paused';
  chip(actions,setting,board.active&&board.enabled?'good ob-led':'warn ob-led');
  const notice=sub(settings,'');notice.hidden=true;notice.setAttribute('role','status');
  async function change(button,op,payload,question,resultBox){
    if(!confirm(question))return;
    button.disabled=true;
    resultBox.hidden=false;resultBox.textContent='Saving…';
    try{
      const response=await post(root+'review/observers/'+op,payload);
      const result=await response.json();
      if(!response.ok||!result||result.ok===false||(op==='automation'&&(!result.ok||result.active!==payload.active))){
        resultBox.textContent=typeof result?.detail==='string'?result.detail:'Change unconfirmed. Refresh before trying again.';
        return;
      }
      await reload();
    }catch{resultBox.textContent='Change unconfirmed. Refresh before trying again.'}
    finally{button.disabled=false}
  }
  if(state&&!board.event?.closed)btn(actions,board.active?'Pause invitations':'Resume invitations',
    e=>change(e.currentTarget,'automation',{active:!board.active},board.active?
      'Pause new and queued observer invitations? Existing history stays available.':
      'Resume automatic invitations for eligible organizations? A verified intake channel or recorded opt-in is required.',notice));
  link(header,'Public observer information ↗','https://jordanpolasek.com/observe/');
  sub(settings,'Research runs daily after 9 a.m. Central. Eligible organizations can receive one invitation automatically through a verified request channel or a recorded opt-in. No automatic follow-ups.');
  const expanded=add(settings,'details',null,'ob-review');
  add(expanded,'summary','Invitation queue, cancellations & permissions · '+fmt(board.counts.queued)+' queued');
  const details=box(expanded,'ob-col');
  let fetched=false;
  expanded.ontoggle=async()=>{
    if(!expanded.open||fetched)return;
    fetched=true;details.replaceChildren();sub(details,'Loading invitations…');
    const [delivery,review,mod]=await Promise.allSettled([
      api(root+'review/observers/delivery'),api(root+'review?offset=0'),import(parts.href)
    ]);
    if(!p.isConnected)return;
    details.replaceChildren();
    const queue=delivery.value;
    if(queue&&Array.isArray(queue.items)){
      const badges=box(details,'ob-chips');
      chip(badges,queue.queued+' queued');chip(badges,queue.accepted+' accepted');
      chip(badges,queue.uncertain+' unconfirmed',queue.uncertain?'warn':'');
      if(queue.reason)chip(badges,phrase(queue.reason),'warn');
      for(const row of queue.items){
        const item=box(details,'ob-next ob-copy');add(item,'b',row.organization+' · '+phrase(row.status));
        sub(item,[row.email,time(row.updated_at),phrase(row.reason)].filter(Boolean).join(' · '));
        if(row.status==='queued'){
          const info=sub(item,'');info.setAttribute('role','status');
          btn(item,'Cancel invitation',e=>change(e.currentTarget,'cancel',{id:row.id},
            'Cancel the queued invitation for '+row.organization+'?',info));
        }
      }
    }else{sub(details,'Queue unavailable. Close and reopen to retry.');fetched=false}
    if(review.value?.observers&&mod.value?.observers){
      mod.value.observers(box(details,'ob-review'),review.value.observers,post,reload);
    }else{sub(details,'Permission directory unavailable. Close and reopen to retry.');fetched=false}
  };
  diagnostics(p,board);
  observer.render(p,board,post,reload);
}
export async function mount(panel,api,post){
  panel.replaceChildren();
  const bar=box(panel,'ob-line'),id=box(bar,'');
  label(id,'BVTech LLC  /  Owner workspace');add(id,'h2','Outreach & publishing');
  const stamp=sub(id,'Retrieving records…');
  const tools=box(bar,'ob-actions');
  const tabs=box(panel,'ob-tabs');tabs.setAttribute('role','navigation');tabs.setAttribute('aria-label','Outreach views');
  const views={home:'Overview',crm:'Contact history',review:'Client discovery',civic:'Court observers',posts:'Publishing'};
  const buttons={};
  let data,active='home',seq=0,kind='',market='',offset=0;
  const param=new URLSearchParams(location.search);
  if(param.get('tab')==='outreach'&&Object.hasOwn(views,param.get('view')))active=param.get('view');
  for(const [k,v] of Object.entries(views))buttons[k]=btn(tabs,v,()=>select(k),'ob-tab');
  const out=box(panel,'ob-col');out.setAttribute('aria-live','polite');
  const credits=box(panel,'ob-sub ob-line');
  link(credits,'Directory data © OpenStreetMap contributors','https://www.openstreetmap.org/copyright');
  link(credits,'Overpass by Private.coffee','https://overpass.private.coffee/');
  const refresh=btn(tools,'Refresh',()=>load());
  const open=(k='',m='')=>select('crm',k,m);
  function select(v,k='',m=''){
    kind=k;market=m;offset=0;active=v;
    // Keep dashboard links shareable without adding names or search text to the URL.
    try{history.replaceState(history.state,'','?tab=outreach&view='+v)}catch{}
    load();
    if(tabs.getBoundingClientRect().top<0)tabs.scrollIntoView({block:'start'});
  }
  async function load(){
    const run=++seq;refresh.disabled=true;
    for(const k in buttons)buttons[k].setAttribute('aria-pressed',String(k===active));
    out.replaceChildren();const p=box(out,'ob-col');sub(p,'Loading '+views[active].toLowerCase()+'…');
    const live=()=>run===seq&&panel.isConnected;
    try{
      if(active==='civic'){
        const [observer,board]=await Promise.all([import(observers.href),api(root+'review/observers/board')]);
        if(!live())return;
        if(!board?.counts||!Array.isArray(board.rows))throw Error();
        p.replaceChildren();stamp.textContent='Observer records · '+time(board.now);
        programs(p,board,observer,api,post,load);
        return;
      }
      if(active==='posts'){
        const feed=await api(root+'publications');
        if(!live())return;
        p.replaceChildren();posts(p,feed);
        stamp.textContent='Publishing records · Retrieved '+time(new Date().toISOString());
        return;
      }
      data=await api(root+'board');
      if(!live())return;
      if(!data?.counts)throw Error();
      p.replaceChildren();stamp.textContent='Updated '+time(data.now);
      if(active==='home')overview(p,data,open,select);
      if(active==='crm')forms(p,data,post,open,kind,market);
      if(active==='review'){
        intakeStats(p,data,open);
        tradePrograms(p,data.trade_programs);
        procurement(p,data.procurement);
        if(data.intake)scheduleSearches(p,data.intake);
        reviewStats(p,data);
        const [mod,review]=await Promise.all([import(parts.href),api(root+'review?offset='+offset)]);
        if(!live())return;
        if(!review?.business){sub(p,'Manual review records unavailable. Refresh to retry.');return}
        mod.business(box(p,'ob-review'),review,next=>{offset=next;load()},post);
      }
    }catch{
      if(!live())return;
      stamp.textContent='Refresh needed';p.replaceChildren();sub(p,'This view could not load. Check your owner session and try again.');btn(p,'Retry',load);
    }finally{if(live())refresh.disabled=false}
  }
  await load();
}
