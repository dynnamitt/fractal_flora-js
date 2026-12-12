/* ================= SPECIES SCHEMA =================
   The only way into the core. A species is a small nested spec: modules (form, world, noise, wood, bark, foliage),
   and bark and foliage are variants picked by `kind`, so a field can only exist where it means something.
   Every field is declared once below, with a hard range (engine safety, never overridable) and a default.
   Classes add defaults and NATURAL ranges; leaving a natural range is advice (a warning), not an error.
   Layers resolve bottom-up: core → class → species → you. Each value remembers which layer set it. */
const F=(type,hard,def,tier,label,o)=>Object.assign({type,hard,def,tier,label},o||{});
/* type: int | num | enum | bool.  scale: blend geometrically (lengths, ratios).  tier: primary | detail */
const MODULES={
  form:{label:'Form',note:'Relative rules, measured in the parent branch’s own frame, so they repeat at every scale.',fields:{
    depth:   F('int',[1,12],8,'primary','Generations (max)'),
    kids:    F('int',[2,8],2,'primary','Children per fork'),
    phyllo:  F('enum',['planar','golden','decussate','random'],'golden','primary','Azimuth from fork to fork',{labels:{planar:'Planar, one plane',golden:'Golden angle 137.5°',decussate:'Decussate 90°, opposite pairs',random:'Random'}}),
    angle:   F('num',[0,120],55,'primary','Fork angle θ',{unit:'°',step:1}),
    deflect: F('num',[0,1],0.15,'primary','Leader leans away (0 straight, 1 symmetric Y)',{step:0.01}),
    lenSide: F('num',[0.3,1],0.618,'primary','Side length ratio',{step:0.001,scale:1,gold:1}),
    lenLead: F('num',[0.3,1],0.82,'primary','Leader length ratio',{step:0.001,scale:1}),
    radSide: F('num',[0.3,0.707],0.618,'primary','Side radius ratio (Leonardo)',{step:0.001,scale:1,gold:1}),
    trunkLen:F('num',[2,40],16,'detail','First segment length',{unit:'cm',step:0.5,scale:1}),
    baseR:   F('num',[0.1,8],4,'detail','Base radius',{unit:'cm',step:0.1,scale:1}),
    curl:    F('num',[-60,60],0,'detail','Extra turn per generation',{unit:'°',step:1}),
    minR:    F('num',[0.02,1],0.06,'detail','Stop below radius',{unit:'cm',step:0.01,scale:1})}},
  world:{label:'World',note:'Absolute rules, measured against gravity and light. They break exact self-similarity.',fields:{
    gravity: F('num',[-0.5,1.5],0.9,'primary','Gravity droop on old wood',{step:0.01}),
    light:   F('num',[-1,1.5],0.7,'primary','Light lift on young tips',{step:0.01}),
    prune:   F('num',[0,0.9],0,'primary','Self-pruning: bare trunk below this share of the height',{step:0.01})}},
  noise:{label:'Natural noise',note:'Each branch has its own seeded stream, so an amount scales the same draws and never reshuffles the tree.',fields:{
    jitter:  F('num',[0,30],9,'primary','Angle jitter',{unit:'°',step:0.5}),
    death:   F('num',[0,0.9],0.3,'primary','Bud death toward the tips',{step:0.01}),
    lenNoise:F('num',[0,0.5],0.15,'detail','Length jitter (log σ)',{step:0.01}),
    wobble:  F('num',[0,0.5],0.12,'detail','Wobble along each segment',{step:0.01})}},
  wood:{label:'Wood',note:'How stems join and narrow. Domes suit soft stems; trees keep them off.',fields:{
    domes:   F('bool',null,false,'primary','Joint domes (soft stems)'),
    taper:   F('enum',['continuous','stepped'],'continuous','detail','Taper',{labels:{continuous:'Continuous along each axis',stepped:'Stepped at every fork'}})}},
  bark:{label:'Bark',variant:1,kinds:{
    plates:{label:'Dark pine plates',fields:{}},
    smooth:{label:'Grey-brown, smooth',fields:{}},
    birch:{label:'Birch: white with dark dashes',fields:{}},
    oak:{label:'Oak: deep vertical ridges',fields:{}},
    beech:{label:'Beech: smooth silver-grey',fields:{}},
    cherry:{label:'Cherry: red-brown with bands',fields:{}},
    plane:{label:'Plane tree: camouflage patches',fields:{}}}},
  foliage:{label:'Foliage',variant:1,note:'One generation counts as one year. Needles grow only on the youngest shoots.',kinds:{
    needles:{label:'Pine needles',fields:{}},
    leaves:{label:'Broad leaves',fields:{}},
    mixed:{label:'Needles and leaves (chimera)',fields:{}},
    none:{label:'None, bare wood',fields:{}}}}
};
const NEEDLE_F={
  years:   F('int',[1,5],3,'primary','Years of needles kept'),
  fascicle:F('int',[1,5],2,'primary','Needles per bundle'),
  len:     F('num',[0.5,8],3.2,'primary','Needle length',{unit:'cm',step:0.1,scale:1}),
  density: F('num',[1,20],7,'detail','Bundles per cm of shoot',{step:0.5,scale:1}),
  spread:  F('num',[10,85],50,'detail','Needle spread on older shoots',{unit:'°',step:1}),
  buds:    F('bool',null,true,'detail','Buds at shoot tips')};
