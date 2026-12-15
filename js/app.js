/* Logik: forside, sti, regelark, lektionsmotor, fremgang. Bruger DARS/ORDER fra data.js. */
/* ---------- ICONS ---------- */
const IC={
 book:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M4 5c3-1.5 6-1.5 8 .5v14c-2-2-5-2-8-.5zM20 5c-3-1.5-6-1.5-8 .5v14c2-2 5-2 8-.5z"/></svg>',
 cards:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="3" y="6" width="13" height="15" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v12"/></svg>',
 chat:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>',
 lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
 spk:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
 bulb:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2zM9 19h6v1.5a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 20.5z"/></svg>'
};


/* ---------- HELPERS ---------- */
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const isAr=s=>/[؀-ۿ]/.test(s);
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
let tt;const toast=m=>{const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2600)};
const say=t=>{try{const vs=speechSynthesis.getVoices();const v=vs.find(v=>/^ar/i.test(v.lang));if(!v){toast('Der er ingen arabisk stemme på denne enhed');return}const u=new SpeechSynthesisUtterance(t);u.voice=v;u.lang=v.lang;u.rate=.75;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){toast('Oplæsning virker ikke her')}};
const spk=t=>`<button class="spk" data-say="${esc(t)}" aria-label="Lyt">${IC.spk}</button>`;

/* ---------- STATE ---------- */
let KEY='fusha-v1';
let P={done:{},xp:0,streak:0,last:'',miss:[]};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(P))}catch(e){}Cloud.queue()};
const load=d=>{try{const s=d&&d.P?d.P:JSON.parse(localStorage.getItem(KEY)||'null');if(s)P=Object.assign(P,s)}catch(e){}};

/* ---------- HOME ---------- */
const firstOpen=()=>ORDER.findIndex(l=>!P.done[l.id]);
function home(){
  $('sXp').textContent=P.xp;$('sStreak').textContent=P.streak;
  const cur=firstOpen();const sway=[0,56,0,-56];
  let h='',gi=0;
  DARS.forEach(d=>{
    h+=`<section class="unit" id="u${d.n}" style="background-color:${d.col};scroll-margin-top:76px"><div><small>${lab(d)}</small><h2>${esc(d.title)}</h2></div><span class="ar">${d.ar}</span><button data-rules="${d.n}">Regler og huskeregler</button></section><div class="path">`;
    d.lessons.forEach((l,i)=>{const idx=gi++;const st=P.done[l.id]?'done':idx===cur?'cur':(cur>=0&&idx>cur?'lock':'done');
      h+=`<button class="node ${st}" data-l="${l.id}" style="transform:translateX(${sway[i%4]}px)"><span class="star">${st==='lock'?IC.lock:IC[l.ic]}</span><span class="lbl">${esc(l.name)}</span></button>`});
    h+='</div>';
  });
  h+=`<div class="review"><p><b style="color:var(--ink)">Repetition</b><br>${P.miss.length?P.miss.length+' opgaver du har svaret forkert på':'Ingen fejl at øve endnu'}</p><button class="btn ghost" id="rev" ${P.miss.length?'':'disabled'}>Øv fejl</button></div>`;
  $('home').innerHTML=h;
}
/* ---------- FRONT PAGE ---------- */
const star=(r,cx=100,cy=100)=>{let p=[];for(let i=0;i<16;i++){const a=Math.PI*i/8-Math.PI/2,rr=i%2?r*.78:r;p.push((cx+rr*Math.cos(a)).toFixed(1)+','+(cy+rr*Math.sin(a)).toFixed(1))}return p.join(' ')};
function dcard(d){const cur=firstOpen(),ls=d.lessons,k=ls.filter(l=>P.done[l.id]).length,locked=cur>=0&&ORDER.indexOf(ls[0])>cur;
  return `<button class="dcard${locked?' lock':''}" data-dars="${d.n}" style="--c:${d.col}"><span class="dn">${d.x?'E'+d.x:d.n}</span><span class="ar">${d.ar}</span><span class="dt">${esc(d.title)}</span><span class="dp" title="${k} af ${ls.length} trin"><i style="width:${k/ls.length*100}%"></i></span></button>`}
