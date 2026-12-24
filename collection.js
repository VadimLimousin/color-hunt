/* collection : chaque grille enregistrée est gardée sur l'appareil (IndexedDB) ; une vignette grandit jusqu'à l'image */
(()=>{
const $=id=>document.getElementById(id);
const list=$('vignettes'),empty=$('vide'),viewer=$('viewer'),big=$('big'),del=$('viewDel');
const RM=matchMedia('(prefers-reduced-motion:reduce)');
let items=[],db=null,open=null,busy=false,armed=0;
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const store=mode=>db.transaction('grilles',mode).objectStore('grilles');
const ready=(async()=>{
  try{
    const o=indexedDB.open('color-hunt',1);o.onupgradeneeded=()=>o.result.createObjectStore('grilles',{keyPath:'id'});
    db=await req(o);items=(await req(store('readonly').getAll())).sort((a,b)=>b.id-a.id);
  }catch(e){db=null} // no storage here: the collection lasts until the page is closed
  render();
})();
function render(){
  list.textContent='';empty.hidden=items.length>0;
  items.forEach((it,i)=>{
    it.url=it.url||URL.createObjectURL(it.blob);
    const b=document.createElement('button');b.type='button';b.className='vig';b.setAttribute('aria-label','Voir la grille '+(items.length-i));
    const im=document.createElement('img');im.src=it.url;im.alt='';b.append(im);
    b.addEventListener('click',()=>show(it,b));list.append(b);
  });
}
const same=async(a,b)=>{if(a.size!==b.size)return false;const[x,y]=await Promise.all([a,b].map(async v=>new Uint8Array(await v.arrayBuffer())));return x.every((v,i)=>v===y[i])};
window.addEventListener('garde',async e=>{
  await ready;const blob=e.detail;
  if(items[0]&&await same(items[0].blob,blob))return; // saving the same grid twice keeps one copy
  const it={id:Date.now(),blob};items.unshift(it);render();
  if(db)try{await req(store('readwrite').put({id:it.id,blob}))}catch(err){const t=$('toast');t.textContent='Plus de place pour garder cette grille';t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)}
});
/* the flow: the big image starts exactly over its vignette, then glides to the centre */
function over(el){
  const a=el.getBoundingClientRect(),b=big.getBoundingClientRect();
  return `translate(${a.left-b.left}px,${a.top-b.top}px) scale(${a.width/b.width})`;
}
const flow=(from,to)=>big.animate([{transform:from},{transform:to}],{duration:RM.matches?1:650,easing:'cubic-bezier(.7,0,.2,1)',fill:'both'});
async function show(it,el){
  if(open||busy)return;open={it,el};disarm();big.src=it.url;try{await big.decode()}catch(e){}
  viewer.classList.add('open');viewer.setAttribute('aria-hidden','false');
  big.getAnimations().forEach(a=>a.cancel());flow(over(el),'none');el.style.visibility='hidden';
}
async function close(){
  if(!open||busy)return;busy=true;const{el}=open;
  viewer.classList.remove('open');viewer.setAttribute('aria-hidden','true');
  big.getAnimations().forEach(a=>a.cancel());
  await flow('none',over(el)).finished.catch(()=>{});
  el.style.visibility='';big.getAnimations().forEach(a=>a.cancel());big.removeAttribute('src');open=null;busy=false;
}
function disarm(){clearTimeout(armed);armed=0;del.textContent='Retirer';del.classList.remove('arm')}
viewer.addEventListener('click',e=>{if(e.target!==del)close()});
del.addEventListener('click',async()=>{
  if(!open||busy)return;
  if(!armed){del.textContent='Toucher encore pour retirer';del.classList.add('arm');armed=setTimeout(disarm,3000);return}
  const{it}=open;disarm();await close();
  items=items.filter(x=>x!==it);URL.revokeObjectURL(it.url);render();
  if(db)try{await req(store('readwrite').delete(it.id))}catch(e){}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
addEventListener('hashchange',close);
})();
