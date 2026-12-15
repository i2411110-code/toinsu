(function(){
let el,ctx,x=2,y=2,floor=1,hp=100,gold=0,dex={},party=[],mon=null;
const W=15,H=11;
const MON=[['슬라임','🟢',30,6],['버섯몬','🍄',38,7],['박쥐','🦇',34,9],['해골','💀',45,10],['고블린','👺',50,11],['늑대','🐺',55,13],['거미','🕷️',48,12],['골렘','🗿',80,14],['드래곤','🐉',120,22]];
const walls=new Set();for(let i=0;i<W;i++){walls.add(i+',0');walls.add(i+','+(H-1));}for(let i=0;i<H;i++){walls.add('0,'+i);walls.add((W-1)+','+i);}
[[4,3],[4,4],[4,5],[8,2],[8,3],[10,7],[10,8],[6,8]].forEach(p=>walls.add(p.join(',')));
function open(){
 if(el){el.style.display='flex';draw();return;}
 el=document.createElement('div');el.style.cssText='position:fixed;inset:0;z-index:10050;background:rgba(2,6,23,.8);display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;';
 el.innerHTML=`<div style="width:min(620px,100%);background:#0F172A;color:white;border-radius:20px;padding:16px;box-sizing:border-box;font-family:sans-serif">
 <div style="display:flex;justify-content:space-between"><b>🏰 가온이 던전 지하 ${floor}층</b><button id="gd-x">닫기</button></div>
 <p id="gd-info"></p><canvas id="gd-c" width="600" height="440" style="width:100%;image-rendering:pixelated;border-radius:12px;background:#111827"></canvas>
 <div id="gd-act" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:10px"></div>
 <div style="display:grid;grid-template-columns:repeat(3,64px);justify-content:center;gap:6px;margin-top:12px">
 <span></span><button data-d="0,-1">▲</button><span></span><button data-d="-1,0">◀</button><button data-d="0,1">▼</button><button data-d="1,0">▶</button></div>
 <p style="color:#94A3B8;font-size:13px">방향키·WASD·버튼으로 이동해요. 몬스터와 만나면 공격하거나 포획하세요.</p></div>`;
 document.body.appendChild(el);ctx=el.querySelector('#gd-c').getContext('2d');
 el.querySelector('#gd-x').onclick=()=>el.style.display='none';
 el.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{const d=b.dataset.d.split(',').map(Number);move(d[0],d[1]);});
 document.addEventListener('keydown',e=>{if(el.style.display==='none')return;const k=e.key.toLowerCase();if(k==='arrowup'||k==='w')move(0,-1);if(k==='arrowdown'||k==='s')move(0,1);if(k==='arrowleft'||k==='a')move(-1,0);if(k==='arrowright'||k==='d')move(1,0);});
 draw();
}
function move(dx,dy){if(mon)return;const nx=x+dx,ny=y+dy;if(walls.has(nx+','+ny))return;x=nx;y=ny;if(Math.random()<.28)encounter();draw();}
function encounter(){const m=MON[Math.min(MON.length-1,Math.floor(Math.random()*(3+floor)))];mon={name:m[0],icon:m[1],hp:m[2]+floor*3,atk:m[3]+floor};}
function draw(){
 el.querySelector('#gd-info').textContent=`체력 ${hp} · 골드 ${gold} · 도감 ${Object.keys(dex).length}/${MON.length} · 내 몬스터 ${party.length}마리`;
 ctx.clearRect(0,0,600,440);
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){ctx.fillStyle=walls.has(i+','+j)?'#334155':((i+j)%2?'#1E293B':'#243044');ctx.fillRect(i*40,j*40,40,40);ctx.strokeStyle='#0F172A';ctx.strokeRect(i*40,j*40,40,40);}
 ctx.font='30px serif';ctx.textAlign='center';ctx.fillText('🐻‍❄️',x*40+20,y*40+31);
 if(mon)ctx.fillText(mon.icon,Math.min(W-2,x+2)*40+20,y*40+31);
 const a=el.querySelector('#gd-act');
 a.innerHTML=mon?`<button id="gd-atk">⚔️ 공격</button><button id="gd-cap">🔮 포획</button><button id="gd-run">🏃 도망</button>`:'';
 a.querySelectorAll('button').forEach(b=>b.style.cssText='border:0;border-radius:12px;padding:13px;background:#2563EB;color:white;font-weight:800;cursor:pointer;');
 if(mon){
  el.querySelector('#gd-atk').onclick=()=>{mon.hp-=12+Math.floor(Math.random()*10);if(mon.hp<=0){gold+=10+floor*2;floor++;mon=null;}else hp-=mon.atk;check();draw();};
  el.querySelector('#gd-cap').onclick=()=>{if(Math.random()<.55){dex[mon.name]=1;party.push(mon);floor++;mon=null;}else hp-=mon.atk;check();draw();};
  el.querySelector('#gd-run').onclick=()=>{mon=null;draw();};
 }
}
function check(){if(hp<=0){hp=100;floor=Math.max(1,floor-1);mon=null;alert('마을로 돌아왔어요.');}}
window.GaonDungeon={open};
})();
