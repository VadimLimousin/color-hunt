(()=>{
const $=s=>document.querySelector(s);
const canvas=$('#canvas'),hint=$('#hint'),countEl=$('#count'),hexEl=$('#hex'),fileIn=$('#file'),toastEl=$('#toast');
const sheet=$('#sheet'),crop=$('#crop'),cropImg=$('#cropImg'),zoom=$('#zoom');
const result=$('#result'),resultImg=$('#resultImg'),resultMsg=$('#resultMsg');
const RM=matchMedia('(prefers-reduced-motion:reduce)');
const slots=Array(9).fill(null);
let nid=1,bg='#ffffff',dl=null,pickIdx=null,cur=-1,lastBlob=null,lastUrl=null;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const anim=(el,kf,o)=>{if(!RM.matches&&el.animate)el.animate(kf,o)};

/* ---------- toast ---------- */
let tt=0;
function toast(msg,ms=2200){toastEl.textContent=msg;toastEl.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>toastEl.classList.remove('show'),ms)}

/* ---------- geometry: one function drives the screen AND the exported PNG ---------- */
function geom(p){const r=p.iw/p.ih;const w0=r>=1?r:1,h0=r>=1?1:1/r;return{w:w0*p.z,h:h0*p.z}}
function applyCrop(el,p){const{w,h}=geom(p);el.style.width=w*100+'%';el.style.height=h*100+'%';el.style.left=(1-w)*p.px*100+'%';el.style.top=(1-h)*p.py*100+'%'}

/* ---------- palette ---------- */
const PAL=[
['Blanc','#ffffff'],['Crème','#f6f0e4'],['Gris clair','#d9d9dd'],['Gris','#8b8b92'],['Anthracite','#3b3b40'],['Noir','#0d0d0f'],['Marine','#14213d'],null,
['Rouge','#e5383b'],['Orange','#fb8500'],['Jaune','#ffd60a'],['Vert','#34a853'],['Turquoise','#14b8a6'],['Bleu','#1e6fe8'],['Violet','#7b2cbf'],['Rose vif','#f72585'],
['Corail pâle','#ffb3b8'],['Pêche','#ffd1a3'],['Beurre','#fff0a3'],['Menthe','#c7efcf'],['Aqua','#b5ece4'],['Ciel','#bcd9ff'],['Lilas','#d9c2f5'],['Rose','#ffc2e2']];
const pal=$('#pal');let customSw;
PAL.forEach(e=>{
  if(!e){customSw=document.createElement('button');customSw.type='button';customSw.className='sw custom';customSw.title='Roue des couleurs';customSw.setAttribute('aria-label','Couleur personnalisée');
    customSw.addEventListener('click',()=>openWheel('Couleur de fond',bg,h=>setBg(h)));pal.append(customSw);return}
  const b=document.createElement('button');b.type='button';b.className='sw';b.style.setProperty('--c',e[1]);b.dataset.hex=e[1];b.title=e[0];b.setAttribute('aria-label',e[0]);
  b.addEventListener('click',()=>setBg(e[1]));pal.append(b)});
function lum(hex){const n=parseInt(hex.slice(1),16),f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(n>>16)+.7152*f(n>>8&255)+.0722*f(n&255)}
const isDark=hex=>lum(hex)<.18;
function setBg(hex,save=true){
  bg=hex.toLowerCase();canvas.style.setProperty('--gbg',bg);canvas.style.setProperty('--fg',isDark(bg)?'255,255,255':'0,0,0');
  hexEl.textContent=bg.toUpperCase();let hit=false;
  pal.querySelectorAll('button.sw').forEach(b=>{const on=b.dataset.hex===bg;b.setAttribute('aria-pressed',on);if(on)hit=true});
  customSw.classList.toggle('on',!hit);if(!hit){customSw.style.setProperty('--c',bg)}
  $('#huntTile').setAttribute('aria-pressed',$('#huntHex').textContent.toLowerCase()===bg);
  document.querySelectorAll('#opts .sq').forEach(b=>b.setAttribute('aria-pressed',b.dataset.hex===bg));
  if(save){try{localStorage.setItem('chg-bg',bg)}catch(e){}}}

/* ---------- suggested colors: find the "hunted" color across the photos ---------- */
const NB=24,toHex=c=>'#'+c.map(v=>Math.round(clamp(v,0,255)).toString(16).padStart(2,'0')).join('');
const mix=(c,t,a)=>c.map((v,i)=>v*(1-a)+t[i]*a);
function analyse(p){
  if(p.bins)return;
  const bins=Array.from({length:NB},()=>({w:0,r:0,g:0,b:0}));let ar=0,ag=0,ab=0;
  try{
    const S=40,cv=document.createElement('canvas');cv.width=cv.height=S;const x=cv.getContext('2d',{willReadFrequently:true});
    x.drawImage(p.img,0,0,S,S);const d=x.getImageData(0,0,S,S).data,n=S*S;
    for(let i=0;i<d.length;i+=4){
      const r=d[i],g=d[i+1],b=d[i+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),dl=mx-mn;ar+=r;ag+=g;ab+=b;
      const s=mx?dl/mx:0,v=mx/255;if(s<.28||v<.2)continue;
      let h=mx===r?((g-b)/dl)%6:mx===g?(b-r)/dl+2:(r-g)/dl+4;h*=60;if(h<0)h+=360;
      const bi=Math.floor(h/360*NB)%NB,w=s*v,B=bins[bi];B.w+=w;B.r+=r*w;B.g+=g*w;B.b+=b*w;
    }
    p.avg=[ar/n,ag/n,ab/n];
  }catch(e){p.avg=[128,128,128]}
  p.bins=bins;
}
function peak(binsList){
  const tot=Array.from({length:NB},()=>({w:0,r:0,g:0,b:0}));
  binsList.forEach(bs=>bs.forEach((B,i)=>{const T=tot[i];T.w+=B.w;T.r+=B.r;T.g+=B.g;T.b+=B.b}));
  let best=-1,bs=0;
  for(let i=0;i<NB;i++){const s=tot[(i+NB-1)%NB].w+tot[i].w+tot[(i+1)%NB].w;if(s>bs){bs=s;best=i}}
  if(best<0||bs<.5)return null;
  let w=0,r=0,g=0,b=0;[-1,0,1].forEach(o=>{const T=tot[(best+o+NB)%NB];w+=T.w;r+=T.r;g+=T.g;b+=T.b});
  return[r/w,g/w,b/w];
}
/* ---------- hunted color: proposal, wheel, pipette ---------- */
const s2l=c=>{c/=255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4)};
const l2s=c=>{c=clamp(c,0,1);return 255*(c<=.0031308?12.92*c:1.055*Math.pow(c,1/2.4)-.055)};
function toOk(hex){
  const[r,g,b]=[1,3,5].map(i=>s2l(parseInt(hex.slice(i,i+2),16)));
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  const L=.2104542553*l+.7936177850*m-.0040720468*s,a=1.9779984951*l-2.4285922050*m+.4505937099*s,bb=.0259040371*l+.7827717662*m-.8086757660*s;
  return[L,Math.hypot(a,bb),(Math.atan2(bb,a)*180/Math.PI+360)%360];
}
function fromOk(L,C,h){
  for(;;){
    const a=C*Math.cos(h*Math.PI/180),b=C*Math.sin(h*Math.PI/180);
    const l=Math.pow(L+.3963377774*a+.2158037573*b,3),m=Math.pow(L-.1055613458*a-.0638541728*b,3),s=Math.pow(L-.0894841775*a-1.2914855480*b,3);
    const r=4.0767416621*l-3.3077115913*m+.2309699292*s,g=-1.2684380046*l+2.6097574011*m-.3413193965*s,bl=-.0041960863*l-.7034186147*m+1.7076147010*s;
    if((r>=-.001&&r<=1.001&&g>=-.001&&g<=1.001&&bl>=-.001&&bl<=1.001)||C<=.001)return toHex([r,g,bl].map(l2s));
    C-=.002;
  }
}
/* the rule: same hue pale, opposite hue pale, opposite hue deep */
function options(hex){const[,C,h]=toOk(hex),o=(h+180)%360;
  return[['Ton pâle',fromOk(.91,Math.min(C,.07),h)],['Opposé doux',fromOk(.92,.055,o)],['Opposé profond',fromOk(.30,.085,o)]]}