function front(){
  $('sXp').textContent=P.xp;$('sStreak').textContent=P.streak;
  const tot=ORDER.length,dn=ORDER.filter(l=>P.done[l.id]).length,pct=Math.round(dn/tot*100),cur=firstOpen(),nx=cur>=0?ORDER[cur]:null;
  const words=ORDER.filter(l=>l.words&&P.done[l.id]).reduce((s,l)=>s+l.words[1]-l.words[0],0);
  const allW=DARS.reduce((s,d)=>s+d.words.length,0);
  const how=[[IC.book,'Regler','Hver Dars starter med reglerne forklaret på dansk – med eksempler og en huskeregel.'],[IC.cards,'Ord','Nye gloser med lyd. Du gætter betydning, finder det arabiske ord og matcher par.'],[IC.chat,'Sætninger','Du bygger sætninger med brikker og bruger reglerne – både fra og til arabisk.'],['<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5"/></svg>','Repetition','Opgaver du svarer forkert på, gemmes, så du kan øve netop dem igen.']];
  $('front').innerHTML=`<section class="hero"><div class="in"><div>
    <span class="ar big1">اَلْعَرَبِيَّةُ الْفُصْحَى</span>
    <h1>Lær klassisk arabisk, én Dars ad gangen</h1>
    <p>Bog 1 i ${BOOK} Dars plus ekstra regler fra undervisningen: regler forklaret på dansk, huskeregler, ordforråd med lyd og øvelser, der bygger ovenpå hinanden.</p>
    <div class="acts"><button class="btn" id="fGo">${dn?'Fortsæt':'Start første lektion'}</button><button class="btn ghost" id="fPath">Se hele stien</button></div>
    <span class="next">${nx?`Næste: ${lab(nx.d)} · ${esc(nx.name)}`:'Du har gennemført hele bogen – mabrūk!'}</span>
  </div>
  <div class="ring" role="img" aria-label="${dn} af ${tot} trin gennemført, ${pct} procent"><svg viewBox="0 0 200 200" aria-hidden="true">
    <polygon class="spin" points="${star(98)}" fill="none" stroke="#ffd77a" stroke-opacity=".45" stroke-width="2"/>
    <polygon points="${star(84)}" fill="#fff"/>
    <polygon points="${star(76)}" fill="none" stroke="#dbe0ec" stroke-width="7"/>
    <polygon points="${star(76)}" fill="none" stroke="#0e8a84" stroke-width="7" stroke-linejoin="round" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(0 100 100)"/>
  </svg><div class="lbl"><b>${pct}%</b><span>${dn} af ${tot} trin</span></div></div></div></section>
  <div class="fw">
  <div class="stats"><div><b>${P.xp}</b><span>XP</span></div><div><b>${P.streak}</b><span>dage i træk</span></div><div><b>${dn}<small style="font-size:16px;color:var(--mut)">/${tot}</small></b><span>trin gennemført</span></div><div><b>${words}<small style="font-size:16px;color:var(--mut)">/${allW}</small></b><span>ord lært</span></div></div>
  <section class="fsec"><h2>Alle Dars</h2><div class="dgrid">${DARS.filter(d=>!d.x).map(dcard).join('')}</div></section>
  <section class="fsec"><h2>Ekstra fra undervisningen</h2><p style="margin:-6px 0 14px;color:var(--mut)">Regler fra holdets gennemgang, som bogen ikke forklarer, eller kun nævner kort. Bl.a. kasus, alle pronomener, hele verbumsbøjningen og spørgeord.</p><div class="dgrid">${DARS.filter(d=>d.x).map(dcard).join('')}</div></section>
  <section class="fsec"><h2>Sådan lærer du</h2><div class="how">${how.map(h=>`<div>${h[0]}<b>${h[1]}</b><p>${h[2]}</p></div>`).join('')}</div></section>
  <section class="fsec about"><div><h2>Om bogen</h2><p>Appen bygger på <b>Arabisk bog 1</b> – en dansk oversættelse af et klassisk lærebogsforløb i fire niveauer. Dette er første niveau med ${BOOK} Dars, fra de første ord og bogstaver til tal, verber og sætningsbygning.</p><p>Hver Dars i appen følger bogen: først reglen, så ordene, så sætningerne.</p></div>
  <p class="q">Når alle fire niveauer er gennemført, kan man ifølge bogens indledning – med Allahs vilje – forstå omkring 75 % af det, der står i Koranen.<br><small style="color:var(--mut)">Oversat af Gafar Rusiti</small></p></section>
  </div>`;
}
function showFront(){$('admin').hidden=true;$('home').hidden=true;$('front').hidden=false;front();scrollTo(0,0)}
function showPath(n){$('admin').hidden=true;$('front').hidden=true;$('home').hidden=false;home();const u=n&&$('u'+n);if(u)u.scrollIntoView();else scrollTo(0,0)}
$('toFront').addEventListener('click',showFront);
$('front').addEventListener('click',e=>{
  if(e.target.closest('#fGo')){const c=firstOpen();if(c<0){showPath();return}showPath();start(ORDER[c]);return}
  if(e.target.closest('#fPath')){const c=firstOpen();showPath(c>=0?ORDER[c].d.n:0);return}
  const d=e.target.closest('[data-dars]');if(d)showPath(+d.dataset.dars);
});
$('home').addEventListener('click',e=>{
  const r=e.target.closest('[data-rules]');if(r){rulesSheet(+r.dataset.rules);return}
  if(e.target.closest('#rev')){startReview();return}
  const n=e.target.closest('[data-l]');if(!n)return;
  if(n.classList.contains('lock')){toast('Gennemfør de forrige trin først');return}
  start(ORDER.find(l=>l.id===n.dataset.l));
});

