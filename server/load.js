// load.js <url> <rooms> <secs>: full rooms of 10 walking at 10 Hz; reports delivery delay and loss
const WebSocket=require('ws');const [,,U,R,S]=process.argv;const look={gender:'L',age:'kanak'};const w=t=>new Promise(r=>setTimeout(r,t));
let sent=0,got=0,lat=[],errs={};
async function bot(code){return new Promise(r=>{const s=new WebSocket(U);s.on('open',()=>s.send(JSON.stringify(code?{t:'join',code,n:1,a:1,look}:{t:'create',n:1,a:1,look})));
 s.on('message',d=>{const m=JSON.parse(d);if(m.t==='joined')r([s,m.code]);else if(m.t==='error'){errs[m.code]=(errs[m.code]||0)+1;r([null])}else if(m.e==='pos'){got++;if(got%50===0)lat.push(Date.now()%1e9-m.d.t)}});
 s.on('close',c=>{errs['close'+c]=(errs['close'+c]||0)+1})})}
(async()=>{const all=[];for(let i=0;i<+R;i++){const [h,code]=await bot();if(!h)continue;all.push(h);const rest=await Promise.all(Array.from({length:9},()=>bot(code)));for(const [s] of rest)if(s)all.push(s)}
 console.log('players',all.length);sent=got=0;lat=[];const t0=Date.now();
 const iv=all.map((s,i)=>setInterval(()=>{if(s.readyState===1){sent++;s.send(JSON.stringify({t:'ev',e:'pos',d:{x:i%10,y:0,z:1,r:1,a:'walk',t:Date.now()%1e9}}))}},100));
 await w(+S*1000);iv.forEach(clearInterval);await w(1500);lat.sort((a,b)=>a-b);
 console.log({sent,got,expected:sent*9,delivered:(got/sent/9*100).toFixed(2)+'%',medianMs:lat[lat.length>>1],p99Ms:lat[Math.floor(lat.length*.99)],maxMs:lat.at(-1),errs});process.exit()})();