const hunted={hex:null,manual:false};
function autoHunted(){
  const ph=slots.filter(Boolean);ph.forEach(analyse);if(!ph.length)return null;
  return toHex(peak(ph.map(p=>p.bins))||ph.reduce((a,p)=>a.map((v,i)=>v+p.avg[i]/ph.length),[0,0,0]));
}
function setHunted(hex,manual){hunted.hex=hex;hunted.manual=manual;renderSug()}
function renderSug(){
  if(!hunted.manual)hunted.hex=autoHunted();
  const box=$('#sug');box.hidden=!hunted.hex;if(!hunted.hex)return;
  const hx=hunted.hex;$('#huntHex').textContent=hx.toUpperCase();$('#huntTile').style.setProperty('--c',hx);$('#huntTile').setAttribute('aria-pressed',hx===bg);
  const row=$('#opts');row.textContent='';
  options(hx).forEach(([name,c])=>{
    const cell=document.createElement('div');cell.className='cell';
    const b=document.createElement('button');b.type='button';b.className='sq';b.style.setProperty('--c',c);b.dataset.hex=c;
    b.title=name;b.setAttribute('aria-label',name+' '+c);b.setAttribute('aria-pressed',c===bg);b.addEventListener('click',()=>setBg(c));
    const l=document.createElement('small');l.textContent=name;cell.append(b,l);row.append(cell)});
}
$('#auto').addEventListener('click',()=>{
  const a=autoHunted();if(!a){toast('Ajoute d’abord une photo');return}
  setHunted(a,false);toast('Couleur proposée d’après tes photos');
});