/* ---------- RULE CARDS ---------- */
const cardHTML=c=>`<div class="card"><h3>${c.h.replace(/([؀-ۿ]+)/g,'<span class="ar">$1</span>')}</h3>${c.big?`<div class="big ar">${c.big}</div>`:''}<div class="cp">${c.p}</div><div class="ex">${(c.ex||[]).map(x=>`<div>${spk(x[0])}<span class="ar">${x[0]}</span><span class="t">${esc(x[1])}</span><span class="d">${esc(x[2])}</span></div>`).join('')}</div>${c.husk?`<div class="husk">${IC.bulb}<span class="ht">Huskeregel</span>${c.husk.replace(/([؀-ۿ](?:[؀-ۿ ]*[؀-ۿ])?)/g,'<span class="ar">$1</span>')}</div>`:''}</div>`;
function rulesSheet(n){const d=DARS[n-1];
  $('sheetIn').innerHTML=`<div class="hd"><h2>${lab(d)}: ${esc(d.title)}</h2><button class="x" data-close aria-label="Luk"><svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg></button></div>${d.rules.map(cardHTML).join('')}${d.words.length?`<div class="card"><h3>Ordforråd</h3><div class="ex">${d.words.map(w=>`<div>${spk(w[0])}<span class="ar">${w[0]}</span><span class="t">${esc(w[1])}</span><span class="d">${esc(w[2])}</span></div>`).join('')}</div></div>`:''}`;
  $('sheet').classList.add('on');$('sheet').scrollTop=0}
$('sheet').addEventListener('click',e=>{if(e.target.id==='sheet'||e.target.closest('[data-close]'))$('sheet').classList.remove('on')});
document.addEventListener('click',e=>{const s=e.target.closest('[data-say]');if(s){e.stopPropagation();say(s.dataset.say)}},true);

