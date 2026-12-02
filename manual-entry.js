/* Captura manual de resultados NUMERIQ AI 2.4.6.
   Guarda en el mismo historial local sin reemplazar registros existentes. */
(() => {
  'use strict';
  const DATA_KEY = 'numeriq_ai_data_v1';
  const games = [
    {id:'tris', label:'TRIS', draws:['Mediodía','De las 3','De las 7','Clásico','Extra']},
    {id:'chispazo', label:'CHISPAZO', draws:['De las 3 de la tarde','De las 9 de la noche']},
    {id:'melate', label:'MELATE'},
    {id:'revancha', label:'REVANCHA'},
    {id:'revanchita', label:'REVANCHITA'},
    {id:'zodiaco', label:'ZODIACO'}
  ];
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function mount() {
    if ($('manualResultsPanel')) return;
    const anchor = document.querySelector('#latestResults')?.closest('.panel');
    if (!anchor) return;
    const panel = document.createElement('section');
    panel.className = 'panel page-section';
    panel.dataset.page = 'results';
    panel.id = 'manualResultsPanel';
    panel.innerHTML = `
      <div class="panel-head"><div><div class="eyebrow">CAPTURA DIRECTA</div><h2>Registrar resultado manual</h2></div><span class="panel-icon">✎</span></div>
      <p class="muted">Añade resultados sin CSV ni actualización automática. Los registros existentes no se reemplazan.</p>
      <label class="field-label" for="manualGame">Juego</label>
      <select id="manualGame" style="display:block;width:100%;margin:6px 0 12px;padding:12px;border-radius:8px;background:var(--panel2);color:var(--text);border:1px solid var(--line)"></select>
      <div id="manualDrawWrap"><label class="field-label" for="manualDraw">Sorteo</label><select id="manualDraw" style="display:block;width:100%;margin:6px 0 12px;padding:12px;border-radius:8px;background:var(--panel2);color:var(--text);border:1px solid var(--line)"></select></div>
      <label class="field-label" for="manualDate">Fecha del sorteo</label><input id="manualDate" type="date" style="display:block;width:100%;margin:6px 0 12px;padding:12px;border-radius:8px;background:var(--panel2);color:var(--text);border:1px solid var(--line)">
      <label class="field-label" for="manualValue">Resultado ganador</label><input id="manualValue" type="text" autocomplete="off" placeholder="Ej. 04 15 17 26 28" style="display:block;width:100%;margin:6px 0 12px;padding:12px;border-radius:8px;background:var(--panel2);color:var(--text);border:1px solid var(--line)">
      <p class="muted" id="manualHint">TRIS: escribe exactamente 5 cifras.</p>
      <button class="primary-btn" type="button" id="manualSave">Guardar resultado</button>
      <p class="status" id="manualStatus" aria-live="polite">El resultado se validará antes de guardarse.</p>`;
    anchor.insertAdjacentElement('afterend', panel);
    $('manualGame').innerHTML = games.map(g=>`<option value="${g.id}">${g.label}</option>`).join('');
    $('manualDate').value = new Date().toLocaleDateString('en-CA');
    $('manualGame').addEventListener('change', updateFields);
    $('manualSave').addEventListener('click', save);
    updateFields();
  }
  function updateFields() {
    const game = games.find(g=>g.id===$('manualGame').value);
    $('manualDrawWrap').hidden = !game.draws;
    $('manualDraw').innerHTML = (game.draws||[]).map(d=>`<option>${esc(d)}</option>`).join('');
    $('manualValue').value = '';
    $('manualHint').textContent = game.id==='tris' ? 'TRIS: escribe exactamente 5 cifras (ej. 42930).' :
      game.id==='chispazo' ? 'Chispazo: escribe 5 números distintos del 1 al 28.' :
      game.id==='zodiaco' ? 'Zodiaco: escribe 4 cifras y el signo, separados por coma (ej. 1234, Aries).' :
      'Escribe 6 números distintos del 1 al 56, separados por espacios o comas.';
    $('manualValue').placeholder = game.id==='tris'?'Ej. 42930':game.id==='chispazo'?'Ej. 04 15 17 26 28':game.id==='zodiaco'?'Ej. 1234, Aries':'Ej. 03 12 19 28 35 48';
  }
  function normalize(gameId, raw) {
    const text = raw.trim();
    if (gameId==='tris') {
      const n=text.replace(/\s/g,'');
      if (!/^\d{5}$/.test(n)) throw Error('TRIS requiere exactamente 5 cifras.');
      return n;
    }
    if (gameId==='zodiaco') {
      const m=text.match(/^\s*(\d{4})\s*[,;| ]\s*(Aries|Tauro|Géminis|Geminis|Cáncer|Cancer|Leo|Virgo|Libra|Escorpio|Sagitario|Capricornio|Acuario|Piscis)\s*$/i);
      if(!m) throw Error('Zodiaco requiere 4 cifras y un signo válido, separados por coma.');
      return m[1]+' | '+m[2];
    }
    const nums=(text.match(/\d+/g)||[]).map(Number);
    const need=gameId==='chispazo'?5:6, max=gameId==='chispazo'?28:56;
    if(nums.length!==need||nums.some(n=>n<1||n>max)||new Set(nums).size!==need)
      throw Error(gameId==='chispazo'?'Chispazo requiere 5 números distintos del 1 al 28.':'El juego requiere 6 números distintos del 1 al 56.');
    return nums.map(n=>String(n).padStart(2,'0')).join(' · ');
  }
  function save() {
    const status=$('manualStatus'), game=games.find(g=>g.id===$('manualGame').value);
    const date=$('manualDate').value, draw=game.draws?$('manualDraw').value:'';
    try {
      if(!date) throw Error('Selecciona la fecha del sorteo.');
      const value=normalize(game.id,$('manualValue').value);
      const records=JSON.parse(localStorage.getItem(DATA_KEY)||'[]');
      if(!Array.isArray(records)) throw Error('El historial guardado no tiene un formato válido.');
      const same=records.some(r=>r.gameId===game.id&&(r.draw||'')===draw&&(r.entries||[]).some(e=>e.date===date&&String(e.value)===value));
      if(same) throw Error('Ese resultado ya está registrado para ese juego, sorteo y fecha. No se duplicó.');
      const label=game.id==='tris'?'TRIS · '+draw:game.id==='chispazo'?'CHISPAZO · '+draw:game.label;
      const entry={value,date,importedAt:new Date().toISOString(),source:'manual'};
      const group=records.find(r=>r.gameId===game.id&&(r.draw||'')===draw&&(r.mode||'')==='');
      if(group){
        const entries=Array.isArray(group.entries)?group.entries:(group.values||[]).map(v=>({value:v,date:group.date||''}));
        if(entries.some(e=>e.date===date&&String(e.value)===value)) throw Error('Ese resultado ya existe. No se duplicó.');
        entries.push(entry); group.entries=entries; group.values=entries.map(e=>String(e.value)); group.count=entries.length; group.date=date; group.file='Captura manual';
      } else {
        records.push({gameId:game.id,draw,mode:'',values:[value],entries:[entry],name:game.label,gameLabel:label,count:1,file:'Captura manual',date});
      }
      localStorage.setItem(DATA_KEY,JSON.stringify(records));
      status.textContent='Resultado guardado correctamente. Actualizando historial…';
      $('manualValue').value='';
      setTimeout(()=>location.reload(),350);
    } catch(err) { status.textContent='No se guardó: '+err.message; }
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',mount,{once:true}); else mount();
})();