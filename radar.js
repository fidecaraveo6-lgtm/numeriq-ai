/* RADAR PREDICTIVO 5X — módulo experimental para TRIS.
   Las cinco fórmulas son adaptaciones propias inspiradas en los nombres de estrategias
   de una publicación; no reproducen ni verifican un algoritmo propietario.
   Las puntuaciones son índices internos, no probabilidades de ganar. */
(() => {
  'use strict';
  const DATA_KEY = 'numeriq_ai_data_v1';
  const COMBO_KEY = 'numeriq_ai_combos_v1';
  const DRAWS = ['Mediodía', 'De las 3', 'Extra', 'De las 7', 'Clásico'];
  const STRATEGIES = [
    { id: 'mirror', name: 'Mirror Inversion Sur', note: 'Espejo 9−d del último resultado, contrastado con frecuencia posicional.' },
    { id: 'fibo', name: '24–48H Fibo Breakout', note: 'Pondera los últimos 10 resultados con pesos Fibonacci, dando más peso al más reciente.' },
    { id: 'mature', name: 'Mature Gass Zone', note: 'Busca dígitos con intervalos largos desde su última aparición.' },
    { id: 'due', name: 'Positional Due Press', note: 'Combina frecuencia histórica y atraso por posición.' },
    { id: 'golden', name: 'Golden Residue Cover', note: 'Combina frecuencias posicionales con residuos módulo 9.' }
  ];
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const readArray = (key) => { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; } };
  const entriesFor = (draw) => {
    const rows = readArray(DATA_KEY).filter(r => r && r.gameId === 'tris' && r.draw === draw);
    const all = rows.flatMap(r => Array.isArray(r.entries) ? r.entries : (r.values || []).map(value => ({value, date:r.date || ''})));
    const valid = all.filter(e => /^\d{5}$/.test(String(e.value ?? '').trim()));
    const rank = (s) => {
      const v = String(s || '');
      let m = v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      if (m) return Date.UTC(+m[1], +m[2]-1, +m[3]);
      m = v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
      if (m) return Date.UTC(+m[3], +m[2]-1, +m[1]);
      const t = Date.parse(v); return Number.isFinite(t) ? t : 0;
    };
    return valid.map((e,i)=>({...e,_i:i,_rank:rank(e.date)}))
      .sort((a,b)=>(a._rank-b._rank)||a._i-b._i).map(e=>String(e.value).trim());
  };
  const makeStats = (history, digits) => {
    const counts = Array.from({length:digits},()=>Array(10).fill(0));
    const lastGap = Array.from({length:digits},()=>Array(10).fill(history.length + 1));
    history.forEach((value,idx)=>{
      const age = history.length - 1 - idx;
      for(let p=0;p<digits;p++){
        const d=Number(value[value.length-digits+p]);
        counts[p][d]++;
        lastGap[p][d]=Math.min(lastGap[p][d],age);
      }
    });
    const fiboWeights=[1,1,2,3,5,8,13,21,34,55]; // Ascendente: el resultado más reciente recibe 55.
    const fibo=Array.from({length:digits},()=>Array(10).fill(0));
    history.slice(-10).forEach((value,i,arr)=>{
      const weight=fiboWeights[i] || 1;
      for(let p=0;p<digits;p++) fibo[p][Number(value[value.length-digits+p])] += weight;
    });
    const residueCounts=Array(9).fill(0);
    history.forEach(v=>residueCounts[[...v].reduce((s,d)=>s+Number(d),0)%9]++);
    return {counts,lastGap,fibo,residueCounts};
  };
  const norm=(values)=>{const max=Math.max(1,...values),min=Math.min(...values);return values.map(v=>max===min?0.5:(v-min)/(max-min));};
  const buildCandidate = (history,digits,strategy) => {
    const st=makeStats(history,digits),last=history.at(-1)||'00000',posScores=[];
    for(let p=0;p<digits;p++){
      const c=st.counts[p],g=st.lastGap[p],f=st.fibo[p],raw=[];
      for(let d=0;d<10;d++){
        if(strategy.id==='mirror'){const mirror=9-Number(last[last.length-digits+p]);raw[d]=(d===mirror?4:0)+c[d]*0.7+f[d]*0.08;}
        else if(strategy.id==='fibo')raw[d]=f[d]+c[d]*0.15;
        else if(strategy.id==='mature')raw[d]=g[d]*1.15+Math.log1p(c[d])*0.7;
        else if(strategy.id==='due')raw[d]=Math.log1p(c[d])*1.4+g[d]*0.55;
        else raw[d]=c[d]*0.65+f[d]*0.12+g[d]*0.12;
      }
      posScores.push(norm(raw));
    }
    let best='',bestRaw=-Infinity,bestResidue=0;
    if(strategy.id!=='golden'){
      for(let p=0;p<digits;p++){let pick=0;for(let d=1;d<10;d++)if(posScores[p][d]>posScores[p][pick])pick=d;best+=String(pick);}
      bestRaw=[...best].reduce((sum,d,p)=>sum+posScores[p][Number(d)],0);
      bestResidue=[...best].reduce((sum,d)=>sum+Number(d),0)%9;
    }else{
      let states=Array.from({length:9},()=>null);states[0]={score:0,value:''};
      for(let p=0;p<digits;p++){
        const next=Array.from({length:9},()=>null);
        for(let residue=0;residue<9;residue++){const state=states[residue];if(!state)continue;
          for(let d=0;d<10;d++){const nr=(residue+d)%9,score=state.score+posScores[p][d];if(!next[nr]||score>next[nr].score)next[nr]={score,value:state.value+String(d)};}
        }states=next;
      }
      for(let residue=0;residue<9;residue++){const state=states[residue];if(!state)continue;const score=state.score+(st.residueCounts[residue]/Math.max(1,history.length))*0.7;if(score>bestRaw){bestRaw=score;best=state.value;bestResidue=residue;}}
    }
    return {value:best,points:Math.max(0,Math.min(100,Math.round((bestRaw/(digits*1.8))*100))),residue:bestResidue};
  };
  const render = () => {
    if ($('radar5xPanel')) return;
    const main=document.querySelector('.app-shell main');
    if(!main)return;
    const section=document.createElement('section');
    section.className='panel';
    section.id='radar5xPanel';
    section.innerHTML=`
      <div class="panel-head"><div><div class="eyebrow">MOTOR EXPERIMENTAL</div><h2>RADAR PREDICTIVO 5X</h2></div><span class="panel-icon">⌁</span></div>
      <p class="muted">Cinco métodos experimentales inspirados en la referencia que compartiste. Trabaja con el historial del sorteo TRIS seleccionado, sin mezclar modalidades.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:14px 0">
        <label class="field-label">Sorteo TRIS<select id="radar5xDraw" style="display:block;width:100%;margin-top:6px;padding:10px;border-radius:8px"><option>Mediodía</option><option>De las 3</option><option>Extra</option><option>De las 7</option><option>Clásico</option></select></label>
        <label class="field-label">Cifras a analizar<select id="radar5xDigits" style="display:block;width:100%;margin-top:6px;padding:10px;border-radius:8px"><option value="5">5 cifras</option><option value="4">4 cifras</option><option value="3">3 cifras</option></select></label>
      </div>
      <button type="button" class="primary-btn" id="radar5xRun">✦ Ejecutar las cinco estrategias</button>
      <div id="radar5xStatus" class="status" aria-live="polite">Selecciona un sorteo para comenzar.</div>
      <div id="radar5xResults"></div>
      <p class="muted" style="margin-top:12px">Las puntuaciones son índices comparativos internos, no porcentajes ni probabilidades. Para saber qué método sirve, debemos evaluarlo con resultados futuros que no se usaron para construir la combinación.</p>`;
    main.insertBefore(section,main.querySelector('footer')||null);
    $('radar5xRun').addEventListener('click',run);
    $('radar5xDraw').addEventListener('change',()=>{$('radar5xResults').innerHTML='';$('radar5xStatus').textContent='Sorteo cambiado. Ejecuta de nuevo el radar.';});
  };
  function run(){
    const button=$('radar5xRun'),draw=$('radar5xDraw').value,digits=Number($('radar5xDigits').value),history=entriesFor(draw),status=$('radar5xStatus'),out=$('radar5xResults');
    if(history.length<10){status.textContent=`Este sorteo tiene ${history.length} resultados válidos. Importa al menos 10 resultados de TRIS · ${draw} para ejecutar el análisis.`;out.innerHTML='';return;}
    button.disabled=true;button.textContent='Analizando historial…';status.textContent='Calculando cinco métodos…';out.innerHTML='';
    try{
      const candidates=STRATEGIES.map(strategy=>({...strategy,...buildCandidate(history,digits,strategy)})),now=new Date().toISOString(),tracked=readArray(COMBO_KEY);
      const fresh=candidates.map((c,i)=>({id:`radar5x-${now}-${i}-${Math.random().toString(36).slice(2,7)}`,gameId:'tris',gameLabel:'TRIS',draw,mode:`${digits} cifras`,value:c.value,createdAt:now,strategy:`RADAR 5X · ${c.name}`,recordType:'experiment',strategyFamily:'radar5x'}));
      try{localStorage.setItem(COMBO_KEY,JSON.stringify([...tracked,...fresh]));}catch(err){status.textContent='No se pudieron guardar las cinco pruebas. El historial oficial no fue modificado.';return;}
      out.innerHTML=`<div style="overflow-x:auto;margin-top:14px"><table style="width:100%;border-collapse:collapse"><thead><tr><th style="text-align:left;padding:8px">Estrategia</th><th style="padding:8px">Combinación</th><th style="padding:8px">PTS</th></tr></thead><tbody>${candidates.map(c=>`<tr><td style="padding:9px 6px"><b>${esc(c.name)}</b><br><small class="muted">${esc(c.note)}</small></td><td style="padding:9px 6px;text-align:center;font-weight:800;letter-spacing:2px">${esc(c.value)}</td><td style="padding:9px 6px;text-align:center">${c.points}</td></tr>`).join('')}</tbody></table></div><p class="muted">Cinco pruebas guardadas en Centro de Aciertos como experimentales; no cuentan como jugadas reales.</p>`;
      window.dispatchEvent(new CustomEvent('numeriq:combos-updated',{detail:{ids:fresh.map(c=>c.id)}}));
      status.textContent=`Análisis completado: ${history.length} resultados de TRIS · ${draw} analizados por separado.`;
    }catch(err){console.error('RADAR 5X:',err);status.textContent='Ocurrió un error al calcular el RADAR 5X. No se modificó el historial oficial.';out.innerHTML='<p class="muted">No se pudieron mostrar las combinaciones. Intenta de nuevo.</p>';}
    finally{button.disabled=false;button.textContent='✦ Ejecutar las cinco estrategias';}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',render,{once:true});else render();
})();