{
const $=id=>document.getElementById(id);
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function guardSlider(el){                     /* touch: a slider moves only on a sideways drag, so the page can scroll */
  let g=null;
  el.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;g={v0:el.value,x:e.clientX,y:e.clientY,ok:false}},true);
  el.addEventListener('pointermove',e=>{if(!g||g.ok)return;const dx=Math.abs(e.clientX-g.x),dy=Math.abs(e.clientY-g.y);if(dx>10&&dx>dy*1.5)g.ok=true},true);
  const revert=()=>{if(g&&!g.ok&&el.value!==g.v0){el.value=g.v0;el.dispatchEvent(new Event('input'))}};
  el.addEventListener('input',e=>{if(g&&!g.ok&&el.value!==g.v0){e.stopImmediatePropagation();el.value=g.v0}},true);
  el.addEventListener('pointerup',()=>{revert();g=null},true);el.addEventListener('pointercancel',()=>{revert();g=null},true);
}
/* ---------- species library: built-ins, plus species bred here (kept in this browser) ---------- */
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LIB=SPECIES.map(s=>JSON.parse(JSON.stringify(s))),BRED_KEY='fgl-bred-v1';
try{JSON.parse(localStorage.getItem(BRED_KEY)||'[]').forEach(s=>{if(s&&s.id&&!LIB.some(x=>x.id===s.id)&&!resolve(s).errors.length)LIB.push(Object.assign(s,{bred:true}))})}catch(e){}
const saveBred=()=>{try{localStorage.setItem(BRED_KEY,JSON.stringify(LIB.filter(s=>s.bred)))}catch(e){}};
const byId=id=>LIB.find(s=>s.id===id);
/* P is VIEW state only. The plant lives in the species spec plus U, your edits layer; E is the engine set built from them. */
const P={species:'pine',seed:7,cut:2,cutOn:false,colour:'bark',persp:0.3,sides:10};
let U={},RS=null,E=null;
const TOGGLES=[['showFol','Leaves and needles',true],['barkMap','Bark map',true],['review','Review colours',false],['shadow','Ground shadow',true],['auto','Rotate animation',false]];
TOGGLES.forEach(([id,,d])=>{P[id]=d});
const LAYER_TXT={core:'core',class:'class',species:'species',you:'you'};

const ctl=$('controls');
ctl.innerHTML='<div class="topset">'+
  '<div class="sel"><label for="species">Species</label><select id="species"></select></div>'+
  '<div class="btns"><button id="resetP">Reset your edits</button><button id="noiseOff">Noise off</button></div>'+
  '<div class="toggles" role="group" aria-label="Display toggles">'+
  TOGGLES.map(([id,label,d])=>'<label class="tog"><input type="checkbox" id="'+id+'"'+(d?' checked':'')+'><span>'+label+'</span></label>').join('')+'</div>'+
  '<div class="row"><label class="lab" for="sides">Ring sides on bark tubes</label><output id="o_sides"></output><input type="range" id="sides" min="6" max="10" step="1" value="10"></div></div>'+
  '<p class="treehead"><b>All parameters</b></p>'+
  '<details class="node"><summary><span>Class and checks</span><span class="cnt" id="stsum"></span></summary>'+
    '<div class="sel"><label for="cls">Class</label><select id="cls"></select></div>'+
    '<label class="seedl" for="seed">Seed <input type="number" id="seed" min="1" max="999" step="1" value="7"></label>'+
    '<div id="status" class="status" role="status" aria-live="polite"></div></details>'+
  '<details class="node"><summary><span>View</span><span class="cnt">2</span></summary>'+
    '<div class="sel"><label for="colour">Colour by</label><select id="colour"><option value="bark">Natural</option><option value="gen">Generation (like fractal01)</option><option value="order">Strahler order</option></select></div>'+
    '<div class="row"><label class="lab" for="persp">Perspective</label><output id="o_persp"></output><input type="range" id="persp" min="0" max="1" step="0.01" value="0.3"></div></details>'+
  '<div class="treehead"><span>Tags show where each value comes from: <i class="prov p-you">you</i> <i class="prov p-species">species</i> <i class="prov p-class">class</i> <i class="prov p-core">core</i>. Click <i class="prov p-you">you</i> to undo one edit. The darker band on a slider is the class’s natural range; the full slider is the hard range.</span></div>'+
  '<div id="mods"></div>';
