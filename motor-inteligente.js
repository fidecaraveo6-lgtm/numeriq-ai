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
 const engine=window.NUMERIQ_PREDICTION_ENGINE,values=h.map(e=>e.value);
 const analysis=engine.analyze('tris','',values),chosen=engine.trisStrategies(values,60);
 return {chosen,hot:analysis.positions.map(p=>top(p.frequency,3).map(x=>x.i)),cold:analysis.positions.map(p=>top(p.frequency.map(x=>-x),3).map(x=>x.i)),count:h.length,window:Math.min(60,h.length),backtest:analysis.backtest};
}
function numberAnalyze(h,game){
 const engine=window.NUMERIQ_PREDICTION_ENGINE,max=game==='chispazo'?28:56,need=game==='chispazo'?5:6,values=h.map(e=>e.value);
 const analysis=engine.analyze(game,'',values),freq=analysis.frequency||Array(max).fill(0);
 const chosen=(analysis.combinations||[]).map(nums=>({nums,score:0}));
 return {chosen,hot:top(freq,5).map(x=>x.i+1),cold:top(freq.map(x=>-x),5).map(x=>x.i+1),count:h.length,window:Math.min(60,h.length),backtest:analysis.backtest};
}
function outputPanel(game,draw,data){
 const tris=game==='tris',name=game.toUpperCase()+(draw?' · '+draw:'');
 const hot=tris?data.hot.map((a,i)=>'<tr><td>Posición '+(i+1)+'</td><td>'+a.join(' · ')+'</td></tr>').join(''):data.hot.join(' · ');
 const cold=tris?data.cold.map((a,i)=>'<tr><td>Posición '+(i+1)+'</td><td>'+a.join(' · ')+'</td></tr>').join(''):data.cold.join(' · ');
 const hotBlock=tris?'<table><tbody>'+hot+'</tbody></table>':'<p>'+hot+'</p>',coldBlock=tris?'<table><tbody>'+cold+'</tbody></table>':'<p>'+cold+'</p>';
 const combos=data.chosen.map((c,i)=>'<tr><td>'+String(i+1).padStart(2,'0')+'</td><td><strong>'+(tris?c.value:c.nums.map(n=>String(n).padStart(2,'0')).join(' · '))+'</strong></td><td>'+(typeof c.score==='number'?c.score.toFixed(3):esc(c.score||'—'))+'</td></tr>').join('');
 return '<div class="position-panel"><div class="eyebrow">MOTOR INTELIGENTE · ANÁLISIS INTEGRADO</div><h3>'+esc(name)+'</h3><p class="muted">'+data.count+' resultados válidos · ventana reciente: '+data.window+' · análisis por sorteo independiente</p><div class="freq-grid"><div class="freq-card"><h3>🔥 Más frecuentes</h3>'+hotBlock+'</div><div class="freq-card"><h3>❄️ Menos frecuentes</h3>'+coldBlock+'</div></div><h4>10 combinaciones clasificadas</h4><div style="overflow-x:auto"><table><thead><tr><th>#</th><th>Combinación</th><th>Puntuación relativa</th></tr></thead><tbody>'+combos+'</tbody></table></div><p class="lab-note">Puntuación experimental que combina frecuencia histórica, tendencia reciente, suavizado exponencial, rezago y transiciones; para TRIS también incorpora pares adyacentes. La puntuación ordena candidatos dentro de este análisis: no es una probabilidad de ganar ni una predicción garantizada.</p>'+(data.backtest||'')+'<button type="button" class="primary-btn" id="saveIntelligentCombos">Guardar las 10 en Centro de Aciertos</button><p id="intelligentSaveStatus" class="muted" aria-live="polite"></p></div>';
}
function run(){
 const game=$('labGame')?.value||'tris',draw=$('labDraw')?.value||'Mediodía',out=$('labOutput');
 if(!out)return;
 if(game==='zodiaco'){
  const engine=window.NUMERIQ_PREDICTION_ENGINE;
  const rows=records().filter(r=>r.gameId==='zodiaco').flatMap(r=>Array.isArray(r.entries)?r.entries:(r.values||[]).map(value=>({value}))).map(e=>String(e.value||''));
  const candidates=engine.generateZodiac(rows,10);
  const zodiacAudit=engine.backtestZodiac(rows);
  out.innerHTML='<div class="position-panel"><div class="eyebrow">MOTOR INTELIGENTE 2.6</div><h3>ZODIACO · número y signo</h3><p class="muted">'+rows.length+' registros disponibles. Se conservan juntas las cuatro cifras y el signo.</p><div class="generated">'+candidates.map((v,i)=>'<div class="combo">'+String(i+1).padStart(2,'0')+' · '+esc(v)+'</div>').join('')+'</div><p class="muted">Combinaciones experimentales basadas en frecuencias suavizadas; no son probabilidades ni predicciones garantizadas.</p>'+zodiacAudit;
  return;
 }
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