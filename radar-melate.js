/* RADAR PREDICTIVO 5X · MELATE — análisis independiente del historial Melate. */
(()=>{'use strict';
const DATA='numeriq_ai_data_v1',COMBOS='numeriq_ai_combos_v1', $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const strategies=[
{id:'freq',name:'Frecuencia histórica',note:'Prioriza números con mayor frecuencia acumulada.'},
{id:'recent',name:'Impulso reciente',note:'Pondera más los últimos sorteos disponibles.'},
{id:'overdue',name:'Atraso estadístico',note:'Considera el tiempo desde la última aparición.'},
{id:'balanced',name:'Equilibrio par/impar y rangos',note:'Busca una combinación equilibrada entre rangos y paridad.'},
{id:'pairs',name:'Afinidad de pares',note:'Combina frecuencias individuales y coaparición histórica.'}
];
function records(){try{return JSON.parse(localStorage.getItem(DATA)||'[]')}catch(_){return[]}}
function history(){
 const rows=records().filter(r=>r&&r.gameId==='melate');
 const all=rows.flatMap(r=>Array.isArray(r.entries)?r.entries:(r.values||[]).map(value=>({value,date:r.date||''})));
 const rank=(s)=>{const v=String(s||'').trim();let m=v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);if(m)return Date.UTC(+m[1],+m[2]-1,+m[3]);m=v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);if(m)return Date.UTC(+m[3],+m[2]-1,+m[1]);const t=Date.parse(v);return Number.isFinite(t)?t:0;};
 return all.map((e,i)=>({date:e.date||'',_i:i,_rank:rank(e.date),nums:String(e.value||'').split(/[\\s,;·-]+/).map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=56)}))
  .filter(x=>x.nums.length===6)
  .sort((a,b)=>a._rank&&b._rank?a._rank-b._rank:a._rank?1:b._rank?-1:a._i-b._i)
  .map(({date,nums})=>({date,nums}));
}
function scoreSets(h){
 const freq=Array(57).fill(0),recent=Array(57).fill(0),gap=Array(57).fill(h.length+1),pairs={};
 h.forEach((row,i)=>row.nums.forEach(n=>{freq[n]++;gap[n]=h.length-i-1;}));
 h.slice(-20).forEach((row,i)=>row.nums.forEach(n=>recent[n]+=i+1));
 h.forEach(row=>{const a=[...row.nums].sort((x,y)=>x-y);for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){const k=a[i]+'-'+a[j];pairs[k]=(pairs[k]||0)+1;}});
 return {freq,recent,gap,pairs};
}
function choose(h,strategy){
 const s=scoreSets(h),rank=(n)=>strategy==='freq'?s.freq[n]:strategy==='recent'?s.recent[n]:strategy==='overdue'?s.gap[n]:s.freq[n]+s.recent[n]*.15+s.gap[n]*.12;
 let pool=Array.from({length:56},(_,i)=>i+1).sort((a,b)=>rank(b)-rank(a)||a-b);
 let chosen=[];
 if(strategy==='balanced'){
  const odd=pool.filter(n=>n%2),even=pool.filter(n=>n%2===0),low=pool.filter(n=>n<=28),high=pool.filter(n=>n>28);
  chosen=[...odd.slice(0,3),...even.slice(0,3)];
  for(const n of low)if(chosen.length<6&&!chosen.includes(n))chosen.push(n);
  for(const n of high)if(chosen.length<6&&!chosen.includes(n))chosen.push(n);
 }else if(strategy==='pairs'){
  chosen=pool.slice(0,12).sort((a,b)=>{const sa=pool.slice(0,12).filter(n=>n!==a).reduce((v,m)=>v+(s.pairs[[Math.min(a,m),Math.max(a,m)].join('-')]||0),0);const sb=pool.slice(0,12).filter(n=>n!==b).reduce((v,m)=>v+(s.pairs[[Math.min(b,m),Math.max(b,m)].join('-')]||0),0);return sb-sa||a-b;}).slice(0,6);
 }else chosen=pool.slice(0,6);
 return [...new Set(chosen)].slice(0,6).sort((a,b)=>a-b);
}
function render(){
 if($('radarMelatePanel'))return;
 const main=document.querySelector('.app-shell main');if(!main)return;
 const p=document.createElement('section');p.id='radarMelatePanel';p.className='panel';
 p.innerHTML='<div class="panel-head"><div><div class="eyebrow">MOTOR INDEPENDIENTE · MELATE</div><h2>RADAR PREDICTIVO 5X · MELATE</h2></div><span class="panel-icon">◉</span></div><p class="muted">Cinco estrategias separadas que consultan exclusivamente el historial de MELATE. No utilizan datos de Revancha, Revanchita ni TRIS.</p><button class="primary-btn" id="melateRadarRun" type="button">✦ Ejecutar las cinco estrategias</button><div id="melateRadarStatus" class="status" aria-live="polite">Listo para analizar el histórico de Melate.</div><div id="melateRadarResults"></div><p class="muted">Las puntuaciones son índices de comparación, no probabilidades ni garantías de premio.</p>';
 main.appendChild(p);
 $('melateRadarRun').addEventListener('click',run);
}
function run(){
 const h=history(),status=$('melateRadarStatus'),out=$('melateRadarResults');
 if(h.length<10){status.textContent='Melate tiene '+h.length+' resultados válidos. Se requieren al menos 10 sorteos para comparar las estrategias.';out.innerHTML='';return;}
 const now=new Date().toISOString(),old=(()=>{try{return JSON.parse(localStorage.getItem(COMBOS)||'[]')}catch(_){return[]}})();
 const fresh=strategies.map(s=>{const nums=choose(h,s.id);return{id:'melate-radar-'+now+'-'+s.id,gameId:'melate',gameLabel:'MELATE',draw:'',mode:'6 números',value:nums.join(' '),createdAt:now,strategy:'RADAR 5X MELATE · '+s.name,recordType:'experiment'};});
 try{localStorage.setItem(COMBOS,JSON.stringify([...old,...fresh]));}catch(_){status.textContent='No se pudieron guardar las pruebas. El historial original no se modificó.';return;}
 out.innerHTML='<div class="position-panel"><div style="overflow-x:auto"><table><thead><tr><th>Estrategia</th><th>Combinación</th></tr></thead><tbody>'+fresh.map((x,i)=>'<tr><td><b>'+esc(strategies[i].name)+'</b><br><small>'+esc(strategies[i].note)+'</small></td><td><b>'+esc(x.value)+'</b></td></tr>').join('')+'</tbody></table></div></div><p class="muted">Se guardaron cinco experimentos independientes de Melate en el Centro de Aciertos.</p>';
 status.textContent='Análisis completado con '+h.length+' resultados exclusivos de Melate.';
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',render,{once:true});else render();
})();