function stats(M,root){
  const ids=[],st=[root];while(st.length){const i=st.pop();ids.push(i);M.nodes[i].kids.forEach(k=>st.push(k))}
  const cnt={},lenO={},angs=[],tips=[],g0=M.nodes[root].gen;
  ids.forEach(i=>{const nd=M.nodes[i],o=nd.ord;
    if(i===root||M.nodes[nd.parent].ord!==o)cnt[o]=(cnt[o]||0)+1;      /* a new stream starts here */
    lenO[o]=(lenO[o]||0)+nd.len;
    if(i!==root&&!nd.lead)angs.push(nd.ang);
    if(nd.tip)tips.push(nd.gen-g0);});
  const os=Object.keys(cnt).map(Number).sort((a,b)=>a-b),mean=a=>a.reduce((s,v)=>s+v,0)/(a.length||1),sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(v=>(v-m)**2)))};
  const slope=(xs,ys)=>{const mx=mean(xs),my=mean(ys);let u=0,v=0;xs.forEach((x,i)=>{u+=(x-mx)*(ys[i]-my);v+=(x-mx)**2});return v?u/v:0};
  const Om=os.length;
  return{ids,Om,n:ids.length,tips:tips.length,
    Rb:Om>1?Math.exp(-slope(os,os.map(o=>Math.log(cnt[o])))):NaN,
    RL:Om>1?Math.exp(slope(os,os.map(o=>Math.log(lenO[o]/cnt[o])))):NaN,
    angM:mean(angs),angS:sd(angs),tipM:mean(tips),tipS:sd(tips)};
}
function verdict(a,b){
  if(!b)return'Move the slider above to cut a primary branch.';
  if(b.Om<2)return'Too small to judge: this branch has fewer than two Strahler orders. Raise the generations or pick a lower branch.';
  const rel=(u,v)=>Math.abs(u-v)/Math.max(1e-6,Math.abs(u)),off=[['branching ratio',rel(a.Rb,b.Rb)],['length ratio',rel(a.RL,b.RL)],['fork angle',rel(a.angM,b.angM)]].filter(d=>d[1]>0.2).map(d=>d[0]);
  const exact=a.angS<0.5&&b.angS<0.5&&a.tipS<0.05&&b.tipS<0.05;
  if(!off.length)return exact?'Yes, and an exact copy. With no noise every subtree repeats the whole tree, so it reads as a fractal rather than a plant.':'Yes, statistically. Its ratios are within 20% of the whole tree’s, but noise and the world-space rules give it a shape of its own.';
  return'Not yet: its '+off.join(' and ')+' differ from the whole tree by more than 20%.';
}
function cutScene(M,id){
  const nd=M.nodes[id],st=stats(M,id),set=new Set(st.ids),d=nd.dir0;
  let ax=cross(d,[0,1,0]);const s=vlen(ax),ang=Math.acos(clamp(d[1],-1,1));ax=s<1e-6?[1,0,0]:mul(ax,1/s);
  const f=p=>rot(sub(p,nd.p0),ax,ang);
  const segs=M.segs.filter(q=>set.has(q.id)).map(q=>Object.assign({},q,{a:f(q.a),b:f(q.b),gen:q.gen-nd.gen}));
  const fol=M.fol.filter(l=>set.has(l.id)).map(l=>Object.assign({},l,{b:f(l.b),t:f(l.t)}));
  return Object.assign({segs,fol,D:M.D-nd.gen,ids:st.ids,set,st},bounds(segs,fol));
}
