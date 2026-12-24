(()=>{
const BASE='#24145c',COL=['#ff2a4f','#ff9a1f','#19d3c5','#8b4dff'];
const cv=document.getElementById('lava'),gl=cv.getContext('webgl',{antialias:false});
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const u={};
if(gl){
 const sh=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(s));return s};
 const pr=gl.createProgram();
 gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
 gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,`
precision highp float;
uniform vec2 res;uniform float t,px;uniform vec3 base,c0,c1,c2,c3;
uniform vec4 D[12];                                  // x, y, radius, stretch
void main(){
  vec2 f=gl_FragCoord.xy/px;
  float W=6.;
  vec2 p=vec2(mix(f.x,(floor(f.x/W)+.5)*W,.25),f.y)/res.y;
  p+=vec2(.012*sin(p.y*9.+t*.5),.010*sin(p.x*11.-t*.4));
  vec4 F=vec4(0.),Y=vec4(0.),N=vec4(0.);             // one field per color: same color fuses
  vec3 halo=vec3(0.);
  for(int i=0;i<12;i++){
    vec4 q=D[i]; if(q.z<=0.) continue;
    float fi=float(i),m=mod(fi,4.);
    vec4 sel=vec4(equal(vec4(m),vec4(0.,1.,2.,3.)));
    vec2 d=(p-q.xy)*vec2(1.+q.w,1.-q.w);
    float an=atan(d.y,d.x+1e-5);
    float r=q.z*(1.+.11*sin(2.*an+t*.7+fi*1.7)+.06*sin(3.*an-t*.9+fi));
    float w=r*r/(dot(d,d)+1e-5);
    F+=sel*w; N+=sel*w*w; Y+=sel*w*w*clamp((p.y-q.y)/r,-1.3,1.3);
    vec3 c=c0*sel.x+c1*sel.y+c2*sel.z+c3*sel.w;
    halo+=(c-base)*.32*pow(smoothstep(.10,1.,w),2.);
  }
  float a=F.x; vec3 k=c0; float ly=Y.x/max(N.x,1e-6), b=max(max(F.y,F.z),F.w);
  if(F.y>a){a=F.y;k=c1;ly=Y.y/max(N.y,1e-6);b=max(max(F.x,F.z),F.w);}
  if(F.z>a){a=F.z;k=c2;ly=Y.z/max(N.z,1e-6);b=max(max(F.x,F.y),F.w);}
  if(F.w>a){a=F.w;k=c3;ly=Y.w/max(N.w,1e-6);b=max(max(F.x,F.y),F.z);}
  float ratio=a/max(b,1e-4);
  float body=smoothstep(.90,1.08,a)*smoothstep(1.0,1.16,ratio);   // thin seam between colors
  // 1. lamp underneath: light at the bottom, dark at the top
  float v=smoothstep(-.9,.9,ly);
  vec3 lit=mix(mix(k,vec3(1.,.97,.9),.46),k*.72,v);
  lit=mix(lit,k,.25*(1.-abs(v*2.-1.)));
  // 2. relief: dark heart, light towards the edge (including where two drops press)
  float rho=clamp(1./sqrt(max(a,1e-4)),0.,1.);
  float edge=max(rho,1.-smoothstep(1.0,2.4,ratio));
  float rim=smoothstep(.15,1.,edge);
  lit*=mix(.70,1.10,rim);
  lit+=.16*pow(rim,4.)*(1.-.6*v);
  vec3 col=mix(base+halo,lit,body);
  float u=fract(f.x/W);
  col*=.50+.60*pow(sin(u*3.14159),.7);
  gl_FragColor=vec4(col,1.);
}`));
 gl.linkProgram(pr);gl.useProgram(pr);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const a=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 ['res','t','px','base','c0','c1','c2','c3','D'].forEach(k=>u[k]=gl.getUniformLocation(pr,k));
}
let W0=0,H0=0;
function size(){if(innerWidth===W0&&Math.abs(innerHeight-H0)<160)return;W0=innerWidth;H0=innerHeight;const d=Math.min(1.5,devicePixelRatio||1);cv.width=innerWidth*d;cv.height=innerHeight*d;if(!drops.length||Math.abs(A-innerWidth/innerHeight)>.3)seed();if(gl){gl.viewport(0,0,cv.width,cv.height);gl.uniform2f(u.res,W0,H0);gl.uniform1f(u.px,d)}draw()}
const SEED=(Date.now()/1000)%10000;                // new lamp at every visit
let time=12+SEED%600;
const data=new Float32Array(48);let drops=[],A=.5;
const rnd=i=>{const v=Math.sin(i*127.1+311.7+SEED)*43758.5453;return v-Math.floor(v)};
function seed(){
  A=innerWidth/innerHeight;const n=A>1?11:7,cols=A>1?4:2,rows=Math.ceil(n/cols);
  drops=Array.from({length:n},(_,i)=>({x:A*((i%cols)+.3+.4*rnd(i))/cols,y:(Math.floor(i/cols)+.3+.4*rnd(i+20))/rows,vx:0,vy:0,
    r:.066+.050*rnd(i+40),ph:((Math.floor(i/cols)+(i%cols)/cols)/rows)*6.283+.5*rnd(i+60),sp:.09+.08*rnd(i+80),home:A*((i%cols)+.5)/cols}));
  for(let k=0;k<400;k++)step(1/30);
}
function step(dt){
  time+=dt;
  for(const d of drops){
    const ty=.5+.60*Math.sin(time*.17+d.ph+.4*Math.sin(time*d.sp)),tx=d.home+A*.34*Math.sin(time*d.sp+d.ph*2);
    d.vy+=(ty-d.y)*.45*dt;d.vx+=(tx-d.x)*.30*dt;
  }
  for(let i=0;i<drops.length;i++)for(let j=i+1;j<drops.length;j++){
    if(i%4===j%4)continue;                          // same color: free to fuse
    const p=drops[i],q=drops[j],dx=q.x-p.x,dy=q.y-p.y,l=Math.hypot(dx,dy)||1e-4,min=(p.r+q.r)*1.04;
    if(l<min){
      const k=(min-l)/l*5*dt;p.vx-=dx*k;p.vy-=dy*k;q.vx+=dx*k;q.vy+=dy*k;
      const nx=dx/l,ny=dy/l,vn=(q.vx-p.vx)*nx+(q.vy-p.vy)*ny;
      if(vn<0){const im=vn*Math.min(1,(min-l)/min*6)*3*dt;p.vx+=im*nx;p.vy+=im*ny;q.vx-=im*nx;q.vy-=im*ny}
    }
  }
  for(const d of drops){
    const damp=Math.exp(-1.6*dt);d.vx*=damp;d.vy*=damp;d.x+=d.vx*dt;d.y+=d.vy*dt;
    // rigid floor and ceiling: stiff push back, and the drop spreads out sideways
    const M=.045,lo=d.r*.82-M,hi=1+M-d.r*.82,pen=Math.max(0,lo-d.y,d.y-hi);
    if(d.y<lo){d.vy+=(lo-d.y)*26*dt;d.vy*=Math.exp(-2.5*dt)}
    if(d.y>hi){d.vy-=(d.y-hi)*26*dt;d.vy*=Math.exp(-2.5*dt)}
    d.y=Math.max(d.r*.62-M,Math.min(1+M-d.r*.62,d.y));
    const near=Math.max(0,1-Math.min(d.y-(d.r*.62-M),1+M-d.r*.62-d.y)/(d.r*.7));
    const goal=Math.max(-.18,Math.min(.18,(Math.abs(d.vy)-Math.abs(d.vx))*3))*(1-near)-.30*near;d.s=(d.s||0)+(goal-(d.s||0))*(1-Math.exp(-2.5*dt));
    if(d.x<d.r*.5)d.vx+=(d.r*.5-d.x)*4*dt;if(d.x>A-d.r*.5)d.vx-=(d.x-A+d.r*.5)*4*dt;
  }
}
function draw(){
  if(!gl)return;data.fill(0);
  drops.forEach((d,i)=>data.set([d.x,d.y,d.r,d.s||0],i*4));
  gl.uniform4fv(u.D,data);gl.uniform1f(u.t,time);gl.drawArrays(gl.TRIANGLES,0,3);
}
if(gl){gl.uniform3fv(u.base,rgb(BASE));COL.forEach((c,k)=>gl.uniform3fv(u['c'+k],rgb(c)))}
addEventListener('resize',size);size();
const still=matchMedia('(prefers-reduced-motion:reduce)').matches,page=document.getElementById('v-accueil');
let raf=0,last=0;
const loop=ts=>{if(last)step(Math.min(.05,(ts-last)/1000));last=ts;draw();raf=requestAnimationFrame(loop)};
function sync(){
  const on=!page.hidden&&!still;
  if(on&&!raf){last=0;raf=requestAnimationFrame(loop)}
  if(!on&&raf){cancelAnimationFrame(raf);raf=0}
  if(!page.hidden)draw();
}
new MutationObserver(sync).observe(page,{attributes:true,attributeFilter:['hidden']});sync();
})();


