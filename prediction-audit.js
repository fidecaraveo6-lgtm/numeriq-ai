/* NUMERIQ AI · Auditor de predicciones v1
   Solo lectura de históricos y combinaciones guardadas. No genera jugadas ni modifica otros módulos.
   Mide únicamente predicciones registradas antes del resultado evaluado.
*/
(() => {
  'use strict';
  const DATA_KEY='numeriq_ai_data_v1', COMBO_KEY='numeriq_ai_combos_v1';
  const DRAWS=['Mediodía','De las 3','Extra','De las 7','Clásico'];
  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const read=k=>{try{const x=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(x)?x:[]}catch(_){return []}};
  const dateRank=s=>{const v=String(s||'').trim();let m=v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);if(m)return Date.UTC(+m[1],+m[2]-1,+m[3]);m=v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);if(m)return Date.UTC(+m[3],+m[2]-1,+m[1]);const t=Date.parse(v);return Number.isFinite(t)?t:0};
  const gameName=id=>({tris:'TRIS',chispazo:'CHISPAZO',melate:'MELATE',revancha:'REVANCHA',revanchita:'REVANCHITA',zodiaco:'ZODIACO'}[id]||String(id||'OTRO').toUpperCase());
  function history(){
    const rows=read(DATA_KEY),map=new Map();
    rows.forEach(r=>{
      if(!r||!r.gameId)return;
      const key=r.gameId+'|'+(r.draw||'');
      const entries=Array.isArray(r.entries)?r.entries:(Array.isArray(r.values)?r.values.map(value=>({value,date:r.date||''})):[]);
      if(!map.has(key))map.set(key,[]);
      entries.forEach((e,i)=>map.get(key).push({value:String(e.value??'').trim(),date:String(e.date||r.date||''),rank:dateRank(e.date||r.date||''),order:i}));
    });
    map.forEach(list=>list.sort((a,b)=>(a.rank||0)-(b.rank||0)||a.order-b.order));
    return map;
  }
  function sameDayLater(combo,entry){
    const created=new Date(combo.createdAt);if(!Number.isFinite(created.getTime())||!entry.rank)return false;
    const cd=created.toISOString().slice(0,10),ed=entry.date.match(/^(\d{4}-\d{2}-\d{2})/)?.[1];
    if(ed&&ed!==cd)return ed>cd;
    if(ed!==cd)return entry.rank>created.getTime();
    if(combo.gameId!=='tris')return false;
    const d=String(combo.draw||'').toLowerCase();
    const minute=d.includes('mediodía')?13*60:d.includes('de las 3')?15*60:d==='extra'?17*60:d.includes('de las 7')?19*60:d.includes('clásico')?21*60:null;
    if(minute===null)return false;
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Cancun',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(created);
    const now=Number(parts.find(p=>p.type==='hour')?.value||0)*60+Number(parts.find(p=>p.type==='minute')?.value||0);
    return minute>now;
  }
  function evaluate(combo,result){
    if(combo.gameId==='tris'){
      const n=combo.mode==='3 cifras'?3:combo.mode==='4 cifras'?4:combo.mode==='Pares'?2:5;
      const a=String(combo.value||'').replace(/\D/g,'').slice(-n),b=String(result||'').replace(/\D/g,'').slice(-n);
      if(a.length!==n||b.length!==n)return null;
      let positional=0;for(let i=0;i<n;i++)if(a[i]===b[i])positional++;
      const left=Array(10).fill(0);for(const d of a)left[+d]++;
      let unordered=0;for(const d of b){if(left[+d]>0){unordered++;left[+d]--;}}
      return {exact:a===b,positional,unordered,slots:n};
    }
    if(combo.gameId==='zodiaco'){
      const a=String(combo.value||'').match(/^(\d{4})\s*[|·-]\s*(.+)$/),b=String(result||'').match(/^(\d{4})\s*[|·-]\s*(.+)$/);
      if(!a||!b)return null;
      let positional=0;for(let i=0;i<4;i++)if(a[1][i]===b[1][i])positional++;
      const sign=a[2].trim().toLowerCase()===b[2].trim().toLowerCase()?1:0;
      return {exact:positional===4&&sign===1,positional:positional+sign,unordered:null,slots:5};
    }
    const a=String(combo.value||'').split(/[ ·,;\s]+/).filter(Boolean),b=String(result||'').split(/[ ·,;\s]+/).filter(Boolean);
    if(!a.length||!b.length)return null;
    const matches=a.filter(v=>b.includes(v)).length;
    return {exact:a.length===b.length&&matches===a.length,matches,slots:a.length};
  }
  function getEvaluations(){
    const hist=history(),combos=read(COMBO_KEY),out=[];
    combos.forEach(c=>{
      if(!c||!c.gameId||!c.createdAt||!c.value)return;
      const key=c.gameId+'|'+(c.draw||''),list=hist.get(key)||[];
      const later=list.filter(e=>sameDayLater(c,e));
      if(!later.length)return;
      const result=later[0],m=evaluate(c,result.value);if(!m)return;
      out.push({combo:c,metric:m,result});
    });
    return out;
  }
  function randomBaseline(gameId,slots){
    if(gameId==='tris')return {label:'10% por posición',expected:.1};
    if(gameId==='chispazo')return {label:'0.89 números de 5',expected:5*5/28};
    if(['melate','revancha','revanchita'].includes(gameId))return {label:'0.64 números de 6',expected:6*6/56};
    return {label:'referencia no calculada',expected:null};
  }
  function render(){
    const root=$('predictionAuditPanel');if(!root)return;
    const evaluations=getEvaluations(),all=read(COMBO_KEY);
    const pending=all.filter(c=>c&&c.gameId&&c.value&&!c.hit).length;
    const exact=evaluations.filter(x=>x.metric.exact).length;
    const tris=evaluations.filter(x=>x.combo.gameId==='tris');
    const avgPos=tris.length?tris.reduce((s,x)=>s+x.metric.positional/x.metric.slots,0)/tris.length:0;
    const groups=new Map();
    evaluations.forEach(x=>{
      const name=gameName(x.combo.gameId)+(x.combo.draw?' · '+x.combo.draw:'')+' · '+(x.combo.strategy||x.combo.strategyFamily||'Generador principal');
      if(!groups.has(name))groups.set(name,{name,n:0,exact:0,match:0,slots:0,gameId:x.combo.gameId});
      const g=groups.get(name);g.n++;g.exact+=x.metric.exact?1:0;
      if(x.metric.positional!==undefined){g.match+=x.metric.positional;g.slots+=x.metric.slots;}
      else {g.match+=x.metric.matches;g.slots+=x.metric.slots;}
    });
    const sorted=[...groups.values()].sort((a,b)=>b.n-a.n||b.exact-a.exact);
    root.innerHTML=
      '<div class="panel-head"><div><div class="eyebrow">CONTROL DE CALIDAD · SOLO LECTURA</div><h2>Auditor de predicciones</h2></div><span class="panel-icon">⌕</span></div>'+
      '<p class="muted">Evalúa las combinaciones guardadas contra el primer resultado posterior que puede verificarse con fecha y sorteo. No altera el historial, las jugadas, las vistas existentes, la pirámide ni RADAR 5X.</p>'+
      '<div class="ta-metrics"><div><b>'+evaluations.length+'</b><small>Predicciones evaluables</small></div><div><b>'+exact+'</b><small>Resultados exactos</small></div><div><b>'+pending+'</b><small>Sin evaluación posterior</small></div></div>'+
      '<div class="ta-metrics"><div><b>'+(tris.length?((avgPos*100).toFixed(1)+'%'):'—')+'</b><small>Precisión posicional TRIS (por dígito)</small></div><div><b>'+all.length+'</b><small>Combinaciones almacenadas</small></div><div><b>'+evaluations.filter(x=>x.combo.gameId==='tris').length+'</b><small>Pruebas TRIS evaluadas</small></div></div>'+
      '<p class="ta-muted">La referencia aleatoria para cada posición TRIS es 10%. Para combinaciones de números, la referencia de coincidencias medias depende del universo del juego. Los aciertos parciales no son premios.</p>'+
      (sorted.length?'<div class="ta-table-wrap"><table class="ta-table"><thead><tr><th>Juego / sorteo / estrategia</th><th>Pruebas</th><th>Exactos</th><th>Coincidencias medias</th><th>Referencia aleatoria</th></tr></thead><tbody>'+sorted.map(g=>{const base=randomBaseline(g.gameId,g.slots);return '<tr><td>'+esc(g.name)+'</td><td>'+g.n+'</td><td>'+g.exact+'</td><td>'+(g.slots?(g.match/g.n).toFixed(2):'—')+'</td><td>'+esc(base.label)+'</td></tr>';}).join('')+'</tbody></table></div>':'<div class="compare-empty"><strong>Aún no hay predicciones evaluables.</strong><span>Se necesitan combinaciones guardadas antes de un resultado posterior y fechas válidas en el histórico. Las predicciones antiguas sin fecha confiable no se contarán.</span></div>')+
      '<div class="lab-controls"><button type="button" class="primary-btn" id="auditRefresh">Actualizar auditoría</button><button type="button" class="primary-btn" id="auditExport">Exportar evaluación CSV</button></div>'+
      '<p class="ta-muted">Importante: si una combinación se creó después del resultado del mismo día, no se evalúa contra ese resultado. En sorteos sin hora disponible, se exige una fecha posterior. Este auditor es conservador y puede dejar registros pendientes.</p>';
    $('auditRefresh')?.addEventListener('click',render);
    $('auditExport')?.addEventListener('click',exportCSV);
  }
  function exportCSV(){
    const rows=getEvaluations(),header=['juego','sorteo','estrategia','combinacion','fecha_prediccion','resultado_evaluado','fecha_resultado','exacto','coincidencias_posicionales','coincidencias_sin_orden'];
    const lines=[header,...rows.map(x=>[gameName(x.combo.gameId),x.combo.draw||'',x.combo.strategy||x.combo.strategyFamily||'Generador principal',x.combo.value,x.combo.createdAt,x.result.value,x.result.date,x.metric.exact?'SI':'NO',x.metric.positional??'',x.metric.unordered??x.metric.matches??''])];
    const csv=lines.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='NUMERIQ_AI_auditoria_predicciones.csv';a.click();URL.revokeObjectURL(url);
  }
  function boot(){
    const lab=document.querySelector('.page-section[data-page="lab"]');if(!lab||$('predictionAuditPanel'))return;
    const panel=document.createElement('section');panel.className='panel';panel.id='predictionAuditPanel';lab.appendChild(panel);render();
    window.addEventListener('numeriq:combos-updated',render);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();