const LEAF_F={
  perTip:  F('int',[0,16],7,'primary','Leaves per tip'),
  size:    F('num',[0.3,5],2.2,'primary','Leaf length',{unit:'cm',step:0.1,scale:1})};
MODULES.foliage.kinds.needles.fields=NEEDLE_F;
MODULES.foliage.kinds.leaves.fields=LEAF_F;
MODULES.foliage.kinds.mixed.fields=Object.assign({},NEEDLE_F,LEAF_F);
const CORE_KIND={bark:'smooth',foliage:'none'};

/* Classes. defaults: a sparse layer. natural: ranges that read as this kind of plant. kinds: variants that fit.
   The alien levers (kids, light, gravity, curl, foliage kind) get a natural range in EVERY natural class,
   so "outside all of them" is a clean definition of an alien trait. */
const CLASSES={
  conifer:{label:'Conifer',natural:true,
    defaults:{bark:{kind:'plates'},foliage:{kind:'needles'},world:{gravity:0.9,light:0.7}},
    ranges:{'form.kids':[2,3],'form.angle':[40,90],'form.curl':[-5,5],'world.gravity':[0.2,1.5],'world.light':[0,1.2],'form.depth':[4,10]},
    kinds:{bark:['plates'],foliage:['needles','none']}},
  broadleaf:{label:'Broadleaf tree',natural:true,
    defaults:{bark:{kind:'smooth'},foliage:{kind:'leaves'},world:{gravity:0.35,light:0.55}},
    ranges:{'form.kids':[2,3],'form.angle':[20,70],'form.curl':[-5,5],'world.gravity':[0,1.2],'world.light':[0,1.2],'form.depth':[5,12]},
    kinds:{bark:['smooth','plates','birch','oak','beech','cherry','plane'],foliage:['leaves','none']}},
  shrub:{label:'Shrub',natural:true,
    defaults:{bark:{kind:'smooth'},foliage:{kind:'leaves',perTip:5,size:1.4},form:{trunkLen:4,kids:3,angle:30,baseR:1.5},world:{gravity:0.3,light:0.6}},
    ranges:{'form.kids':[2,4],'form.angle':[15,60],'form.curl':[-8,8],'world.gravity':[0,1],'world.light':[0,1.2],'form.trunkLen':[2,10]},
    kinds:{bark:['smooth','beech','cherry'],foliage:['leaves','none']}},
  herb:{label:'Herb or flower',natural:true,
    defaults:{wood:{domes:true},bark:{kind:'smooth'},foliage:{kind:'leaves',perTip:3,size:1.2},form:{depth:6,baseR:0.5,trunkLen:6,minR:0.02},world:{gravity:0.15,light:0.8}},
    ranges:{'form.kids':[2,8],'form.angle':[10,60],'form.curl':[-10,10],'world.gravity':[0,0.8],'world.light':[0,1.5],'form.baseR':[0.1,1.5],'form.depth':[2,8]},
    kinds:{bark:['smooth'],foliage:['leaves','none']}},
  experimental:{label:'Experimental (alien)',defaults:{},ranges:{},kinds:{}},
  reference:{label:'Reference fixture (not a plant)',defaults:{},ranges:{},kinds:{}}
};
const NATURAL=Object.keys(CLASSES).filter(c=>CLASSES[c].natural);