/* color wheel (hue = angle, saturation = distance from center, brightness = slider) */
const wheel=$('#wheel'),wwrap=$('#wwrap'),wcv=$('#wcv'),wmark=$('#wmark'),wshade=$('#wshade'),wv=$('#wv');
let ws={h:0,s:0,v:1,cb:null},wdrawn=0,wdrag=0;
function hsv2rgb(h,s,v){const f=n=>{const k=(n+h/60)%6;return(v-v*s*Math.max(0,Math.min(k,4-k,1)))*255};return[f(5),f(3),f(1)]}
const hsv2hex=(h,s,v)=>toHex(hsv2rgb(h,s,v));
function hex2hsv(hex){
  const[r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;
  if(d){h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360}
  return[h,mx?d/mx:0,mx];
}
function drawWheel(){
  const S=Math.round(wwrap.clientWidth*(devicePixelRatio||1));if(!S||wdrawn===S)return;wdrawn=S;
  wcv.width=wcv.height=S;const ctx=wcv.getContext('2d'),img=ctx.createImageData(S,S),d=img.data,R=S/2;
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const dx=x+.5-R,dy=y+.5-R,r=Math.hypot(dx,dy);if(r>R+1)continue;
    const c=hsv2rgb((Math.atan2(dy,dx)*180/Math.PI+360)%360,Math.min(1,r/R),1),i=(y*S+x)*4;
    d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2];d[i+3]=Math.round(255*clamp(R-r+.5,0,1));
  }
  ctx.putImageData(img,0,0);
}
function wEmit(notify=true){
  const hex=hsv2hex(ws.h,ws.s,ws.v),a=ws.h*Math.PI/180;
  wmark.style.left=50+ws.s*50*Math.cos(a)+'%';wmark.style.top=50+ws.s*50*Math.sin(a)+'%';wmark.style.setProperty('--m',hex);
  wshade.style.opacity=1-ws.v;wv.style.setProperty('--full',hsv2hex(ws.h,ws.s,1));$('#whex').textContent=hex.toUpperCase();
  if(notify&&ws.cb)ws.cb(hex);
}
function openWheel(title,hex,cb){
  [ws.h,ws.s,ws.v]=hex2hsv(hex||'#ffffff');ws.cb=null;$('#wtitle').textContent=title;wv.value=Math.round(ws.v*100);
  toastEl.classList.remove('show');wheel.classList.add('open');wheel.setAttribute('aria-hidden','false');drawWheel();wEmit(false);ws.cb=cb;
}
function closeWheel(){wheel.classList.remove('open');wheel.setAttribute('aria-hidden','true');ws.cb=null}
function wPoint(e){
  const r=wwrap.getBoundingClientRect(),R=r.width/2,dx=e.clientX-r.left-R,dy=e.clientY-r.top-R;
  ws.h=(Math.atan2(dy,dx)*180/Math.PI+360)%360;ws.s=Math.min(1,Math.hypot(dx,dy)/R);wEmit();
}
wwrap.addEventListener('pointerdown',e=>{wdrag=e.pointerId;try{wwrap.setPointerCapture(e.pointerId)}catch(_){}wPoint(e)});
wwrap.addEventListener('pointermove',e=>{if(wdrag===e.pointerId)wPoint(e)});
['pointerup','pointercancel'].forEach(ev=>wwrap.addEventListener(ev,e=>{if(wdrag===e.pointerId)wdrag=0}));
wv.addEventListener('input',()=>{ws.v=wv.value/100;wEmit()});
$('#wdone').addEventListener('click',closeWheel);
wheel.addEventListener('click',e=>{if(e.target===wheel)closeWheel()});
const openHuntWheel=()=>openWheel('Couleur chassée',hunted.hex||bg,h=>setHunted(h,true));
$('#huntTile').addEventListener('click',()=>setBg(hunted.hex));
$('#wheelHunt').addEventListener('click',openHuntWheel);

