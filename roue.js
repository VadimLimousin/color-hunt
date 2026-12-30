/* roue : on lance, elle ralentit, la couleur sous le repère est la couleur à chasser */
(()=>{
const W=(name,list,extra)=>({name,cols:list.split(',').map(e=>e.split(':')),...extra});
const WHEELS=[
  W('Couleurs','Rouge:#e5383b,Corail:#ff6f59,Orange:#fb8500,Ambre:#ffb000,Jaune:#ffd60a,Vert anis:#9ecb2d,Vert:#34a853,Turquoise:#14b8a6,Bleu:#1e6fe8,Indigo:#4b45c6,Violet:#8b3fd1,Rose:#f7559a'),
  W('Neutres et métaux','Noir:#161616,Anthracite:#4a4a4a,Gris:#8c8c8c,Gris clair:#c9c9c9,Blanc:#ffffff,Crème:#f3e9d2,Beige:#d8bf98,Marron:#7a4a2b,Bronze:#a9713f,Cuivre:#b87333,Or:#d4af37,Argent:#bcc3cc',{shiny:['Bronze','Cuivre','Or','Argent']}),
  W('Nature','Olive:#6b7f3a,Sapin:#2f5d3a,Sauge:#8fa98a,Sable:#c2a878,Terre cuite:#b5562f,Acajou:#7b3f2a,Écorce:#5c4433,Galet:#a7a29a,Brume:#6f8fa6,Océan:#24506b,Ocre:#e2b04a,Lin:#efe6d0'),
  W('Textures','Béton:#9d9d97,Bois:#b07d4a,Feuilles:#2e7d43,Carreaux:#8a8a8a,Reflets:#6fa9dd,Briques:#a8432f,Vagues:#2a8fa3,Tissus:#3a5e8c,Métallique:#a4a29c,Pois:#d8434e,Fleurs:#2f5d3a,Rayures:#24506b',{art:'textures.jpg'})
];
const N=12,STEP=360/N,$=id=>document.getElementById(id);
let wi=0;try{const k=+localStorage.getItem('chg-roue');if(WHEELS[k])wi=k}catch(e){}
let COLS=WHEELS[wi].cols;
const art=new Image();
const scene=$('v-roue'),disc=$('disc'),cv=$('roueCv'),spinBtn=$('spin'),out=$('tirage'),take=$('take'),hub=$('hub'),box=disc.parentNode;
let angle=0,anim=0,drawn=0,chosen=null,drag=null;
function draw(){
  const S=Math.round(disc.clientWidth*Math.min(2,devicePixelRatio||1));if(!S||S===drawn)return;drawn=S;
  cv.width=cv.height=S;const x=cv.getContext('2d'),R=S/2,w=WHEELS[wi];
  if(w.art){
    if(!art.src){art.onload=()=>{drawn=0;draw()};art.src=w.art}
    if(art.complete&&art.naturalWidth){x.save();x.beginPath();x.arc(R,R,R,0,7);x.clip();x.translate(R,R);x.rotate(Math.PI/12);x.drawImage(art,-R,-R,S,S);x.restore()}
  }
  COLS.forEach(([name,c],i)=>{
    const a=i*STEP*Math.PI/180,b=(i+1)*STEP*Math.PI/180,m=(a+b)/2;
    x.beginPath();x.moveTo(R,R);x.arc(R,R,R,a,b);x.closePath();
    if(!w.art){
      let g;
      if(w.shiny&&w.shiny.includes(name)){
        const px=Math.cos(m+.9)*R*.24,py=Math.sin(m+.9)*R*.24,cx=R+Math.cos(m)*R*.65,cy=R+Math.sin(m)*R*.65;
        g=x.createLinearGradient(cx-px,cy-py,cx+px,cy+py);
        g.addColorStop(0,c);g.addColorStop(.3,c);g.addColorStop(.5,'#fff6dc');g.addColorStop(.7,c);g.addColorStop(1,c);
      }else{
        g=x.createRadialGradient(R,R,R*.1,R,R,R);g.addColorStop(0,c+'b0');g.addColorStop(.75,c+'f0');g.addColorStop(1,c);
      }
      x.fillStyle=g;x.fill();
    }
    x.strokeStyle='rgba(255,255,255,.6)';x.lineWidth=Math.max(1,S/420);x.stroke();
  });
}
const paint=()=>cv.style.transform=`rotate(${angle}deg)`;
const under=()=>COLS[Math.floor((((270-angle)%360)+360)%360/STEP)];
function word(t){
  if(hub.textContent===t)return;const first=!hub.textContent;hub.textContent=t;
  if(!first)hub.animate([{color:'transparent'},{color:'#24145c'}],{duration:450,easing:'ease'});
}
function show(c){
  chosen=c;out.textContent=c?c[0]:'';word(c?'Relance':'Lance');scene.style.setProperty('--pick',c?c[1]:'transparent');
  scene.classList.toggle('done',!!c);spinBtn.disabled=!!c; // once drawn, the name no longer spins
}
function spin(dir=1,power=1){
  if(anim||sliding)return;show(null);out.textContent='…';scene.classList.add('spinning');
  const from=angle,delta=dir*(360*Math.round(3+2*power)+Math.random()*360);
  const dur=matchMedia('(prefers-reduced-motion:reduce)').matches?300:3600+900*power,t0=performance.now();
  const frame=now=>{
    const k=Math.min(1,(now-t0)/dur);angle=from+delta*(1-Math.pow(1-k,4));paint();
    if(k<1)anim=requestAnimationFrame(frame);else{anim=0;scene.classList.remove('spinning');show(under());if(navigator.vibrate)try{navigator.vibrate(15)}catch(e){}}
  };
  anim=requestAnimationFrame(frame);
}
const at=e=>{const r=disc.getBoundingClientRect();return Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)*180/Math.PI};
/* finger: the wheel follows it, and any real swipe launches it, faster for a faster swipe */
box.addEventListener('pointerdown',e=>{if(anim||sliding)return;try{box.setPointerCapture(e.pointerId)}catch(_){}drag={hub:e.target===hub,a:at(e),moved:0,sum:0,trail:[[e.timeStamp,0]]}});
box.addEventListener('pointermove',e=>{
  if(!drag)return;const a=at(e),d=((a-drag.a+540)%360)-180;
  angle+=d;paint();drag.a=a;drag.sum+=d;drag.moved+=Math.abs(d);
  drag.trail.push([e.timeStamp,drag.sum]);
  while(drag.trail.length>2&&e.timeStamp-drag.trail[0][0]>150)drag.trail.shift();
});
function release(){
  if(!drag)return;const g=drag;drag=null;
  if(g.moved<12){if(g.hub)spin();return} // a tap only counts on the centre button
  const [t0,s0]=g.trail[0],[t1,s1]=g.trail[g.trail.length-1],v=(s1-s0)/Math.max(16,t1-t0);
  spin(Math.sign(v||g.sum)||1,Math.min(1,Math.abs(v)));
}
box.addEventListener('pointerup',release);
box.addEventListener('pointercancel',()=>drag=null);
hub.addEventListener('click',e=>{if(!e.detail)spin()}); // keyboard
box.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
spinBtn.addEventListener('click',()=>spin());
take.addEventListener('click',()=>{
  if(!chosen)return;window.dispatchEvent(new CustomEvent('chasse',{detail:chosen[1]}));window.dispatchEvent(new CustomEvent('va',{detail:'grille'}));
});
/* changement de roue : l’ancienne sort d’un côté, la nouvelle arrive de l’autre */
const title=scene.querySelector('h1'),label=$('wname'),dots=$('wdots');
dots.innerHTML='';WHEELS.forEach(()=>dots.appendChild(document.createElement('i')));
function mark(){
  const w=WHEELS[wi];label.textContent=w.name;
  title.textContent=w.art?'Tire ta texture':'Tire ta couleur';
  take.textContent=w.art?'Chasser cette texture':'Chasser cette couleur';
  [...dots.children].forEach((d,i)=>d.classList.toggle('on',i===wi));
}
let sliding=false;
function swap(dir){
  if(anim||sliding)return;sliding=true;
  const oldDisc=disc.cloneNode(true);
  oldDisc.removeAttribute('id');
  const c=oldDisc.querySelector('canvas');c.removeAttribute('id');c.getContext('2d').drawImage(cv,0,0);
  c.style.cssText+=';width:100%;height:100%;display:block';oldDisc.classList.add('oldwheel');oldDisc.setAttribute('aria-hidden','true');
  box.append(oldDisc);
  wi=(wi+dir+WHEELS.length)%WHEELS.length;COLS=WHEELS[wi].cols;try{localStorage.setItem('chg-roue',wi)}catch(e){}
  angle=0;drawn=0;show(null);mark();draw();paint();
  const ms=matchMedia('(prefers-reduced-motion:reduce)').matches?1:700,opt={duration:ms,easing:'cubic-bezier(.4,0,.1,1)'},far=(scene.clientWidth||400)+'px',neg='-'+far;
  const inFrom=dir>0?far:neg,outTo=dir>0?neg:far;
  // l’angle suit la distance parcourue, comme une roue qui roule sans glisser
  const roll=(dir>0?1:-1)*(scene.clientWidth||400)/(disc.offsetWidth/2)*180/Math.PI;
  cv.animate([{rotate:roll+'deg'},{rotate:'0deg'}],opt);
  c.animate([{rotate:'0deg'},{rotate:-roll+'deg'}],{...opt,fill:'forwards'});
  disc.animate([{translate:inFrom+' 0'},{translate:'0 0'}],opt);
  label.animate([{translate:(dir>0?'100%':'-100%')+' 0',opacity:0},{translate:'0 0',opacity:1}],opt);
  oldDisc.animate([{translate:'0 0'},{translate:outTo+' 0'}],{...opt,fill:'forwards'});
  setTimeout(()=>{oldDisc.remove();sliding=false},ms+30);
}
$('wprev').addEventListener('click',()=>swap(-1));
$('wnext').addEventListener('click',()=>swap(1));
let sx=null;const row=$('wrow');
row.addEventListener('pointerdown',e=>sx=e.clientX);
row.addEventListener('pointerup',e=>{if(sx!==null&&Math.abs(e.clientX-sx)>40)swap(e.clientX<sx?1:-1);sx=null});
row.addEventListener('pointercancel',()=>sx=null);
mark();hub.textContent='Lance';out.textContent='';
const ready=()=>{draw();paint()};
addEventListener('resize',ready);ready();
})();