/* ---- field access ---- */
function fieldsOf(mod,kind){const M=MODULES[mod];return M.variant?(M.kinds[kind]||{fields:{}}).fields:M.fields}
function eachField(R,cb){for(const m in MODULES){const fs=fieldsOf(m,R[m]&&R[m].kind);for(const k in fs)cb(m,k,fs[k])}}
const typeOk=(f,v)=>f.type==='bool'?typeof v==='boolean':f.type==='enum'?f.hard.includes(v):typeof v==='number'&&isFinite(v)&&(f.type!=='int'||Number.isInteger(v));
const inHard=(f,v)=>f.type==='bool'||f.type==='enum'||(v>=f.hard[0]&&v<=f.hard[1]);

/* ---- resolve: layers bottom-up, strict about structure ---- */
const SPEC_KEYS=new Set(['id','name','class','lineage','view','bred',...Object.keys(MODULES)]);
function resolve(spec,user){
  const errors=[],info=[],cls=(user&&user.class)||spec.class;
  if(!CLASSES[cls])errors.push('Unknown class “'+cls+'”.');
  const C=CLASSES[cls]||CLASSES.experimental;
  const layers=[['class',C.defaults],['species',spec],['you',user||{}]];
  const R={id:spec.id,name:spec.name,class:cls},prov={};
  for(const m in MODULES){
    const M=MODULES[m];R[m]={};
    let kind=M.variant?CORE_KIND[m]:null;if(M.variant){R[m].kind=kind;prov[m+'.kind']='core'}
    const setDefaults=()=>{const fs=fieldsOf(m,kind);for(const k in fs){R[m][k]=fs[k].def;prov[m+'.'+k]='core'}};
    setDefaults();
    for(const [ln,L] of layers){
      const part=L[m];if(part==null)continue;
      if(typeof part!=='object'||Array.isArray(part)){errors.push(ln+': '+m+' must be an object.');continue}
      if(M.variant&&'kind' in part){
        if(!M.kinds[part.kind]){errors.push(ln+': '+m+'.kind “'+part.kind+'” is not one of '+Object.keys(M.kinds).join(', ')+'.');continue}
        if(part.kind!==kind){
          const dropped=Object.keys(R[m]).filter(k=>k!=='kind'&&prov[m+'.'+k]!=='core');
          if(dropped.length)info.push(ln+' switched '+m+' to '+part.kind+', so '+dropped.map(k=>m+'.'+k).join(', ')+' from below no longer apply.');
          for(const k of Object.keys(R[m]))if(k!=='kind')delete prov[m+'.'+k];
          kind=part.kind;R[m]={kind};setDefaults();
        }
        R[m].kind=kind;prov[m+'.kind']=ln;
      }
      const fs=fieldsOf(m,kind);
      for(const k in part){
        if(k==='kind')continue;
        const f=fs[k],path=m+'.'+k,v=part[k];
        if(!f){
          const home=M.variant?Object.keys(M.kinds).filter(q=>M.kinds[q].fields[k]):[];
          errors.push(ln+': '+path+(home.length?' only exists for '+m+' kind '+home.join(' or ')+', and this one is '+kind+'.':' is not a field.'));continue}
        if(!typeOk(f,v)){errors.push(ln+': '+path+' = '+JSON.stringify(v)+' is not a valid '+f.type+(f.type==='enum'?' ('+f.hard.join(', ')+')':'')+'.');continue}
        if(!inHard(f,v)){errors.push(ln+': '+path+' = '+v+' is outside the hard range '+f.hard[0]+'–'+f.hard[1]+'.');continue}
        R[m][k]=v;prov[path]=ln;
      }
    }
  }
  for(const [ln,L] of layers)for(const k in L)if(!SPEC_KEYS.has(k))errors.push(ln+': “'+k+'” is not a module. Modules are '+Object.keys(MODULES).join(', ')+'.');
  const adv=advise(R);
  return{R,prov,errors,info,warnings:adv.warnings,alien:adv.alien};
}
const getP=(R,p)=>{const [m,k]=p.split('.');return R[m]&&R[m][k]};
const inRange=(v,r)=>v>=r[0]&&v<=r[1];
/* advice: natural-class ranges → warnings; anything outside every natural class → alien trait */
function advise(R){
  const C=CLASSES[R.class]||CLASSES.experimental,warnings=[],alien=[];
  for(const p in C.ranges){const v=getP(R,p),r=C.ranges[p];if(v!=null&&!inRange(v,r))warnings.push({path:p,msg:p+' = '+v+' is outside the natural '+C.label.toLowerCase()+' range '+r[0]+'–'+r[1]+'.'})}
  for(const m in C.kinds){const k=R[m].kind;if(!C.kinds[m].includes(k))warnings.push({path:m+'.kind',msg:m+' “'+k+'” is unusual for a '+C.label.toLowerCase()+' (expects '+C.kinds[m].join(' or ')+').'})}
  const paths=new Set();NATURAL.forEach(c=>Object.keys(CLASSES[c].ranges).forEach(p=>paths.add(p)));
  for(const p of paths){const v=getP(R,p);if(v==null)continue;
    if(NATURAL.every(c=>{const r=CLASSES[c].ranges[p];return r&&!inRange(v,r)}))alien.push({path:p,msg:p+' = '+v+' (no natural class goes there)'})}
  for(const m of ['bark','foliage']){const k=R[m].kind;if(NATURAL.every(c=>!CLASSES[c].kinds[m].includes(k)))alien.push({path:m+'.kind',msg:m+' '+k+' (no natural class has it)'})}
  const sm=sideMax(R.form.kids);   /* a rule across two fields: applies in every class */
  if(R.form.radSide>sm+1e-9)warnings.push({path:'form.radSide',msg:'With '+R.form.kids+' children per fork, the side ratio is capped at '+sm.toFixed(3)+' so the leader keeps '+LEAD_MIN*100+'% of the radius.'});
  return{warnings,alien};
}