/* pipette: choose a photo, then pick a color inside it */
let picking=false,pp=null,pipHex=null;
const pipSheet=$('#pipSheet'),pipImg=$('#pipImg'),pipRing=$('#pipRing'),sc=document.createElement('canvas');
sc.width=sc.height=9;const sctx=sc.getContext('2d',{willReadFrequently:true});
function sampleImg(p,fx,fy){
  const R=4,cx=clamp(Math.round(fx*p.iw),R,p.iw-R-1),cy=clamp(Math.round(fy*p.ih),R,p.ih-R-1);
  try{
    sctx.clearRect(0,0,9,9);sctx.drawImage(p.img,cx-R,cy-R,9,9,0,0,9,9);
    const d=sctx.getImageData(0,0,9,9).data;let a=0,b=0,c=0;
    for(let i=0;i<d.length;i+=4){a+=d[i];b+=d[i+1];c+=d[i+2]}
    const n=d.length/4;return toHex([a/n,b/n,c/n]);
  }catch(e){return null}
}
function setPicking(on){
  picking=on;canvas.classList.toggle('picking',on);const pb=$('#pip');pb.classList.toggle('on',on);pb.setAttribute('aria-pressed',on);updateUI();
}
$('#pip').addEventListener('click',()=>{
  if(!slots.some(Boolean)){toast('Ajoute d’abord une photo');return}
  setPicking(!picking);if(picking)toast('Touche la photo à analyser',2600);
});
canvas.addEventListener('click',e=>{
  if(!picking)return;const t=e.target.closest('.tile');
  if(t&&slots[+t.dataset.i])openPip(slots[+t.dataset.i]);else toast('Touche une de tes photos');
});
function openPip(p){
  setPicking(false);toastEl.classList.remove('show');pp=p;pipHex=null;pipImg.src=p.url;pipRing.classList.remove('on');
  $('#pipDot').style.background='transparent';$('#pipHex').textContent='—';
  pipSheet.classList.add('open');pipSheet.setAttribute('aria-hidden','false');
}
function closePip(){pipSheet.classList.remove('open');pipSheet.setAttribute('aria-hidden','true');pp=null}
let pdrag=0;
function pipAt(e){
  if(!pp)return;const r=pipImg.getBoundingClientRect();if(!r.width)return;
  const fx=clamp((e.clientX-r.left)/r.width,0,1),fy=clamp((e.clientY-r.top)/r.height,0,1),hex=sampleImg(pp,fx,fy);if(!hex)return;
  pipHex=hex;pipRing.style.left=fx*100+'%';pipRing.style.top=fy*100+'%';pipRing.style.setProperty('--lc',hex);pipRing.classList.add('on');
  $('#pipDot').style.background=hex;$('#pipHex').textContent=hex.toUpperCase();
}
const pw=$('#pipWrap');
pw.addEventListener('pointerdown',e=>{pdrag=e.pointerId;try{pw.setPointerCapture(e.pointerId)}catch(_){}pipAt(e)});
pw.addEventListener('pointermove',e=>{if(pdrag===e.pointerId)pipAt(e)});
['pointerup','pointercancel'].forEach(ev=>pw.addEventListener(ev,e=>{if(pdrag===e.pointerId)pdrag=0}));
$('#pipDone').addEventListener('click',()=>{if(pipHex){setHunted(pipHex,true);toast('Couleur choisie')}closePip()});
$('#pipCancel').addEventListener('click',closePip);
pipSheet.addEventListener('click',e=>{if(e.target===pipSheet)closePip()});

