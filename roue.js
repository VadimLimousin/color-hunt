/* roue : on lance, elle ralentit, la couleur sous le repère est la couleur à chasser */
(()=>{
const COLS=[['Rouge','#e5383b'],['Corail','#ff6f59'],['Orange','#fb8500'],['Ambre','#ffb000'],['Jaune','#ffd60a'],['Vert anis','#9ecb2d'],
  ['Vert','#34a853'],['Turquoise','#14b8a6'],['Bleu','#1e6fe8'],['Indigo','#4b45c6'],['Violet','#8b3fd1'],['Rose','#f7559a']];
const N=COLS.length,STEP=360/N,$=id=>document.getElementById(id);
const scene=$('v-roue'),disc=$('disc'),cv=$('roueCv'),spinBtn=$('spin'),out=$('tirage'),take=$('take'),hub=$('hub'),box=disc.parentNode;
let angle=0,anim=0,drawn=0,chosen=null,drag=null;
function draw(){
  const S=Math.round(disc.clientWidth*Math.min(2,devicePixelRatio||1));if(!S||S===drawn)return;drawn=S;
  cv.width=cv.height=S;const x=cv.getContext('2d'),R=S/2;
  COLS.forEach(([,c],i)=>{
    const a=i*STEP*Math.PI/180,b=(i+1)*STEP*Math.PI/180;
    x.beginPath();x.moveTo(R,R);x.arc(R,R,R,a,b);x.closePath();
    const g=x.createRadialGradient(R,R,R*.1,R,R,R);g.addColorStop(0,c+'80');g.addColorStop(.75,c+'e0');g.addColorStop(1,c);
    x.fillStyle=g;x.fill();x.strokeStyle='rgba(255,255,255,.6)';x.lineWidth=Math.max(1,S/420);x.stroke();
  });
}
const paint=()=>cv.style.transform=`rotate(${angle}deg)`;
const under=()=>COLS[Math.floor((((270-angle)%360)+360)%360/STEP)];
function show(c){
  chosen=c;out.textContent=c?c[0]:'Lance la roue';scene.style.setProperty('--pick',c?c[1]:'transparent');
  scene.classList.toggle('done',!!c);spinBtn.disabled=!!c; // once drawn, the name no longer spins
}
function spin(dir=1,power=1){
  if(anim)return;show(null);out.textContent='…';
  const from=angle,delta=dir*(360*Math.round(3+2*power)+Math.random()*360);
  const dur=matchMedia('(prefers-reduced-motion:reduce)').matches?300:3600+900*power,t0=performance.now();
  const frame=now=>{
    const k=Math.min(1,(now-t0)/dur);angle=from+delta*(1-Math.pow(1-k,4));paint();
    if(k<1)anim=requestAnimationFrame(frame);else{anim=0;show(under());if(navigator.vibrate)try{navigator.vibrate(15)}catch(e){}}
  };
  anim=requestAnimationFrame(frame);
}
const at=e=>{const r=disc.getBoundingClientRect();return Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)*180/Math.PI};
/* finger: the wheel follows it, and any real swipe launches it, faster for a faster swipe */
box.addEventListener('pointerdown',e=>{if(anim)return;try{box.setPointerCapture(e.pointerId)}catch(_){}drag={hub:e.target===hub,a:at(e),moved:0,sum:0,trail:[[e.timeStamp,0]]}});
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
  if(!chosen)return;window.dispatchEvent(new CustomEvent('chasse',{detail:chosen[1]}));window.dispatchEvent(new CustomEvent('va',{detail:'grille'}));window.dispatchEvent(new CustomEvent('regles',{detail:{name:chosen[0],hex:chosen[1]}}));
});
const ready=()=>{draw();paint()};
addEventListener('resize',ready);ready();
})();
