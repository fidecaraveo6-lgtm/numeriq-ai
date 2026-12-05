/* NUMERIQ AI · Suite de análisis TRIS v1
   Módulos descriptivos y experimentales. No modifica históricos ni reemplaza estrategias.
   Lee exclusivamente numeriq_ai_data_v1 y guarda resultados experimentales en numeriq_ai_combos_v1.
*/
(() => {
  'use strict';
  const DATA_KEY='numeriq_ai_data_v1', COMBO_KEY='numeriq_ai_combos_v1';
  const DRAWS=['Mediodía','De las 3','Extra','De las 7','Clásico'];
  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const read=(key)=>{try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v:[]}catch(_){return []}};
  const dateRank=s=>{const v=String(s||'');let m=v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);if(m)return Date.UTC(+m[1],+m[2]-1,+m[3]);m=v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);if(m)return Date.UTC(+m[3],+m[2]-1,+m[1]);const t=Date.parse(v);return Number.isFinite(t)?t:0};
  function history(draw){
    const rows=read(DATA_KEY).filter(r=>r&&r.gameId==='tris'&&r.draw===draw);
    const all=rows.flatMap(r=>Array.isArray(r.entries)?r.entries:(Array.isArray(r.values)?r.values.map(value=>({value,date:r.date||''})):[]));
    return all.map((e,i)=>({value:String(e.value??'').trim(),date:String(e.date||''),drawNo:String(e.drawNo||e.sourceId||''),i}))
      .filter(e=>/^\d{5}$/.test(e.value)).sort((a,b)=>(dateRank(a.date)-dateRank(b.date))||(a.i-b.i));
  }
  function stats(hist,digits=5){
    const n=hist.length, freq=Array.from({length:digits},()=>Array(10).fill(0)),gap=Array.from({length:digits},()=>Array(10).fill(n+1)),ema=Array.from({length:digits},()=>Array(10).fill(0)),trans=Array.from({length:digits},()=>Array.from({length:10},()=>Array(10).fill(0)));
    hist.forEach((e,i)=>{for(let p=0;p<digits;p++){const d=+e.value[5-digits+p];freq[p][d]++;gap[p][d]=n-1-i;}});
    const alpha=.22;
    hist.forEach((e,i)=>{for(let p=0;p<digits;p++){for(let d=0;d<10;d++)ema[p][d]*=(1-alpha);ema[p][+e.value[5-digits+p]]+=alpha;}if(i){for(let p=0;p<digits;p++)trans[p][+hist[i-1].value[5-digits+p]][+e.value[5-digits+p]]++;}});
    return {freq,gap,ema,trans,n};
  }
  function rankDigits(st,p,lastDigit){
    const scores=Array.from({length:10},(_,d)=>({d,score:.34*(st.freq[p][d]/Math.max(1,st.n))+.33*st.ema[p][d]+.33*(st.gap[p][d]/Math.max(1,st.n))}));
    if(Number.isInteger(lastDigit)){const row=st.trans[p][lastDigit],sum=row.reduce((a,b)=>a+b,0);scores.forEach(x=>x.score=.55*(sum?row[x.d]/sum:0)+.45*x.score);}
    return scores.sort((a,b)=>b.score-a.score||a.d-b.d);
  }
  function topByPosition(hist,digits=5){const st=stats(hist,digits),last=hist.at(-1)?.value||'00000';return Array.from({length:digits},(_,p)=>rankDigits(st,p,+last[5-digits+p]));}
  function render(){
    const lab=document.querySelector('.page-section[data-page="lab"]');if(!lab||$('trisAnalyticsSuite'))return;
    const panel=document.createElement('section');panel.className='panel';panel.id='trisAnalyticsSuite';
    panel.innerHTML=
      '<div class="panel-head"><div><div class="eyebrow">INVESTIGACIÓN · TRIS</div><h2>Suite avanzada de análisis</h2></div><span class="panel-icon">⌁</span></div>'+
      '<p class="muted">Cada herramienta analiza solo el sorteo elegido. Las salidas son exploratorias: el histórico no permite asegurar el siguiente resultado.</p>'+
      '<label class="field-label" for="taDraw">Sorteo independiente</label><select id="taDraw">'+DRAWS.map(d=>'<option>'+esc(d)+'</option>').join('')+'</select>'+
      '<div class="ta-tabs" role="tablist"><button type="button" class="ta-tab active" data-tab="positions">Posiciones</button><button type="button" class="ta-tab" data-tab="backtest">Backtesting</button><button type="button" class="ta-tab" data-tab="jaladores">Jaladores</button><button type="button" class="ta-tab" data-tab="coverage">Cobertura</button><button type="button" class="ta-tab" data-tab="cycles">Ciclos</button><button type="button" class="ta-tab" data-tab="mirrors">Espejos</button></div>'+
      '<div class="ta-pane active" data-pane="positions"><h3>Frecuencias, rezagos y transiciones</h3><p class="muted">Top 3 dígitos por posición, frecuencia histórica, sorteos desde su última aparición y transición de Markov de orden 1.</p><button class="primary-btn" id="taPositions">Analizar posiciones</button><div id="taPositionsOut" class="ta-output"></div></div>'+
      '<div class="ta-pane" data-pane="backtest"><h3>Backtesting Walk-Forward</h3><p class="muted">Recalcula el ranking usando solo sorteos anteriores a cada prueba. Mide acierto posicional Top K contra el azar teórico.</p><label class="field-label" for="taWindow">Sorteos de prueba</label><select id="taWindow"><option value="50">Últimos 50</option><option value="100" selected>Últimos 100</option><option value="200">Últimos 200</option></select><label class="field-label" for="taK">Dígitos por posición (Top K)</label><select id="taK"><option value="1">Top 1 (10%)</option><option value="2">Top 2 (20%)</option><option value="3" selected>Top 3 (30%)</option><option value="4">Top 4 (40%)</option></select><button class="primary-btn" id="taBacktest">Ejecutar Walk-Forward</button><div id="taBacktestOut" class="ta-output"></div></div>'+
      '<div class="ta-pane" data-pane="jaladores"><h3>Buscador de jaladores t+1</h3><p class="muted">Busca un dígito, par, terna o número de hasta cinco cifras y cuenta qué dígitos aparecen en el sorteo inmediatamente posterior.</p><label class="field-label" for="taQuery">Número a consultar (1–5 cifras)</label><input id="taQuery" maxlength="5" inputmode="numeric" placeholder="Ej. 83"><button class="primary-btn" id="taJaladores">Analizar número y jaladores</button><div id="taJaladoresOut" class="ta-output"></div></div>'+
      '<div class="ta-pane" data-pane="coverage"><h3>Cobertura de combinaciones · Hamming</h3><p class="muted">Selecciona combinaciones con máxima distancia mínima entre sí. Diversifica boletos; no aumenta la probabilidad individual de cada resultado.</p><label class="field-label" for="taCount">Cantidad de combinaciones</label><select id="taCount"><option>5</option><option selected>10</option><option>12</option><option>20</option><option>30</option></select><button class="primary-btn" id="taCoverage">Generar cobertura</button><div id="taCoverageOut" class="ta-output"></div></div>'+
      '<div class="ta-pane" data-pane="cycles"><h3>Analizador espectral simplificado</h3><p class="muted">Busca picos periódicos en una posición del resultado. Solo se marca una señal si supera el umbral interno; debe validarse fuera de muestra.</p><label class="field-label" for="taPosition">Posición</label><select id="taPosition"><option value="0">P1</option><option value="1">P2</option><option value="2">P3</option><option value="3">P4</option><option value="4" selected>P5</option></select><label class="field-label" for="taCycleWindow">Ventana</label><select id="taCycleWindow"><option>64</option><option selected>128</option><option>256</option><option>500</option></select><button class="primary-btn" id="taCycles">Analizar ciclos</button><div id="taCyclesOut" class="ta-output"></div></div>'+
      '<div class="ta-pane" data-pane="mirrors"><h3>Equivalencias y espejos</h3><p class="muted">Espejo tradicional +5 módulo 10 e inverso de orden. Son transformaciones matemáticas, no pronósticos.</p><label class="field-label" for="taMirror">Número base (5 cifras)</label><input id="taMirror" maxlength="5" inputmode="numeric" placeholder="Ej. 12183"><button class="primary-btn" id="taMirrors">Calcular espejos</button><div id="taMirrorsOut" class="ta-output"></div></div>'+
      '<p class="ta-footnote">Los métodos de rezago y presión describen el pasado. En sorteos independientes, un número atrasado no tiene mayor probabilidad por llevar tiempo sin salir. Las pruebas se guardan como experimentales, nunca como premios.</p>';
    lab.appendChild(panel);
    panel.querySelectorAll('.ta-tab').forEach(btn=>btn.addEventListener('click',()=>{panel.querySelectorAll('.ta-tab').forEach(x=>x.classList.toggle('active',x===btn));panel.querySelectorAll('.ta-pane').forEach(x=>x.classList.toggle('active',x.dataset.pane===btn.dataset.tab));}));
    $('taPositions').addEventListener('click',positions);$('taBacktest').addEventListener('click',backtest);$('taJaladores').addEventListener('click',jaladores);$('taCoverage').addEventListener('click',coverage);$('taCycles').addEventListener('click',cycles);$('taMirrors').addEventListener('click',mirrors);
  }
  function getHist(){return history($('taDraw').value)}
  function needHistory(h,min=10){if(h.length<min){return 'Este sorteo tiene '+h.length+' resultados válidos. Se necesitan al menos '+min+'. Importa el histórico de este sorteo sin mezclar modalidades.'}return ''}
  function positions(){
    const h=getHist(),err=needHistory(h);if(err){$('taPositionsOut').textContent=err;return}
    const st=stats(h),rows=topByPosition(h);
    $('taPositionsOut').innerHTML='<div class="ta-table-wrap"><table class="ta-table"><thead><tr><th>Pos.</th><th>Top 3</th><th>Frecuencia</th><th>Rezago</th><th>Transición desde último</th></tr></thead><tbody>'+rows.map((r,p)=>{const last=+h.at(-1).value[p],trans=rankDigits(st,p,last).slice(0,3).map(x=>x.d).join(' · ');return '<tr><th>P'+(p+1)+'</th><td>'+r.slice(0,3).map(x=>x.d).join(' · ')+'</td><td>'+r.slice(0,3).map(x=>x.d+': '+st.freq[p][x.d]).join('<br>')+'</td><td>'+r.slice(0,3).map(x=>x.d+': '+st.gap[p][x.d]).join('<br>')+'</td><td>'+trans+'</td></tr>'}).join('')+'</tbody></table></div><p class="ta-muted">Historial analizado: '+h.length+' resultados de '+esc($('taDraw').value)+'. Orden cronológico por fecha registrada.</p>';
  }
  function backtest(){
    const h=getHist(),windowSize=+$('taWindow').value,k=+$('taK').value,tests=Math.min(windowSize,h.length-20);if(tests<10){$('taBacktestOut').textContent=needHistory(h,30);return}
    let hits=0,total=tests*5,per=Array(5).fill(0);
    for(let i=h.length-tests;i<h.length;i++){const train=h.slice(0,i),pred=topByPosition(train,5);for(let p=0;p<5;p++){const actual=+h[i].value[p];if(pred[p].slice(0,k).some(x=>x.d===actual)){hits++;per[p]++;}}}
    const pct=100*hits/total,random=10*k;
    $('taBacktestOut').innerHTML='<div class="ta-metrics"><div><b>'+pct.toFixed(2)+'%</b><small>Acierto posicional Top '+k+'</small></div><div><b>'+random+'%</b><small>Azar teórico</small></div><div><b>'+tests+'</b><small>Sorteos evaluados</small></div></div><div class="ta-table-wrap"><table class="ta-table"><thead><tr><th>Posición</th><th>Aciertos</th><th>Evaluados</th><th>%</th></tr></thead><tbody>'+per.map((v,p)=>'<tr><th>P'+(p+1)+'</th><td>'+v+'</td><td>'+tests+'</td><td>'+(100*v/tests).toFixed(1)+'%</td></tr>').join('')+'</tbody></table></div><p class="ta-muted">Ventana de entrenamiento expansiva y estrictamente anterior a cada sorteo evaluado. Resultado descriptivo; no se ha calculado significancia estadística ni implica ventaja futura.</p>';
  }
  function jaladores(){
    const h=getHist(),q=$('taQuery').value.trim();if(!/^\d{1,5}$/.test(q)){ $('taJaladoresOut').textContent='Escribe entre 1 y 5 dígitos.';return}
    const counts=Array.from({length:5},()=>Array(10).fill(0));let occurrences=0;
    for(let i=0;i<h.length-1;i++){if(h[i].value.includes(q)){occurrences++;for(let p=0;p<5;p++)counts[p][+h[i+1].value[p]]++;}}
    if(!occurrences){$('taJaladoresOut').textContent='No se encontraron apariciones anteriores con un sorteo posterior disponible.';return}
    $('taJaladoresOut').innerHTML='<p><b>'+occurrences+'</b> apariciones de '+esc(q)+' con sorteo posterior disponible.</p><div class="ta-table-wrap"><table class="ta-table"><thead><tr><th>Posición</th><th>Top jaladores</th></tr></thead><tbody>'+counts.map((a,p)=>'<tr><th>P'+(p+1)+'</th><td>'+a.map((n,d)=>({n,d})).sort((x,y)=>y.n-x.n).slice(0,3).map(x=>x.d+' ('+x.n+')').join(' · ')+'</td></tr>').join('')+'</tbody></table></div><p class="ta-muted">Se cuentan apariciones del texto dentro del resultado y el sorteo cronológicamente siguiente del mismo horario. Muestras pequeñas pueden ser casualidad.</p>';
  }
  function hamming(a,b){let d=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])d++;return d}
  function coverage(){
    const h=getHist(),err=needHistory(h);if(err){$('taCoverageOut').textContent=err;return}
    const n=+$('taCount').value,rank=topByPosition(h),pool=[];
    for(let i=0;i<3000;i++){let v='';for(let p=0;p<5;p++)v+=String(rank[p][Math.floor(i/Math.pow(10,p))%10].d);pool.push(v)}
    const unique=[...new Set(pool)],chosen=[unique[0]];
    while(chosen.length<n&&chosen.length<unique.length){let best=null,bestDist=-1;for(const v of unique){if(chosen.includes(v))continue;const dist=Math.min(...chosen.map(x=>hamming(v,x)));if(dist>bestDist){best=v;bestDist=dist;}}if(!best)break;chosen.push(best);}
    let min=5,sum=0,pairs=0;for(let i=0;i<chosen.length;i++)for(let j=i+1;j<chosen.length;j++){const d=hamming(chosen[i],chosen[j]);min=Math.min(min,d);sum+=d;pairs++;}
    $('taCoverageOut').innerHTML='<div class="ta-metrics"><div><b>'+min+'/5</b><small>Distancia mínima</small></div><div><b>'+(pairs?(sum/pairs).toFixed(2):'—')+'</b><small>Distancia media</small></div><div><b>'+chosen.length+'</b><small>Combinaciones</small></div></div><div class="ta-combos">'+chosen.map((v,i)=>'<div><b>H'+(i+1)+'</b> '+v+'</div>').join('')+'</div><button class="primary-btn" id="taSaveCoverage">Guardar como experimentales</button><p class="ta-muted">Cobertura calculada por distancia de Hamming. No garantiza premios ni mejora la probabilidad de una combinación individual.</p>';
    $('taSaveCoverage').addEventListener('click',()=>saveExperiments(chosen,'Cobertura Hamming'));
  }
  function cycles(){
    const h=getHist(),pos=+$('taPosition').value,win=+$('taCycleWindow').value,series=h.slice(-win).map(e=>+e.value[pos]);if(series.length<32){$('taCyclesOut').textContent='Se necesitan al menos 32 resultados para explorar ciclos.';return}
    const mean=series.reduce((a,b)=>a+b,0)/series.length,center=series.map(x=>x-mean),maxPeriod=Math.min(32,Math.floor(series.length/3));let peaks=[];
    for(let period=2;period<=maxPeriod;period++){let re=0,im=0;for(let t=0;t<center.length;t++){const a=2*Math.PI*t/period;re+=center[t]*Math.cos(a);im+=center[t]*Math.sin(a);}const power=(re*re+im*im)/(center.length*center.length);peaks.push({period,power});}
    peaks.sort((a,b)=>b.power-a.power);const top=peaks.slice(0,5),avg=peaks.reduce((s,x)=>s+x.power,0)/peaks.length,ratio=top[0].power/Math.max(1e-9,avg);
    $('taCyclesOut').innerHTML='<div class="ta-metrics"><div><b>'+top[0].period+'</b><small>Periodo principal (sorteos)</small></div><div><b>'+ratio.toFixed(2)+'×</b><small>Potencia vs promedio</small></div><div><b>'+series.length+'</b><small>Observaciones</small></div></div><div class="ta-table-wrap"><table class="ta-table"><thead><tr><th>Periodo</th><th>Potencia relativa</th></tr></thead><tbody>'+top.map(x=>'<tr><td>'+x.period+'</td><td>'+x.power.toFixed(4)+'</td></tr>').join('')+'</tbody></table></div><p class="ta-muted">'+(ratio>2.5?'Pico exploratorio detectado; requiere validación fuera de muestra.':'No se observa un pico dominante claro en esta ventana.')+' DFT simplificada, no es una prueba formal de periodicidad.</p>';
  }
  function mirrors(){
    const v=$('taMirror').value.trim();if(!/^\d{5}$/.test(v)){$('taMirrorsOut').textContent='Escribe exactamente cinco cifras.';return}
    const mirror=[...v].map(d=>(+d+5)%10).join(''),inverse=[...mirror].reverse().join(''),inverseBase=[...v].reverse().join('');
    $('taMirrorsOut').innerHTML='<div class="ta-combos"><div><b>Base</b> '+v+'</div><div><b>Espejo +5</b> '+mirror+'</div><div><b>Espejo inverso</b> '+inverse+'</div><div><b>Inverso base</b> '+inverseBase+'</div></div><button class="primary-btn" id="taSaveMirrors">Guardar variantes experimentales</button>';
    $('taSaveMirrors').addEventListener('click',()=>saveExperiments([v,mirror,inverse,inverseBase],'Espejos'));
  }
  function saveExperiments(values,strategy){
    const h=history($('taDraw').value),now=new Date().toISOString(),old=read(COMBO_KEY),fresh=values.map((value,i)=>({id:'ta-'+Date.now()+'-'+i+'-'+Math.random().toString(36).slice(2,7),gameId:'tris',gameLabel:'TRIS',draw:$('taDraw').value,mode:'5 cifras',value,createdAt:now,strategy:'Suite TRIS · '+strategy,recordType:'experiment',strategyFamily:'tris-analytics'}));
    try{localStorage.setItem(COMBO_KEY,JSON.stringify(old.concat(fresh)));window.dispatchEvent(new CustomEvent('numeriq:combos-updated',{detail:{ids:fresh.map(x=>x.id)}}));const msg=document.createElement('p');msg.className='ta-muted';msg.textContent=values.length+' variantes guardadas en Centro de Aciertos como experimentales.';const target=document.querySelector('#trisAnalyticsSuite .ta-pane.active .ta-output');if(target)target.appendChild(msg);}catch(e){alert('No se pudieron guardar las pruebas. No se modificó el historial oficial.');}
  }
  function boot(){render();const draw=$('taDraw');if(draw)draw.addEventListener('change',()=>document.querySelectorAll('#trisAnalyticsSuite .ta-output').forEach(x=>x.innerHTML=''));}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();