/* ---------- WORD LESSONS ---------- */
function wordItems(l){
  const words=l.d.words.slice(l.words[0],l.words[1]).map(wo);
  const pool=DARS.filter(d=>d.n<=l.d.n).flatMap(d=>d.words.map(wo));
  const dis=(w,f)=>shuf(pool.filter(p=>p[f]!==w[f])).slice(0,3).map(p=>p[f]);
  const out=[];
  for(let i=0;i<words.length;i+=4){
    const ch=words.slice(i,i+4);
    ch.forEach(w=>{out.push({k:'word',w});out.push(mc('Hvad betyder det?',shuf([w.da,...dis(w,'da')]),w.da,{ar:w.ar,tr:w.tr}))});
    ch.forEach(w=>out.push(mc(`Vælg det arabiske ord for „${w.da}"`,shuf([w.ar,...dis(w,'ar')]),w.ar,{lang:'ar'})));
    if(ch.length>1)out.push({k:'match',q:'Find parrene',pairs:ch.map(w=>[w.ar,w.da])});
  }
  return out;
}

/* ---------- LESSON ENGINE ---------- */
let S=null;
function start(l,items){
  const q=(items||(l.items?l.items():wordItems(l))).map(x=>{x=Object.assign({},x);if(!x.lid&&l.id!=='rev')x.lid=l.id;if(x.k==='mc')x.opts=shuf(x.opts);return x});
  S={l,q,i:0,hearts:5,miss:0,base:q.length,review:!!items,log:[],sent:false};
  $('lesson').classList.add('on');$('home').setAttribute('aria-hidden','true');show();
}
function startReview(){start({id:'rev',name:'Repetition'},shuf(P.miss).slice(0,12).map(s=>JSON.parse(s)))}
function quit(){if(S&&!S.sent&&S.log.length)report(false,0);$('lesson').classList.remove('on');$('home').removeAttribute('aria-hidden');S=null;home()}
$('quit').addEventListener('click',quit);

