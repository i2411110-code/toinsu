(function(){
let el,ctx,roads=new Set(),houses=[],dests=[],cars=[],score=0,day=1,timer;
const W=16,H=12,C=38,colors=['#EF4444','#2563EB','#F59E0B','#10B981'];
function open(){
 if(el){el.style.display='flex';draw();return;}
 el=document.createElement('div');el.style.cssText='position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,.72);display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;';
 el.innerHTML=`<div style="width:min(680px,100%);background:#F8FAFC;color:#0F172A;border-radius:20px;padding:16px;box-sizing:border-box;font-family:sans-serif">
 <div style="display:flex;justify-content:space-between"><b style="font-size:20px">🛣️ 가온이 도로 연결</b><button id="gr-x">닫기</button></div>
 <p id="gr-info"></p><canvas id="gr-c" width="${W*C}" height="${H*C}" style="width:100%;border-radius:14px;background:#E2E8F0;touch-action:none"></canvas>
 <p style="color:#64748B;font-size:13px">드래그해서 같은 색 집과 목적지를 도로로 연결하세요. 다시 드래그하면 지워져요.</p></div>`;
 document.body.appendChild(el);ctx=el.querySelector('#gr-c').getContext('2d');
 el.querySelector('#gr-x').onclick=()=>el.style.display='none';
 reset();bind();timer=setInterval(tick,900);
}
function reset(){houses=[{x:2,y:3,c:0},{x:2,y:8,c:1}];dests=[{x:13,y:3,c:0,need:0},{x:13,y:8,c:1,need:0}];}
function bind(){
 const cv=el.querySelector('#gr-c');let down=false,erase=false;
 const pos=e=>{const r=cv.getBoundingClientRect();return{x:Math.floor((e.clientX-r.left)/r.width*W),y:Math.floor((e.clientY-r.top)/r.height*H)};};
 cv.onpointerdown=e=>{down=true;const p=pos(e);erase=roads.has(p.x+','+p.y);paint(p);};
 cv.onpointermove=e=>{if(down)paint(pos(e));};
 cv.onpointerup=()=>down=false;
 function paint(p){if(p.x<0||p.y<0||p.x>=W||p.y>=H)return;const k=p.x+','+p.y;erase?roads.delete(k):roads.add(k);draw();}
}
function path(a,b){
 const q=[[a.x,a.y]],prev={},seen=new Set([a.x+','+a.y]);
 while(q.length){const[x,y]=q.shift();if(x===b.x&&y===b.y){const p=[];let k=x+','+y;while(k){p.unshift(k.split(',').map(Number));k=prev[k];}return p;}
 for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,k=nx+','+ny;if(seen.has(k))continue;if(!roads.has(k)&&!(nx===b.x&&ny===b.y))continue;seen.add(k);prev[k]=x+','+y;q.push([nx,ny]);}}
 return null;
}
function tick(){
 if(!el||el.style.display==='none')return;
 dests.forEach(d=>{d.need++;const h=houses.find(h=>h.c===d.c);const p=h&&path(h,d);if(p&&d.need>2){cars.push({p,i:0,c:d.c});d.need=0;}});
 cars=cars.filter(car=>{car.i++;if(car.i>=car.p.length){score++;return false;}return true;});
 if(score>0&&score%10===0&&houses.length<4){const c=houses.length;houses.push({x:2,y:1+c*3,c});dests.push({x:13,y:1+c*3,c,need:0});}
 draw();
}
function draw(){
 el.querySelector('#gr-info').textContent=`배달 완료 ${score}건 · 도로 ${roads.size}칸`;
 ctx.clearRect(0,0,W*C,H*C);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){ctx.fillStyle=(x+y)%2?'#E8EEF5':'#EDF2F7';ctx.fillRect(x*C,y*C,C,C);}
 ctx.fillStyle='#475569';roads.forEach(k=>{const[x,y]=k.split(',').map(Number);ctx.fillRect(x*C+3,y*C+3,C-6,C-6);});
 houses.forEach(h=>{ctx.fillStyle=colors[h.c];ctx.fillRect(h.x*C+5,h.y*C+5,C-10,C-10);ctx.font='20px serif';ctx.fillText('🏠',h.x*C+8,h.y*C+27);});
 dests.forEach(d=>{ctx.fillStyle=colors[d.c];ctx.beginPath();ctx.arc(d.x*C+C/2,d.y*C+C/2,16,0,7);ctx.fill();ctx.font='18px serif';ctx.fillText('📦',d.x*C+9,d.y*C+26);});
 cars.forEach(car=>{const[x,y]=car.p[Math.min(car.i,car.p.length-1)];ctx.font='22px serif';ctx.fillText('🚗',x*C+7,y*C+28);});
}
window.GaonDungeon={open};
})();