/* ---------- loading photos ---------- */
function mk(src,url,w,h){return{id:nid++,url,img:src,iw:w,ih:h,z:1,px:.5,py:.5,fresh:true}}
async function loadPhoto(file){
  const M=1400;let c=null;
  try{
    const bmp=await createImageBitmap(file,{resizeWidth:M,resizeQuality:'medium',imageOrientation:'from-image'});
    c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;c.getContext('2d').drawImage(bmp,0,0);if(bmp.close)bmp.close();
  }catch(e){c=null}
  if(!c){
    const u=URL.createObjectURL(file);
    try{
      const img=new Image();img.src=u;await img.decode();
      const k=Math.min(1,M/Math.max(img.naturalWidth,img.naturalHeight));
      c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    }finally{URL.revokeObjectURL(u)}
  }
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.9));
  if(!blob)throw new Error('encode');
  return mk(c,URL.createObjectURL(blob),c.width,c.height);
}
const free=p=>{try{URL.revokeObjectURL(p.url)}catch(e){}};
async function addFiles(list,idx=null){
  const files=[...list].filter(f=>/^image\//.test(f.type)||/\.(jpe?g|png|webp|gif|heic|heif|avif)$/i.test(f.name));
  if(!files.length){toast('Aucune image dans cette sélection');return}
  const targets=[];if(idx!=null)targets.push(idx);
  slots.forEach((p,i)=>{if(!p&&i!==idx)targets.push(i)});
  if(!targets.length){toast('La grille est pleine : touche une photo pour la changer');return}
  const use=files.slice(0,targets.length);
  let bad=0,done=0,next=0;
  toast(use.length>1?`Ajout 0/${use.length}…`:'Ajout de la photo…',60000);
  const worker=async()=>{
    while(next<use.length){
      const k=next++;
      try{const ph=await loadPhoto(use[k]);const old=slots[targets[k]];if(old)free(old);slots[targets[k]]=ph;render();refreshSheet()}catch(e){bad++}
      done++;if(use.length>1)toast(`Ajout ${done}/${use.length}…`,60000);
    }
  };
  await Promise.all(Array.from({length:Math.min(3,use.length)},worker));
  const extra=files.length-use.length;
  if(bad)toast(`${bad} photo${bad>1?'s':''} illisible${bad>1?'s':''} : essaie en JPEG ou PNG`,3200);
  else if(extra>0)toast(`${extra} photo${extra>1?'s':''} en trop : la grille en contient 9`,3200);
  else toastEl.classList.remove('show');
}
function pickFiles(idx,single=false){pickIdx=idx;fileIn.multiple=!single;fileIn.value='';fileIn.click()}
fileIn.addEventListener('change',()=>{const fs=[...fileIn.files];if(fs.length)addFiles(fs,pickIdx)});

/* ---------- render grid ---------- */
function render(){
  const first=new Map();canvas.querySelectorAll('.tile[data-id]').forEach(t=>first.set(t.dataset.id,t.getBoundingClientRect()));
  canvas.textContent='';
  slots.forEach((p,i)=>{
    const t=document.createElement('div');t.className='tile'+(p?'':' empty');t.dataset.i=i;t.tabIndex=0;t.setAttribute('role','button');
    t.setAttribute('aria-label',p?`Photo ${i+1}, toucher pour ajuster`:`Case vide ${i+1}, toucher pour ajouter une photo`);
    if(p){t.dataset.id=p.id;const im=document.createElement('img');im.src=p.url;im.alt='';im.draggable=false;applyCrop(im,p);t.append(im)}
    else{const s=document.createElement('span');s.className='plus';s.textContent='+';t.append(s)}
    canvas.append(t)});
  canvas.querySelectorAll('.tile[data-id]').forEach(t=>{
    const p=slots[+t.dataset.i];
    if(p.fresh){p.fresh=false;anim(t,[{transform:'scale(.82)',opacity:0},{transform:'none',opacity:1}],{duration:340,easing:'cubic-bezier(.2,.9,.25,1)'});return}
    const a=first.get(t.dataset.id);if(!a)return;const b=t.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;
    if(Math.abs(dx)+Math.abs(dy)<1)return;
    anim(t,[{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:340,easing:'cubic-bezier(.2,.9,.25,1)'})});
  updateUI();
}
function updateUI(){
  const n=slots.filter(Boolean).length;countEl.textContent=n+'/9';renderSug();
  hint.hidden=!picking;
  if(picking){hint.textContent='Pipette active : touche une photo';return}
  hint.textContent=n===0?'Touche une case ou « Ajouter » et choisis jusqu’à 9 photos.':
    n<9?`Glisse pour déplacer · touche pour recadrer · encore ${9-n}`:'Glisse pour déplacer · touche pour recadrer';
}

/* ---------- drag to reorder / tap to edit ---------- */
let g=null;
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{
  if(picking)return;
  if(e.button>0||g)return;const t=e.target.closest('.tile');if(!t)return;
  g={i:+t.dataset.i,t,id:e.pointerId,sx:e.clientX,sy:e.clientY,drag:false,target:-1};
  if(slots[g.i])t.classList.add('press');
});
window.addEventListener('pointermove',e=>{
  if(!g||e.pointerId!==g.id)return;
  if(!g.drag){if(slots[g.i]&&Math.hypot(e.clientX-g.sx,e.clientY-g.sy)>8)startDrag(e);return}
  moveDrag(e);
});
function startDrag(e){
  g.drag=true;g.t.classList.remove('press');
  const r=g.t.getBoundingClientRect();g.off={x:g.sx-r.left,y:g.sy-r.top};
  g.rects=[...canvas.children].map(c=>c.getBoundingClientRect());
  const gh=g.t.cloneNode(true);gh.className='tile ghost';gh.style.width=r.width+'px';gh.style.height=r.height+'px';document.body.append(gh);g.ghost=gh;
  g.t.classList.add('lifted');try{navigator.vibrate&&navigator.vibrate(8)}catch(_){}
  moveDrag(e);
}
function moveDrag(e){
  g.ghost.style.transform=`translate(${e.clientX-g.off.x}px,${e.clientY-g.off.y}px) scale(1.07)`;
  let best=-1,bd=1e9;
  g.rects.forEach((r,k)=>{const d=Math.hypot(e.clientX-(r.left+r.width/2),e.clientY-(r.top+r.height/2));if(d<bd){bd=d;best=k}});
  if(best>=0&&bd>g.rects[best].width*.9)best=-1;
  if(best===g.i)best=-1;
  if(best!==g.target){if(g.target>=0)canvas.children[g.target]?.classList.remove('target');if(best>=0)canvas.children[best].classList.add('target');g.target=best}
}
function endGesture(e,cancel){
  if(!g||(e&&e.pointerId!==g.id))return;
  const s=g;g=null;s.t.classList.remove('press','lifted');
  if(s.drag){
    s.ghost.remove();canvas.children[s.target]?.classList.remove('target');
    if(!cancel&&s.target>=0){[slots[s.i],slots[s.target]]=[slots[s.target],slots[s.i]];render()}
  }else if(!cancel){tapTile(s.i)}
}
window.addEventListener('pointerup',e=>endGesture(e,false));
window.addEventListener('pointercancel',e=>endGesture(e,true));
function tapTile(i){slots[i]?openSheet(i):pickFiles(i)}
canvas.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){const t=e.target.closest('.tile');if(t){e.preventDefault();tapTile(+t.dataset.i)}}});

