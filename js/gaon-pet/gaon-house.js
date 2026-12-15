(function(){
let S=JSON.parse(localStorage.getItem('gaonHouse')||'{"lv":1,"gold":500,"owned":{},"placed":{}}');
const names=['침대','식탁','의자','러그','책장','서랍장','화분','샹들리에','소파','테이블','주방','보물상자','액자','원형러그','벽난로','곰인형'];
let sel=null,el;
const save=()=>localStorage.setItem('gaonHouse',JSON.stringify(S));
function open(){
 if(el){el.style.display='flex';render();return;}
 el=document.createElement('div');el.style.cssText='position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,.75);display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;';
 el.innerHTML=`<div style="width:min(720px,100%);max-height:94dvh;overflow:auto;background:#FFF7ED;border-radius:20px;padding:16px;box-sizing:border-box;font-family:sans-serif">
 <div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:20px">🏠 가온이 집 Lv.${S.lv}</b><button id="gh-x">농장으로 나가기</button></div>
 <div id="gh-body"></div></div>`;
 document.body.appendChild(el);el.querySelector('#gh-x').onclick=()=>el.style.display='none';render();
}
function render(){
 const b=el.querySelector('#gh-body');
 b.innerHTML=`<p>골드 ${S.gold} ${S.lv<2?'<button id="gh-up">Lv.2 확장 (300골드)</button>':''}</p>
 <div style="position:relative"><img src="js/gaon-pet/gaon-assets/house_lv${S.lv}.png" style="width:100%;border-radius:14px;background:#111827" onerror="this.style.minHeight='420px'">
 <div id="gh-grid" style="position:absolute;inset:28% 8% 6% 8%;display:grid;grid-template-columns:repeat(6,1fr);grid-template-rows:repeat(4,1fr)"></div></div>
 <h3>가구 상점</h3><div id="gh-shop" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px"></div>
 <p style="color:#64748B;font-size:13px">가구 선택 후 실내 칸을 누르면 배치, 배치된 칸을 누르면 회수돼요.</p>`;
 const grid=b.querySelector('#gh-grid');
 for(let i=0;i<24;i++){const c=document.createElement('button');c.style.cssText='border:1px dashed rgba(255,255,255,.35);background:transparent;padding:0;cursor:pointer;';
  const f=S.placed[i];if(f!==undefined)c.innerHTML=`<span style="display:block;width:100%;height:100%;background-image:url(js/gaon-pet/gaon-assets/furniture_4x4.png);background-size:400% 400%;background-position:${(f%4)*33.333}% ${Math.floor(f/4)*33.333}%"></span>`;
  c.onclick=()=>{if(S.placed[i]!==undefined){delete S.placed[i];}else if(sel!==null&&(S.owned[sel]||0)>Object.values(S.placed).filter(v=>v===sel).length){S.placed[i]=sel;}save();render();};
  grid.appendChild(c);}
 const shop=b.querySelector('#gh-shop');
 names.forEach((n,i)=>{const btn=document.createElement('button');btn.innerHTML=`<span style="display:block;height:64px;background-image:url(js/gaon-pet/gaon-assets/furniture_4x4.png);background-size:400% 400%;background-position:${(i%4)*33.333}% ${Math.floor(i/4)*33.333}%"></span>${n}<br>${S.owned[i]?'보유 '+S.owned[i]:'50골드'}`;
  btn.style.cssText='border:'+(sel===i?'3px solid #2563EB':'1px solid #E2E8F0')+';border-radius:12px;background:white;padding:6px;cursor:pointer;';
  btn.onclick=()=>{if(!S.owned[i]){if(S.gold<50)return alert('골드가 부족해요.');S.gold-=50;S.owned[i]=1;}sel=i;save();render();};
  shop.appendChild(btn);});
 const up=b.querySelector('#gh-up');if(up)up.onclick=()=>{if(S.gold<300)return alert('골드가 부족해요.');S.gold-=300;S.lv=2;save();el.remove();el=null;open();};
}
setInterval(()=>{
 if(document.querySelector('canvas')&&!document.getElementById('gaon-house-btn')){
  const b=document.createElement('button');b.id='gaon-house-btn';b.textContent='🏠 집';
  b.style.cssText='position:fixed;right:16px;bottom:220px;z-index:9998;border:0;border-radius:999px;padding:11px 16px;background:#92400E;color:white;font-weight:800;cursor:pointer;';
  b.onclick=open;document.body.appendChild(b);
 }
},1000);
window.GaonHouse={open};
})();