function setFoot(mode,html,label,dis){const f=$('foot');f.className='foot'+(mode?' '+mode:'');$('fb').innerHTML=html||'';const g=$('go');g.textContent=label;g.disabled=!!dis;g.className='btn'+(mode==='bad'?' bad':mode==='ok'?' ok':'')}
function show(){
  const it=S.q[S.i];S.cur={it,sel:null,ans:[],checked:false};
  $('prog').style.width=Math.round(S.i/S.q.length*100)+'%';$('hearts').textContent=S.hearts;
  const st=$('stage');let h='';
  if(it.k==='learn'){h=cardHTML(it.c);setFoot('','','Forstået')}
  else if(it.k==='word'){const w=it.w;h=`<div class="card word"><span class="new">Nyt ord</span><div class="big ar">${w.ar}</div><div class="t">${esc(w.tr)}</div><div class="d">${esc(w.da)}</div><p style="margin-top:14px">${spk(w.ar)}</p></div>`;setFoot('','','Fortsæt')}
  else if(it.k==='mc'){const ar=it.opts.every(o=>isAr(o)&&!/[A-Za-zÆØÅæøå]/.test(o));
    h=`<div class="q">${esc(it.q)}</div>${it.ar?`<div class="prompt">${spk(it.ar)}<span class="ar">${it.ar}</span>${it.tr?`<span class="tr">${esc(it.tr)}</span>`:''}</div>`:''}<div class="opts">${it.opts.map((o,i)=>`<button class="opt${ar?' ar':''}" data-o="${i}">${esc(o)}</button>`).join('')}</div>`;setFoot('','','Tjek',1)}
  else if(it.k==='build'){const ar=it.lang==='ar';S.cur.tiles=shuf([...it.a,...it.extra]);
    h=`<div class="q">${esc(it.q)}</div><div class="prompt">${it.srcAr?spk(it.src)+`<span class="ar">${it.src}</span>`:`<span style="font-size:22px;font-weight:500">${esc(it.src)}</span>`}</div><div class="ans${ar?' rtl':''}" id="ans"></div><div class="bank${ar?' rtl':''}">${S.cur.tiles.map((t,i)=>`<button class="tile${ar?' ar':''}" data-t="${i}">${esc(t)}</button>`).join('')}</div>`;setFoot('','','Tjek',1)}
  else if(it.k==='match'){const L=shuf(it.pairs.map((p,i)=>[p[0],i])),R=shuf(it.pairs.map((p,i)=>[p[1],i]));S.cur.left=null;S.cur.right=null;S.cur.n=0;
    const rar=!!it.rar;
    h=`<div class="q">${esc(it.q)}</div><div class="match"><div class="col">${L.map(x=>`<button class="opt ar" data-m="L" data-i="${x[1]}">${esc(x[0])}</button>`).join('')}</div><div class="col">${R.map(x=>`<button class="opt${rar?' ar':''}" data-m="R" data-i="${x[1]}">${esc(x[0])}</button>`).join('')}</div></div>`;setFoot('','','Fortsæt',1)}
  st.innerHTML=h;st.parentElement.scrollTop=0;
}
$('stage').addEventListener('click',e=>{
  if(!S||S.cur.checked)return;const it=S.cur.it;
  const o=e.target.closest('[data-o]');
  if(o&&it.k==='mc'){document.querySelectorAll('.opt').forEach(b=>b.classList.remove('sel'));o.classList.add('sel');S.cur.sel=it.opts[+o.dataset.o];$('go').disabled=false;return}
  const t=e.target.closest('[data-t]');
  if(t&&it.k==='build'){const i=+t.dataset.t;
    if(t.closest('#ans')){S.cur.ans=S.cur.ans.filter(x=>x!==i)}else{if(t.classList.contains('used'))return;S.cur.ans.push(i)}
    const ar=it.lang==='ar';
    $('ans').innerHTML=S.cur.ans.map(j=>`<button class="tile${ar?' ar':''}" data-t="${j}">${esc(S.cur.tiles[j])}</button>`).join('');
    document.querySelectorAll('.bank .tile').forEach(b=>b.classList.toggle('used',S.cur.ans.includes(+b.dataset.t)));
    $('go').disabled=!S.cur.ans.length;return}
  const m=e.target.closest('[data-m]');
  if(m&&it.k==='match'&&!m.classList.contains('gone')){
    const side=m.dataset.m;document.querySelectorAll(`[data-m="${side}"]`).forEach(b=>b.classList.remove('sel','wrong'));
    m.classList.add('sel');S.cur[side==='L'?'left':'right']=m;
    const a=S.cur.left,b=S.cur.right;
    if(a&&b){
      if(a.dataset.i===b.dataset.i){[a,b].forEach(x=>{x.classList.remove('sel');x.classList.add('good');setTimeout(()=>{x.classList.add('gone')},350)});if(isAr(a.textContent))say(a.textContent);S.cur.n++;
        if(S.cur.n===it.pairs.length){S.cur.checked=true;setFoot('ok','<b>Flot!</b>','Fortsæt')}}
      else{[a,b].forEach(x=>{x.classList.remove('sel');x.classList.add('wrong')});S.miss++}
      S.cur.left=S.cur.right=null}
  }
});
/* Registrering af svar til lærerens statistik (sendes kun, når man er logget ind) */
const hashStr=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(36)};
const lessonOf=it=>it.lid||(S.l&&S.l.id)||'?';
function logAnswer(it,ok){
  const prompt=it.k==='mc'?(it.ar||''):(it.src||''),ans=it.k==='mc'?it.a:it.a.join(' ');
  S.log.push({key:hashStr(it.q+'|'+prompt+'|'+ans),label:(it.q+(prompt?' – '+prompt:'')).slice(0,300),lesson:lessonOf(it),ok:!!ok});
}
function report(completed,xp){
  if(!S||S.sent)return;S.sent=true;
  const c=S.log.filter(a=>a.ok).length;
  Cloud.lesson({lesson:S.l.id,dars:S.l.d?S.l.d.n:null,correct:c,wrong:S.log.length-c,xp,completed},S.log);
}
function check(){
  const it=S.cur.it;let ok,shown;
  if(it.k==='mc'){ok=S.cur.sel===it.a;shown=it.a;
    document.querySelectorAll('.opt').forEach(b=>{const v=it.opts[+b.dataset.o];if(v===it.a)b.classList.add('good');else if(b.classList.contains('sel'))b.classList.add('wrong')})}
  else{ok=S.cur.ans.map(j=>S.cur.tiles[j]).join(' ')===it.a.join(' ');shown=it.full}
  S.cur.checked=true;logAnswer(it,ok);const c=Object.assign({},it);delete c.again;if(c.opts)c.opts=c.opts.slice().sort();const key=JSON.stringify(c);
  if(ok){P.miss=P.miss.filter(m=>m!==key);setFoot('ok',`<b>Rigtigt!</b>${it.why?`<p>${esc(it.why)}</p>`:''}`,'Fortsæt')}
  else{S.hearts--;S.miss++;$('hearts').textContent=S.hearts;if(!P.miss.includes(key))P.miss.push(key);if(P.miss.length>60)P.miss.shift();
    if(!it.again)S.q.push(Object.assign({},it,{again:1,opts:it.opts?shuf(it.opts):undefined}));
    setFoot('bad',`<b>Det rigtige svar:</b><span class="${isAr(shown)?'ar':''}">${esc(shown)}</span>${it.why?`<p>${esc(it.why)}</p>`:''}`,'Fortsæt')}
  save();
}
$('go').addEventListener('click',()=>{
  if(!S)return;const it=S.cur.it;
  if((it.k==='mc'||it.k==='build')&&!S.cur.checked){check();return}
  if(S.hearts<=0){fail();return}
  S.i++;if(S.i>=S.q.length)finish();else show();
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&S&&!$('go').disabled&&$('lesson').classList.contains('on')){e.preventDefault();$('go').click()}});

