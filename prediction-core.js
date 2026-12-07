/* NUMERIQ AI · Núcleo estadístico 2.6
 * Motores aislados por juego/sorteo, suavizado y evaluación walk-forward.
 * Los índices son descriptivos; no convierten sorteos aleatorios en predicciones.
 */
(()=>{'use strict';
const VERSION='2.6.1';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const digitsOnly=v=>String(v??'').replace(/\D/g,'');
const validTris=rows=>(rows||[]).map(x=>typeof x==='string'?x: x.value).map(digitsOnly).filter(x=>/^\d{5}$/.test(x));
function parseNumbers(value,max,need){
 const nums=String(value??'').match(/\d{1,2}/g);
 if(!nums)return null;
 const a=nums.map(Number);
 return a.length===need&&a.every(n=>Number.isInteger(n)&&n>=1&&n<=max)&&new Set(a).size===need?a:null;
}
function validNumberRows(rows,max,need){
 return (rows||[]).map(x=>typeof x==='string'?x:x.value).map(v=>parseNumbers(v,max,need)).filter(Boolean);
}
function profileTris(history,windowSize=60){
 const rows=validTris(history).slice(-windowSize),n=rows.length;
 return Array.from({length:5},(_,p)=>{
  const count=Array(10).fill(0),recent=Array(10).fill(0),ema=Array(10).fill(0),gap=Array(10).fill(n+1),transition=Array.from({length:10},()=>Array(10).fill(1));
  rows.forEach((row,i)=>{
   const d=Number(row[p]),age=n-1-i;
   count[d]++; if(age<Math.min(20,n))recent[d]++;
   for(let k=0;k<10;k++)ema[k]*=.94;
   ema[d]+=.06;
   gap[d]=age;
   if(i>0)transition[Number(rows[i-1][p])][d]++;
  });
  const prior=1,den=n+10,recentDen=Math.min(20,n)+10;
  const last=rows.length?Number(rows[rows.length-1][p]):null;
  return {count,recent,ema,gap,transition,den,recentDen,last,n};
 });
}
function strategyScore(p,d,strategy){
 const freq=(p.count[d]+1)/p.den;
 const recent=(p.recent[d]+1)/p.recentDen;
 const ema=p.ema[d];
 const gap=(p.gap[d]+1)/(p.n+2);
 const trans=p.last===null?.1:(p.transition[p.last][d]/p.transition[p.last].reduce((a,b)=>a+b,0));
 if(strategy==='frecuencia')return .75*freq+.25*.1;
 if(strategy==='reciente')return .65*recent+.35*.1;
 if(strategy==='ema')return .65*ema+.35*.1;
 if(strategy==='rezago')return .7*gap+.3*.1;
 if(strategy==='transicion')return .7*trans+.3*.1;
 return .35*freq+.25*recent+.20*ema+.10*gap+.10*trans;
}
function pick(weights,rng){
 const safe=weights.map(x=>Math.max(1e-8,Number(x)||0)),sum=safe.reduce((a,b)=>a+b,0);
 let r=rng()*sum;
 for(let i=0;i<safe.length;i++){r-=safe[i];if(r<=0)return i;}
 return safe.length-1;
}
function seeded(seed){
 let x=(Number(seed)||0x6d2b79f5)>>>0;
 return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};
}
function historySeed(rows){let h=2166136261;for(const c of rows.join('|')){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
function generateTris(history,count=1,digits=5,windowSize=60,salt){
 const rows=validTris(history),profile=profileTris(rows,windowSize),rng=seeded(historySeed(rows)+digits*7919+count*104729+(salt===undefined?Math.floor(Math.random()*4294967296):Number(salt)));
 const out=[],seen=new Set(),limit=clamp(Number(count)||1,1,100);
 const weights=profile.slice(5-digits).map(p=>Array.from({length:10},(_,d)=>{
  const model=.50*strategyScore(p,d,'frecuencia')+.25*strategyScore(p,d,'reciente')+.15*strategyScore(p,d,'ema')+.10*.1;
  return .65+3.5*model;
 }));
 let tries=0;
 while(out.length<limit&&tries<limit*150){tries++;let value='';
  for(let p=0;p<digits;p++){
   const w=weights[p].map((v,d)=>v*(1+out.reduce((penalty,old)=>penalty+(old[p]===String(d)?-.10:0),0)));
   value+=String(pick(w,rng));
  }
  if(!seen.has(value)){seen.add(value);out.push(value);}
 }
 return out;
}
const STRATEGIES=[
 ['FRECUENCIA','frecuencia'],['IMPULSO RECIENTE','reciente'],['EMA','ema'],
 ['REZAGO (EXPERIMENTAL)','rezago'],['TRANSICIÓN (EXPERIMENTAL)','transicion'],
 ['CONSENSO SUAVIZADO','consenso'],['VENTANA CORTA','reciente'],
 ['VENTANA LARGA','frecuencia'],['DIVERSIDAD','consenso'],['BASE NEUTRAL','neutral']
];
function trisStrategies(history,windowSize=60){
 const rows=validTris(history),out=[],seen=new Set();
 STRATEGIES.forEach(([name,kind],idx)=>{
  const sample=idx===6?rows.slice(-10):idx===7?rows.slice(-60):rows.slice(-windowSize);
  const prof=profileTris(sample,windowSize);
  const rng=seeded(historySeed(sample)+(idx+1)*65537);
  let value='';
  for(let p=0;p<5;p++){
   const weights=Array.from({length:10},(_,d)=>{
    if(kind==='neutral')return 1;
    return .7+4*strategyScore(prof[p],d,kind);
   });
   value+=String(pick(weights,rng));
  }
  if(seen.has(value)){
   let alt=generateTris(sample,1,5,windowSize)[0]||value;
   for(let j=0;j<10&&seen.has(alt);j++)alt=generateTris(sample,1,5,windowSize+j+1)[0]||alt;
   value=alt;
  }
  seen.add(value);out.push({name,value,score:kind==='neutral'?'BASE': 'ÍNDICE RELATIVO'});
 });
 return out;
}
function weightedNumberRows(history,max,need,count,salt){
 const rows=validNumberRows(history,max,need),n=rows.length,frequency=Array(max+1).fill(0),recent=Array(max+1).fill(0);
 rows.forEach((row,i)=>row.forEach(v=>{frequency[v]++;if(i>=Math.max(0,n-20))recent[v]++;}));
 const freqDen=Math.max(1,n*need),recentDen=Math.max(1,Math.min(20,n)*need);
 const weights=Array.from({length:max},(_,i)=>{
  const v=i+1,uniform=need/max;
  const f=(frequency[v]+.5)/(freqDen+.5*max),r=(recent[v]+.5)/(recentDen+.5*max);
  // Fuerte contracción hacia uniforme para no sobreajustar fluctuaciones aleatorias.
  return Math.max(.75,1+1.8*(f-uniform)+1.2*(r-uniform));
 });
 const rng=seeded(historySeed(rows.map(r=>r.join(',')))+max*97+need*193+count*389+(salt===undefined?Math.floor(Math.random()*4294967296):Number(salt)));
 const out=[],seen=new Set(),limit=clamp(Number(count)||1,1,30);
 let attempts=0;
 while(out.length<limit&&attempts<limit*300){
  attempts++;const pool=Array.from({length:max},(_,i)=>i+1),nums=[];
  while(nums.length<need&&pool.length){
   const w=pool.map(v=>weights[v-1]*(1+out.reduce((penalty,old)=>penalty+(old.includes(v)?-.035:0),0)));
   nums.push(pool.splice(pick(w,rng),1)[0]);
  }
  nums.sort((a,b)=>a-b);
  const key=nums.join('-');
  if(seen.has(key))continue;
  seen.add(key);out.push(nums);
 }
 return out;
}
function generateZodiac(history,count=1,salt){
 const entries=(history||[]).map(v=>{const m=String(typeof v==='string'?v:v.value||'').match(/^(\d{4})\s*[|·-]\s*(Aries|Tauro|Géminis|Cáncer|Leo|Virgo|Libra|Escorpio|Sagitario|Capricornio|Acuario|Piscis)$/i);return m?{number:m[1],sign:m[2]}:null}).filter(Boolean);
 const signs=['Aries','Tauro','Géminis','Cáncer','Leo','Virgo','Libra','Escorpio','Sagitario','Capricornio','Acuario','Piscis'];
 const rng=seeded(historySeed(entries.map(e=>e.number+e.sign))+count*313+(salt===undefined?Math.floor(Math.random()*4294967296):Number(salt)));
 const pos=Array.from({length:4},(_,p)=>{const c=Array(10).fill(1);entries.forEach(e=>c[Number(e.number[p])]++);return c;});
 const sc=Array(12).fill(1);entries.forEach(e=>{const i=signs.findIndex(s=>s.toLowerCase()===e.sign.toLowerCase());if(i>=0)sc[i]++;});
 return Array.from({length:clamp(Number(count)||1,1,100)},()=>pos.map(c=>String(pick(c,rng))).join('')+' | '+signs[pick(sc,rng)]);
}
function backtestTris(history){
 const rows=validTris(history),strategies=['frecuencia','reciente','ema','rezago','transicion','consenso'],names=['Frecuencia','Reciente','EMA','Rezago','Transición','Consenso'];
 const stats=strategies.map((s,i)=>({name:names[i],tests:0,exact:0,pos:0,unordered:0})),random={tests:0,exact:0,pos:0,unordered:0};
 const windows=[10,20,30,60].map(w=>({name:'Ventana '+w,window:w,tests:0,exact:0,pos:0,unordered:0}));
 const countUnordered=(a,b)=>{const c=Array(10).fill(0);a.split('').forEach(d=>c[Number(d)]++);let n=0;b.split('').forEach(d=>{if(c[Number(d)]>0){n++;c[Number(d)]--;}});return n;};
 const compare=(s,g,a)=>{let p=0;for(let i=0;i<5;i++)if(g[i]===a[i])p++;s.tests++;s.exact+=g===a?1:0;s.pos+=p;s.unordered+=countUnordered(g,a);};
 for(let i=30;i<rows.length;i++){
  const prior=rows.slice(Math.max(0,i-60),i),actual=rows[i],prof=profileTris(prior,60);
  strategies.forEach((strategy,j)=>{
   const guess=Array.from({length:5},(_,p)=>{let best=0,score=-Infinity;for(let d=0;d<10;d++){const v=strategyScore(prof[p],d,strategy);if(v>score){score=v;best=d;}}return String(best);}).join('');
   compare(stats[j],guess,actual);
  });
  windows.forEach(w=>{const sample=prior.slice(-w.window),guess=generateTris(sample,1,5,w.window,i*100+w.window)[0]||'00000';compare(w,guess,actual);});
  const rng=seeded(i*7919+0x9e3779b9),guess=Array.from({length:5},()=>String(Math.floor(rng()*10))).join('');
  compare(random,guess,actual);
 }
 const rowsHtml=list=>list.map(s=>'<tr><td>'+s.name+'</td><td>'+s.tests+'</td><td>'+(s.tests?(s.pos/s.tests).toFixed(3):'—')+' / 5</td><td>'+(s.tests?(100*s.exact/s.tests).toFixed(3):'—')+'%</td><td>'+(s.tests?(s.unordered/s.tests).toFixed(3):'—')+' / 5</td></tr>').join('');
 const baseRate='0.001%'; // 1/100,000
 return '<section class="position-panel"><h3>Backtesting walk-forward · TRIS</h3><p class="muted">Cada fila de prueba se pronostica usando solo resultados anteriores. Muestra: '+Math.max(0,rows.length-30)+' sorteos evaluados; ventana de entrenamiento máxima: 60. Se compara el promedio de posiciones y la coincidencia exacta contra una referencia aleatoria reproducible.</p><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Modelo</th><th>Pruebas</th><th>Posiciones / 5</th><th>Exactas</th><th>Dígitos sin orden / 5</th></tr></thead><tbody>'+rowsHtml(stats)+'<tr><td><b>Referencia aleatoria</b></td><td>'+random.tests+'</td><td>'+(random.tests?(random.pos/random.tests).toFixed(3):'—')+' / 5</td><td>'+(random.tests?(100*random.exact/random.tests).toFixed(3):'—')+'%</td><td>'+(random.tests?(random.unordered/random.tests).toFixed(3):'—')+' / 5</td></tr>'+rowsHtml(windows)+'</tbody></table></div><p class="muted">Referencia teórica de coincidencia exacta para 5 cifras: '+baseRate+'. El backtesting no garantiza que un patrón histórico continúe; las coincidencias parciales no son premios.</p></section>';
}

function chooseCount(n,k){let x=1;for(let i=1;i<=k;i++)x=x*(n-k+i)/i;return x;}
function backtestNumbers(history,max,need,game){
 const rows=validNumberRows(history,max,need),model={tests:0,exact:0,hits:0},random={tests:0,exact:0,hits:0};
 if(rows.length<21)return '<section class="position-panel"><h3>Backtesting walk-forward · '+game.toUpperCase()+'</h3><p class="muted">Se requieren al menos 21 resultados válidos; hay '+rows.length+'.</p></section>';
 for(let i=20;i<rows.length;i++){
  const prior=rows.slice(Math.max(0,i-60),i),actual=rows[i];
  const guess=weightedNumberRows(prior.map(row=>row.join(' · ')),max,need,1,i*997+31)[0]||[];
  const rng=seeded(historySeed(prior.map(r=>r.join(',')))+i*65537+17),pool=Array.from({length:max},(_,j)=>j+1),baseline=[];
  while(baseline.length<need&&pool.length)baseline.push(pool.splice(pick(Array(pool.length).fill(1),rng),1)[0]);
  const score=(stat,candidate)=>{const hits=candidate.filter(n=>actual.includes(n)).length;stat.tests++;stat.hits+=hits;if(hits===need)stat.exact++;};
  score(model,guess);score(random,baseline);
 }
 const pct=s=>s.tests?(100*s.exact/s.tests).toFixed(4)+'%':'—',avg=s=>s.tests?(s.hits/s.tests).toFixed(3):'—';
 const theoretical=(100/chooseCount(max,need)).toFixed(6)+'%';
 return '<section class="position-panel"><h3>Backtesting walk-forward · '+game.toUpperCase()+'</h3><p class="muted">Cada combinación se genera con un máximo de 60 resultados anteriores; se compara con el siguiente resultado real. El historial se mantiene separado por juego y sorteo.</p><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Referencia</th><th>Pruebas</th><th>Aciertos promedio</th><th>Combinación exacta</th></tr></thead><tbody><tr><td>Motor estadístico</td><td>'+model.tests+'</td><td>'+avg(model)+'</td><td>'+model.exact+' · '+pct(model)+'</td></tr><tr><td>Selección aleatoria</td><td>'+random.tests+'</td><td>'+avg(random)+'</td><td>'+random.exact+' · '+pct(random)+'</td></tr></tbody></table></div><p class="muted">Promedio teórico de coincidencias sin orden: '+(need*need/max).toFixed(3)+' de '+need+'. Probabilidad teórica de combinación exacta: '+theoretical+'. Una diferencia histórica no demuestra ventaja futura.</p></section>';
}
function backtestZodiac(history){
 const parse=v=>{const m=String(v??'').match(/^(\d{4})\s*[|·-]\s*(Aries|Tauro|Géminis|Cáncer|Leo|Virgo|Libra|Escorpio|Sagitario|Capricornio|Acuario|Piscis)$/i);return m?{number:m[1],sign:m[2]}:null;};
 const rows=(history||[]).map(v=>parse(typeof v==='string'?v:v.value)).filter(Boolean),model={tests:0,exact:0,digits:0,signs:0},random={tests:0,exact:0,digits:0,signs:0};
 if(rows.length<21)return '<section class="position-panel"><h3>Backtesting walk-forward · ZODIACO</h3><p class="muted">Se requieren al menos 21 resultados completos con número y signo; hay '+rows.length+'.</p></section>';
 const signs=['Aries','Tauro','Géminis','Cáncer','Leo','Virgo','Libra','Escorpio','Sagitario','Capricornio','Acuario','Piscis'];
 for(let i=20;i<rows.length;i++){
  const prior=rows.slice(Math.max(0,i-60),i).map(x=>x.number+' | '+x.sign),actual=rows[i],guess=parse(generateZodiac(prior,1,i*4099+13)[0]);
  const rng=seeded(i*65537+99),randomGuess={number:Array.from({length:4},()=>String(Math.floor(rng()*10))).join(''),sign:signs[Math.floor(rng()*12)]};
  [[model,guess],[random,randomGuess]].forEach(([stat,candidate])=>{if(!candidate)return;let d=0;for(let p=0;p<4;p++)if(candidate.number[p]===actual.number[p])d++;const sign=candidate.sign.toLowerCase()===actual.sign.toLowerCase();stat.tests++;stat.digits+=d;stat.signs+=sign?1:0;if(d===4&&sign)stat.exact++;});
 }
 const pct=s=>s.tests?(100*s.exact/s.tests).toFixed(4)+'%':'—',avg=s=>s.tests?(s.digits/s.tests).toFixed(3):'—';
 return '<section class="position-panel"><h3>Backtesting walk-forward · ZODIACO</h3><p class="muted">Cada prueba usa solo los 60 resultados completos anteriores. Se miden por separado los dígitos en posición, el signo y la coincidencia total.</p><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Referencia</th><th>Pruebas</th><th>Dígitos promedio / 4</th><th>Signo</th><th>Número + signo exactos</th></tr></thead><tbody><tr><td>Motor estadístico</td><td>'+model.tests+'</td><td>'+avg(model)+'</td><td>'+model.signs+'</td><td>'+model.exact+' · '+pct(model)+'</td></tr><tr><td>Selección aleatoria</td><td>'+random.tests+'</td><td>'+avg(random)+'</td><td>'+random.signs+'</td><td>'+random.exact+' · '+pct(random)+'</td></tr></tbody></table></div><p class="muted">Referencia teórica de número y signo exactos: 1 entre 120,000 (0.000833%). El historial no garantiza que las frecuencias continúen.</p></section>';
}


function meanSd(values){
 if(!values.length)return {mean:0,sd:1};
 const mean=values.reduce((a,b)=>a+b,0)/values.length;
 const variance=values.reduce((a,b)=>a+(b-mean)*(b-mean),0)/values.length;
 return {mean,sd:Math.max(1,Math.sqrt(variance))};
}
function fibSet(max){
 const set=new Set([1,2]);let a=1,b=2;
 while(a+b<=max){const c=a+b;a=b;b=c;set.add(c);}
 return set;
}
function strategyLab(game,draw,history,count=1){
 const isTris=game==='tris',isZodiac=game==='zodiaco',isChispazo=game==='chispazo';
 const isDigits=isTris||isZodiac;
 if(isDigits){
  const rows=isTris?validTris(history): (history||[]).map(v=>String(typeof v==='string'?v:v.value||'').match(/^(\d{4})\s*[|·-]/)?.[1]).filter(v=>v&&/^\d{4}$/.test(v));
  const width=isTris?5:4,clean=rows.map(v=>v.slice(-width)),n=clean.length;
  const freq=Array.from({length:width},()=>Array(10).fill(0)),recent=Array.from({length:width},()=>Array(10).fill(0)),gap=Array.from({length:width},()=>Array(10).fill(n+1));
  clean.forEach((row,i)=>{for(let p=0;p<width;p++){const d=Number(row[p]);freq[p][d]++;if(i>=Math.max(0,n-19))recent[p][d]++;gap[p][d]=n-1-i;}});
  const digitRows=[];
  const rng=seeded(historySeed(clean)+historySeed([game,draw||''])+20261206);
  for(let i=0;i<1200;i++)digitRows.push(Array.from({length:width},()=>String(Math.floor(rng()*10))).join(''));
  const fib=new Set([1,2,3,5,8]);
  const mirrors=d=>String((Number(d)+5)%10);
  const profiles=Array.from({length:width},(_,p)=>meanSd(clean.map(r=>Number(r[p]))));
  const scoring=[
   ['FRECUENCIA POSICIONAL',v=>v.split('').reduce((a,d,p)=>a+Math.log(1+freq[p][Number(d)]),0),'Frecuencia histórica por posición'],
   ['IMPULSO 20',v=>v.split('').reduce((a,d,p)=>a+Math.log(1+recent[p][Number(d)]),0),'Frecuencia de los últimos 20 registros'],
   ['MATRIZ FIBONACCI',v=>v.split('').reduce((a,d)=>a+(fib.has(Number(d))?1:0),0),'Presencia de dígitos 1, 2, 3, 5 y 8; heurística experimental'],
   ['ZONA GAUSSIANA',v=>-v.split('').reduce((a,d,p)=>a+Math.abs(Number(d)-profiles[p].mean)/profiles[p].sd,0),'Cercanía descriptiva a la media y dispersión por posición'],
   ['POSICIONAL ATRASADO',v=>v.split('').reduce((a,d,p)=>a+gap[p][Number(d)]/(n+1),0),'Antigüedad observada por dígito y posición; no aumenta la probabilidad'],
   ['ESPEJO + REVERSO',v=>v.split('').reduce((a,d,p)=>a+Math.log(1+freq[p][Number(mirrors(d))]),0)+.25*(new Set(v).size),'Frecuencia de espejos 0↔5…4↔9 y diversidad de cifras']
  ];
  return scoring.map(([name,score,description])=>{
   const ranked=digitRows.map(value=>({value,score:score(value)})).sort((a,b)=>b.score-a.score);
   const chosen=ranked.slice(0,Math.max(1,Number(count)||1));
   return {name,description,combinations:chosen.map(x=>x.value),index:chosen[0]?.score??0,unit:'índice relativo'};
  });
 }
 if(isZodiac){
  const signs=['Aries','Tauro','Géminis','Cáncer','Leo','Virgo','Libra','Escorpio','Sagitario','Capricornio','Acuario','Piscis'];
  const parsed=(history||[]).map(v=>{const m=String(typeof v==='string'?v:v.value||'').match(/^(\d{4})\s*[|·-]\s*(Aries|Tauro|Géminis|Cáncer|Leo|Virgo|Libra|Escorpio|Sagitario|Capricornio|Acuario|Piscis)$/i);return m?{number:m[1],sign:signs.find(x=>x.toLowerCase()===m[2].toLowerCase())}:null;}).filter(Boolean);
  const numbers=parsed.map(x=>x.number),n=numbers.length,freq=Array.from({length:4},()=>Array(10).fill(0)),recent=Array.from({length:4},()=>Array(10).fill(0)),gap=Array.from({length:4},()=>Array(10).fill(n+1)),signFreq=Array(12).fill(0);
  parsed.forEach((row,i)=>{for(let p=0;p<4;p++){const d=Number(row.number[p]);freq[p][d]++;if(i>=Math.max(0,n-19))recent[p][d]++;gap[p][d]=n-1-i;}signFreq[signs.indexOf(row.sign)]++;});
  const means=Array.from({length:4},(_,p)=>meanSd(numbers.map(v=>Number(v[p])))),fib=new Set([1,2,3,5,8]),rng=seeded(historySeed(numbers)+historySeed(parsed.map(x=>x.sign))+260612);
  const candidates=[];for(let i=0;i<1800;i++){const number=Array.from({length:4},()=>String(Math.floor(rng()*10))).join(''),sign=signs[Math.floor(rng()*12)];candidates.push({number,sign});}
  const definitions=[
   ['FRECUENCIA POSICIONAL',(x)=>x.number.split('').reduce((a,d,p)=>a+Math.log(1+freq[p][Number(d)]),0)+Math.log(1+signFreq[signs.indexOf(x.sign)]),'Frecuencia por posición y signo'],
   ['IMPULSO RECIENTE',(x)=>x.number.split('').reduce((a,d,p)=>a+Math.log(1+recent[p][Number(d)]),0),'Frecuencia de los últimos 20 registros'],
   ['MATRIZ FIBONACCI',(x)=>x.number.split('').reduce((a,d)=>a+(fib.has(Number(d))?1:0),0)+.1*signFreq[signs.indexOf(x.sign)],'Dígitos Fibonacci y frecuencia de signo; experimental'],
   ['ZONA GAUSSIANA',(x)=>-x.number.split('').reduce((a,d,p)=>a+Math.abs(Number(d)-means[p].mean)/means[p].sd,0),'Cercanía descriptiva a la media de cada posición'],
   ['POSICIONAL ATRASADO',(x)=>x.number.split('').reduce((a,d,p)=>a+gap[p][Number(d)]/(n+1),0),'Antigüedad por posición y frecuencia histórica del signo'],
   ['ESPEJO + REVERSO',(x)=>x.number.split('').reduce((a,d,p)=>a+Math.log(1+freq[p][(Number(d)+5)%10]),0)+.25*new Set(x.number).size,'Espejo 0↔5…4↔9 y diversidad de dígitos']
  ];
  return definitions.map(([name,score,description])=>{const ranked=candidates.map(x=>({value:x.number+' | '+x.sign,score:score(x)})).sort((a,b)=>b.score-a.score).slice(0,Math.max(1,Number(count)||1));return {name,description,combinations:ranked.map(x=>x.value),index:ranked[0]?.score??0,unit:'índice relativo'};});
 }
 const max=isChispazo?28:56,need=isChispazo?5:6;
 const rows=validNumberRows(history,max,need),n=rows.length,freq=Array(max+1).fill(0),recent=Array(max+1).fill(0),gap=Array(max+1).fill(n+1);
 rows.forEach((row,i)=>row.forEach(v=>{freq[v]++;if(i>=Math.max(0,n-19))recent[v]++;gap[v]=n-1-i;}));
 const fib=fibSet(max),allSums=rows.map(r=>r.reduce((a,b)=>a+b,0)),sumProfile=meanSd(allSums);
 const mirrorFreq=Array(max+1).fill(0);for(let v=1;v<=max;v++)mirrorFreq[v]=freq[max+1-v];
 const rng=seeded(historySeed(rows.map(r=>r.join(',')))+historySeed([game,draw||''])+260612);
 const pool=[],seen=new Set();
 for(let i=0;i<2400;i++){
  const nums=[],available=Array.from({length:max},(_,j)=>j+1);
  while(nums.length<need){const idx=Math.floor(rng()*available.length);nums.push(available.splice(idx,1)[0]);}
  nums.sort((a,b)=>a-b);const key=nums.join('-');if(!seen.has(key)){seen.add(key);pool.push(nums);}
 }
 const definitions=[
  ['FRECUENCIA HISTÓRICA',a=>a.reduce((s,v)=>s+Math.log(1+freq[v]),0),'Frecuencia acumulada de cada número'],
  ['IMPULSO RECIENTE',a=>a.reduce((s,v)=>s+Math.log(1+recent[v]),0),'Frecuencia de los últimos 20 sorteos'],
  ['MATRIZ FIBONACCI',a=>a.reduce((s,v)=>s+(fib.has(v)?1:0),0),'Cantidad de números de la sucesión Fibonacci dentro del rango; experimental'],
  ['ZONA GAUSSIANA',a=>-Math.abs(a.reduce((x,y)=>x+y,0)-sumProfile.mean)/sumProfile.sd,'Cercanía de la suma de la combinación a la media histórica; no es probabilidad'],
  ['POSICIONAL ATRASADO',a=>a.reduce((s,v)=>s+gap[v]/(n+1),0),'Antigüedad desde la última aparición de cada número'],
  ['ESPEJO + COBERTURA',a=>a.reduce((s,v)=>s+Math.log(1+mirrorFreq[v]),0)+.15*new Set(a.map(v=>v%10)).size,'Frecuencia de complementos max+1−n y diversidad de terminaciones']
 ];
 return definitions.map(([name,score,description])=>{
  const ranked=pool.map(combination=>({combination,score:score(combination)})).sort((a,b)=>b.score-a.score);
  const chosen=ranked.slice(0,Math.max(1,Number(count)||1));
  return {name,description,combinations:chosen.map(x=>x.combination),index:chosen[0]?.score??0,unit:'índice relativo'};
 });
}


function backtestRadar(game,draw,history){
 const isTris=game==='tris',isChispazo=game==='chispazo';
 const source=isTris?validTris(history):validNumberRows(history,isChispazo?28:56,isChispazo?5:6);
 const labels=['FRECUENCIA HISTÓRICA','IMPULSO RECIENTE','MATRIZ FIBONACCI','ZONA GAUSSIANA','POSICIONAL ATRASADO','ESPEJO + REVERSO'];
 const stats=labels.map(name=>({name,tests:0,hits:0,exact:0,positions:0}));
 const random={tests:0,hits:0,exact:0,positions:0};
 const start=Math.max(20,source.length-30);
 if(source.length-start<1)return '<section class="position-panel"><h3>Auditoría RADAR 1825 · '+game.toUpperCase()+'</h3><p class="muted">Se necesitan al menos 21 resultados válidos; hay '+source.length+'.</p></section>';
 for(let i=start;i<source.length;i++){
  const prior=source.slice(Math.max(0,i-60),i),actual=source[i];
  const priorValues=isTris?prior:prior.map(row=>row.join(' · '));
  const cards=strategyLab(game,draw,priorValues,1);
  cards.forEach((card,j)=>{
   const value=card.combinations[0];if(value===undefined)return;
   const candidate=isTris?String(value).split('').map(Number):value;
   const actualValues=isTris?String(actual).split('').map(Number):actual;
   const hits=isTris?candidate.filter((v,p)=>v===actualValues[p]).length:candidate.filter(v=>actualValues.includes(v)).length;
   stats[j].tests++;stats[j].hits+=hits;if(hits===(isTris?5:actual.length))stats[j].exact++;
   if(isTris)stats[j].positions+=hits;
  });
  const rng=seeded(historySeed(priorValues.map(v=>Array.isArray(v)?v.join(','):v))+i*7717+String(draw||'').length);
  let baseline;
  if(isTris)baseline=Array.from({length:5},()=>Math.floor(rng()*10));
  else{const pool=Array.from({length:isChispazo?28:56},(_,j)=>j+1);baseline=[];while(baseline.length<actual.length)baseline.push(pool.splice(Math.floor(rng()*pool.length),1)[0]);}
  const actualValues=isTris?String(actual).split('').map(Number):actual;
  const hits=isTris?baseline.filter((v,p)=>v===actualValues[p]).length:baseline.filter(v=>actualValues.includes(v)).length;
  random.tests++;random.hits+=hits;if(hits===actualValues.length)random.exact++;if(isTris)random.positions+=hits;
 }
 const avg=x=>x.tests?(x.hits/x.tests).toFixed(3):'—',pct=x=>x.tests?(100*x.exact/x.tests).toFixed(3)+'%':'—';
 return '<section class="position-panel"><h3>Auditoría de estrategias · '+game.toUpperCase()+' '+(draw?'· '+String(draw):'')+'</h3><p class="muted">Prueba cronológica de hasta 30 sorteos recientes. En cada fecha se usó únicamente el historial anterior (máximo 60 resultados). La referencia aleatoria se calcula en paralelo.</p><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Estrategia</th><th>Pruebas</th><th>'+(isTris?'Posiciones correctas / 5':'Aciertos promedio')+'</th><th>Combinación exacta</th></tr></thead><tbody>'+stats.map(x=>'<tr><td>'+x.name+'</td><td>'+x.tests+'</td><td>'+avg(x)+'</td><td>'+x.exact+' · '+pct(x)+'</td></tr>').join('')+'<tr><td><b>Referencia aleatoria</b></td><td>'+random.tests+'</td><td>'+avg(random)+'</td><td>'+random.exact+' · '+pct(random)+'</td></tr></tbody></table></div><p class="muted">Resultados históricos fuera de muestra; no son una garantía ni demuestran que una estrategia tenga ventaja futura. El índice del radar no es una probabilidad.</p></section>';
}


function backtestRadarZodiac(history){
 const signs=['Aries','Tauro','Géminis','Cáncer','Leo','Virgo','Libra','Escorpio','Sagitario','Capricornio','Acuario','Piscis'];
 const parse=v=>{const m=String(v??'').match(/^(\d{4})\s*[|·-]\s*(Aries|Tauro|Géminis|Cáncer|Leo|Virgo|Libra|Escorpio|Sagitario|Capricornio|Acuario|Piscis)$/i);return m?{number:m[1],sign:signs.find(x=>x.toLowerCase()===m[2].toLowerCase())}:null;};
 const rows=(history||[]).map(v=>parse(typeof v==='string'?v:v.value)).filter(Boolean),labels=['FRECUENCIA POSICIONAL','IMPULSO RECIENTE','MATRIZ FIBONACCI','ZONA GAUSSIANA','POSICIONAL ATRASADO','ESPEJO + REVERSO'],stats=labels.map(name=>({name,tests:0,digits:0,signs:0,exact:0})),random={tests:0,digits:0,signs:0,exact:0};
 const start=Math.max(20,rows.length-30);
 if(rows.length-start<1)return '<section class="position-panel"><h3>Auditoría RADAR · ZODIACO</h3><p class="muted">Se requieren al menos 21 resultados completos con número y signo; hay '+rows.length+'.</p></section>';
 for(let i=start;i<rows.length;i++){
  const prior=rows.slice(Math.max(0,i-60),i).map(x=>x.number+' | '+x.sign),actual=rows[i],cards=strategyLab('zodiaco','',prior,1);
  cards.forEach((card,j)=>{const m=parse(card.combinations[0]);if(!m)return;let d=0;for(let p=0;p<4;p++)if(m.number[p]===actual.number[p])d++;const hit=m.sign===actual.sign;stats[j].tests++;stats[j].digits+=d;stats[j].signs+=hit?1:0;if(d===4&&hit)stats[j].exact++;});
  const rng=seeded(i*8123+historySeed(prior)+17),candidate={number:Array.from({length:4},()=>String(Math.floor(rng()*10))).join(''),sign:signs[Math.floor(rng()*12)]};let d=0;for(let p=0;p<4;p++)if(candidate.number[p]===actual.number[p])d++;const hit=candidate.sign===actual.sign;random.tests++;random.digits+=d;random.signs+=hit?1:0;if(d===4&&hit)random.exact++;
 }
 const avg=x=>x.tests?(x.digits/x.tests).toFixed(3):'—',pct=x=>x.tests?(100*x.exact/x.tests).toFixed(4)+'%':'—';
 return '<section class="position-panel"><h3>Auditoría de estrategias · ZODIACO</h3><p class="muted">Prueba cronológica de hasta 30 resultados completos; cada predicción usa únicamente los 60 resultados anteriores.</p><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Estrategia</th><th>Pruebas</th><th>Dígitos correctos / 4</th><th>Signo</th><th>Número + signo exactos</th></tr></thead><tbody>'+stats.map(x=>'<tr><td>'+x.name+'</td><td>'+x.tests+'</td><td>'+avg(x)+'</td><td>'+x.signs+'</td><td>'+x.exact+' · '+pct(x)+'</td></tr>').join('')+'<tr><td><b>Referencia aleatoria</b></td><td>'+random.tests+'</td><td>'+avg(random)+'</td><td>'+random.signs+'</td><td>'+random.exact+' · '+pct(random)+'</td></tr></tbody></table></div><p class="muted">Referencia teórica de número y signo exactos: 1 entre 120,000. Los resultados históricos no garantizan ventaja futura.</p></section>';
}

function analyze(game,draw,history){
 if(game==='tris'){const rows=validTris(history),p=profileTris(rows);return {version:VERSION,game,draw,count:rows.length,window:Math.min(60,rows.length),positions:p.map(x=>({frequency:x.count,recent:x.recent,gap:x.gap})),backtest:backtestTris(rows)};} if(game==='zodiaco'){const rows=(history||[]).map(v=>String(typeof v==='string'?v:v.value||'')).filter(v=>/^\d{4}\s*[|·-]\s*/.test(v));return {version:VERSION,game,count:rows.length,backtest:backtestZodiac(rows)};}
 const max=game==='chispazo'?28:56,need=game==='chispazo'?5:6,rows=validNumberRows(history,max,need),freq=Array(max+1).fill(0);rows.forEach(r=>r.forEach(n=>freq[n]++));
 return {version:VERSION,game,draw,count:rows.length,frequency:freq.slice(1),combinations:weightedNumberRows(history,max,need,10),backtest:backtestNumbers(history,max,need,game)};
}
window.NUMERIQ_PREDICTION_ENGINE={version:VERSION,validTris,validNumberRows,generateTris,generateNumbers:weightedNumberRows,generateZodiac,trisStrategies,strategyLab,backtestRadar,backtestRadarZodiac,backtestTris,backtestNumbers,backtestZodiac,analyze};
})();