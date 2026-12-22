/* RADAR PREDICTIVO 5X · TRIS
 * Cinco estrategias experimentales auditables; cada sorteo usa exclusivamente su propio historial.
 * No son probabilidades ni predicciones garantizadas.
 */
(()=>{'use strict';
const DATA_KEY='numeriq_ai_data_v1',COMBO_KEY='numeriq_ai_combos_v1';
const DRAWS=['Mediodía','De las 3','Extra','De las 7','Clásico'];
const STRATEGIES=[
 {id:'frequency',name:'Frecuencia posicional',note:'Frecuencia suavizada por posición en ventana amplia.'},
 {id:'recent',name:'Impulso reciente',note:'Mayor peso a los últimos resultados, con decaimiento temporal.'},
 {id:'transition',name:'Transiciones',note:'Condiciona cada posición a la cifra observada en el sorteo anterior.'},
 {id:'overdue',name:'Rezago moderado',note:'Combina frecuencia y tiempo desde la última aparición; limita extremos.'},
 {id:'ensemble',name:'Consenso equilibrado',note:'Mezcla frecuencia, recencia, transición y estabilidad.'}
];
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const readArray=key=>{try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v:[]}catch(_){return[]}};
const rank=s=>{const v=String(s||'').trim();let m=v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);if(m)return Date.UTC(+m[1],+m[2]-1,+m[3]);m=v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);if(m)return Date.UTC(+m[3],+m[2]-1,+m[1]);const t=Date.parse(v);return Number.isFinite(t)?t:0};
function entriesFor(draw){
 const rows=readArray(DATA_KEY).filter(r=>r&&r.gameId==='tris'&&r.draw===draw);
 const all=rows.flatMap(r=>Array.isArray(r.entries)?r.entries:(r.values||[]).map(value=>({value,date:r.date||''})));
 return all.map((e,i)=>({value:String(e.value??'').trim(),date:e.date||'',i,_rank:rank(e.date)}))
  .filter(e=>/^\d{5}$/.test(e.value))
  .sort((a,b)=>a._rank&&b._rank?a._rank-b._rank:a._rank?1:b._rank?-1:a.i-b.i)
  .map(e=>e.value);
}
function seedOf(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
function rngOf(seed){let x=seed>>>0;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)/4294967296}}
function profile(history,windowSize=60){
 const rows=history.slice(-windowSize),n=rows.length;
 return Array.from({length:5},(_,p)=>{
  const freq=Array(10).fill(0),recent=Array(10).fill(0),gap=Array(10).fill(n+1),trans=Array.from({length:10},()=>Array(10).fill(1));
  rows.forEach((row,i)=>{const d=+row[p],age=n-1-i;freq[d]++;if(age<20)recent[d]++;gap[d]=age;if(i)trans[+rows[i-1][p]][d]++});
  return {freq,recent,gap,trans,last:n?+rows[n-1][p]:null,n};
 });
}
function scoreAt(p,d,kind){
 const n=p.n, f=(p.freq[d]+1)/(n+10),r=(p.recent[d]+1)/(Math.min(20,n)+10);
 const gap=Math.min(p.gap[d],Math.max(1,n))/Math.max(1,n);
 const trans=p.last===null?.1:p.trans[p.last][d]/p.trans[p.last].reduce((a,b)=>a+b,0);
 if(kind==='frequency')return .9*f+.1*.1;
 if(kind==='recent')return .8*r+.2*f;
 if(kind==='transition')return .85*trans+.15*f;
 if(kind==='overdue')return .55*f+.45*gap;
 return .35*f+.25*r+.25*trans+.15*gap;
}
function pick(weights,rng){const w=weights.map(x=>Math.max(.0001,x)),sum=w.reduce((a,b)=>a+b,0);let t=rng()*sum;for(let i=0;i<w.length;i++){t-=w[i];if(t<=0)return i}return w.length-1}
function candidate(history,kind,seed){
 const p=profile(history,60),rng=rngOf(seed),out=[];
 for(let pos=0;pos<5;pos++){
  const scores=Array.from({length:10},(_,d)=>scoreAt(p[pos],d,kind));
  // Contracción hacia uniforme: evita tratar pequeñas diferencias históricas como certeza.
  const weights=scores.map(v=>.65+3.2*v);
  out.push(String(pick(weights,rng)));
 }
 return out.join('');
}
function compare(guess,actual){let pos=0,unordered=0;const counts=Array(10).fill(0);for(const d of guess)counts[+d]++;for(let i=0;i<5;i++)if(guess[i]===actual[i])pos++;for(const d of actual)if(counts[+d]>0){unordered++;counts[+d]--}return{exact:guess===actual,pos,unordered}}
function backtest(history,kind,seedSalt){
 const start=Math.min(30,Math.max(10,Math.floor(history.length*.35)));
 const stat={tests:0,exact:0,pos:0,unordered:0},base={tests:0,exact:0,pos:0,unordered:0};
 for(let i=start;i<history.length;i++){
  const prior=history.slice(Math.max(0,i-60),i),actual=history[i];
  const g=candidate(prior,kind,seedOf(prior.join('|')+'|'+kind+'|'+i+'|'+seedSalt));
  const b=rngOf(seedOf('baseline|'+i+'|'+seedSalt+'|'+prior.join('|')));
  const random=Array.from({length:5},()=>String(Math.floor(b()*10))).join('');
  for(const [s,v] of [[stat,g],[base,random]]){const c=compare(v,actual);s.tests++;s.exact+=c.exact?1:0;s.pos+=c.pos;s.unordered+=c.unordered}
 }
 return {stat,base};
}
function run(){
 const draw=$('radar5xDraw').value,digits=Number($('radar5xDigits').value),history=entriesFor(draw);
 const status=$('radar5xStatus'),out=$('radar5xResults');
 if(history.length<10){status.textContent='Se necesitan al menos 10 resultados válidos de '+draw+'. Encontrados: '+history.length+'. No se mezclaron otros sorteos.';out.innerHTML='';return}
 const sample=digits===5?history:history.map(v=>v.slice(5-digits));
 const now=new Date().toISOString(),fresh=[];
 const rows=STRATEGIES.map((s,i)=>{
  const value=candidate(sample,s.id,seedOf(sample.join('|')+'|'+draw+'|'+s.id+'|'+digits));
  const audit=backtest(sample,s.id,draw+'|'+digits);
  fresh.push({id:'radar5x-'+now+'-'+i+'-'+Math.random().toString(36).slice(2,7),gameId:'tris',gameLabel:'TRIS',draw,mode:digits+' cifras',value,createdAt:now,strategy:'RADAR 5X · '+s.name,recordType:'experiment',strategyFamily:'radar5x',engineVersion:'3.0'});
  return {...s,value,audit};
 });
 const old=readArray(COMBO_KEY);
 try{localStorage.setItem(COMBO_KEY,JSON.stringify([...old,...fresh]))}catch(_){status.textContent='No se pudieron guardar las cinco pruebas. Tus historiales y combinaciones anteriores no se modificaron.';return}
 const fmt=s=>s.tests?((s.pos/s.tests).toFixed(3)+' / 5 posiciones · '+(100*s.exact/s.tests).toFixed(3)+'% exactas'):'Sin muestra suficiente';
 out.innerHTML='<div style="overflow-x:auto;margin-top:14px"><table style="width:100%;border-collapse:collapse"><thead><tr><th style="text-align:left;padding:8px">Estrategia</th><th>Combinación</th><th>Pruebas históricas</th></tr></thead><tbody>'+rows.map(r=>'<tr><td style="padding:9px 6px"><b>'+esc(r.name)+'</b><br><small class="muted">'+esc(r.note)+'</small></td><td style="padding:9px;text-align:center;font-weight:800;letter-spacing:2px">'+esc(r.value)+'</td><td style="padding:9px"><small>Motor: '+fmt(r.audit.stat)+'<br>Aleatorio: '+fmt(r.audit.base)+'</small></td></tr>').join('')+'</tbody></table></div><p class="muted">Las cinco pruebas se guardaron en Centro de Aciertos para seguimiento separado. El backtesting usa solo resultados anteriores a cada prueba; no demuestra ventaja futura.</p>';
 status.textContent='Radar 5X v3.0 ejecutado: '+history.length+' resultados exclusivos de TRIS · '+draw+'. Se guardaron cinco estrategias.';
}
function render(){
 if($('radar5xPanel'))return;
 const main=document.querySelector('.app-shell main');if(!main)return;
 const section=document.createElement('section');section.className='panel';section.id='radar5xPanel';
 section.innerHTML='<div class="panel-head"><div><div class="eyebrow">MOTOR EXPERIMENTAL · V3.0</div><h2>RADAR PREDICTIVO 5X · TRIS</h2></div><span class="panel-icon">⌁</span></div><p class="muted">Cinco estrategias independientes. Cada una analiza únicamente el histórico del sorteo seleccionado; ninguna mezcla Mediodía, De las 3, Extra, De las 7 o Clásico.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:14px 0"><label class="field-label">Sorteo TRIS<select id="radar5xDraw" style="display:block;width:100%;margin-top:6px;padding:10px;border-radius:8px">'+DRAWS.map(d=>'<option>'+d+'</option>').join('')+'</select></label><label class="field-label">Cifras a analizar<select id="radar5xDigits" style="display:block;width:100%;margin-top:6px;padding:10px;border-radius:8px"><option value="5">5 cifras</option><option value="4">4 cifras</option><option value="3">3 cifras</option></select></label></div><button type="button" class="primary-btn" id="radar5xRun">✦ Ejecutar Radar 5X</button><div id="radar5xStatus" class="status" aria-live="polite">Selecciona un sorteo para comenzar.</div><div id="radar5xResults"></div><p class="muted" style="margin-top:12px">Las métricas son descriptivas. En TRIS, cada combinación de cinco cifras tiene la misma probabilidad teórica de salir: 1 entre 100,000. Ningún patrón histórico garantiza premios.</p>';
 main.insertBefore(section,main.querySelector('footer')||null);
 $('radar5xRun').addEventListener('click',run);
 $('radar5xDraw').addEventListener('change',()=>{$('radar5xResults').innerHTML='';$('radar5xStatus').textContent='Sorteo cambiado. Ejecuta de nuevo el radar.'});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',render,{once:true});else render();
})();