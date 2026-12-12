/* With K children, K-1 side branches share the parent's area with the leader. If they take too much, the leader
   starves and the tree stops growing, so the side ratio is capped so the leader keeps LEAD_MIN of the radius. */
const LEAD_MIN=0.4,sideMax=K=>Math.sqrt((1-LEAD_MIN*LEAD_MIN)/(K-1));
function build(P){
  const D=Math.max(1,P.depth|0),K=P.kids|0,planar=P.phyllo==='planar',MAXN=24000;
  const sR=Math.min(P.radSide,sideMax(K)),leadR=Math.sqrt(1-(K-1)*sR*sR);   /* Leonardo: sum of r^2 kept; the leader never drops below LEAD_MIN */
  const KIDS=K===2?[{lead:true,s:-P.deflect,phi:0,rr:leadR,lr:P.lenLead},{lead:false,s:1,phi:0,rr:sR,lr:P.lenSide}]
    :[{lead:true,s:0,phi:0,rr:leadR,lr:P.lenLead}].concat(Array.from({length:K-1},(_,c)=>({lead:false,s:1,phi:2*Math.PI*c/(K-1),rr:sR,lr:P.lenSide})));
  const nodes=[],segs=[];let dead=0,pruned=0,capped=false;
  /* self-pruning: shaded low side branches die back to a stub. The tree's height isn't known while it grows,
     so it is estimated from the leader's length series. */
  const Hest=P.lenLead>=0.999?P.trunkLen*(D+1):P.trunkLen*(1-Math.pow(P.lenLead,D+1))/(1-P.lenLead),h0=(P.prune||0)*Hest;
  const Q=[{parent:-1,p:[0,0,0],T:[0,1,0],N:[0,0,1],len:P.trunkLen,r:P.baseR,gen:0,key:hk(P.seed|0,0x5eed),roll:0,lead:true,main:true,ang:0,s0:0}];
  for(let qi=0;qi<Q.length;qi++){
    if(nodes.length>=MAXN){capped=true;break;}
    const q=Q[qi],id=nodes.length,n=q.gen<2?6:q.gen<5?4:q.gen<8?2:1,age=(D-q.gen)/D,youth=(q.gen/D)**2;
    const wr=mulberry(q.key^0x51ed27);let p=q.p,T=q.T,N=q.N;const pts=[p];
    for(let i=0;i<n;i++){
      /* ABSOLUTE rules, world space: gravity bends old wood by its lever arm, light lifts young tips */
      const g1=gs(wr),g2=gs(wr),B=cross(T,N),hz=Math.sqrt(Math.max(0,1-T[1]*T[1]));
      const dy=(P.light*youth-P.gravity*age*hz)*1.4/n,wb=P.wobble/Math.sqrt(n);
      let d=add(T,[0,dy,0]);d=add(d,mul(B,g2*wb));if(!planar)d=add(d,mul(N,g1*wb));
      T=norm(d);N=reorth(N,T);p=add(p,mul(T,q.len/n));pts.push(p);
    }
    /* continuous taper: the segment narrows to the leader's start radius, so the axis has no step at the fork */
    const r1=q.stub?q.r*0.55:q.r*(P.contTaper?leadR:0.94),node={id,parent:q.parent,gen:q.gen,lead:q.lead,main:q.main,p0:q.p,p1:p,pts,T,key:q.key,len:q.len,r0:q.r,r1,kids:[],ang:q.ang,tip:false,dir0:norm(sub(pts[1],pts[0]))};
    nodes.push(node);if(q.parent>=0)nodes[q.parent].kids.push(id);
    for(let i=0;i<n;i++)segs.push({a:pts[i],b:pts[i+1],ra:q.r+(r1-q.r)*i/n,rb:q.r+(r1-q.r)*(i+1)/n,sa:q.s0+q.len*i/n,sb:q.s0+q.len*(i+1)/n,id,gen:q.gen});
    if(q.stub)node.stub=true;
    let spawned=0;
    if(q.gen<D&&r1>=P.minR&&!q.stub){
      /* RELATIVE rules, in the parent's own frame: these are what repeat at every scale */
      const kr=mulberry(q.key^0x2c1b3c6d),dr=[];for(let c=0;c<Math.max(3,K);c++)dr.push([gs(kr),gs(kr),gs(kr),kr()]);
      const roll=planar?0:q.roll+(P.phyllo==='golden'?GA:P.phyllo==='decussate'?Math.PI/2:kr()*2*Math.PI);
      const T1=rot(T,N,P.curl*D2R);
      KIDS.forEach((k,c)=>{
        const d=dr[c],die=P.death*Math.pow((q.gen+1)/D,1.5)*(k.lead?0.35:1);
        if(d[3]<die){dead++;return;}
        const phi=roll+k.phi+(planar?0:d[1]*P.jitter*D2R),A=rot(N,T1,phi);
        const th=k.s*P.angle*D2R+d[0]*P.jitter*D2R*(k.lead?0.5:1);
        const cT=norm(rot(T1,A,th)),cN=reorth(rot(N,A,th),cT);
        /* a side branch starting low in the shade becomes a short dead stub (own random stream, so other trees don't change) */
        const stub=!k.lead&&h0>0&&p[1]<h0*(0.85+0.3*mulberry(hk(q.key,c+1)^0x5ab1e)());
        if(stub)pruned++;
        const cl=q.len*k.lr*Math.exp(d[2]*P.lenNoise),cr=P.contTaper?(k.lead?r1:q.r*k.rr):r1*k.rr;
        Q.push({parent:id,p,T:cT,N:cN,stub,len:stub?Math.min(cl,cr*2.5):cl,r:cr,gen:q.gen+1,key:hk(q.key,c+1),roll:phi,lead:k.lead,main:q.main&&k.lead,ang:Math.acos(clamp(dot(cT,T),-1,1))/D2R,s0:q.s0+q.len});
        spawned++;
      });
    }
    if(!spawned)node.tip=true;
  }
  /* Strahler order (tips 1; +1 where two children share the max), and shoot age in years from the nearest tip */
  for(let i=nodes.length-1;i>=0;i--){const nd=nodes[i];if(!nd.kids.length){nd.ord=1;nd.tage=nd.stub?99:0;continue}   /* a dead stub keeps no wood young */let m=0,c=0,a=99;
    nd.kids.forEach(k=>{const o=nodes[k].ord;if(o>m){m=o;c=1}else if(o===m)c++;a=Math.min(a,nodes[k].tage+1)});nd.ord=c>1?m+1:m;nd.tage=a;}
  segs.forEach(s=>{s.o=nodes[s.id].ord});
  const primaries=nodes.filter(n=>!n.main&&!n.stub&&n.parent>=0&&nodes[n.parent].main).sort((a,b)=>a.gen-b.gen||a.p0[1]-b.p0[1]);
  const M={nodes,segs,dead,pruned,capped,leadR,sR,primaries,D};
  M.fol=foliage(M,P);
  return Object.assign(M,bounds(segs,M.fol));
}