function fail(){$('prog').style.width='100%';
  $('stage').innerHTML=`<div class="endbox"><div class="ar" style="color:var(--cor)">لَا بَأْسَ</div><h2>Ingen hjerter tilbage</h2><p>„Lā baʾs" – det gør ikke noget. Prøv lektionen igen; fejlene ligger nu under Repetition.</p></div>`;
  setFoot('','','Tilbage');S.hearts=1;S.i=S.q.length;S.failed=true;report(false,0)}
function finish(){
  if(S.failed){quit();return}
  if(S.l.id==='done'){quit();return}
  const perfect=!S.miss,gain=10+(perfect?5:0);P.xp+=gain;
  if(S.l.id!=='rev')P.done[S.l.id]=true;
  const t=today();if(P.last!==t){const y=new Date();y.setDate(y.getDate()-1);const ys=y.getFullYear()+'-'+String(y.getMonth()+1).padStart(2,'0')+'-'+String(y.getDate()).padStart(2,'0');P.streak=P.last===ys?P.streak+1:1;P.last=t}
  save();report(true,gain);$('prog').style.width='100%';
  $('stage').innerHTML=`<div class="endbox"><div class="ar">أَحْسَنْتَ</div><h2>${perfect?'Fejlfri lektion!':'Lektion gennemført'}</h2><p>„Aḥsanta" – godt gået.</p><div class="pills"><div class="pill">XP<b>+${gain}</b></div><div class="pill">Streak<b>${P.streak}</b></div><div class="pill">Fejl<b>${S.miss}</b></div></div></div>`;
  setFoot('','','Fortsæt');S.l={id:'done'};S.i=S.q.length-1;S.cur={it:{k:'learn'},checked:true};
}

/* ---------- BOOT ---------- */
const boot=d=>Cloud.boot(()=>{load(d);showFront()});
$('userBtn').addEventListener('click',()=>Cloud.menu());
window.claude?.hot?.snapshot?.(()=>({P}));
try{speechSynthesis.getVoices()}catch(e){}
window.claude?.hot?.ready?window.claude.hot.ready(boot):boot(window.claude?.hot?.data??{});