/* ---- the engine adapter: the core's flat parameter set is built ONLY here, from a resolved spec ---- */
function toEngine(R,seed,colour){
  const f=R.form,w=R.world,n=R.noise,fo=R.foliage;
  return{depth:f.depth,kids:f.kids,phyllo:f.phyllo,angle:f.angle,deflect:f.deflect,lenSide:f.lenSide,lenLead:f.lenLead,radSide:f.radSide,
    trunkLen:f.trunkLen,baseR:f.baseR,curl:f.curl,minR:f.minR,gravity:w.gravity,light:w.light,prune:w.prune,
    jitter:n.jitter,death:n.death,lenNoise:n.lenNoise,wobble:n.wobble,contTaper:R.wood.taper==='continuous',domes:R.wood.domes,
    bark:R.bark.kind==='plates'?'pine':R.bark.kind==='smooth'?'grey':R.bark.kind,foliage:fo.kind,
    needleYears:fo.years,fascicle:fo.fascicle,needleLen:fo.len,needleDens:fo.density,needleAngle:fo.spread,buds:fo.buds,
    leaves:fo.perTip,leafSize:fo.size,seed:seed|0,colour:colour||'bark'};
}
/**
 * Grow a tree from a species spec: the public entry. Resolves the layers, refuses a spec with errors, builds.
 * @param {object} spec  sparse species spec ({id, name, class, ...modules})
 * @param {number} seed  tree seed
 * @param {{user?: object, colour?: string}} [opts]  user: your edits layer; colour: bark colour mode
 * @returns {object} the built model ({nodes, segs, fol, ...}) plus `resolved`, the resolve() result
 * @throws {Error} when the spec has errors
 */
function grow(spec,seed,opts){
  const r=resolve(spec,opts&&opts.user);
  if(r.errors.length)throw new Error('Species “'+(spec.name||spec.id)+'” is invalid:\n'+r.errors.join('\n'));
  return Object.assign(build(toEngine(r.R,seed,opts&&opts.colour)),{resolved:r});
}

/* ---- sparse spec: only what differs from core + class, so a saved species reads as its identity ---- */
function sparse(R){
  const base=resolve({class:R.class},null).R,out={class:R.class};
  for(const m in MODULES){
    const part={};
    if(MODULES[m].variant&&R[m].kind!==base[m].kind)part.kind=R[m].kind;
    const ref=part.kind?resolve({class:R.class,[m]:{kind:R[m].kind}},null).R[m]:base[m];
    for(const k in fieldsOf(m,R[m].kind))if(R[m][k]!==ref[k])part[k]=R[m][k];
    if(Object.keys(part).length)out[m]=part;
  }
  return out;
}
