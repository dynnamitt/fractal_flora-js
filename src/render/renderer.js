/* ---------- WebGL renderer: instanced bark tubes and instanced foliage ribbons ---------- */
function persp(fy,asp,n,f){const t=1/Math.tan(fy/2),nf=1/(n-f);return[t/asp,0,0,0,0,t,0,0,0,0,(f+n)*nf,-1,0,0,2*f*n*nf,0]}
function ortho(hw,hh,n,f){return[1/hw,0,0,0,0,1/hh,0,0,0,0,-2/(f-n),0,0,0,-(f+n)/(f-n),1]}
function lookAt(e,c,u){const z=norm(sub(e,c)),x=norm(cross(u,z)),y=cross(z,x);return[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1]}
function mm(a,b){const o=new Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s}return o}
const LIGHT=norm([-0.5,0.75,0.55]);

function makeRenderer(canvas){
  const gl=canvas.getContext('webgl2',{antialias:true,stencil:true,alpha:false});
  if(!gl)return null;
  const sh=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s};
  const prog=(vs,fs)=>{const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,vs));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));const U={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);
    for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i);U[a.name]=gl.getUniformLocation(p,a.name)}return{p,U}};
  const PB=prog(BARK_VS,BARK_FS),PD=prog(DOME_VS,BARK_FS),PF=prog(FOL_VS,FOL_FS),PG=prog(G_VS,G_FS);
  const vbuf=(data,target=gl.ARRAY_BUFFER)=>{const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b};
  const inst=(loc,size,stride,off)=>{gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,stride,off);gl.vertexAttribDivisor(loc,1)};
  /* bark: one 10-sided open cylinder, instanced per segment */
  let S=10,nDI=0;const ringB=gl.createBuffer(),ringE=gl.createBuffer(),sphB=gl.createBuffer(),sphE=gl.createBuffer();
  const vaoD=gl.createVertexArray(),vaoB=gl.createVertexArray();gl.bindVertexArray(vaoB);
  function setSides(n){   /* rebuild the one cylinder that every bark instance shares */
    S=n;const ring=[],idx=[];for(let v=0;v<2;v++)for(let k=0;k<=S;k++)ring.push(k/S,v);
    for(let k=0;k<S;k++){const a=k,b=k+1,c=S+1+k,d=S+2+k;idx.push(a,c,b,b,c,d)}
    gl.bindVertexArray(vaoB);gl.bindBuffer(gl.ARRAY_BUFFER,ringB);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(ring),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ringE);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx),gl.STATIC_DRAW);
    /* joint dome: a low sphere with the same number of sides, seam column duplicated so bark UVs don't smear */
    const ST=Math.max(4,Math.round(S*0.6)),sv=[],si=[];
    for(let i=0;i<=ST;i++){const th=Math.PI*i/ST;for(let k=0;k<=S;k++){const ph=2*Math.PI*k/S;sv.push(Math.cos(ph)*Math.sin(th),Math.sin(ph)*Math.sin(th),Math.cos(th),k/S)}}
    for(let i=0;i<ST;i++)for(let k=0;k<S;k++){const a=i*(S+1)+k,b=a+1,c=a+S+1,d=c+1;si.push(a,c,b,b,c,d)}
    gl.bindVertexArray(vaoD);gl.bindBuffer(gl.ARRAY_BUFFER,sphB);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(sv),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,sphE);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(si),gl.STATIC_DRAW);nDI=si.length;
    gl.bindVertexArray(null);
  }
  setSides(10);gl.bindVertexArray(vaoB);
  const ibB=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,ibB);const sb=14*4;
  inst(1,3,sb,0);inst(2,3,sb,12);inst(3,2,sb,24);inst(4,3,sb,32);inst(5,2,sb,44);inst(6,1,sb,52);
  const hbB=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,hbB);inst(7,1,4,0);
  gl.bindVertexArray(vaoD);const ibD=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,ibD);const sd=12*4;
  inst(1,3,sd,0);inst(2,3,sd,12);inst(3,1,sd,24);inst(4,3,sd,28);inst(5,1,sd,40);inst(6,1,sd,44);
  gl.bindBuffer(gl.ARRAY_BUFFER,hbB);inst(7,1,4,0);   /* one dome per segment end, so the highlight buffer is shared */
  /* foliage: a 10-vertex strip, expanded in screen space so needles stay crisp at any zoom */
  const rib=[];for(let i=0;i<=4;i++)rib.push(i/4,-1,i/4,1);
  const vaoF=gl.createVertexArray();gl.bindVertexArray(vaoF);
  vbuf(new Float32Array(rib));gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const ibF=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,ibF);const sf=11*4;
  inst(1,3,sf,0);inst(2,3,sf,12);inst(3,1,sf,24);inst(4,3,sf,28);inst(5,1,sf,40);
  const hbF=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,hbF);inst(6,1,4,0);
  const disc=[0,0];for(let i=0;i<=48;i++){const a=i/48*6.2832;disc.push(Math.cos(a),Math.sin(a))}
  const vaoG=gl.createVertexArray();gl.bindVertexArray(vaoG);vbuf(new Float32Array(disc));gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  gl.bindVertexArray(null);
  let scene=null,nB=0,nF=0;
  function setHl(set){
    if(!scene)return;const hb=new Float32Array(nB),hf=new Float32Array(nF);
    if(set){scene.segs.forEach((s,i)=>{if(set.has(s.id))hb[i]=1});scene.fol.forEach((f,i)=>{if(set.has(f.id))hf[i]=1});}
    gl.bindBuffer(gl.ARRAY_BUFFER,hbB);gl.bufferData(gl.ARRAY_BUFFER,hb,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,hbF);gl.bufferData(gl.ARRAY_BUFFER,hf,gl.DYNAMIC_DRAW);
  }
  function upload(sc,colourOf,texOf){
    scene=sc;nB=sc?sc.segs.length:0;nF=sc?sc.fol.length:0;if(!sc)return;
    const B=new Float32Array(nB*14);sc.segs.forEach((s,i)=>{const c=colourOf(s,sc.D),o=i*14;B.set(s.a,o);B.set(s.b,o+3);B[o+6]=s.ra;B[o+7]=s.rb;B.set(c,o+8);B[o+11]=s.sa;B[o+12]=s.sb;B[o+13]=texOf(s)});
    const Dm=new Float32Array(nB*12);sc.segs.forEach((s,i)=>{const o=i*12;Dm.set(s.b,o);Dm.set(norm(sub(s.b,s.a)),o+3);Dm[o+6]=s.rb;Dm.set(B.subarray(i*14+8,i*14+11),o+7);Dm[o+10]=s.sb;Dm[o+11]=B[i*14+13]});
    gl.bindBuffer(gl.ARRAY_BUFFER,ibD);gl.bufferData(gl.ARRAY_BUFFER,Dm,gl.STATIC_DRAW);
    const F=new Float32Array(nF*11);sc.fol.forEach((f,i)=>{const o=i*11;F.set(f.b,o);F.set(f.t,o+3);F[o+6]=f.w;F.set(f.c,o+7);F[o+10]=f.k});
    gl.bindBuffer(gl.ARRAY_BUFFER,ibB);gl.bufferData(gl.ARRAY_BUFFER,B,gl.STATIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,ibF);gl.bufferData(gl.ARRAY_BUFFER,F,gl.STATIC_DRAW);
    setHl(null);
  }
  function draw(cam,th,opt){
    const dpr=Math.min(2,devicePixelRatio||1),W=Math.max(1,Math.round(canvas.clientWidth*dpr)),H=Math.max(1,Math.round(canvas.clientHeight*dpr));
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    gl.viewport(0,0,W,H);gl.clearColor(th.bg[0],th.bg[1],th.bg[2],1);gl.clearStencil(0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
    if(!scene||!nB)return;
    const C=scene.center,R=scene.R,asp=W/H,fit=Math.max(1,1/asp);let Pm,dist;
    if(opt.persp<0.03){dist=R*3;const hh=R*fit/cam.zoom;Pm=ortho(hh*asp,hh,0.1,R*6+1)}
    else{const fov=(8+42*opt.persp)*D2R;dist=R*fit/Math.sin(fov/2);Pm=persp(2*Math.atan(Math.tan(fov/2)/cam.zoom),asp,Math.max(0.05,dist-R*2.5),dist+R*2.5)}
    const e=[C[0]+dist*Math.sin(cam.yaw)*Math.cos(cam.pitch),C[1]+dist*Math.sin(cam.pitch),C[2]+dist*Math.cos(cam.yaw)*Math.cos(cam.pitch)];
    const VP=new Float32Array(mm(Pm,lookAt(e,C,[0,1,0]))),gy=scene.gy;
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
    gl.useProgram(PG.p);gl.uniformMatrix4fv(PG.U.uVP,false,VP);gl.uniform4f(PG.U.uDisc,0,0,R*0.55,gy);gl.uniform3fv(PG.U.uCol,th.ground);
    gl.bindVertexArray(vaoG);gl.drawArrays(gl.TRIANGLE_FAN,0,50);
    const common=(Pp,flat)=>{gl.useProgram(Pp.p);gl.uniformMatrix4fv(Pp.U.uVP,false,VP);gl.uniform3fv(Pp.U.uL,LIGHT);gl.uniform1f(Pp.U.uFlat,flat);gl.uniform1f(Pp.U.uGy,gy);
      gl.uniform4fv(Pp.U.uShadow,th.shadow);gl.uniform3fv(Pp.U.uHl,th.hl);gl.uniform1f(Pp.U.uReview,opt.review?1:0);};
    const bark=flat=>{common(PB,flat);gl.uniform3fv(PB.U.uSky,th.sky);gl.uniform3fv(PB.U.uGnd,th.gnd);gl.uniform1f(PB.U.uTexOn,opt.barkMap?1:0);gl.uniform1f(PB.U.uKind,opt.barkKind||0);gl.uniform1f(PB.U.uExt,opt.domes?0:0.45);
      gl.bindVertexArray(vaoB);gl.drawElementsInstanced(gl.TRIANGLES,S*6,gl.UNSIGNED_SHORT,0,nB);
      if(opt.domes){common(PD,flat);gl.uniform3fv(PD.U.uSky,th.sky);gl.uniform3fv(PD.U.uGnd,th.gnd);gl.uniform1f(PD.U.uTexOn,opt.barkMap?1:0);gl.uniform1f(PD.U.uKind,opt.barkKind||0);
        gl.bindVertexArray(vaoD);gl.drawElementsInstanced(gl.TRIANGLES,nDI,gl.UNSIGNED_SHORT,0,nB);}};
    const fol=flat=>{if(!nF||!opt.foliage)return;common(PF,flat);gl.uniform2f(PF.U.uHalf,W/2,H/2);gl.uniform1f(PF.U.uPx,Pm[5]*H/2);gl.uniform1f(PF.U.uMin,0.5*dpr);gl.bindVertexArray(vaoF);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,10,nF)};
    if(opt.shadow){   /* sun shadow squashed onto the ground; the stencil keeps overlaps from stacking darker */
      gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.EQUAL,0,0xff);gl.stencilOp(gl.KEEP,gl.KEEP,gl.INCR);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);bark(1);fol(1);gl.disable(gl.BLEND);gl.disable(gl.STENCIL_TEST);
    }
    gl.enable(gl.DEPTH_TEST);gl.depthMask(true);bark(0);fol(0);
    gl.bindVertexArray(null);
  }
  return{upload,setHl,draw,setSides,get has(){return!!scene}};
}