/* ---------- edit sheet: pan & zoom inside the square ---------- */
function openSheet(i){cur=i;const p=slots[i];cropImg.src=p.url;syncSheet();sheet.classList.add('open');sheet.setAttribute('aria-hidden','false')}
function closeSheet(){cur=-1;sheet.classList.remove('open');sheet.setAttribute('aria-hidden','true')}
function refreshSheet(){if(cur<0)return;const p=slots[cur];if(!p){closeSheet();return}cropImg.src=p.url;syncSheet()}
function syncSheet(){
  const p=slots[cur];if(!p)return;applyCrop(cropImg,p);zoom.value=p.z;
  const ti=canvas.children[cur]&&canvas.children[cur].querySelector('img');if(ti)applyCrop(ti,p);
}
function pan(dx,dy){
  const p=slots[cur];if(!p)return;const{w,h}=geom(p),S=crop.clientWidth;
  if(w>1.0001)p.px=clamp(p.px-dx/S/(w-1),0,1);
  if(h>1.0001)p.py=clamp(p.py-dy/S/(h-1),0,1);
  syncSheet();
}
function setZoom(nz){
  const p=slots[cur];if(!p)return;nz=clamp(nz,1,4);
  let{w,h}=geom(p);const cx=(.5-(1-w)*p.px)/w,cy=(.5-(1-h)*p.py)/h;
  p.z=nz;({w,h}=geom(p));
  if(w>1.0001)p.px=clamp((.5-cx*w)/(1-w),0,1);
  if(h>1.0001)p.py=clamp((.5-cy*h)/(1-h),0,1);
  syncSheet();
}
const pts=new Map();
crop.addEventListener('pointerdown',e=>{try{crop.setPointerCapture(e.pointerId)}catch(_){}pts.set(e.pointerId,{x:e.clientX,y:e.clientY})});
crop.addEventListener('pointermove',e=>{
  if(!pts.has(e.pointerId))return;
  const old=[...pts.values()].map(p=>({...p}));pts.set(e.pointerId,{x:e.clientX,y:e.clientY});const now=[...pts.values()];
  if(now.length===1)pan(now[0].x-old[0].x,now[0].y-old[0].y);
  else{
    const d0=Math.hypot(old[0].x-old[1].x,old[0].y-old[1].y),d1=Math.hypot(now[0].x-now[1].x,now[0].y-now[1].y);
    pan((now[0].x+now[1].x-old[0].x-old[1].x)/2,(now[0].y+now[1].y-old[0].y-old[1].y)/2);
    if(d0>0&&slots[cur])setZoom(slots[cur].z*d1/d0);
  }
});
['pointerup','pointercancel','lostpointercapture'].forEach(ev=>crop.addEventListener(ev,e=>pts.delete(e.pointerId)));
crop.addEventListener('wheel',e=>{e.preventDefault();if(slots[cur])setZoom(slots[cur].z*Math.exp(-e.deltaY*.0018))},{passive:false});
zoom.addEventListener('input',()=>setZoom(+zoom.value));
$('#done').addEventListener('click',closeSheet);
sheet.addEventListener('click',e=>{if(e.target===sheet)closeSheet()});
$('#reset').addEventListener('click',()=>{const p=slots[cur];if(p){p.z=1;p.px=p.py=.5;syncSheet()}});
$('#remove').addEventListener('click',()=>{const p=slots[cur];if(p){free(p);slots[cur]=null}closeSheet();render()});
$('#replace').addEventListener('click',()=>pickFiles(cur,true));

/* ---------- toolbar ---------- */
$('#add').addEventListener('click',()=>{if(slots.every(Boolean)){toast('La grille est pleine : touche une photo pour la changer');return}pickFiles(null)});
$('#shuffle').addEventListener('click',()=>{
  const idx=slots.map((p,i)=>p?i:-1).filter(i=>i>=0);
  if(idx.length<2){toast('Ajoute au moins deux photos');return}
  const ph=idx.map(i=>slots[i]);let sh=ph;
  for(let t=0;t<10;t++){sh=ph.slice();for(let i=sh.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[sh[i],sh[j]]=[sh[j],sh[i]]}if(sh.some((p,k)=>p!==ph[k]))break}
  idx.forEach((si,k)=>slots[si]=sh[k]);render();
});
const clearBtn=$('#clear');let armed=0;
function disarm(){clearTimeout(armed);armed=0;clearBtn.textContent='Vider';clearBtn.classList.remove('arm')}
clearBtn.addEventListener('click',()=>{
  if(!slots.some(Boolean)){toast('La grille est déjà vide');return}
  if(!armed){clearBtn.textContent='Confirmer ?';clearBtn.classList.add('arm');armed=setTimeout(disarm,2800);return}
  disarm();slots.forEach((p,i)=>{if(p)free(p);slots[i]=null});hunted.manual=false;hunted.hex=null;render();
});

/* ---------- drop files (desktop / iPad) ---------- */
let dc=0;const hasFiles=e=>e.dataTransfer&&[...(e.dataTransfer.types||[])].includes('Files');
window.addEventListener('dragenter',e=>{if(hasFiles(e)){dc++;document.body.classList.add('dragover')}});
window.addEventListener('dragleave',e=>{if(hasFiles(e)){dc=Math.max(0,dc-1);if(!dc)document.body.classList.remove('dragover')}});
window.addEventListener('dragover',e=>{if(hasFiles(e))e.preventDefault()});
window.addEventListener('drop',e=>{
  if(!hasFiles(e))return;e.preventDefault();dc=0;document.body.classList.remove('dragover');
  if(document.body.dataset.v!=='grille')window.dispatchEvent(new CustomEvent('va',{detail:'grille'}));
  const t=e.target.closest&&e.target.closest('.tile');addFiles(e.dataTransfer.files,t?+t.dataset.i:null);
});

