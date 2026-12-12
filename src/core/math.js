const PHI=(1+Math.sqrt(5))/2,GA=2*Math.PI/(PHI*PHI),D2R=Math.PI/180;
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const vlen=a=>Math.hypot(a[0],a[1],a[2]),norm=a=>{const l=vlen(a)||1;return[a[0]/l,a[1]/l,a[2]/l]},clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
function hsl(h,s,l){s/=100;l/=100;const a=s*Math.min(l,1-l),f=n=>{const k=(n+h/30)%12;return l-a*Math.max(-1,Math.min(k-3,9-k,1))};return[f(0),f(8),f(4)]}
function mulberry(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}}
/* child key from parent key: every branch gets its own random stream, keyed by its path in the tree */
function hk(a,b){let h=(Math.imul(a>>>0,0x9e3779b1)^Math.imul((b+0x632be5ab)>>>0,0x85ebca77))>>>0;h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16;return h>>>0}
const gs=r=>(r()+r()+r()-1.5)*2;                       /* near-Gaussian, sd 1 */
function rot(v,k,a){const c=Math.cos(a),s=Math.sin(a),d=dot(k,v)*(1-c),x=cross(k,v);return[v[0]*c+x[0]*s+k[0]*d,v[1]*c+x[1]*s+k[1]*d,v[2]*c+x[2]*s+k[2]*d]}
function reorth(N,T){let n=sub(N,mul(T,dot(N,T)));if(vlen(n)<1e-6)n=cross(T,Math.abs(T[0])<0.9?[1,0,0]:[0,0,1]);return norm(n)}
function bounds(segs,fol){
  const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9],eat=p=>{for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i])}};
  segs.forEach(s=>{eat(s.a);eat(s.b)});fol.forEach(f=>eat(f.t));
  const c=mul(add(lo,hi),0.5);let R=1;segs.forEach(s=>{R=Math.max(R,vlen(sub(s.b,c)),vlen(sub(s.a,c)))});fol.forEach(f=>{R=Math.max(R,vlen(sub(f.t,c)))});
  return{center:c,R:R*1.04,gy:Math.min(lo[1],0),top:hi[1]};
}
