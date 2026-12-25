/* ---- effetto pressione su tutti i pulsanti ---- */
{let b=null,t0=0,x,y;const via=()=>{const k=b;b=null;if(k)setTimeout(()=>k.classList.remove('pigiato'),Math.max(0,140-(performance.now()-t0)))};
document.addEventListener('pointerdown',e=>{via();const k=e.target.closest('button');if(!k||k.disabled)return;b=k;t0=performance.now();x=e.clientX;y=e.clientY;k.classList.add('pigiato')});
document.addEventListener('pointermove',e=>{if(b&&Math.hypot(e.clientX-x,e.clientY-y)>12)via()});for(const v of ['pointerup','pointercancel'])document.addEventListener(v,via);document.addEventListener('touchstart',()=>{},{passive:true})}
/* ---- scorri verso destra per tornare indietro ---- */
export function scorri(ui){const app=document.querySelector('#app'),SCHEDE=['home','str','sal','imp'];let x0,y0,t0,st=0,cur,pre,W,scheda;
const el=i=>document.getElementById(i),pulisci=()=>{for(const s of [cur,pre])if(s){s.classList.remove('trascina','assesta');s.style.transform=s.style.zIndex=''}};
app.addEventListener('touchstart',e=>{if(st===3)return;st=0;if(e.touches.length>1||ui.qui==='home'||document.querySelector('.fogliob.on'))return;if(e.target.closest('input,.filtri,.presa,#fg,.attivo,.zoomato,[contenteditable],[data-ord],#otto'))return;x0=e.touches[0].clientX;y0=e.touches[0].clientY;t0=performance.now();st=1},{passive:true});
app.addEventListener('touchmove',e=>{if(!st||st===3)return;const dx=e.touches[0].clientX-x0,dy=e.touches[0].clientY-y0;
 if(st===1){if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)||dx<-8){st=0;return}if(dx<12)return;st=2;W=app.clientWidth;scheda=SCHEDE.includes(ui.qui);cur=el(ui.qui);pre=el(scheda?'home':ui.via[ui.via.length-1]||'home');cur.classList.add('trascina');pre.classList.add('trascina');if(!scheda){cur.style.zIndex=14;if(!SCHEDE.includes(pre.id))pre.style.zIndex=13;else el('barra').hidden=el('luce').hidden=false;if(el('arn'))el('arn').hidden=true}}
 e.preventDefault();const d=Math.max(0,dx-12);cur.style.transform=`translateX(${d}px)`;pre.style.transform=`translateX(${scheda?d-W:0}px)`},{passive:false});
const fine=e=>{if(st!==2){if(st!==3)st=0;return}st=3;const d=(e.changedTouches[0]?.clientX??x0)-x0,ok=e.type==='touchend'&&(d>W*.33||d>45&&d/(performance.now()-t0)>.45),qua=ui.qui,c=cur,p=pre;for(const s of [c,p]){s.classList.remove('trascina');s.classList.add('assesta')}c.getBoundingClientRect();c.style.transform=`translateX(${ok?W:0}px)`;p.style.transform=`translateX(${scheda&&!ok?-W:0}px)`;
 setTimeout(()=>{if(ok){const dove=scheda?'home':ui.via.pop()||'home',y=p.scrollTop;c.style.transition=p.style.transition='none';pulisci();ui.vai(dove,1);p.scrollTop=y;requestAnimationFrame(()=>requestAnimationFrame(()=>{c.style.transition=p.style.transition=''}))}else{pulisci();ui.vai(qua,2)}st=0},230)};
app.addEventListener('touchend',fine);app.addEventListener('touchcancel',fine)}

/* ---- tieni premuto e sposta ---- */
let mosso=false;document.addEventListener("click",e=>{if(mosso){e.stopPropagation();e.preventDefault();mosso=false}},true);
export function sposta(g,fatto){let t,b,x0,y0,posti,on=false,cx,cy;
 const fine=()=>{clearTimeout(t);if(on){b.classList.remove('preso');b.style.transform='';g.classList.remove('tremo');on=false;mosso=true;setTimeout(()=>mosso=false,350);fatto([...g.children])}b=null};
 g.addEventListener('contextmenu',e=>e.preventDefault());g.addEventListener('touchmove',e=>{if(on)e.preventDefault()},{passive:false});
 g.addEventListener('pointerdown',e=>{b=e.target.closest('button');if(!b)return;x0=e.clientX;y0=e.clientY;const id=e.pointerId;t=setTimeout(()=>{if(!b)return;on=true;posti=[...g.children].map(k=>k.getBoundingClientRect());const r=b.getBoundingClientRect();cx=r.left+r.width/2-x0;cy=r.top+r.height/2-y0;try{g.setPointerCapture(id)}catch{}g.classList.add('tremo');b.classList.add('preso');b.style.transform='scale(1.12)';navigator.vibrate?.(10)},360)});
 g.addEventListener('pointermove',e=>{if(!b)return;if(!on){if(Math.hypot(e.clientX-x0,e.clientY-y0)>9){clearTimeout(t);b=null}return}
  const X=e.clientX+cx,Y=e.clientY+cy;let m=0,dm=1e9;posti.forEach((r,i)=>{const d=Math.hypot(r.left+r.width/2-X,r.top+r.height/2-Y);if(d<dm){dm=d;m=i}});
  const k=[...g.children],da=k.indexOf(b);if(m!==da){const pr=new Map(k.filter(z=>z!==b).map(z=>[z,z.getBoundingClientRect()]));g.insertBefore(b,m>da?k[m].nextSibling:k[m]);pr.forEach((r,z)=>{z.style.transition='none';z.style.transform='';const n=z.getBoundingClientRect();z.style.transform=`translate(${r.left-n.left}px,${r.top-n.top}px)`;requestAnimationFrame(()=>{z.style.transition='transform .22s';z.style.transform=''})})}
  const r=posti[[...g.children].indexOf(b)];b.style.transform=`translate(${X-r.left-r.width/2}px,${Y-r.top-r.height/2}px) scale(1.12)`});
 for(const v of ['pointerup','pointercancel'])g.addEventListener(v,fine)}