/* ---------- export ---------- */
function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}
function drawSmooth(ctx,img,sx,sy,sw,sh,dx,dy,dw,dh){
  let src=img,cx=sx,cy=sy,cw=sw,ch=sh;
  while(cw/2>dw&&ch/2>dh){
    const nw=Math.max(Math.ceil(dw),Math.round(cw/2)),nh=Math.max(Math.ceil(dh),Math.round(ch/2));
    const tc=document.createElement('canvas');tc.width=nw;tc.height=nh;const tx=tc.getContext('2d');
    tx.imageSmoothingQuality='high';tx.drawImage(src,cx,cy,cw,ch,0,0,nw,nh);src=tc;cx=0;cy=0;cw=nw;ch=nh;
  }
  ctx.imageSmoothingQuality='high';ctx.drawImage(src,cx,cy,cw,ch,dx,dy,dw,dh);
}
function renderCanvas(size=1080){
  const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d');
  x.fillStyle=bg;x.fillRect(0,0,size,size);
  const m=.05*size,gp=.03*size,t=(size-2*m-2*gp)/3,r=.08*t;
  slots.forEach((p,i)=>{
    const tx=m+(i%3)*(t+gp),ty=m+Math.floor(i/3)*(t+gp);
    x.save();rr(x,tx,ty,t,t,r);x.clip();
    if(p){
      const{w,h}=geom(p),ix=(1-w)*p.px,iy=(1-h)*p.py;
      drawSmooth(x,p.img,(-ix/w)*p.iw,(-iy/h)*p.ih,p.iw/w,p.ih/h,tx,ty,t,t);
    }else{x.fillStyle=isDark(bg)?'rgba(255,255,255,.08)':'rgba(0,0,0,.06)';x.fillRect(tx,ty,t,t)}
    x.restore();
  });
  return c;
}
function showResult(note){
  resultImg.src=lastUrl;resultMsg.textContent=note||'Appuie longuement sur l’image, puis choisis « Enregistrer dans Photos » (ou « Télécharger l’image »).';
  $('#resultSave').style.display='';result.classList.add('open');result.setAttribute('aria-hidden','false');
}
const closeResult=()=>{result.classList.remove('open');result.setAttribute('aria-hidden','true')};
$('#resultClose').addEventListener('click',closeResult);
result.addEventListener('click',e=>{if(e.target===result)closeResult()});
async function trySave(){
  if(!lastBlob)return false;
  const name='color-hunt.png';
  if(dl){
    try{await dl.save({filename:name,data:lastBlob});toast('Ta grille est prête ✓');return true}
    catch(err){if(err&&err.code==='declined')return true;return err&&err.code||'err'}
  }
  if(window.claude)return false;
  const file=new File([lastBlob],name,{type:'image/png'});
  if(matchMedia('(pointer:coarse)').matches){
    if(!(navigator.canShare&&navigator.canShare({files:[file]})))return false;
    try{await navigator.share({files:[file]});return true}
    catch(err){return err&&err.name==='AbortError'?true:false}
  }
  const a=document.createElement('a');a.href=lastUrl;a.download=name;document.body.append(a);a.click();a.remove();toast('Image téléchargée ✓');return true;
}
$('#resultSave').addEventListener('click',async()=>{const r=await trySave();if(r===true)closeResult()});
const saveBtn=$('#save'),saveTxt=$('#savetxt');
// "Enregistrer" splits in two: keep the grid in the collection, or send it to the phone
const split=$('#savesplit');
const setSplit=on=>split.classList.toggle('split',on);
saveBtn.addEventListener('click',()=>{
  if(!slots.some(Boolean)){toast('Ajoute d’abord quelques photos');return}
  setSplit(true);
});
document.addEventListener('click',e=>{if(!e.target.closest('#savesplit'))setSplit(false)});
window.addEventListener('hashchange',()=>setSplit(false));
let saving=false;
async function withGrid(use){
  if(saving)return;saving=true;setSplit(false);saveBtn.disabled=true;saveTxt.textContent='Préparation…';
  try{
    await new Promise(r=>setTimeout(r,30));
    const blob=await new Promise(r=>renderCanvas(1080).toBlob(r,'image/png'));
    if(!blob)throw new Error('encode');
    await use(blob);
  }catch(e){toast('Un problème est survenu, réessaie')}
  finally{saving=false;saveBtn.disabled=false;saveTxt.textContent='Enregistrer'}
}
$('#toColl').addEventListener('click',()=>withGrid(async blob=>{
  toast('Ajoutée à ta collection ✓');window.dispatchEvent(new CustomEvent('garde',{detail:blob}));
}));
$('#toPhone').addEventListener('click',()=>withGrid(async blob=>{
  lastBlob=blob;if(lastUrl)URL.revokeObjectURL(lastUrl);lastUrl=URL.createObjectURL(blob);
  const r=await trySave();
  if(r===true)return;
  showResult(r==='host_unavailable'?'Impossible d’enregistrer directement ici. Appuie longuement sur l’image, ou ouvre la page dans ton navigateur.':null);
}));

