(function(){
let S=JSON.parse(localStorage.getItem('gaonHouse2')||'{"lv":1,"gold":500,"owned":{},"placed":[]}');
const names=['침대','식탁','의자','러그','책장','서랍장','화분','샹들리에','소파','테이블','주방','보물상자','액자','원형러그','벽난로','곰인형'];
let sel=null,el,char={x:50,y:80,tx:50,ty:80},raf;
const save=()=>localStorage.setItem('gaonHouse2',JSON.stringify(S));
function open(){
 if(el){el.style.display='flex';render();return;}
 el=document.createElement('div');el.style.cssText='position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,.75);display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;';
 el.innerHTML=`<div style="width:min(720px,100%);max-height:94dvh;overflow:auto;background:#FFF7ED;border-radius:20px;padding:16px;box-sizing:border-box;font-family:sans-serif">
 <div style="display:flex;justify-content:space-between"><b style="font-size:20px">🏠 가온이 집 Lv.${S.lv}</b><button id="gh-x" style="border:0;border-radius:10px;padding:9px 14px;background:#92400E;color:white;font-weight:800;cursor:pointer">농장으로 나가기</button></div><div id="gh-body"></div></div>`;
 document.body.appendChild(el);el.querySelector('#gh-x').onclick=()=>{el.style.display='none';cancelAnimationFrame(raf);};render();
}
function render(){
 const b=el.querySelector('#gh-body');
 b.innerHTML=`<p>골드 ${S.gold} ${S.lv<2?'<button id="gh-up" style="border:0;border-radius:10px;padding:9px 14px;background:#92400E;color:white;font-weight:800;cursor:pointer">Lv.2 확장 (300골드)</button>':''}</p>
 <div id="gh-room" style="position:relative;overflow:hidden;border-radius:14px;background:#111827;cursor:pointer">
 <img src="js/gaon-pet/gaon-assets/house_lv${S.lv}.png" style="width:100%;display:block">
 <div id="gh-char" style="position:absolute;width:54px;height:54px;transform:translate(-50%,-100%);font-size:44px;pointer-events:none"><img src="js/gaon-pet/gaon-assets/gaon_char.png" style="width:54px;height:54px;object-fit:contain"></div></div>
 <h3>가구 상점</h3><div id="gh-shop" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px"></div>
 <p style="color:#64748B;font-size:13px">바닥을 누르면 가온이가 걸어가요. 가구 선택 후 바닥을 누르면 배치, 배치 가구는 드래그 이동·더블클릭 회수돼요.</p>`;
 const room=b.querySelector('#gh-room'),ch=b.querySelector('#gh-char');
 S.placed.forEach((p,idx)=>{const f=document.createElement('div');
  f.style.cssText=`position:absolute;left:${p.x}%;top:${p.y}%;width:18%;aspect-ratio:1;transform:translate(-50%,-100%);background-image:url(js/gaon-pet/gaon-assets/furniture_4x4.png);background-size:400% 400%;background-position:${(p.f%4)*33.333}% ${Math.floor(p.f/4)*33.333}%;cursor:grab;touch-action:none;`;
  f.onpointerdown=e=>{e.stopPropagation();const move=ev=>{const r=room.getBoundingClientRect();p.x=(ev.clientX-r.left)/r.width*100;p.y=(ev.clientY-r.top)/r.height*100;f.style.left=p.x+'%';f.style.top=p.y+'%';};
   const up=()=>{save();removeEventListener('pointermove',move);removeEventListener('pointerup',up);};
   addEventListener('pointermove',move);addEventListener('pointerup',up);};
  f.ondblclick=()=>{S.placed.splice(idx,1);save();render();};
  room.appendChild(f);});
 room.onclick=e=>{const r=room.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*100,y=(e.clientY-r.top)/r.height*100;
  if(sel!==null&&(S.owned[sel]||0)>S.placed.filter(p=>p.f===sel).length){S.placed.push({f:sel,x,y});save();render();return;}
  char.tx=x;char.ty=Math.max(35,y);};
 const shop=b.querySelector('#gh-shop');
 names.forEach((n,i)=>{const btn=document.createElement('button');
  btn.innerHTML=`<span style="display:block;height:64px;background-image:url(js/gaon-pet/gaon-assets/furniture_4x4.png);background-size:400% 400%;background-position:${(i%4)*33.333}% ${Math.floor(i/4)*33.333}%"></span>${n}<br>${S.owned[i]?'보유 '+S.owned[i]:'50골드'}`;
  btn.style.cssText='border:'+(sel===i?'3px solid #2563EB':'1px solid #E2E8F0')+';border-radius:12px;background:white;padding:6px;cursor:pointer;';
  btn.onclick=()=>{if(!S.owned[i]){if(S.gold<50)return alert('골드가 부족해요.');S.gold-=50;S.owned[i]=1;}sel=sel===i?null:i;save();render();};
  shop.appendChild(btn);});
 const up=b.querySelector('#gh-up');if(up)up.onclick=()=>{if(S.gold<300)return alert('골드가 부족해요.');S.gold-=300;S.lv=2;save();el.remove();el=null;open();};
 cancelAnimationFrame(raf);
 const step=()=>{char.x+=(char.tx-char.x)*.06;char.y+=(char.ty-char.y)*.06;ch.style.left=char.x+'%';ch.style.top=char.y+'%';raf=requestAnimationFrame(step);};step();
}
window.GaonHouse={open};
})();
