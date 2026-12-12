/* ---- crossbreeding: operators on RESOLVED parents, so the child is valid by construction ---- */
function strHash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
const rngFor=(seed,path)=>mulberry(hk(seed|0,strHash(path)));
const roundTo=(f,v)=>{if(f.type==='int')return Math.round(v);const s=f.step||0.001,d=String(s).split('.')[1];return +v.toFixed(d?d.length:0)};
const clampF=(f,v)=>roundTo(f,clamp(v,f.hard[0],f.hard[1]));
function childClass(parents,child){
  const c=parents[0].class;
  if(parents.every(p=>p.class===c)&&CLASSES[c]&&CLASSES[c].natural&&!advise(Object.assign({},child,{class:c})).warnings.length)return c;
  return 'experimental';
}
function finish(child,parents,lineage){
  child.class=childClass(parents,child);
  const r=resolve(Object.assign(sparse(child),{id:lineage.id,name:lineage.name,lineage:lineage.info}),null);
  return Object.assign(sparse(r.R),{id:lineage.id,name:lineage.name,lineage:lineage.info});
}
/* graft: each whole module comes from parent A or B */
function graft(A,B,pick,meta){
  const child={};for(const m in MODULES)child[m]=JSON.parse(JSON.stringify((pick[m]==='B'?B:A)[m]));
  return finish(child,[A,B],{id:meta.id,name:meta.name,info:{op:'graft',parents:[A.id,B.id],pick}});
}
/* blend: numbers mix (geometric for scale fields), kinds and enums follow a seeded coin weighted by t */
function blend(A,B,t,seed,meta){
  const child={};
  for(const m in MODULES){
    const M=MODULES[m];
    const coin=p=>rngFor(seed,m+'.'+p)()<t;
    const kindFromB=M.variant&&A[m].kind!==B[m].kind&&coin('kind');
    const kind=M.variant?(kindFromB?B[m].kind:A[m].kind):null;
    child[m]=M.variant?{kind}:{};
    const fs=fieldsOf(m,kind);
    for(const k in fs){
      const f=fs[k],a=A[m][k],b=B[m][k];
      if(a==null||b==null){child[m][k]=a!=null?a:b!=null?b:f.def;continue}
      if(f.type==='enum'||f.type==='bool')child[m][k]=coin(k)?b:a;
      else child[m][k]=clampF(f,f.scale&&a>0&&b>0?Math.exp(Math.log(a)*(1-t)+Math.log(b)*t):a*(1-t)+b*t);
    }
  }
  return finish(child,[A,B],{id:meta.id,name:meta.name,info:{op:'blend',parents:[A.id,B.id],t,seed}});
}
/* mutate: seeded nudges within the hard ranges; amount 0–1. Kinds and enums flip rarely. */
function mutate(A,amount,seed,meta){
  const child=JSON.parse(JSON.stringify(A));
  for(const m in MODULES){
    const M=MODULES[m],r=rngFor(seed,m);
    if(M.variant&&r()<amount*0.15){const ks=Object.keys(M.kinds);const k=ks[Math.floor(r()*ks.length)];
      if(k!==child[m].kind){const old=child[m];child[m]={kind:k};const fs=fieldsOf(m,k);for(const q in fs)child[m][q]=old[q]!=null?old[q]:fs[q].def}}
    const fs=fieldsOf(m,child[m].kind);
    for(const k in fs){const f=fs[k],v=child[m][k],rr=rngFor(seed,m+'.'+k);
      if(f.type==='bool'){if(rr()<amount*0.15)child[m][k]=!v}
      else if(f.type==='enum'){if(rr()<amount*0.15)child[m][k]=f.hard[Math.floor(rr()*f.hard.length)]}
      else{const g=gs(rr);child[m][k]=clampF(f,f.scale&&v>0?v*Math.exp(g*amount*0.35):v+g*amount*0.25*(f.hard[1]-f.hard[0]))}}
  }
  return finish(child,[A],{id:meta.id,name:meta.name,info:{op:'mutate',parents:[A.id],amount,seed}});
}
