/* ---------- WebGL renderer: instanced bark tubes and instanced foliage ribbons ---------- */
const BARK_VS=`#version 300 es
layout(location=0) in vec2 aR;
layout(location=1) in vec3 iA;layout(location=2) in vec3 iB;layout(location=3) in vec2 iR;layout(location=4) in vec3 iC;layout(location=5) in vec2 iS;layout(location=6) in float iX;layout(location=7) in float iH;
uniform mat4 uVP;uniform vec3 uL;uniform float uFlat,uGy,uExt;
out vec3 vN,vC;out vec2 vUV;out float vX,vH;flat out float vCells;
void main(){
  vec3 d=iB-iA;float len=length(d);vec3 T=len>1e-6?d/len:vec3(0.0,1.0,0.0);
  vec3 up=abs(T.y)<0.99?vec3(0.0,1.0,0.0):vec3(1.0,0.0,0.0);
  vec3 N=normalize(cross(T,up)),B=cross(T,N);
  float a=aR.x*6.2831853;vec3 n=N*cos(a)+B*sin(a);
  float r=mix(iR.x,iR.y,aR.y);
  vec3 p=mix(iA-T*iR.x*uExt,iB+T*iR.y*uExt,aR.y)+n*r;     /* without domes, ends overlap so bends show no gaps */
  if(uFlat>0.5){p-=uL*((p.y-uGy)/uL.y);p.y=uGy+0.01;}
  vN=n;vC=iC;vX=iX;vH=iH;
  vCells=max(3.0,floor(6.2831853*iR.x/1.1+0.5));             /* whole bark plates round the stem, so the seam tiles */
  vUV=vec2(aR.x,mix(iS.x,iS.y,aR.y));
  gl_Position=uVP*vec4(p,1.0);
}`;
const BARK_FS=`#version 300 es
precision highp float;
in vec3 vN,vC;in vec2 vUV;in float vX,vH;flat in float vCells;
uniform vec3 uL,uSky,uGnd,uHl;uniform vec4 uShadow;uniform float uFlat,uTexOn,uReview,uKind;
out vec4 o;
vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
float edge(vec2 p,float per){vec2 i=floor(p),f=fract(p);float d1=9.0,d2=9.0;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y)),c=i+g;c.x=mod(c.x,per);vec2 q=g+0.15+0.7*h2(c)-f;float d=dot(q,q);if(d<d1){d2=d1;d1=d;}else if(d<d2){d2=d;}}
  return sqrt(d2)-sqrt(d1);}
float cellId(vec2 p,float per){vec2 i=floor(p),f=fract(p);float d1=9.0,id=0.0;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y)),c=i+g;c.x=mod(c.x,per);vec2 q=g+0.15+0.7*h2(c)-f;float d=dot(q,q);if(d<d1){d1=d;id=h2(c+17.0).x;}}
  return id;}
float vnp(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);float x0=mod(i.x,per),x1=mod(i.x+1.0,per);
  return mix(mix(h2(vec2(x0,i.y)).x,h2(vec2(x1,i.y)).x,f.x),mix(h2(vec2(x0,i.y+1.0)).x,h2(vec2(x1,i.y+1.0)).x,f.x),f.y);}
/* a short horizontal mark centred in each grid cell, present in about (1-keep) of the cells */
float dash(vec2 p,float keep,float w,float h){vec2 i=floor(p),f=fract(p);vec2 r=h2(i);
  return step(keep,r.x)*(1.0-smoothstep(h,h*1.8,abs(f.y-0.5-(r.y-0.5)*0.5)))*(1.0-smoothstep(w,w+0.12,abs(f.x-0.5)));}
void main(){
  if(uFlat>0.5){o=uShadow;return;}
  vec3 n=normalize(vN);
  int kind=int(uKind+0.5);float U=vUV.x*vCells,S=vUV.y;
  float e=edge(vec2(vUV.x*vCells,vUV.y/2.6),vCells);       /* Voronoi plates, taller than wide, with dark furrows between */
  float fur=1.0-smoothstep(0.02,0.22,e);
  float gr=h2(floor(vec2(vUV.x*vCells*5.0,vUV.y*4.0))).x;
  float tx=vX*uTexOn;
  vec3 base=uReview>0.5?vec3(0.86,0.80,0.72):vC;   /* review: pale clay, so form and steps read clearly */
  vec3 c=base*mix(1.0,mix(1.15,0.32,fur)*(0.9+0.2*gr),tx);
  c+=tx*(1.0-fur)*vec3(0.035,0.012,0.0);
  if(kind==2){          /* birch: chalk white, dark horizontal lenticel dashes, black fissured base */
    float low=1.0-smoothstep(5.0,20.0,S),fis=(1.0-smoothstep(0.02,0.15,edge(vec2(U,S/2.0),vCells)))*low;
    float ds=dash(vec2(U*1.2,S*1.3),0.4,0.36,0.045);
    c=base*(1.0-0.72*ds*tx)*(1.0-0.85*fis*tx);c=mix(c,c*vec3(0.5,0.48,0.46),low*0.55*tx);
  }else if(kind==3){    /* oak: long deep vertical ridges */
    float ro=1.0-smoothstep(0.02,0.3,edge(vec2(U*1.6,S/7.0),vCells*1.6));
    c=base*mix(1.0,mix(1.12,0.25,ro)*(0.88+0.24*gr),tx);
  }else if(kind==4){    /* beech: smooth silver-grey, faint large mottling */
    c=base*mix(1.0,0.9+0.2*vnp(vec2(U,S/3.0),vCells),tx);
  }else if(kind==5){    /* cherry: red-brown with pale horizontal lenticel bands */
    float b=dash(vec2(U*1.0,S*0.9),0.3,0.38,0.04);
    c=mix(base*mix(1.0,0.92+0.12*gr,tx),vec3(0.66,0.52,0.42),b*tx*0.85);
  }else if(kind==6){    /* plane tree: patches of cream, olive and grey with soft edges */
    vec2 q=vec2(U,S/1.8);float id=cellId(q,vCells),pe=edge(q,vCells);
    vec3 pal=id<0.33?vec3(0.86,0.83,0.67):id<0.66?vec3(0.56,0.56,0.39):vec3(0.64,0.64,0.6);
    c=mix(base,pal,tx*0.9)*(1.0-0.18*(1.0-smoothstep(0.0,0.12,pe))*tx);
  }
  float df=max(dot(n,uL),0.0);
  c*=uReview>0.5?mix(uGnd,uSky,n.y*0.5+0.5)*0.45+df*1.05:mix(uGnd,uSky,n.y*0.5+0.5)*0.7+df*vec3(1.0,0.95,0.86)*0.95;
  if(kind==5)c+=tx*0.12*pow(df,8.0);   /* cherry sheen */
  if(vH>0.5)c=mix(c,uHl*(0.45+0.7*df),0.8);
  o=vec4(c,1.0);
}`;
const DOME_VS=`#version 300 es
layout(location=0) in vec4 aS;
layout(location=1) in vec3 iP;layout(location=2) in vec3 iT;layout(location=3) in float iR;layout(location=4) in vec3 iC;layout(location=5) in float iS;layout(location=6) in float iX;layout(location=7) in float iH;
uniform mat4 uVP;uniform vec3 uL;uniform float uFlat,uGy;
out vec3 vN,vC;out vec2 vUV;out float vX,vH;flat out float vCells;
void main(){
  vec3 T=normalize(iT+1e-6),up=abs(T.y)<0.99?vec3(0.0,1.0,0.0):vec3(1.0,0.0,0.0);
  vec3 N=normalize(cross(T,up)),B=cross(T,N),n=N*aS.x+B*aS.y+T*aS.z;   /* same frame as the tube, so bark plates carry on */
  vec3 p=iP+n*iR*0.992;                                                 /* just inside the tube wall: no z-fighting */
  if(uFlat>0.5){p-=uL*((p.y-uGy)/uL.y);p.y=uGy+0.01;}
  vN=n;vC=iC;vX=iX;vH=iH;vCells=max(3.0,floor(6.2831853*iR/1.1+0.5));
  vUV=vec2(aS.w,iS+aS.z*iR);
  gl_Position=uVP*vec4(p,1.0);
}`;
const FOL_VS=`#version 300 es
layout(location=0) in vec2 aQ;
layout(location=1) in vec3 iP;layout(location=2) in vec3 iT;layout(location=3) in float iW;layout(location=4) in vec3 iC;layout(location=5) in float iK;layout(location=6) in float iH;
uniform mat4 uVP;uniform vec2 uHalf;uniform float uPx,uMin,uFlat,uGy;uniform vec3 uL;
out vec3 vC;out float vT,vS,vK,vH,vLit;
void main(){
  vec3 b=iP,t=iT,dir=normalize(t-b+1e-6);
  if(uFlat>0.5){b-=uL*((b.y-uGy)/uL.y);t-=uL*((t.y-uGy)/uL.y);b.y=uGy+0.02;t.y=uGy+0.02;}
  vec4 cb=uVP*vec4(b,1.0),ct=uVP*vec4(t,1.0),c=mix(cb,ct,aQ.x);
  vec2 d=(ct.xy/ct.w-cb.xy/cb.w)*uHalf;float dl=length(d);
  vec2 pp=dl>1e-4?vec2(-d.y,d.x)/dl:vec2(1.0,0.0);
  float x=aQ.x,prof=iK<0.5?(1.0-0.75*x):iK<1.5?(pow(sin(3.14159*x),0.7)*0.95+0.05):(1.0-0.5*x*x);
  float hw=max(iW*uPx/c.w*0.5,uMin)*prof;                    /* never thinner than about one pixel */
  c.xy+=pp*aQ.y*hw/uHalf*c.w;
  vC=iC;vT=x;vS=aQ.y;vK=iK;vH=iH;
  float ld=dot(dir,uL);vLit=sqrt(max(0.0,1.0-ld*ld))*(0.78+0.22*(dir.y*0.5+0.5));
  gl_Position=c;
}`;
const FOL_FS=`#version 300 es
precision highp float;
in vec3 vC;in float vT,vS,vK,vH,vLit;
uniform vec4 uShadow;uniform float uFlat,uReview;uniform vec3 uHl;
out vec4 o;
void main(){
  if(uFlat>0.5){o=uShadow;return;}
  vec3 c=uReview>0.5?(vK>1.5?vec3(0.95,0.75,0.25):vec3(0.30,0.72,0.22)):vC;
  if(vK<0.5){c*=mix(0.8,1.12,vT);c=mix(c,c*vec3(1.15,1.1,0.8)+0.03,smoothstep(0.88,1.0,vT));}   /* pale base, lighter dry tip */
  else if(vK<1.5&&abs(vS)<0.1)c*=1.15;
  c*=(0.45+0.75*vLit)*(1.0-0.2*abs(vS));
  if(vH>0.5)c=mix(c,uHl,0.75);
  o=vec4(c,1.0);
}`;
const G_VS=`#version 300 es
layout(location=0) in vec2 aG;uniform mat4 uVP;uniform vec4 uDisc;
void main(){gl_Position=uVP*vec4(uDisc.x+aG.x*uDisc.z,uDisc.w,uDisc.y+aG.y*uDisc.z,1.0);}`;
const G_FS=`#version 300 es
precision mediump float;uniform vec3 uCol;out vec4 o;void main(){o=vec4(uCol,1.0);}`;
