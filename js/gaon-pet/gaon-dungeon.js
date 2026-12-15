
(function(){
const MON=[['슬라임','🟢',30,6],['버섯몬','🍄',38,7],['박쥐','🦇',34,9],['해골','💀',45,10],['고블린','👺',50,11],['늑대','🐺',55,13],['거미','🕷️',48,12],['골렘','🗿',80,14],['불도마뱀','🦎',60,15],['얼음여우','🦊',58,16],['그림자냥','🐈‍⬛',52,18],['드래곤','🐉',120,22]];
let S=JSON.parse(localStorage.getItem('gaonDungeon')||'{"floor":1,"hp":100,"max":100,"gold":0,"dex":{},"party":[]}');
const save=()=>localStorage.setItem('gaonDungeon',JSON.stringify(S));
let cur=null,el;
function open(){
 if(el){el.style.display='flex';render();return;}
 el=document.createElement('div');
 el.style.cssText='position:fixed;inset:0;z-index:10050;background:rgba(2,6,23,.72);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;';
 el.innerHTML=`<div style="width:min(560px,100%);max-height:92dvh;overflow:auto;background:#0F172A;color:#F1F5F9;border-radius:20px;padding:18px;box-sizing:border-box;font-family:sans-serif;">
 <div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:20px">🏰 가온이 던전</b><button id="gd-x" style="border:0;background:#1E293B;color:white;border-radius:10px;padding:8px 12px">닫기</button></div>
 <div id="gd-body"></div></div>`;
 document.body.appendChild(el);
 el.querySelector('#gd-x').onclick=()=>el.style.display='none';
 render();
}
function render(){
 const b=el.querySelector('#gd-body');
 const dex=Object.keys(S.dex).length;
 b.innerHTML=`<p>지하 <b>${S.floor}층</b> · 체력 ${S.hp}/${S.max} · 골드 ${S.gold} · 도감 ${dex}/${MON.length}</p>
 ${cur?`<div style="text-align:center;padding:18px;background:#1E293B;border-radius:16px"><div style="font-size:72px">${cur[1]}</div><b>${cur[0]}</b><div>체력 ${cur.hp}</div></div>
 <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:12px">
 <button data-a="atk">⚔️ 공격</button><button data-a="cap">🔮 포획</button><button data-a="run">🏃 도망</button></div>`
 :`<div style="text-align:center;padding:28px;background:#1E293B;border-radius:16px"><div style="font-size:64px">🐻‍❄️</div><p>어두운 던전 입구에 서 있어요.</p></div>
 <button data-a="go" style="width:100%;margin-top:12px">탐험하기</button>
 <button data-a="heal" style="width:100%;margin-top:8px">회복하기 (골드 20)</button>`}
 <h3>내 몬스터</h3><div>${S.party.length?S.party.map(m=>`${m[1]} ${m[0]} Lv.${m.lv}`).join('<br>'):'아직 없어요.'}</div>`;
 b.querySelectorAll('button').forEach(x=>{x.style.cssText='border:0;border-radius:12px;padding:13px;background:#2563EB;color:white;font-weight:800;cursor:pointer;';x.onclick=()=>act(x.dataset.a);});
}
function act(a){
 if(a==='go'){const m=MON[Math.min(MON.length-1,Math.floor(Math.random()*Math.min(MON.length,3+S.floor)))];cur=[...m];cur.hp=m[2]+S.floor*3;cur.atk=m[3]+S.floor;}
 if(a==='heal'&&S.gold>=20){S.gold-=20;S.hp=S.max;}
 if(a==='run')cur=null;
 if(a==='atk'&&cur){cur.hp-=12+Math.floor(Math.random()*10);if(cur.hp<=0){S.gold+=10+S.floor*2;S.floor++;cur=null;}else hurt();}
 if(a==='cap'&&cur){if(Math.random()<.55){S.dex[cur[0]]=1;S.party.push([cur[0],cur[1],cur[2],cur[3],lv=1]);S.party[S.party.length-1].lv=1;cur=null;S.floor++;}else hurt();}
 if(S.hp<=0){S.hp=S.max;S.floor=Math.max(1,S.floor-1);cur=null;alert('마을로 돌아왔어요.');}
 save();render();
}
function hurt(){S.hp-=cur.atk;}
const btn=document.createElement('button');btn.textContent='🏰 던전';
btn.style.cssText='position:fixed;right:16px;bottom:150px;z-index:9998;border:0;border-radius:999px;padding:11px 16px;background:#0F172A;color:white;font-weight:800;box-shadow:0 8px 20px rgba(0,0,0,.25);cursor:pointer;';
btn.onclick=open;document.body.appendChild(btn);
window.GaonDungeon={open};
})();