ctl.querySelectorAll('input[type=range]').forEach(guardSlider);

function fillSpecies(){
  const groups={};LIB.forEach(s=>{const g=s.bred?'Bred here':(CLASSES[s.class]||{label:s.class}).label;(groups[g]=groups[g]||[]).push(s)});
  $('species').innerHTML=Object.entries(groups).map(([g,a])=>'<optgroup label="'+esc(g)+'">'+a.map(s=>'<option value="'+esc(s.id)+'"'+(s.id===P.species?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</optgroup>').join('');
}
function fillClass(){
  const sc=byId(P.species).class;
  $('cls').innerHTML=Object.entries(CLASSES).map(([k,c])=>'<option value="'+k+'"'+(k===RS.R.class?' selected':'')+'>'+esc(c.label)+(k===sc?' (species)':'')+'</option>').join('');
}

/* ---------- the generated panel: rows exist only for fields of the active variants ---------- */
const decs=f=>{const d=String(f.step||1).split('.')[1];return d?d.length:0};
const fmt=(f,v)=>f.type==='bool'?(v?'on':'off'):f.type==='enum'?v:(+v).toFixed(decs(f));
function band(f,path){const r=(CLASSES[RS.R.class]||{ranges:{}}).ranges[path];if(!r||f.type==='bool'||f.type==='enum')return'--a:0%;--b:0%';
  const s=f.hard[1]-f.hard[0],a=(clamp(r[0],f.hard[0],f.hard[1])-f.hard[0])/s*100,b=(clamp(r[1],f.hard[0],f.hard[1])-f.hard[0])/s*100;return'--a:'+a.toFixed(1)+'%;--b:'+b.toFixed(1)+'%'}
function fieldRow(m,k,f){
  const path=m+'.'+k,id='f_'+m+'_'+k,v=RS.R[m][k],w=document.createElement('div');
  w.className='row'+(f.tier==='primary'?' key':'')+(f.gold?' gold':'');w.dataset.path=path;
  let ctrl;
  if(f.type==='bool')ctrl='';
  else if(f.type==='enum')ctrl='<select id="'+id+'">'+f.hard.map(o=>'<option value="'+o+'"'+(o===v?' selected':'')+'>'+esc((f.labels&&f.labels[o])||o)+'</option>').join('')+'</select>';
  else ctrl='<input type="range" class="nat" id="'+id+'" min="'+f.hard[0]+'" max="'+f.hard[1]+'" step="'+(f.step||1)+'" value="'+v+'" style="'+band(f,path)+'">';
  w.innerHTML=(f.type==='bool'?'<label class="lab chkl" for="'+id+'"><input type="checkbox" id="'+id+'"'+(v?' checked':'')+'> '+esc(f.label)+'</label>':'<label class="lab" for="'+id+'">'+esc(f.label)+(f.unit?' ('+f.unit+')':'')+'</label>')+
    '<button type="button" class="prov"></button>'+(f.type==='bool'||f.type==='enum'?'<span></span>':'<output></output>')+ctrl+'<p class="wn" hidden></p>';
  const el=w.querySelector('#'+id);if(el.type==='range')guardSlider(el);
  el.addEventListener(el.type==='range'?'input':'change',()=>{(U[m]=U[m]||{})[k]=f.type==='bool'?el.checked:f.type==='enum'?el.value:+el.value;changed(false)});
  w.querySelector('.prov').addEventListener('click',()=>{if(!U[m]||!(k in U[m]))return;delete U[m][k];if(!Object.keys(U[m]).length)delete U[m];changed(false,true)});
  return w;
}
function renderMods(){
  const box=$('mods'),open=new Set([...box.querySelectorAll('details.node[open]')].map(d=>d.dataset.m));
  box.innerHTML='';
  for(const m in MODULES){
    const M=MODULES[m],kind=RS.R[m].kind,fs=fieldsOf(m,kind),keys=Object.keys(fs);
    const d=document.createElement('details');d.className='node';d.dataset.m=m;d.open=open.has(m);
    d.innerHTML='<summary><span>'+M.label+(M.variant?' <em class="kindtag">'+esc(M.kinds[kind].label)+'</em>':'')+'</span><span class="cnt">'+(keys.length+(M.variant?1:0))+'</span></summary>'+(M.note?'<p class="gnote">'+M.note+'</p>':'');
    if(M.variant){
      const w=document.createElement('div');w.className='row kindrow';w.dataset.path=m+'.kind';
      w.innerHTML='<label class="lab" for="k_'+m+'">Kind</label><button type="button" class="prov"></button><span></span><select id="k_'+m+'">'+Object.entries(M.kinds).map(([k,v])=>'<option value="'+k+'"'+(k===kind?' selected':'')+'>'+esc(v.label)+'</option>').join('')+'</select><p class="wn" hidden></p>';
      w.querySelector('select').addEventListener('change',e=>{U[m]={kind:e.target.value};changed(true)});
      w.querySelector('.prov').addEventListener('click',()=>{if(U[m]){delete U[m];changed(true)}});
      d.appendChild(w);
      if(!keys.length){const p=document.createElement('p');p.className='gnote';p.textContent='This kind has no settings yet.';d.appendChild(p)}
    }
    keys.filter(k=>fs[k].tier==='primary').forEach(k=>d.appendChild(fieldRow(m,k,fs[k])));
    const fine=keys.filter(k=>fs[k].tier==='detail');
    if(fine.length){const f=document.createElement('details');f.className='fine';f.innerHTML='<summary><span>Fine detail, good defaults</span><span class="cnt">'+fine.length+'</span></summary>';
      fine.forEach(k=>f.appendChild(fieldRow(m,k,fs[k])));d.appendChild(f)}
    box.appendChild(d);
  }
}
/* sync every row with the resolved spec: value, provenance tag, advice */
function refreshMeta(){
  const warnBy={},alienBy={};RS.warnings.forEach(w=>warnBy[w.path]=w.msg);RS.alien.forEach(a=>alienBy[a.path]=a.msg);
  $('mods').querySelectorAll('.row[data-path]').forEach(w=>{
    const path=w.dataset.path,[m,k]=path.split('.'),layer=RS.prov[path]||'core',tag=w.querySelector('.prov');
    tag.textContent=LAYER_TXT[layer];tag.className='prov p-'+layer;tag.title=layer==='you'?'Your edit. Click to go back to the inherited value.':'Inherited from '+layer+'.';tag.disabled=layer!=='you';
    if(k!=='kind'){const f=fieldsOf(m,RS.R[m].kind)[k],v=RS.R[m][k],el=w.querySelector('input,select');
      if(f){if(el.type==='checkbox')el.checked=v;else if(+el.value!==v&&el.value!==v)el.value=v;const o=w.querySelector('output');if(o)o.textContent=fmt(f,v);
        if(el.type==='range')el.style.cssText=band(f,path);}}
    const wn=w.querySelector('.wn'),msg=warnBy[path]||(alienBy[path]&&'Alien trait: '+alienBy[path]);
    w.classList.toggle('warn',!!warnBy[path]);w.classList.toggle('alien',!warnBy[path]&&!!alienBy[path]);wn.hidden=!msg;wn.textContent=msg||'';
  });
  const st=$('status'),cl=CLASSES[RS.R.class]||{},cnt={you:0,species:0,class:0,core:0};Object.values(RS.prov).forEach(l=>cnt[l]++);
  const spec=byId(P.species),parts=[];
  if(spec.lineage){const L=spec.lineage,nm=id=>{const s=byId(id);return s?s.name:id};
    parts.push('<p class="lin">Bred: '+(L.op==='mutate'?'mutation of '+esc(nm(L.parents[0]))+', amount '+esc(L.amount):esc(L.op)+' of '+esc(nm(L.parents[0]))+' × '+esc(nm(L.parents[1]))+(L.op==='blend'?', t '+esc(L.t):''))+'</p>')}
  if(RS.errors.length)parts.push('<p class="st-err">Invalid, not grown:</p><ul class="st-err">'+RS.errors.map(e=>'<li>'+esc(e)+'</li>').join('')+'</ul>');
  else if(cl.natural)parts.push(RS.warnings.length?'<p class="st-warn">'+RS.warnings.length+' value'+(RS.warnings.length>1?'s':'')+' outside the natural '+esc(cl.label.toLowerCase())+' ranges. That is allowed, as advice. Set the class to Experimental to mark it intentional.</p>':'<p class="st-ok">Valid, and inside the natural '+esc(cl.label.toLowerCase())+' ranges.</p>');
  else if(RS.R.class==='experimental')parts.push('<p class="st-alien">Experimental: '+(RS.alien.length?RS.alien.length+' alien trait'+(RS.alien.length>1?'s':'')+', outside every natural class.':'no alien traits yet; every value fits some natural class.')+'</p>');
  else parts.push('<p class="st-ok">Valid. A reference fixture, so natural ranges don’t apply.</p>');
  if(RS.alien.length)parts.push('<p class="tags">'+RS.alien.map(a=>'<span class="atag">'+esc(a.msg)+'</span>').join('')+'</p>');
  RS.info.forEach(i=>parts.push('<p class="st-info">'+esc(i)+'</p>'));
  $('stsum').textContent=RS.errors.length?'invalid':RS.alien.length?RS.alien.length+' alien':RS.warnings.length?RS.warnings.length+' advice':'ok';
  $('stsum').style.color=RS.errors.length?'var(--cut)':RS.alien.length?'var(--alien)':RS.warnings.length?'var(--warn)':'var(--ok)';
  if(U.class)cnt.you++;
  parts.push('<p class="st-count">Values set by you '+cnt.you+(U.class?' (including the class)':'')+' · species '+cnt.species+' · class '+cnt.class+' · core default '+cnt.core+'</p>');
  st.innerHTML=parts.join('');
  const out=Object.assign({id:spec.id,name:spec.name},sparse(RS.R));if(spec.lineage)out.lineage=spec.lineage;
  $('specjson').value=JSON.stringify(out,null,1);
  $('delbred').hidden=!spec.bred;
}
function recompute(){RS=resolve(byId(P.species),U);E=RS.errors.length?null:toEngine(RS.R,P.seed,P.colour)}
function changed(structural,resetRow){
  const before=RS.R.class;recompute();
  if(structural||RS.R.class!==before)renderMods();
  refreshMeta();schedule();
}
function loadSpecies(id){
  P.species=id;U={};const v=byId(id).view||{};P.colour=v.colour||'bark';$('colour').value=P.colour;
  $('species').value=id;recompute();fillClass();renderMods();refreshMeta();setView(v.camera||'orbit');schedule();
}

/* ---------- view controls ---------- */
const VIEWONLY=new Set(['auto','shadow','persp','showFol','barkMap','sides','review']);
['showFol','barkMap','review','shadow','auto','sides','persp'].forEach(id=>{const el=$(id),o=$('o_'+id);if(o)o.textContent=String(P[id]);
  el.addEventListener(el.type==='checkbox'?'change':'input',()=>{P[id]=el.type==='checkbox'?el.checked:+el.value;if(o)o.textContent=String(P[id]);
    if(id==='sides'){if(RM)RM.setSides(P.sides);if(RC)RC.setSides(P.sides)}dirty=true})});
$('colour').addEventListener('change',e=>{P.colour=e.target.value;recompute();schedule()});
$('species').addEventListener('change',e=>loadSpecies(e.target.value));
$('cls').addEventListener('change',e=>{const sc=byId(P.species).class;if(e.target.value===sc)delete U.class;else U.class=e.target.value;changed(true)});
$('resetP').onclick=()=>{U={};changed(true)};
$('seed').addEventListener('change',e=>{P.seed=clamp(Math.round(+e.target.value)||1,1,999);e.target.value=P.seed;recompute();schedule()});
$('reseed').onclick=()=>{P.seed=1+Math.floor(Math.random()*999);$('seed').value=P.seed;recompute();schedule()};
$('noiseOff').onclick=()=>{U.noise=Object.assign(U.noise||{},{jitter:0,lenNoise:0,death:0,wobble:0});changed(false)};

/* ---------- camera and views ---------- */
const VIEWS={front:[0,0.04],side:[Math.PI/2,0.04],top:[0,1.5],orbit:[0.6,0.28]};
const cam={yaw:0.6,pitch:0.28,zoom:1};
function setView(k){[cam.yaw,cam.pitch]=VIEWS[k]||VIEWS.orbit;cam.zoom=1;dirty=true}
document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>setView(b.dataset.v));

/* ---------- crossbreeding ---------- */
const OPS={graft:'Each whole module comes from parent A or B. Variants never mix inside a module, so a baobab trunk can carry pine needles cleanly.',
  blend:'Numbers mix at t (0 = all A, 1 = all B); lengths and ratios mix geometrically. Kinds and choices follow a seeded coin weighted by t, never an average.',
  mutate:'Seeded nudges to parent A inside the hard ranges. Kinds and choices flip only rarely.'};
let OP='graft';const PICK={};Object.keys(MODULES).forEach((m,i)=>PICK[m]=i%2?'B':'A');
$('opgraft').innerHTML=Object.keys(MODULES).map(m=>'<div class="gp"><span>'+MODULES[m].label+'</span><span class="ab" role="group" aria-label="'+MODULES[m].label+' from">'+
  ['A','B'].map(x=>'<button type="button" data-m="'+m+'" data-x="'+x+'" aria-pressed="'+(PICK[m]===x)+'">'+x+'</button>').join('')+'</span></div>').join('');
$('opgraft').addEventListener('click',e=>{const b=e.target.closest('button[data-m]');if(!b)return;PICK[b.dataset.m]=b.dataset.x;
  b.parentNode.querySelectorAll('button').forEach(q=>q.setAttribute('aria-pressed',String(q===b)))});
function setOp(op){OP=op;$('opgraft').hidden=op!=='graft';$('opblend').hidden=op!=='blend';$('opmut').hidden=op!=='mutate';$('pbwrap').hidden=op==='mutate';$('opnote').textContent=OPS[op];
  document.querySelectorAll('input[name=op]').forEach(r=>r.checked=r.value===op)}
document.querySelectorAll('input[name=op]').forEach(r=>r.addEventListener('change',()=>setOp(r.value)));
['bt','bm'].forEach(id=>{const el=$(id),o=$('o_'+id);guardSlider(el);const f=()=>o.textContent=(+el.value).toFixed(2);f();el.addEventListener('input',f)});
function fillParents(){
  const opts='<option value="@current">Current, with your edits</option>'+LIB.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');
  const a=$('pa').value||'@current',b=$('pb').value||'maple';$('pa').innerHTML=opts;$('pb').innerHTML=opts;$('pa').value=a;$('pb').value=byId(b)||b==='@current'?b:'maple';
}
function parentR(sel){const v=$(sel).value;if(v==='@current'){const s=byId(P.species);return Object.assign({},RS.R,{id:s.id+(Object.keys(U).length?'*':''),name:s.name+(Object.keys(U).length?' (edited)':'')})}
  const r=resolve(byId(v));return Object.assign(r.R,{id:v,name:byId(v).name})}
const short=s=>s.length>30?s.slice(0,29)+'…':s;
$('breedBtn').onclick=()=>{
  if(RS.errors.length&&($('pa').value==='@current'||$('pb').value==='@current')){$('breedstat').textContent='The current species is invalid, so it can’t be a parent.';return}
  const A=parentR('pa'),B=OP==='mutate'?null:parentR('pb'),seed=clamp(Math.round(+$('bseed').value)||1,1,9999),id='bred-'+Date.now().toString(36);
  let child;
  if(OP==='graft')child=graft(A,B,Object.assign({},PICK),{id,name:short(A.name)+' ⟂ '+short(B.name)});
  else if(OP==='blend'){const t=+$('bt').value;child=blend(A,B,t,seed,{id,name:short(A.name)+' × '+short(B.name)+' @'+t.toFixed(2)})}
  else{const a=+$('bm').value;child=mutate(A,a,seed,{id,name:short(A.name)+', mutant '+seed})}
  child.bred=true;
  const pv=byId(A.id.replace(/\*$/,''));if(pv&&pv.view)child.view=Object.assign({},pv.view);
  LIB.push(child);saveBred();fillSpecies();fillParents();loadSpecies(id);$('bseed').value=seed+1;
  $('breedstat').textContent='Bred as '+(CLASSES[child.class]||{}).label+'. Breed seed '+seed+'; the next one is ready.';
};
$('copyspec').onclick=async()=>{const t=$('specjson');try{await navigator.clipboard.writeText(t.value);$('specstat').textContent='Copied.'}catch(e){t.select();$('specstat').textContent='Copy blocked here; the text is selected.'}};
$('delbred').onclick=()=>{const i=LIB.findIndex(s=>s.id===P.species);if(i<0||!LIB[i].bred)return;LIB.splice(i,1);saveBred();fillSpecies();fillParents();loadSpecies('pine')};


/* ---------- colours ---------- */
const cv=$('cv'),ci=$('ci');
const isDark=()=>{const t=document.documentElement.dataset.theme;return t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches};
const theme=()=>isDark()?{bg:[0.05,0.075,0.063],ground:[0.09,0.125,0.106],shadow:[0,0,0,0.45],hl:[1,0.45,0.65],sky:[0.62,0.68,0.75],gnd:[0.3,0.27,0.24]}
  :{bg:[0.957,0.957,0.933],ground:[0.9,0.895,0.86],shadow:[0.15,0.15,0.08,0.17],hl:[0.82,0.16,0.4],sky:[0.78,0.82,0.86],gnd:[0.42,0.37,0.31]};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const ORD=['#d9c36a','#93c06c','#3fa08d','#2f7395','#5a4ca0','#9a3a6c','#c4553a','#7a5a2a'].map(hex);
/* bark: thick old wood dark and plated, young shoots a lighter orange-brown */
const TONE={pine:{old:[0.15,0.10,0.075],young:[0.42,0.27,0.16]},grey:{old:[0.33,0.31,0.28],young:[0.45,0.33,0.24]},
  birch:{old:[0.88,0.87,0.83],young:[0.40,0.24,0.17]},oak:{old:[0.30,0.27,0.23],young:[0.42,0.33,0.24]},beech:{old:[0.56,0.56,0.54],young:[0.45,0.38,0.30]},
  cherry:{old:[0.36,0.17,0.13],young:[0.45,0.25,0.18]},plane:{old:[0.60,0.58,0.48],young:[0.45,0.38,0.28]}};
const KIND_IDX={pine:0,grey:1,birch:2,oak:3,beech:4,cherry:5,plane:6};
function barkColour(s,D){
  if(P.colour==='gen'){const t=Math.min(1,s.gen/D);return hsl(20+t*24,88-t*30,48+t*38)}
  if(P.colour==='order')return ORD[Math.min(ORD.length-1,s.o-1)];
  const t=clamp(s.ra/(GE.baseR*0.3),0,1),tn=TONE[GE.bark]||TONE.pine;return lerp3(tn.young,tn.old,Math.sqrt(t));
}
const barkTex=s=>P.colour!=='bark'?0.12:clamp((s.ra-0.25)/1.15,0,1)*(GE.bark==='grey'?0.5:1);

/* ---------- model, cut and readout ---------- */
let RM=null,RC=null,glErr='';
try{RM=makeRenderer(cv);RC=makeRenderer(ci)}catch(e){glErr=String(e.message||e)}
if(!RM){$('e_cv').hidden=false;$('e_cv').textContent='This browser could not start WebGL 2, so the tree cannot be drawn here.'+(glErr?' ('+glErr+')':'')}
let model=null,whole=null,cutS=null,pending=false,dirty=true,GE=null;   /* GE: the last valid engine set, used for drawing */
const cutEl=$('cut');guardSlider(cutEl);
const f2=v=>isFinite(v)?v.toFixed(2):'n/a',fa=v=>isFinite(v)?v.toFixed(1)+'°':'n/a';
function updateCut(){
  const n=model.primaries.length;cutEl.max=n;P.cut=Math.min(P.cut,n);cutEl.value=P.cut;
  if(!P.cutOn){cutS=null;$('o_cut').textContent='off'}   /* locked: nothing is cut, measured or drawn */
  else if(P.cut>0){const nd=model.primaries[P.cut-1];cutS=cutScene(model,nd.id);
    $('o_cut').textContent=P.cut+' of '+n;
    $('cutcap').textContent='Primary '+P.cut+' of '+n+', leaving the leader at generation '+nd.gen+', '+nd.p0[1].toFixed(0)+' cm up. Stood upright and shown ×'+(model.R/cutS.R).toFixed(1)+' larger than on the tree. Generation colours restart at the cut.';}
  else{cutS=null;$('o_cut').textContent='none';$('cutcap').textContent='No branch cut.';}
  $('e_ci').hidden=!!cutS||!RC||!P.cutOn;if(!cutS)$('e_ci').textContent='Move the slider to cut a branch.';
  if(RC)RC.upload(cutS,barkColour,barkTex);if(RM)RM.setHl(cutS?cutS.set:null);
  const a=whole,b=cutS&&cutS.st,rows=[['Bifurcation ratio',a.Rb,b&&b.Rb,f2],['Length ratio',a.RL,b&&b.RL,f2],['Mean fork angle',a.angM,b&&b.angM,fa],
    ['Fork angle spread (sd)',a.angS,b&&b.angS,fa],['Tip depth spread (sd, generations)',a.tipS,b&&b.tipS,f2],['Strahler orders',a.Om,b&&b.Om,v=>v==null?'n/a':String(v)],['Branch segments',a.n,b&&b.n,v=>v==null?'n/a':v.toLocaleString()]];
  $('mt').innerHTML=rows.map(r=>'<tr><td>'+r[0]+'</td><td>'+r[3](r[1])+'</td><td class="c">'+(b?r[3](r[2]):'–')+'</td></tr>').join('');
  $('verdict').textContent=P.cutOn?verdict(a,b):'Cutting is off. Turn it on below the tree to compare a primary branch with the whole tree.';dirty=true;
}
$('cutOn').addEventListener('change',e=>{P.cutOn=e.target.checked;$('cutcard').classList.toggle('locked',!P.cutOn);cutEl.disabled=!P.cutOn;if(model)updateCut()});
cutEl.disabled=true;
function readout(){
  const M=model,nn=M.fol.filter(f=>f.k===0).length,nl=M.fol.filter(f=>f.k===1).length;
  const f=[['Tips',whole.tips.toLocaleString()],[E.foliage==='mixed'?'Needles + leaves':E.foliage==='needles'?'Needles':'Leaves',E.foliage==='mixed'?nn.toLocaleString()+' + '+nl.toLocaleString():(E.foliage==='needles'?nn:nl).toLocaleString()],['Dead buds',M.dead.toLocaleString()],['Pruned stubs',M.pruned.toLocaleString()],['Tree height',(M.top-M.gy).toFixed(0)+' cm'],
    ['Leader radius ratio',M.leadR.toFixed(3)],['Side radius ratio',M.sR.toFixed(3)],['Primary branches',String(M.primaries.length)],['Capped at 24,000',M.capped?'yes, lower generations':'no']];
  $('facts').innerHTML=f.map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('');
  const out=[{id:0,parent:-1,kind:'trunk',pos:[0,0,0],r:+M.nodes[0].r0.toFixed(2),gen:0,order:M.nodes[0].ord}],r2=v=>Math.round(v*100)/100;
  M.nodes.forEach(n=>out.push({id:n.id+1,parent:n.parent+1,kind:n.main?'trunk':n.tip?'twig':'branch',pos:n.p1.map(r2),r:r2(n.r1),gen:n.gen,order:n.ord,years:n.tage}));
  $('json').value=JSON.stringify({units:'cm',up:'y',nodes:out});
}
$('copyjson').onclick=async()=>{const ta=$('json'),st=$('copystat');ta.hidden=false;ta.select();
  try{await navigator.clipboard.writeText(ta.value);st.textContent='Copied '+(model.nodes.length+1).toLocaleString()+' nodes.'}catch(e){st.textContent='Copy blocked here. Select the text below and copy it.'}};
cutEl.addEventListener('input',()=>{P.cut=+cutEl.value;updateCut()});
function rebuild(){pending=false;if(!E){dirty=true;return}GE=E;model=build(E);whole=stats(model,0);if(RM)RM.upload(model,barkColour,barkTex);updateCut();readout();dirty=true}
function schedule(){if(!pending){pending=true;requestAnimationFrame(rebuild)}}

/* ---------- interaction ---------- */
let lx=0,ly=0,sx=0,sy=0,armed=false,dragging=false,ptype='mouse',wheelOn=false;
cv.addEventListener('pointerdown',e=>{ptype=e.pointerType;lx=sx=e.clientX;ly=sy=e.clientY;armed=true;dragging=ptype==='mouse';if(dragging){cv.setPointerCapture(e.pointerId);cv.classList.add('drag');wheelOn=true}});
cv.addEventListener('pointermove',e=>{if(!armed)return;
  if(!dragging){const dx=Math.abs(e.clientX-sx),dy=Math.abs(e.clientY-sy);if(dy>8&&dy>dx){armed=false;return}
    if(dx>12&&dx>dy*1.5){dragging=true;try{cv.setPointerCapture(e.pointerId)}catch(_){}cv.classList.add('drag');lx=e.clientX;ly=e.clientY}return}
  cam.yaw-=(e.clientX-lx)*0.008;if(ptype==='mouse')cam.pitch=clamp(cam.pitch+(e.clientY-ly)*0.008,-1.5,1.5);lx=e.clientX;ly=e.clientY;dirty=true});
const endDrag=()=>{dragging=false;armed=false;cv.classList.remove('drag')};
cv.addEventListener('pointerup',endDrag);cv.addEventListener('pointercancel',endDrag);cv.addEventListener('pointerleave',()=>{wheelOn=false});
cv.addEventListener('wheel',e=>{if(!(e.ctrlKey||wheelOn))return;e.preventDefault();cam.zoom=clamp(cam.zoom*Math.exp(-e.deltaY*0.0012),0.4,6);dirty=true},{passive:false});
cv.addEventListener('keydown',e=>{const k={ArrowLeft:[0.1,0],ArrowRight:[-0.1,0],ArrowUp:[0,-0.1],ArrowDown:[0,0.1]}[e.key];if(k){e.preventDefault();cam.yaw+=k[0];cam.pitch=clamp(cam.pitch+k[1],-1.5,1.5);dirty=true}});
$('zin').onclick=()=>{cam.zoom=clamp(cam.zoom*1.25,0.4,6);dirty=true};$('zout').onclick=()=>{cam.zoom=clamp(cam.zoom/1.25,0.4,6);dirty=true};
if(matchMedia('(pointer:coarse)').matches)$('hint').textContent='swipe sideways to orbit';
const redraw=()=>{dirty=true};
const ro=new ResizeObserver(redraw);ro.observe(cv);ro.observe(ci);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',redraw);
const mo=new MutationObserver(redraw);mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
(function loop(){
  if(P.auto&&!dragging&&!document.hidden){cam.yaw+=0.004;dirty=true}
  if(dirty&&model){dirty=false;const th=theme(),o={persp:P.persp,shadow:P.shadow,foliage:P.showFol,barkMap:P.barkMap,review:P.review,domes:GE.domes,barkKind:KIND_IDX[GE.bark]||0};
    if(RM)RM.draw(cam,th,o);if(RC&&P.cutOn)RC.draw({yaw:cam.yaw,pitch:cam.pitch,zoom:1},th,o);}
  requestAnimationFrame(loop);
})();
fillSpecies();fillParents();setOp('graft');loadSpecies(P.species);rebuild();
}
