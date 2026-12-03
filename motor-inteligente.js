(()=>{'use strict';
const KEY='numeriq_ai_data_v1',COMBO_KEY='numeriq_ai_combos_v1';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rank=s=>{s=String(s||'');let m=s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);if(m)return Date.UTC(+m[1],+m[2]-1,+m[3]);m=s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);return m?Date.UTC(+m[3],+m[2]-1,+m[1]):Date.parse(s)||0};
function records(){try{const x=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(x)?x:[]}catch(_){return[]}}
function history(game,draw){
 const rows=records().filter(r=>r.gameId===game&&(!['tris','chispazo'].includes(game)||r.draw===draw)).flatMap(r=>Array.isArray(r.entries)?r.entries:(r.values||[]).map(value=>({value,date:r.date||''}))).map((e,i)=>({value:String(e.value??''),date:e.date||'',order:i}));
 rows.sort((a,b)=>rank(a.date)-rank(b.date)||a.order-b.order);
 if(game==='tris')return rows.map(e=>({...e,n:(e.value.match(/\d/g)||[]).map(Number)})).filter(e=>/^\d{5}$/.test(e.value.trim())&&e.n.length===5);
 const max=game==='chispazo'?28:56,need=game==='chispazo'?5:6;
 return rows.map(e=>({...e,n:(e.value.match(/\d+/g)||[]).map(Number)})).filter(e=>e.n.length===need&&e.n.every(n=>Number.isInteger(n)&&n>=1&&n<=max)&&new Set(e.n).size===need);
}
function norm(a){const lo=Math.min(...a),hi=Math.max(...a);return a.map(x=>hi===lo?0.5:(x-lo)/(hi-lo))}
function top(a,n){return a.map((v,i)=>({v,i})).sort((x,y)=>y.v-x.v||x.i-y.i).slice(0,n)}
function trisAnalyze(h){
 const sample=h.slice(-60),posScores=[],hot=[],cold=[],pairCounts=Array.from({length:4},()=>Array(100).fill(0));
 for(let p=0;p<5;p++){
  const long=Array(10).fill(0),recent=Array(10).fill(0),ema=Array(10).fill(0),gap=Array(10).fill(sample.length+1),trans=Array.from({length:10},()=>Array(10).fill(1));
  sample.forEach((e,i)=>{const d=e.n[p];long[d]++;if(i>=sample.length-30)recent[d]++;for(let k=0;k<10;k++)ema[k]*=.78;ema[d]+=.22;gap[d]=sample.length-i;if(i>0)trans[sample[i-1].n[p]][d]++;});
  const prev=sample.at(-1)?.n[p]??0,row=trans[prev],total=row.reduce((a,b)=>a+b,0),markov=row.map(x=>x/total);
  const parts=[norm(long),norm(recent),norm(ema),norm(markov),norm(gap.map(x=>Math.min(x,30)))];
  const scores=Array.from({length:10},(_,d)=>.24*parts[0][d]+.24*parts[1][d]+.16*parts[2][d]+.22*parts[3][d]+.14*parts[4][d]);
  posScores.push(scores);hot.push(top(long,3).map(x=>x.i));cold.push(top(long.map(x=>-x),3).map(x=>x.i));
  if(p<4)sample.forEach(e=>pairCounts[p][e.n[p]*10+e.n[p+1]]++);
 }
 const pool=posScores.map(s=>top(s,6).map(x=>x.i)),candidates=[];
 function walk(pos,digits,score){
  if(pos===5){candidates.push({value:digits.join(''),score});return}
  for(const d of pool[pos]){
   let extra=0;if(pos>0)extra=.10*Math.log1p(pairCounts[pos-1][digits[pos-1]*10+d]);
   walk(pos+1,digits.concat(d),score+Math.log(Math.max(.001,posScores[pos][d]))+extra);
  }
 }
 walk(0,[],0);candidates.sort((a,b)=>b.score-a.score||a.value.localeCompare(b.value));
 const chosen=[];for(const c of candidates){if(chosen.every(x=>[...x.value].filter((d,i)=>d===c.value[i]).length<=3))chosen.push(c);if(chosen.length===10)break;}
 return {chosen,hot,cold,count:h.length,window:sample.length};
}
function numberAnalyze(h,game){
 const max=game==='chispazo'?28:56,need=game==='chispazo'?5:6,sample=h.slice(-60),long=Array(max+1).fill(0),recent=Array(max+1).fill(0),gap=Array(max+1).fill(sample.length+1),transition=Array(max+1).fill(1),pairs=Array.from({length:max+1},()=>Array(max+1).fill(0));
 sample.forEach((e,i)=>e.n.forEach(n=>{long[n]++;if(i>=sample.length-30)recent[n]++;gap[n]=sample.length-i;if(i>0&&sample[i-1].n.includes(n))transition[n]++;e.n.forEach(m=>{if(m!==n)pairs[n][m]++;});}));
 const scores=Array(max+1).fill(0),a=norm(long.slice(1)),b=norm(recent.slice(1)),c=norm(gap.slice(1).map(x=>Math.min(x,30))),d=norm(transition.slice(1));
 for(let n=1;n<=max;n++)scores[n]=.30*a[n-1]+.30*b[n-1]+.15*c[n-1]+.25*d[n-1];
 const pool=top(scores.slice(1),game==='chispazo'?15:18).map(x=>x.i+1),candidates=[];
 function choose(start,nums,score){
  if(nums.length===need){const odd=nums.filter(n=>n%2).length,sum=nums.reduce((x,y)=>x+y,0),expected=need*(max+1)/2;candidates.push({nums:nums.slice(),score:score-.06*Math.abs(odd-need/2)-.012*Math.abs(sum-expected)/max});return;}
  for(let i=start;i<=pool.length-(need-nums.length);i++){const n=pool[i];let extra=0;nums.forEach(m=>{extra+=.025*Math.log1p(pairs[n][m]+pairs[m][n])});choose(i+1,nums.concat(n),score+Math.log(Math.max(.001,scores[n]))+extra);}
 }
 choose(0,[],0);candidates.sort((x,y)=>y.score-x.score||x.nums.join(',').localeCompare(y.nums.join(',')));
 const chosen=[];for(const c of candidates){if(chosen.every(x=>x.nums.filter(n=>c.nums.includes(n)).length<=need-2))chosen.push(c);if(chosen.length===10)break;}
 return {chosen,hot:top(long.slice(1),5).map(x=>x.i+1),cold:top(long.slice(1).map(x=>-x),5).map(x=>x.i+1),count:h.length,window:sample.length};
}
function outputPanel(game,draw,data){
 const tris=game==='tris',name=game.toUpperCase()+(draw?' · '+draw:'');
 const hot=tris?data.hot.map((a,i)=>'<tr><td>Posición '+(i+1)+'</td><td>'+a.join(' · ')+'</td></tr>').join(''):data.hot.join(' · ');
 const cold=tris?data.cold.map((a,i)=>'<tr><td>Posición '+(i+1)+'</td><td>'+a.join(' · ')+'</td></tr>').join(''):data.cold.join(' · ');
 const hotBlock=tris?'<table><tbody>'+hot+'</tbody></table>':'<p>'+hot+'</p>',coldBlock=tris?'<table><tbody>'+cold+'</tbody></table>':'<p>'+cold+'</p>';
 const combos=data.chosen.map((c,i)=>'<tr><td>'+String(i+1).padStart(2,'0')+'</td><td><strong>'+(tris?c.value:c.nums.map(n=>String(n).padStart(2,'0')).join(' · '))+'</strong></td><td>'+c.score.toFixed(3)+'</td></tr>').join('');
 return '<div class="position-panel"><div class="eyebrow">MOTOR INTELIGENTE · ANÁLISIS INTEGRADO</div><h3>'+esc(name)+'</h3><p class="muted">'+data.count+' resultados válidos · ventana reciente: '+data.window+' · análisis por sorteo independiente</p><div class="freq-grid"><div class="freq-card"><h3>🔥 Más frecuentes</h3>'+hotBlock+'</div><div class="freq-card"><h3>❄️ Menos frecuentes</h3>'+coldBlock+'</div></div><h4>10 combinaciones clasificadas</h4><div style="overflow-x:auto"><table><thead><tr><th>#</th><th>Combinación</th><th>Puntuación relativa</th></tr></thead><tbody>'+combos+'</tbody></table></div><p class="lab-note">Puntuación experimental que combina frecuencia histórica, tendencia reciente, suavizado exponencial, rezago y transiciones; para TRIS también incorpora pares adyacentes. La puntuación ordena candidatos dentro de este análisis: no es una probabilidad de ganar ni una predicción garantizada.</p><button type="button" class="primary-btn" id="saveIntelligentCombos">Guardar las 10 en Centro de Aciertos</button><p id="intelligentSaveStatus" class="muted" aria-live="polite"></p></div>';
}
function run(){
 const game=$('labGame')?.value||'tris',draw=$('labDraw')?.value||'Mediodía',out=$('labOutput');
 if(!out)return;
 if(game==='zodiaco'){out.innerHTML='<div class="position-panel"><h3>Motor inteligente</h3><p>La versión integrada todavía no combina el número y el signo de ZODIACO; sus análisis actuales permanecen disponibles en los módulos existentes.</p></div>';return;}
 const h=history(game,draw);
 if(h.length<10){out.innerHTML='<div class="position-panel"><h3>Historial insuficiente</h3><p>Se necesitan al menos 10 resultados válidos para combinar tendencias y transiciones. Encontrados: '+h.length+'.</p></div>';return;}
 const data=game==='tris'?trisAnalyze(h):numberAnalyze(h,game);
 out.innerHTML='<button type="button" class="lab-back" id="intelligentBack">← Volver a las herramientas</button>'+outputPanel(game,draw,data);
 $('saveIntelligentCombos')?.addEventListener('click',()=>{
  const old=localStorage.getItem(COMBO_KEY);let list=[];try{list=JSON.parse(old||'[]');if(!Array.isArray(list))list=[]}catch(_){list=[]}
  const now=new Date().toISOString(),label=game.toUpperCase();
  const additions=data.chosen.map((c,i)=>({id:'intelligent-'+now+'-'+i,gameId:game,gameLabel:label,draw:['tris','chispazo'].includes(game)?draw:'',mode:game==='tris'?'5 cifras':game==='chispazo'?'5 números':'6 números',value:game==='tris'?c.value:c.nums.map(n=>String(n).padStart(2,'0')).join(' · '),createdAt:now,strategy:'MOTOR INTELIGENTE · V1',recordType:'generated'}));
  try{localStorage.setItem(COMBO_KEY,JSON.stringify(list.concat(additions)));if(typeof window.renderCombos==='function')window.renderCombos();const status=$('intelligentSaveStatus');if(status)status.textContent='10 combinaciones guardadas. Ya aparecen en el Centro de Aciertos para seguimiento.';}
  catch(err){try{if(old===null)localStorage.removeItem(COMBO_KEY);else localStorage.setItem(COMBO_KEY,old)}catch(_){}const status=$('intelligentSaveStatus');if(status)status.textContent='No se pudieron guardar; las combinaciones anteriores se conservaron.';}
 });
}
function init(){
 const cards=$('labCards');if(!cards||cards.querySelector('[data-lab-intelligent]'))return;
 const card=document.createElement('button');card.type='button';card.className='lab-card';card.dataset.labIntelligent='true';
 card.innerHTML='<span>09</span><b>Motor inteligente integrado</b><small>Frecuencia, tendencias, rezagos, transiciones y patrones</small><em>ABRIR HERRAMIENTA</em>';
 cards.appendChild(card);
 card.addEventListener('click',e=>{e.stopPropagation();cards.hidden=true;run();$('labOutput').hidden=false;$('labOutput').scrollIntoView({behavior:'smooth',block:'start'});});
 $('labOutput')?.addEventListener('click',e=>{if(e.target.closest('#intelligentBack')){cards.hidden=false;$('labOutput').innerHTML='<p class="muted">Elige cualquiera de las nueve herramientas para comenzar.</p>';cards.scrollIntoView({behavior:'smooth',block:'start'});}});
 $('labGame')?.addEventListener('change',()=>{if($('intelligentBack'))run()});
 $('labDraw')?.addEventListener('change',()=>{if($('intelligentBack'))run()});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();