document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeSheet();closeResult();closeWheel();closePip();if(picking)setPicking(false)}});

window.addEventListener('chasse',e=>setHunted(e.detail,true));

/* ---------- boot ---------- */
let saved=null;try{saved=localStorage.getItem('chg-bg')}catch(e){}
setBg(/^#[0-9a-f]{6}$/i.test(saved||'')?saved:'#ffffff',false);
render();
try{window.claude&&window.claude.use&&window.claude.use('downloads').then(d=>{dl=d||null}).catch(()=>{})}catch(e){}
})();

/* ---------- menu: one page per #name ---------- */
(()=>{
// the four scenes are stacked in one scrolling column: swipe to move, or follow a link
const names=['accueil','roue','grille','galerie'],scroller=document.getElementById('scroller');
const scene=n=>document.getElementById('v-'+n);
const fromHash=()=>{const h=location.hash.slice(1);return names.includes(h)?h:'accueil'};
function mark(v){
  document.body.dataset.v=v;closeMenus();
}
// once the title page is out of sight, it goes back to its first state
new IntersectionObserver(([e])=>{
  if(e.intersectionRatio>.01)return;
  e.target.classList.remove('open');e.target.querySelector('.go').setAttribute('aria-expanded','false');
},{root:document.getElementById('scroller'),threshold:[0,.01]}).observe(document.getElementById('v-accueil'));
function go(v,smooth=true){
  scroller.scrollTo({top:scene(v).offsetTop,behavior:smooth&&!matchMedia('(prefers-reduced-motion:reduce)').matches?'smooth':'auto'});
}
scroller.addEventListener('scroll',()=>{
  const mid=scroller.scrollTop+scroller.clientHeight/2;
  const v=names.filter(n=>scene(n).offsetTop<=mid).pop()||'accueil';
  if(v!==document.body.dataset.v){mark(v);try{history.replaceState(null,'','#'+v)}catch(e){}}
},{passive:true});
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href^="#"]');if(!a)return;
  const v=a.getAttribute('href').slice(1);if(names.includes(v)){e.preventDefault();go(v)}
});
// the menu icon unfolds to the right; any tap elsewhere, or a change of scene, folds it back
function setMenu(bar,on){bar.classList.toggle('open',on);bar.firstElementChild.setAttribute('aria-expanded',String(on))}
function closeMenus(){document.querySelectorAll('.burgerbar.open').forEach(b=>setMenu(b,false))}
document.addEventListener('click',e=>{
  const bar=e.target.closest('.burgerbar');
  if(bar&&e.target.closest('.burger'))setMenu(bar,!bar.classList.contains('open'));
  else closeMenus();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus()});
window.addEventListener('va',e=>go(e.detail));
// title page: any clear upward swipe goes on to the wheel, even a short one and before any tap
let swipeY=null;const title=scene('accueil');
title.addEventListener('touchstart',e=>{swipeY=e.touches.length===1?e.touches[0].clientY:null},{passive:true});
title.addEventListener('touchend',e=>{if(swipeY!==null&&swipeY-e.changedTouches[0].clientY>40)go('roue');swipeY=null},{passive:true});
window.addEventListener('hashchange',()=>go(fromHash()));
mark(fromHash());go(fromHash(),false);
})();

/* preview: the colour drawer */
(()=>{const g=document.getElementById('v-grille'),b=document.getElementById('colorBtn');
/* largeur de la grille panneau ouvert : toute la place entre le haut de la carte et le panneau, 13 px entre les deux */
const fit=()=>{
  const pane=g.querySelector('.gpane'),card=g.querySelector('#drawer .card'),bar=g.querySelector('.savebar');
  const top=pane.getBoundingClientRect().top-parseFloat(getComputedStyle(pane).marginTop)+13;
  const btn=g.querySelector('#colorBtn').getBoundingClientRect().top; // 13 px au-dessus des boutons
  const room=btn-13-top-(card.offsetHeight+13),w=Math.max(150,Math.min(pane.clientWidth-26,room-28));
  g.style.setProperty('--open-w',w+'px');
  // grand écran : la place en trop se partage au-dessus et en dessous du bloc de la grille
  g.style.setProperty('--pane-top',13+Math.max(0,room-28-w)/2+'px');
};
addEventListener('resize',()=>{if(g.classList.contains('colors'))fit()});
const set=on=>{if(on)fit();g.classList.toggle('colors',on);b.setAttribute('aria-expanded',on);b.querySelector('span').textContent=on?'Fermer':'Fond'};
b.addEventListener('click',()=>set(!g.classList.contains('colors')));
document.getElementById('save').addEventListener('click',()=>set(false));
new MutationObserver(()=>g.classList.toggle('saving',document.getElementById('savesplit').classList.contains('split'))).observe(document.getElementById('savesplit'),{attributes:true});
new MutationObserver(()=>b.style.setProperty('--c',document.getElementById('hex').textContent)).observe(document.getElementById('hex'),{childList:true});
b.style.setProperty('--c',document.getElementById('hex').textContent);
})();