/* tap anywhere: the subtitle drops into the three choices */
(()=>{
const page=document.getElementById('v-accueil'),go=page.querySelector('.go');
page.addEventListener('click',e=>{
  if(page.classList.contains('open')||e.target.closest('a'))return;
  page.classList.add('open');go.setAttribute('aria-expanded','true');
  window.dispatchEvent(new CustomEvent('regles',{detail:true}));    // the rules, unless ticked away
});
})();


/* the rules: on the first tap of the welcome scene, or from the ? on the welcome scene */
(()=>{
const box=document.getElementById('rules'),ok=document.getElementById('rulesOk'),aide=document.getElementById('aide'),never=document.getElementById('rulesNever'),no=document.getElementById('rulesNo');
const KEY='color-hunt-regles-vues';
const skip=()=>{try{return localStorage.getItem(KEY)==='1'}catch(e){return false}};
no.addEventListener('change',()=>{try{no.checked?localStorage.setItem(KEY,'1'):localStorage.removeItem(KEY)}catch(e){}});
const show=c=>{
  never.hidden=!c;no.checked=skip();           // the ? button always shows the rules
  box.classList.add('open');box.setAttribute('aria-hidden','false');
};
const hide=()=>{box.classList.remove('open');box.setAttribute('aria-hidden','true')};
aide.addEventListener('click',e=>{e.stopPropagation();show(null)});
window.addEventListener('regles',e=>{if(!skip())show(e.detail)});
window.addEventListener('hashchange',hide);
ok.addEventListener('click',hide);
box.addEventListener('click',e=>{if(e.target===box)hide()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});
})();