/* Foliage cards: each is a base point, a tip point, a width and a colour.
   Needles: bundles (fascicles) spiral round the youngest shoots at the golden angle; each generation counts as one year of growth.
   k: 0 needle, 1 leaf, 2 bud. */
const NEEDLE_YEARS=[[0.52,0.62,0.22],[0.16,0.31,0.14],[0.11,0.24,0.13],[0.10,0.21,0.13],[0.09,0.19,0.12]];
function foliage(M,P){
  const F=[],planar=P.phyllo==='planar',mode=P.colour,MAXF=160000,cream=j=>hsl(44,70,92-j*14);
  for(const nd of M.nodes){
    if(F.length>MAXF)break;
    if(nd.stub)continue;   /* dead stubs carry no foliage */
    const r=mulberry(nd.key^0x3d1e5a);
    if(P.foliage==='needles'||P.foliage==='mixed')needles:{
      const yr=nd.tage;if(yr>=P.needleYears)break needles;          /* older wood is bare: needles shed after a few years */
      const n=nd.pts.length-1,nb=Math.max(1,Math.round(nd.len*P.needleDens)),az0=r()*6.2832;
      for(let i=0;i<nb;i++){
        const s=0.1+0.9*(i+0.5)/nb,f=s*n,k=Math.min(n-1,Math.floor(f)),u=f-k;
        const pos=add(nd.pts[k],mul(sub(nd.pts[k+1],nd.pts[k]),u)),T=norm(sub(nd.pts[k+1],nd.pts[k]));
        const N0=reorth([0,1,0],T),B0=cross(T,N0),az=az0+i*GA,o=add(mul(N0,Math.cos(az)),mul(B0,Math.sin(az)));
        /* young needles hug the shoot and point forward; older ones open out; all lean a little toward the light */
        const sp=(yr===0?P.needleAngle*0.55:P.needleAngle*(1+0.1*(yr-1)))*D2R*(1+gs(r)*0.12);
        const dir=norm(add(add(mul(T,Math.cos(sp)),mul(o,Math.sin(sp))),[0,0.22-0.08*yr,0]));
        const p1=reorth(T,dir),p2=cross(dir,p1),L0=P.needleLen*(yr===0?0.7*(1-0.4*s*s):1-0.15*s*s);
        const fading=yr===P.needleYears-1&&P.needleYears>=3&&r()<0.18;   /* the oldest year yellows before it drops */
        for(let fz=0;fz<P.fascicle;fz++){
          const ph=fz/P.fascicle*6.2832+az,spl=P.fascicle>1?0.13:0;
          const d=norm(add(dir,add(mul(p1,Math.cos(ph)*spl+gs(r)*0.04),mul(p2,Math.sin(ph)*spl+gs(r)*0.04))));
          const L=L0*Math.exp(gs(r)*0.1),j=r();
          let c;
          if(mode==='gen')c=cream(j);else if(mode==='order')c=hsl(100,38,40+j*14);
          else if(fading)c=[0.60,0.50,0.20];
          else{c=mul(NEEDLE_YEARS[Math.min(yr,4)],0.85+0.3*j);if(P.fascicle>=5)c=lerp3(c,[0.17,0.28,0.31],0.45);}  /* five-needle pines read blue-grey */
          F.push({b:pos,t:add(pos,mul(d,L)),w:0.07,c,k:0,id:nd.id});
        }
      }
      if(nd.tip&&P.buds)for(let b=0;b<3;b++){const d=norm(add(nd.T,[gs(r)*0.18,0.1,gs(r)*0.18])),bl=P.needleLen*0.22*(b?0.65:1);
        F.push({b:nd.p1,t:add(nd.p1,mul(d,bl)),w:0.28*(b?0.7:1),c:mode==='gen'?cream(0.3):[0.68,0.57,0.42],k:2,id:nd.id});}
    }
    if((P.foliage==='leaves'||P.foliage==='mixed')&&nd.tip){
      for(let l=0;l<P.leaves;l++){const o=norm([gs(r),gs(r)*0.5+0.6,gs(r)*(planar?0.15:1)]),base=add(nd.p1,mul(o,P.leafSize*0.4*r())),L=P.leafSize*(0.8+0.4*r()),j=r();
        F.push({b:base,t:add(base,mul(o,L)),w:L*0.55,c:mode==='gen'?cream(j):hsl(92+j*34,36+j*18,22+j*20),k:1,id:nd.id});}
    }
  }
  return F;
}
