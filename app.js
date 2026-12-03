// NUMERIQ AI 2.4.8 — integración de prueba; disparador de publicación Netlify.
// NUMERIQ AI 2.4 — motor TRIS aislado por sorteo y backtesting cronológico unificado.
// NUMERIQ AI 2.0 — nombres de juegos y sorteos separados en el historial.
const trisDraws=['Mediodía','De las 3','Extra','De las 7','Clásico'];
const chispazoDraws=['De las 3 de la tarde','De las 9 de la noche'];
const games=[
 {id:'tris',name:'TRIS',icon:'▦',desc:'Mediodía · De las 3 · Extra · De las 7 · Clásico',modes:['3 cifras','4 cifras','5 cifras','Pares'],digits:5},
 {id:'chispazo',name:'CHISPAZO',icon:'✧',desc:'Dos sorteos independientes: 3 de la tarde y 9 de la noche · 5 números del 1 al 28',modes:['5 números'],digits:0},
 {id:'melate',name:'MELATE',icon:'◉',desc:'Sorteo independiente',modes:['6 números'],digits:0},
 {id:'revancha',name:'REVANCHA',icon:'↗',desc:'Sorteo independiente',modes:['6 números'],digits:0},
 {id:'revanchita',name:'REVANCHITA',icon:'✦',desc:'Sorteo independiente',modes:['6 números'],digits:0},
 {id:'zodiaco',name:'ZODIACO',icon:'☼',desc:'4 cifras y signos zodiacales',modes:['Número de 4 cifras','Signo zodiacal'],digits:4}
];
const zodiac=['Aries','Tauro','Géminis','Cáncer','Leo','Virgo','Libra','Escorpio','Sagitario','Capricornio','Acuario','Piscis'];
const key='numeriq_ai_data_v1', comboKey='numeriq_ai_combos_v1';
let records=[];try{records=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(records))records=[]}catch{}
let tracked=[];try{tracked=JSON.parse(localStorage.getItem(comboKey)||'[]');if(!Array.isArray(tracked))tracked=[]}catch{}
let active=null,deferredPrompt=null;const $=s=>document.querySelector(s);
function persist(recheckHits=false){
 const previousRecords=localStorage.getItem(key),previousCombos=localStorage.getItem(comboKey);
 try{
  // Auditar aciertos solo cuando cambia el historial oficial, nunca al generar o marcar jugadas.
  if(recheckHits)updateTrackedHits();
  localStorage.setItem(key,JSON.stringify(records));
  localStorage.setItem(comboKey,JSON.stringify(tracked));
  renderAll();return true;
 }catch(err){
  // Si falla cualquiera de las dos escrituras, intenta restaurar ambas claves.
  try{if(previousRecords===null)localStorage.removeItem(key);else localStorage.setItem(key,previousRecords)}catch(_){}
  try{if(previousCombos===null)localStorage.removeItem(comboKey);else localStorage.setItem(comboKey,previousCombos)}catch(_){}
  const msg='No se pudieron guardar todos los cambios. Los datos anteriores se conservaron cuando el almacenamiento lo permitió; descarga un respaldo y libera espacio.';
  const status=$('#importStatus');if(status)status.textContent=msg;
  console.error('NUMERIQ persist:',err);return false;
 }
}
async function checkStorageHealth(){
 const status=$('#storageHealthStatus');
 if(!navigator.storage||!navigator.storage.estimate){if(status)status.textContent='Este navegador no permite consultar el espacio de almacenamiento.';return}
 try{
  const info=await navigator.storage.estimate(),used=Number(info.usage||0),quota=Number(info.quota||0);
  const pct=quota?Math.min(100,used/quota*100).toFixed(1):'—';
  if(status)status.textContent=`Almacenamiento del sitio: ${(used/1024/1024).toFixed(2)} MB usados de ${quota?(quota/1024/1024).toFixed(2)+' MB':'espacio no informado'} (${pct}%). Es una estimación del navegador.`;
 }catch(err){if(status)status.textContent='No se pudo consultar el almacenamiento: '+err.message}
}
async function requestPersistentStorage(){
 const status=$('#storageHealthStatus');
 if(!navigator.storage||!navigator.storage.persist){if(status)status.textContent='Este navegador no admite solicitar almacenamiento persistente. Mantén tus respaldos descargados.';return}
 try{
  const granted=await navigator.storage.persist();
  if(status)status.textContent=granted?'El navegador concedió almacenamiento persistente para este sitio. Aun así, conserva respaldos externos.':'El navegador no concedió almacenamiento persistente. Descarga respaldos periódicamente para proteger tus datos.';
 }catch(err){if(status)status.textContent='No se pudo solicitar almacenamiento persistente: '+err.message}
 await checkStorageHealth();
}
function exportBackup(){
 const payload={app:'NUMERIQ AI',version:2,createdAt:new Date().toISOString(),records,tracked};
 const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=`NUMERIQ_AI_respaldo_${new Date().toISOString().slice(0,10)}.json`;
document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
 const status=$('#importStatus');if(status)status.textContent='Copia de seguridad descargada. Guárdala fuera del teléfono para proteger tus datos.';
}
async function restoreBackup(file){
 const status=$('#importStatus');
 const previousRecords=localStorage.getItem(key);
 const previousCombos=localStorage.getItem(comboKey);
 if(status)status.textContent='Leyendo y combinando el respaldo en segundo plano… No cierres esta página.';
 await new Promise(resolve=>setTimeout(resolve,60));

 // El Worker lee el archivo, valida y combina allí mismo. Solo devuelve
 // cadenas JSON finales para evitar clonar miles de objetos en el hilo visual.
 const workerSource=[
  'self.onmessage = async function(event) {',
  ' const data = event.data || {};',
  ' try {',
  '  const backupText = await new Promise((resolve, reject) => {',
  '   const reader = new FileReader();',
  '   reader.onload = () => resolve(String(reader.result || ""));',
  '   reader.onerror = () => reject(new Error("No se pudo leer el archivo JSON."));',
  '   reader.readAsText(data.file);',
  '  });',
  '  const payload = JSON.parse(backupText);',
  '  if (!payload || payload.app !== "NUMERIQ AI" || !Array.isArray(payload.records) || !Array.isArray(payload.tracked)) throw new Error("El archivo no es una copia de seguridad válida de NUMERIQ AI.");',
  '  if (!payload.records.length) throw new Error("El respaldo no contiene historiales para restaurar.");',
  '  const currentRecords = data.currentRecordsText ? JSON.parse(data.currentRecordsText) : [];',
  '  const currentTracked = data.currentTrackedText ? JSON.parse(data.currentTrackedText) : [];',
  '  if (!Array.isArray(currentRecords) || !Array.isArray(currentTracked)) throw new Error("El historial actual no tiene un formato válido. No se modificó ningún dato.");',
  '  const groupKey = r => [r.gameId || "", r.draw || "", r.mode || "", r.file || ""].join("|");',
  '  const entryList = r => Array.isArray(r.entries) ? r.entries : (Array.isArray(r.values) ? r.values : []).map(value => ({value, date:r.date || ""}));',
  '  const entryKey = e => [e.drawNo || e.sourceId || "", e.date || "", e.value !== undefined ? e.value : e].join("|");',
  '  const mergedRecords = new Map();',
  '  for (const list of [currentRecords, payload.records]) {',
  '   for (const r of list) {',
  '    if (!r || typeof r !== "object" || !r.gameId) continue;',
  '    const k = groupKey(r), existing = mergedRecords.get(k);',
  '    if (!existing) {',
  '     mergedRecords.set(k, {...r, entries:entryList(r).filter(e => e && e.value !== undefined).map(e => ({...e}))});',
  '    } else {',
  '     const entries = new Map(entryList(existing).filter(e => e && e.value !== undefined).map(e => [entryKey(e), e]));',
  '     for (const e of entryList(r)) { if (e && e.value !== undefined) { const ek = entryKey(e); if (!entries.has(ek)) entries.set(ek, {...e}); } }',
  '     const combined = [...entries.values()];',
  '     mergedRecords.set(k, {...existing, ...r, entries:combined, values:combined.map(e => String(e.value)), count:combined.length});',
  '    }',
  '   }',
  '  }',
  '  const comboKeyFn = c => [c.gameId || "", c.draw || "", c.mode || "", c.value || "", c.createdAt || "", c.strategy || ""].join("|");',
  '  const mergedTracked = new Map(currentTracked.filter(c => c && typeof c === "object").map(c => [comboKeyFn(c), c]));',
  '  for (const c of payload.tracked.filter(c => c && typeof c === "object")) { if (!mergedTracked.has(comboKeyFn(c))) mergedTracked.set(comboKeyFn(c), c); }',
  '  const recordsText = JSON.stringify([...mergedRecords.values()]);',
  '  const trackedText = JSON.stringify([...mergedTracked.values()]);',
  '  self.postMessage({ok:true, recordsText, trackedText, recordGroups:mergedRecords.size, combinations:mergedTracked.size});',
  ' } catch (error) { self.postMessage({ok:false, error:error && error.message ? error.message : "No se pudo procesar el respaldo."}); }',
  '};'
 ].join('\n');

 const workerUrl=URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'}));
 let worker;
 let result;
 try{
  result=await new Promise((resolve,reject)=>{
   try{worker=new Worker(workerUrl)}catch(error){reject(new Error('No se pudo iniciar el lector del respaldo: '+error.message));return}
   worker.onmessage=event=>resolve(event.data||{ok:false,error:'El lector no devolvió una respuesta.'});
   worker.onerror=()=>reject(new Error('Falló el procesamiento del respaldo en segundo plano. No se modificó ningún dato.'));
   try{
    worker.postMessage({
     file,
     currentRecordsText:previousRecords===null?'[]':previousRecords,
     currentTrackedText:previousCombos===null?'[]':previousCombos
    });
   }catch(error){reject(new Error('No se pudo enviar el archivo al lector: '+error.message));}
  });
 }finally{
  if(worker)worker.terminate();
  URL.revokeObjectURL(workerUrl);
 }
 if(!result||!result.ok)throw new Error(result&&result.error?result.error:'No se pudo validar el respaldo.');

 try{
  localStorage.setItem(key,result.recordsText);
  localStorage.setItem(comboKey,result.trackedText);
 }catch(err){
  // Si una de las dos escrituras falla, restaurar exactamente las cadenas previas.
  try{if(previousRecords===null)localStorage.removeItem(key);else localStorage.setItem(key,previousRecords)}catch(_){}
  try{if(previousCombos===null)localStorage.removeItem(comboKey);else localStorage.setItem(comboKey,previousCombos)}catch(_){}
  throw new Error('No se pudo guardar el respaldo: '+err.message+'. Los datos anteriores se conservaron cuando el navegador lo permitió.');
 }

 if(status)status.textContent='Respaldo combinado y guardado: '+result.recordGroups+' grupos de historial y '+result.combinations+' combinaciones. Actualizando la pantalla…';
 await new Promise(resolve=>setTimeout(resolve,180));
 location.reload();
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function norm(s){return String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim()}

function zodiacResultParts(value){
 const m=String(value||'').trim().match(/^(\d{4})\s*[|·-]\s*(Aries|Tauro|Géminis|Cáncer|Leo|Virgo|Libra|Escorpio|Escorpión|Sagitario|Capricornio|Acuario|Piscis)$/i);
 if(!m)return null;
 const rawSign=norm(m[2])==='escorpion'?'Escorpio':m[2];
 const sign=zodiac.find(z=>norm(z)===norm(rawSign));
 return sign?{number:m[1],sign}:null;
}
function zodiacDigitWeights(){
 const entries=allEntriesFor('zodiaco').map(e=>{
  const value=String(e.value||'').trim();
  const paired=zodiacResultParts(value);
  return paired||(/^\d{4}$/.test(value)?{number:value}:null);
 }).filter(Boolean);
 return Array.from({length:4},(_,pos)=>{
  const counts=Array(10).fill(1);
  entries.forEach(e=>counts[Number(e.number[pos])]++);
  return counts;
 });
}
function zodiacSignWeights(){
 const counts=Array(12).fill(1);
 allEntriesFor('zodiaco').forEach(e=>{
  const value=String(e.value||'').trim();
  const paired=zodiacResultParts(value);
  const raw=paired?paired.sign:value;
  const sign=zodiac.find(z=>norm(z)===norm(raw));
  const i=sign?zodiac.indexOf(sign):-1;
  if(i>=0)counts[i]++;
 });
 return counts;
}
function renderZodiacEntryForm(){
 const button=$('#generateBtn');if(!button)return;
 let panel=$('#zodiacEntryPanel');
 if(!panel){panel=document.createElement('section');panel.id='zodiacEntryPanel';panel.className='position-panel';button.parentNode.insertBefore(panel,button);}
 panel.innerHTML=`<h3>Registrar resultado oficial de ZODIACO</h3><p class="muted">Guarda las cuatro cifras y el signo juntos. Se conservarán los ceros iniciales.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px"><label>Fecha del sorteo<input id="zodiacResultDate" type="date" value="${localDayKey(new Date())}"></label><label>Número de 4 cifras<input id="zodiacResultNumber" type="text" inputmode="numeric" maxlength="4" placeholder="0000"></label><label>Signo<select id="zodiacResultSign">${zodiac.map(z=>`<option>${z}</option>`).join('')}</select></label></div><button type="button" id="saveZodiacResult">Guardar resultado</button><p id="zodiacSaveStatus" class="muted" aria-live="polite"></p>`;
 $('#saveZodiacResult').onclick=saveZodiacResult;
}
function saveZodiacResult(){
 const date=$('#zodiacResultDate')?.value||'',number=$('#zodiacResultNumber')?.value.trim()||'',sign=$('#zodiacResultSign')?.value||'';
 const status=$('#zodiacSaveStatus');
 if(!date||!/^\d{4}$/.test(number)||!zodiac.includes(sign)){if(status)status.textContent='Revisa la fecha, el número (exactamente 4 cifras) y el signo.';return}
 const value=`${number} | ${sign}`;
 const duplicate=allEntriesFor('zodiaco').some(e=>String(e.date||'').slice(0,10)===date&&String(e.value)===value);
 if(duplicate){if(status)status.textContent='Ese mismo resultado ya está registrado para esa fecha.';return}
 const record={gameId:'zodiaco',draw:'',mode:'Número + signo',values:[value],entries:[{value,date,importedAt:new Date().toISOString()}],name:'ZODIACO',gameLabel:'ZODIACO · Registro manual',count:1,file:'Registro manual ZODIACO',date};
 records.push(record);
 if(!persist(true)){records.pop();if(status)status.textContent='No se pudo guardar. Tus datos anteriores se conservaron.';return}
 if(status)status.textContent=`Resultado guardado: ${value} · ${date}`;
 $('#zodiacResultNumber').value='';
}
function dateRank(s){if(!s)return 0;const v=String(s).trim();let m=v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);if(m)return Date.UTC(+m[1],+m[2]-1,+m[3]);m=v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);if(m)return Date.UTC(+m[3],+m[2]-1,+m[1]);const t=Date.parse(v);return Number.isFinite(t)?t:0}
function dateFromRow(row,headers){const i=headers.findIndex(h=>/(^|\b)(fecha|date|dia del sorteo)(\b|$)/.test(h));return i>=0?String(row[i]||'').trim():''}
function detectDraw(s){s=norm(s).replace(/[._-]/g,' ');if(/mediodia|medio dia|12:00|12\s*(pm|p\.m\.)/.test(s))return 'Mediodía';if(/\bextra\b/.test(s))return 'Extra';if(/clasico/.test(s))return 'Clásico';if(/de las?\s*7|delas?\s*7|las siete|de las siete|7\s*(pm|p\.m\.)|19:00/.test(s))return 'De las 7';if(/de las?\s*3|delas?\s*3|las tres|de las tres|3\s*(pm|p\.m\.)|15:00/.test(s))return 'De las 3';return ''}
function detectChispazoDraw(s){s=norm(s).replace(/[._-]/g,' ');if(/chispazo.{0,18}(9|nueve)|\bde las?\s*9\b|(?:9|nueve).{0,18}(de la noche|pm|p m)|21:00/.test(s))return chispazoDraws[1];if(/chispazo.{0,18}(3|tres)|\bde las?\s*3\b|(?:3|tres).{0,18}(de la tarde|pm|p m)|15:00/.test(s))return chispazoDraws[0];return ''}
function detectGame(s){s=norm(s);if(/revanchita/.test(s))return 'revanchita';if(/revancha/.test(s))return 'revancha';if(/melate/.test(s))return 'melate';if(/chispazo/.test(s))return 'chispazo';if(/zodiaco/.test(s))return 'zodiaco';if(/\btris\b|mediodia|clasico|\bextra\b|de las?\s*[37]|las siete|las tres/.test(s))return 'tris';return ''}
function parseCSV(text){text=String(text||'').replace(/^\uFEFF/,'');const sample=text.split(/\r?\n/,1)[0]||'';let sep=',',best=-1;for(const d of [',',';','\t']){let n=0,q=false;for(let i=0;i<sample.length;i++){if(sample[i]==='"')q=!q;else if(sample[i]===d&&!q)n++}if(n>best){best=n;sep=d}}const rows=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'&&quoted&&text[i+1]==='"'){cell+='"';i++}else if(ch==='"')quoted=!quoted;else if(ch===sep&&!quoted){row.push(cell.trim());cell=''}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell.trim());if(row.some(v=>v!==''))rows.push(row);row=[];cell=''}else cell+=ch}row.push(cell.trim());if(row.some(v=>v!==''))rows.push(row);return rows}
function extractResult(cell,gameId,header=''){
 const s=String(cell??'').trim();if(!s)return [];
 if(gameId==='tris'){const m=s.match(/\b\d{3,5}\b/g);return m||[]}
 if(gameId==='zodiaco'){const parsed=zodiacResultParts(s);if(parsed)return [`${parsed.number} | ${parsed.sign}`];const m=s.match(/\b\d{4}\b/g);if(m)return m;const z=zodiac.find(v=>norm(s).includes(norm(v)))||(norm(s).includes('escorpion')?'Escorpio':'');return z?[z]:[]}
 const nums=(s.match(/\d{1,2}/g)||[]).map(Number);
 const needed=gameId==='chispazo'?5:6,max=gameId==='chispazo'?28:56;
 if(nums.length!==needed||nums.some(n=>n<1||n>max)||new Set(nums).size!==needed)return [];
 return [nums.map(n=>String(n).padStart(2,'0')).join(' · ')];
}
function addDetected(out,gameId,draw,mode,value,date){if(!gameId||!value)return;if((gameId==='tris'||gameId==='chispazo')&&!draw)return;out.push({gameId,draw:(gameId==='tris'||gameId==='chispazo')?draw:'',mode:mode||'',value:String(value),date:date||''})}
function importRows(rows,fileName,overrideGame='auto',overrideDraw=''){
 if(!Array.isArray(rows)||rows.length<2)throw Error('El CSV no contiene filas de datos.');
 const headers=rows[0].map(norm),data=rows.slice(1),found=[],fileGame=detectGame(fileName);
 const userForcedGame=overrideGame&&overrideGame!=='auto'?overrideGame:'';
 const fileDraw=detectDraw(fileName),fileChispazoDraw=detectChispazoDraw(fileName);
 const dateIndex=headers.findIndex(h=>/(^|\b)(fecha|date|dia del sorteo|fecha del sorteo)(\b|$)/.test(h));
 const contestIndex=headers.findIndex(h=>/^(concurso|numero de concurso|no de concurso|n concurso)$/.test(h));
 const rCols=Array.from({length:6},(_,i)=>headers.indexOf('r'+(i+1)));
 const fCols=Array.from({length:6},(_,i)=>headers.indexOf('f'+(i+1)));
 const hasRCols=rCols.every(i=>i>=0),hasFCols=fCols.every(i=>i>=0);
 const positionCols=hasFCols?fCols:hasRCols?rCols:[];
 const hasPositionCols=positionCols.length===6;
 const gameIndex=headers.findIndex(h=>/(^|\b)(juego|nombre del juego|producto|loteria|tipo de juego)(\b|$)/.test(h));
 const drawIndex=headers.findIndex(h=>/(sorteo|modalidad|turno|horario|hora)/.test(h));
 const resultIndexes=headers.map((h,i)=>({h,i})).filter(x=>!/(fecha|date|juego|producto|loteria|sorteo|modalidad|turno|horario|hora|concurso|folio|numero de sorteo|multiplicador)/.test(x.h)&&/(resultado|numeros?|combinacion|ganador|bolas?|numero\\s*[1-6]|bola\\s*[1-6]|\\b[1-6]\\b|signo|zodiacal)/.test(x.h));
 const wideCols=headers.map((h,i)=>({h,i,gameId:detectGame(h),draw:detectGame(h)==='chispazo'?detectChispazoDraw(h):detectDraw(h)})).filter(x=>x.gameId&&(!['tris','chispazo'].includes(x.gameId)||x.draw));
 // Históricos oficiales: Melate/Revancha usan R1-R6; Revanchita usa F1-F6.
 if(hasPositionCols){
  const inferredGame=hasFCols?'revanchita':fileGame;
  const gameId=userForcedGame||inferredGame;
  if(!['melate','revancha','revanchita'].includes(gameId))throw Error('No pude identificar el juego del histórico R1-R6/F1-F6. Selecciona Melate, Revancha o Revanchita.');
  if((hasFCols&&gameId!=='revanchita')||(hasRCols&&gameId==='revanchita'))throw Error('Los encabezados de números no corresponden al juego seleccionado. F1-F6 es Revanchita; R1-R6 es Melate o Revancha.');
  for(const row of data){
   const nums=positionCols.map(i=>Number(String(row[i]??'').trim()));
   const date=dateIndex>=0?String(row[dateIndex]||'').trim():'';
   const contest=contestIndex>=0?String(row[contestIndex]||'').trim():'';
   if(nums.length===6&&nums.every(n=>Number.isInteger(n)&&n>=1&&n<=56)&&new Set(nums).size===6){
    addDetected(found,gameId,'','',nums.map(n=>String(n).padStart(2,'0')).join(' · '),date);
    found[found.length-1].contest=contest;
   }
  }
 }
 // Formato ancho: cada columna representa un juego o una modalidad TRIS.
if(!hasPositionCols)for(const row of data){const date=dateIndex>=0?String(row[dateIndex]||'').trim():'';for(const col of wideCols){if(userForcedGame&&userForcedGame!==col.gameId)continue;for(const value of extractResult(row[col.i],col.gameId,col.h))addDetected(found,col.gameId,col.draw,'',value,date)}}
 // Formato vertical: juego, sorteo y resultado en columnas separadas; admite CSV mixto.
 for(const row of data){
  if(hasPositionCols)continue;
  // Si hay columnas con nombres de juegos/sorteos, el archivo es formato ancho.
  // No volver a procesar esas mismas filas como formato vertical aunque también exista una columna "Juego".
  if(wideCols.length)continue;
  const gameId=userForcedGame||(gameIndex>=0?detectGame(row[gameIndex]):'')||(!wideCols.length?fileGame:'')||detectGame(row.join(' '));
  if(!gameId)continue;
  const draw=gameId==='tris'?(overrideGame==='tris'&&overrideDraw?overrideDraw:((drawIndex>=0?detectDraw(row[drawIndex]):'')||detectDraw(row.join(' '))||fileDraw)):gameId==='chispazo'?((drawIndex>=0?detectChispazoDraw(row[drawIndex]):'')||detectChispazoDraw(row.join(' '))||fileChispazoDraw||((overrideGame==='chispazo'&&overrideDraw)?overrideDraw:'')):'';
  if((gameId==='tris'||gameId==='chispazo')&&!draw)continue;
  const date=dateIndex>=0?String(row[dateIndex]||'').trim():'';
  let vals=[];
  if(resultIndexes.length){
   const cells=resultIndexes.map(c=>String(row[c.i]??'').trim()).filter(Boolean);
   if(gameId==='tris')for(const cell of cells)vals.push(...extractResult(cell,gameId));else if(gameId==='zodiaco'){const combined=cells.join(' | ');vals.push(...extractResult(combined,gameId));}
   else {const need=gameId==='chispazo'?5:6,max=gameId==='chispazo'?28:56;const nums=cells.flatMap(v=>(v.match(/\d{1,2}/g)||[])).map(Number);if(nums.length===need&&nums.every(n=>n>=1&&n<=max)&&new Set(nums).size===need)vals.push(nums.map(n=>String(n).padStart(2,'0')).join(' · '));else for(const cell of cells)vals.push(...extractResult(cell,gameId));}
  }else{
   const ignored=/(fecha|date|juego|producto|loteria|sorteo|modalidad|turno|horario|hora|concurso|folio|numero de sorteo|multiplicador)/;
   const cells=row.filter((v,i)=>!ignored.test(headers[i]||'')&&String(v??'').trim()!=='');
   if(gameId==='tris')for(const cell of cells)vals.push(...extractResult(cell,gameId));else if(gameId==='zodiaco'){const combined=cells.join(' | ');vals.push(...extractResult(combined,gameId));}
   else {const need=gameId==='chispazo'?5:6,max=gameId==='chispazo'?28:56;const nums=cells.flatMap(v=>(String(v).match(/\d{1,2}/g)||[])).map(Number);const picked=nums.slice(-need);if(picked.length===need&&picked.every(n=>n>=1&&n<=max)&&new Set(picked).size===need)vals.push(picked.map(n=>String(n).padStart(2,'0')).join(' · '));}
  }
  vals.forEach(value=>addDetected(found,gameId,draw,'',value,date));
 }
 if(!found.length)throw Error('No reconocí resultados. En un CSV mixto incluye columnas de juego, sorteo/modalidad y resultado, o encabezados como TRIS Mediodía, TRIS Extra, etc. Si el archivo contiene solo TRIS, selecciona TRIS y el sorteo. No se modificaron tus datos.');
 // Deduplicar dentro del archivo y contra el historial existente sin borrar datos anteriores.
 // Deduplicación lineal: no llamar allEntriesFor() por cada grupo del historial,
 // porque esa función vuelve a recorrer todos los registros y podía congelar móviles.
 const seen=new Set();
 for(const record of records){
  const gameId=record?.gameId||'',draw=record?.draw||'';
  const entries=Array.isArray(record?.entries)?record.entries:(record?.values||[]).map(value=>({value,date:record?.date||''}));
  for(const entry of entries){if(entry&&entry.value!==undefined)seen.add([gameId,draw,norm(entry.date||''),String(entry.value)].join('|'));}
 }
 const unique=[];for(const x of found){const k=[x.gameId,x.draw||'',norm(x.date||''),String(x.value)].join('|');if(seen.has(k))continue;seen.add(k);unique.push(x)}
 if(!unique.length)throw Error(`Se reconocieron ${found.length} filas, pero todas ya estaban importadas. No se duplicaron registros.`);
 const grouped=new Map();for(const r of unique){const k=[r.gameId,r.draw,r.mode].join('|');if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(r)}
 const previousRecords=records;records=records.slice();
 for(const [k,items] of grouped){const [gameId,draw,mode]=k.split('|'),g=games.find(x=>x.id===gameId);const entries=items.map(x=>({value:x.value,date:x.date,...(x.contest?{contest:x.contest}:{}),importedAt:new Date().toISOString()}));records.push({gameId,draw,mode,values:entries.map(x=>x.value),entries,name:g?.name||gameId,gameLabel:gameId==='tris'?`TRIS · ${draw}`:gameId==='chispazo'?`CHISPAZO · ${draw}`:g?.name||gameId,count:entries.length,file:fileName,date:items.map(x=>x.date).filter(Boolean).sort((a,b)=>dateRank(a)-dateRank(b)).at(-1)||new Date().toLocaleDateString('es-MX')})}
 const oldRecords=previousRecords,oldTracked=tracked.map(c=>({...c}));
 if(!persist(true)){
  records=oldRecords;
  tracked=oldTracked;
  throw Error('No se pudieron guardar los resultados importados. Tus datos anteriores se conservaron; descarga un respaldo y libera espacio antes de volver a intentarlo.');
 }
 $('#importStatus').textContent=`Listo: ${unique.length} resultados nuevos reconocidos (${found.length-unique.length} duplicados omitidos), organizados en ${grouped.size} grupos.`;
}
function trisHistoryIntegrity(draw){
 const rows=records.filter(r=>r.gameId==='tris'&&r.draw===draw)
  .flatMap(r=>Array.isArray(r.entries)?r.entries:(r.values||[]).map(value=>({value,date:r.date||''})))
  .filter(e=>e&&e.value!==undefined);
 const byDay=new Map();
 rows.forEach(entry=>{
  const day=entryDayKey(entry.date);if(!day)return;
  if(!byDay.has(day))byDay.set(day,[]);
  byDay.get(day).push(entry);
 });
 let duplicates=0,conflicts=0,resolved=0,unresolved=0;
 for(const dayRows of byDay.values()){
  const values=new Set(dayRows.map(e=>String(e.value)));
  duplicates+=dayRows.length-new Set(dayRows.map(e=>String(e.value))).size;
  if(values.size>1){
   conflicts++;
   const identified=dayRows.filter(e=>(e.drawNo&&String(e.drawNo).trim())||(e.sourceId&&String(e.sourceId).trim()));
   const verifiedValues=new Set(identified.map(e=>String(e.value)));
   if(identified.length&&verifiedValues.size===1)resolved++;
   else unresolved++;
  }
 }
 return {duplicates,conflicts,resolved,unresolved};
}
function allEntriesFor(gameId,draw=''){
 const matching=records.filter(r=>r.gameId===gameId&&(
  !['tris','chispazo'].includes(gameId)||
  (draw==='__legacy__'?!r.draw:r.draw===draw)
 ));
 const entries=matching.flatMap(r=>Array.isArray(r.entries)?r.entries:(r.values||[]).map(value=>({value,date:r.date||''}))).filter(e=>e&&e.value!==undefined);
 if(gameId!=='tris'||!draw||draw==='__legacy__')return entries;
 // El CSV histórico puede repetir fechas o contradecir filas más recientes
 // que sí conservan el número/ID del sorteo. Para análisis TRIS, por fecha,
 // prevalecen las filas identificadas; los registros originales no se borran.
 const byDay=new Map(),undated=[];
 entries.forEach((entry,index)=>{
  const day=entryDayKey(entry.date);
  if(!day){undated.push({...entry,_sourceIndex:index});return}
  if(!byDay.has(day))byDay.set(day,[]);
  byDay.get(day).push({...entry,_sourceIndex:index});
 });
 const canonical=[];
 for(const dayEntries of byDay.values()){
  const identified=dayEntries.filter(e=>
   (e.drawNo!==undefined&&e.drawNo!==null&&String(e.drawNo).trim()!=='')||
   (e.sourceId!==undefined&&e.sourceId!==null&&String(e.sourceId).trim()!=='')
  );
  const preferred=identified.length?identified:dayEntries;
  const seen=new Set();
  preferred.forEach(entry=>{
   const identity=`${String(entry.drawNo||entry.sourceId||'')}|${String(entry.value)}`;
   if(seen.has(identity))return;
   seen.add(identity);
   const clean={...entry};delete clean._sourceIndex;canonical.push(clean);
  });
 }
 undated.forEach(entry=>{delete entry._sourceIndex;canonical.push(entry)});
 return canonical;
}
async function syncOfficialTris(){
 const btn=$('#syncTrisBtn'),status=$('#syncStatus');
 if(!btn||btn.disabled)return;
 btn.disabled=true;btn.textContent='Consultando Lotería Nacional…';
 status.textContent='Conectando con la fuente oficial y verificando cada número de sorteo…';
 const beforeRecords=JSON.parse(JSON.stringify(records)),beforeTracked=JSON.parse(JSON.stringify(tracked));
 try{
  const response=await fetch('/.netlify/functions/tris-results',{headers:{Accept:'application/json'},cache:'no-store'});
  if(!response.ok)throw new Error(`El servicio respondió ${response.status}.`);
  const payload=await response.json();
  if(!payload.ok||!Array.isArray(payload.results)||!payload.results.length)throw new Error(payload.error||'La fuente oficial no devolvió resultados reconocibles.');
  const allowedDraws=Array.isArray(trisDraws)?trisDraws:[];
  const valid=payload.results.filter(item=>/^\d{5}$/.test(String(item.value||''))&&item.draw&&item.drawNo&&allowedDraws.includes(item.draw));
  if(!valid.length)throw new Error('La fuente no devolvió resultados TRIS con nombre de sorteo y número oficial reconocibles.');

  // Un número oficial de sorteo debe corresponder a un único resultado.
  const byId=new Map();
  for(const item of valid){
   const id=String(item.drawNo),value=String(item.value),draw=String(item.draw);
   const prior=byId.get(id);
   if(prior&&(prior.value!==value||prior.draw!==draw))throw new Error(`La fuente devolvió datos contradictorios para el sorteo oficial ${id}. No se modificó el historial.`);
   if(!prior)byId.set(id,{...item,draw,value,drawNo:id});
  }
  const normalized=[...byId.values()].map(item=>({
   gameId:'tris',draw:item.draw,mode:'',value:item.value,date:item.date||'',
   drawNo:item.drawNo,sourceId:item.drawNo,multiplier:item.multiplier||'',
   importedAt:new Date().toISOString()
  }));
  const officialIds=new Set(normalized.map(e=>e.drawNo));
  let added=0,duplicates=0,repaired=0;

  for(const record of records.filter(r=>r.gameId==='tris')){
   const oldEntries=Array.isArray(record.entries)?record.entries:(record.values||[]).map(value=>({value,date:record.date||''}));
   const kept=oldEntries.filter(entry=>{
    const id=String(entry.drawNo||entry.sourceId||'');
    if(!id||!officialIds.has(id))return true;
    const official=byId.get(id);
    if(official&&record.draw!==official.draw){repaired++;return false;}
    return true;
   });
   record.entries=kept;record.values=kept.map(e=>String(e.value));record.count=kept.length;
  }
  records=records.filter(r=>r.gameId!=='tris'||(r.entries||[]).length>0);

  for(const entry of normalized){
   let record=records.find(r=>r.gameId==='tris'&&r.draw===entry.draw&&(r.mode||'')==='');
   if(!record){
    record={gameId:'tris',draw:entry.draw,mode:'',values:[],entries:[],name:'TRIS',gameLabel:`TRIS · ${entry.draw}`,count:0,file:'Actualización oficial Lotería Nacional',date:''};
    records.push(record);
   }
   const entries=Array.isArray(record.entries)?record.entries:[];
   const index=entries.findIndex(e=>String(e.drawNo||e.sourceId||'')===entry.drawNo);
   if(index>=0){
    if(String(entries[index].value)!==entry.value||String(entries[index].date||'')!==String(entry.date||''))repaired++;
    entries[index]={...entries[index],...entry};duplicates++;
   }else{entries.push(entry);added++}
   record.entries=entries;record.values=entries.map(e=>String(e.value));record.count=entries.length;
   record.date=entries.map(e=>e.date).filter(Boolean).sort((a,b)=>dateRank(a)-dateRank(b)).at(-1)||record.date;
  }
  // persist() recalcula y guarda el Centro de Aciertos dentro del mismo guardado protegido.
  if(!persist(true)){
   records=beforeRecords;tracked=beforeTracked;
   throw new Error('No se pudieron guardar los resultados en este dispositivo. El historial anterior se conservó; libera espacio y vuelve a intentarlo.');
  }
  const when=payload.updatedAt?new Date(payload.updatedAt).toLocaleString('es-MX'):'ahora';
  status.textContent=`Actualización terminada: ${added} resultados nuevos; ${duplicates} ya estaban guardados; ${repaired} registros corregidos. Fuente oficial consultada ${when}.`;
  status.dataset.state='success';
 }catch(err){
  records=beforeRecords;tracked=beforeTracked;
  status.textContent=`No se pudo actualizar automáticamente: ${err.message} Tus datos guardados no se modificaron.`;
  status.dataset.state='error';
 }finally{
  btn.disabled=false;btn.textContent='↻ Actualizar resultados TRIS';
 }
}
function renderLatestResults(){
 const targets=[];
 games.forEach(g=>{
  if(g.id==='tris')trisDraws.forEach(draw=>targets.push({id:g.id,draw,label:`TRIS · ${draw}`}));
  else if(g.id==='chispazo'){
   chispazoDraws.forEach(draw=>targets.push({id:g.id,draw,label:`CHISPAZO · ${draw}`}));
   // No mostrar la tarjeta heredada: los dos sorteos oficiales se presentan por separado.
  }
  else targets.push({id:g.id,draw:'',label:g.name});
 });
 $('#latestResults').innerHTML=targets.map(t=>{
  const entries=allEntriesFor(t.id,t.draw).slice().sort((a,b)=>dateRank(a.date)-dateRank(b.date)||(Number(a.drawNo)||0)-(Number(b.drawNo)||0));
  const last=entries.at(-1);
  return `<article class="latest-card"><h3>${escapeHtml(t.label)}</h3><div class="latest-value">${last?escapeHtml(last.value):'—'}</div><div class="latest-meta">${last?`${entries.length} resultados · Último: ${escapeHtml(last.date||'fecha no disponible')}`:'Sin resultados guardados'}</div></article>`;
 }).join('');
}
function renderHistory(){const total=records.reduce((a,r)=>a+(r.values?.length||Number(r.count)||0),0);$('#drawCount').textContent=total;$('#history').innerHTML=records.length?records.slice(-12).reverse().map(r=>`<div class="history-row"><b>${escapeHtml(r.gameLabel||r.name||'Sorteo')}</b> · ${r.values?.length||r.count||0} resultados <small>${escapeHtml(r.date||'')} · ${escapeHtml(r.file||'CSV')}</small></div>`).join(''):'Tus resultados importados aparecerán aquí.'}
function renderCombos(){
 const box=$('#trackedCombos');if(!box)return;
 if(!tracked.length){box.innerHTML='<p class="muted">Las combinaciones que generes aparecerán aquí para darles seguimiento.</p>';return}
 const generated=tracked.filter(c=>c.recordType==='generated'||(!c.recordType&&!c.strategy));
 const experiments=tracked.filter(c=>c.recordType==='experiment'||(!c.recordType&&!!c.strategy));
 const played=generated.filter(c=>c.played===true);
 const hasAnyMatch=hit=>!!hit&&(Number(hit.matches)>0||Number(hit.unorderedMatches)>0);
 const exact=tracked.filter(c=>c.hit?.exact).length;
 const positionalPartial=tracked.filter(c=>c.hit&&!c.hit.exact&&Number(c.hit.matches)>0).length;
 const unorderedPartial=tracked.filter(c=>c.hit&&!c.hit.exact&&Number(c.hit.unorderedMatches)>0).length;
 const noMatches=tracked.filter(c=>c.hit&&!c.hit.exact&&!hasAnyMatch(c.hit)).length;
 const pending=tracked.filter(c=>!c.hit).length;
 const playedByDraw={};
 played.filter(c=>c.gameId==='tris').forEach(c=>{const d=c.draw||'Sin sorteo';playedByDraw[d]=(playedByDraw[d]||0)+1});
 const playedRows=Object.entries(playedByDraw).map(([draw,count])=>`<tr><td>${escapeHtml(draw)}</td><td>${count}</td></tr>`).join('');
 const playedByDayDraw={};
 played.filter(c=>c.gameId==='tris').forEach(c=>{const key=`${localDayKey(new Date(c.createdAt))}|${c.draw||'Sin sorteo'}`;playedByDayDraw[key]=(playedByDayDraw[key]||0)+1});
 const playedDayRows=Object.entries(playedByDayDraw).sort((a,b)=>a[0].localeCompare(b[0])).map(([key,count])=>{const [day,draw]=key.split('|');return `<tr><td>${escapeHtml(day)}</td><td>${escapeHtml(draw)}</td><td>${count}</td></tr>`}).join('');
 const grouped={};
 experiments.forEach(c=>{
  const k=c.strategy||'Sin etiqueta';grouped[k]??={total:0,exact:0,positional:0,unordered:0,noMatches:0,pending:0};
  grouped[k].total++;
  if(!c.hit)grouped[k].pending++;
  else if(c.hit.exact)grouped[k].exact++;
  else{
   if(Number(c.hit.matches)>0)grouped[k].positional++;
   if(Number(c.hit.unorderedMatches)>0)grouped[k].unordered++;
   if(!hasAnyMatch(c.hit))grouped[k].noMatches++;
  }
 });
 const strategyRows=Object.entries(grouped).map(([name,v])=>`<tr><td>${escapeHtml(name)}</td><td>${v.total}</td><td>${v.exact}</td><td>${v.positional}</td><td>${v.unordered}</td><td>${v.noMatches}</td><td>${v.pending}</td></tr>`).join('');
 const summary=`<section class="position-panel"><h3>Auditoría de combinaciones</h3><p class="muted">Cada combinación se evalúa contra el primer resultado oficial posterior del mismo juego y sorteo. Marca únicamente las combinaciones que realmente jugaste.</p><div class="freq-grid"><div class="freq-card"><b>Combinaciones generadas</b><p>${generated.length}</p></div><div class="freq-card"><b>Marcadas como jugadas</b><p>${played.length}</p></div><div class="freq-card"><b>Pruebas de estrategia</b><p>${experiments.length}</p></div><div class="freq-card"><b>Coincidencias exactas</b><p>${exact}</p></div><div class="freq-card"><b>Aciertos en posición</b><p>${positionalPartial}</p></div><div class="freq-card"><b>Dígitos coincidentes sin orden</b><p>${unorderedPartial}</p></div><div class="freq-card"><b>Evaluadas sin coincidencias</b><p>${noMatches}</p></div><div class="freq-card"><b>Pendientes de resultado</b><p>${pending}</p></div></div>${playedRows?`<h4>Tus jugadas marcadas por sorteo y fecha TRIS</h4><table style="width:100%;border-collapse:collapse"><thead><tr><th>Fecha local</th><th>Sorteo</th><th>Jugadas</th></tr></thead><tbody>${playedDayRows}</tbody></table>`:''}${strategyRows?`<h4>Rendimiento por estrategia experimental</h4><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Estrategia</th><th>Combinaciones</th><th>Exactas</th><th>Posición</th><th>Sin orden</th><th>Sin coincidencias</th><th>Pendientes</th></tr></thead><tbody>${strategyRows}</tbody></table></div>`:''}<p id="playedLimitNote" class="muted">Marca como máximo dos combinaciones por sorteo y fecha local, según las jugadas que realmente realizaste. En TRIS se muestran por separado la coincidencia posicional y los dígitos presentes sin importar el orden. Las coincidencias parciales son métricas informativas y no se contabilizan como premios. Una combinación pendiente todavía no es un fallo.</p></section>`;
 box.innerHTML=summary+tracked.slice(-50).reverse().map(c=>{
  const hit=c.hit||null;
  const isExperiment=c.recordType==='experiment'||(!c.recordType&&!!c.strategy);
  const isGenerated=c.recordType==='generated'||(!c.recordType&&!c.strategy);
  const status=!hit?'<b>En seguimiento</b>':hit.exact?'<b>Coincidencia exacta</b>':hasAnyMatch(hit)?'<b>Coincidencia parcial (sin premio)</b>':'<b>Evaluada · Sin coincidencias</b>';
  const detail=hit?(c.gameId==='tris'?`${Number(hit.matches)||0} posición(es) · ${Number(hit.unorderedMatches)||0} dígito(s) sin orden · ${escapeHtml(hit.date||'')} · Resultado ${escapeHtml(hit.result||'')}`:`${hit.matches} ${escapeHtml(hit.kind||'coincidencias')} · ${escapeHtml(hit.date||'')} · Resultado ${escapeHtml(hit.result||'')}`):'';
  const marker=isGenerated?`<label style="display:inline-flex;align-items:center;gap:6px;margin-top:6px;font-size:12px"><input type="checkbox" data-played-id="${escapeHtml(c.id)}" ${c.played===true?'checked':''}> La jugué</label>`:'<small>Prueba experimental; no cuenta como jugada</small>';
  return `<article class="track-row"><div><b>${escapeHtml(c.gameLabel)}${c.draw?` · ${escapeHtml(c.draw)}`:''}${c.strategy?` · ${escapeHtml(c.strategy)}`:''}${isExperiment?' · PRUEBA EXPERIMENTAL':' · COMBINACIÓN GENERADA'}</b><div class="track-value">${escapeHtml(c.value)}</div><small>${new Date(c.createdAt).toLocaleString('es-MX')}</small><br>${marker}</div><div class="track-status">${status}${hit?`<small>${detail}</small>`:''}</div></article>`;
 }).join('');
 box.querySelectorAll('input[data-played-id]').forEach(input=>input.addEventListener('change',()=>{
  const combo=tracked.find(c=>c.id===input.dataset.playedId);if(!combo)return;
  if(input.checked&&combo.gameId==='tris'){
   const day=localDayKey(new Date(combo.createdAt));
   const alreadyMarked=tracked.filter(other=>other.id!==combo.id&&other.gameId==='tris'&&other.draw===combo.draw&&other.played===true&&localDayKey(new Date(other.createdAt))===day).length;
   if(alreadyMarked>=2){
    input.checked=false;
    const note=box.querySelector('#playedLimitNote');
    if(note)note.textContent=`Ya marcaste dos combinaciones para TRIS · ${combo.draw} del ${day}. Desmarca una antes de elegir otra.`;
    return;
   }
  }
  const previous=combo.played===true;combo.played=input.checked;
  if(!persist()){combo.played=previous;renderCombos()}
 }));
}
function radar5xWalkForward(){
 const parse=e=>String(e.value||'').split(/[ ·,;\\s]+/).map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=56);
 const dated=id=>allEntriesFor(id,'').map((e,i)=>({...e,_rank:dateRank(e.date),_order:i,_nums:parse(e)})).filter(e=>e._rank>0&&e._nums.length===6&&new Set(e._nums).size===6).sort((a,b)=>a._rank-b._rank||a._order-b._order);
 const melate=dated('melate'),source=[...dated('revancha'),...dated('revanchita')].sort((a,b)=>a._rank-b._rank||a._order-b._order);
 const windows=[10,20,50,100];
 const results=windows.map(window=>{
  let tests=0,radarHits=0,baseHits=0,radar3=0,base3=0;
  const radarDist=Array(7).fill(0),baseDist=Array(7).fill(0),sourceQueue=[],melateQueue=[];
  const sourceFreq=Array(57).fill(0),melateFreq=Array(57).fill(0);
  let sourceIndex=0,melateIndex=0;
  const add=(queue,freq,e)=>{queue.push(e);e._nums.forEach(n=>freq[n]++)};
  const trim=(queue,freq)=>{while(queue.length>window){const old=queue.shift();old._nums.forEach(n=>freq[n]--)}};
  const choose=freq=>Array.from({length:56},(_,i)=>i+1).sort((x,y)=>freq[y]-freq[x]||x-y).slice(0,6);
  for(const target of melate){
   while(sourceIndex<source.length&&source[sourceIndex]._rank<target._rank){add(sourceQueue,sourceFreq,source[sourceIndex++]);trim(sourceQueue,sourceFreq)}
   while(melateIndex<melate.length&&melate[melateIndex]._rank<target._rank){add(melateQueue,melateFreq,melate[melateIndex++]);trim(melateQueue,melateFreq)}
   if(sourceQueue.length<window||melateQueue.length<window)continue;
   const actual=new Set(target._nums),radar=choose(sourceFreq),base=choose(melateFreq);
   const rh=radar.filter(n=>actual.has(n)).length,bh=base.filter(n=>actual.has(n)).length;
   tests++;radarHits+=rh;baseHits+=bh;radarDist[rh]++;baseDist[bh]++;
   if(rh>=3)radar3++;if(bh>=3)base3++;
  }
  return {window,tests,radarAvg:tests?radarHits/tests:0,baseAvg:tests?baseHits/tests:0,radar3,base3,radarDist,baseDist};
 });
 return {windows:results,sourceCount:source.length,melateCount:melate.length};
}

function renderRadar5xLab(){
 const box=$('#radar5xResults');if(!box)return;
 const data=radar5xWalkForward();
 const rows=data.windows.map(s=>`<tr><td>${s.window}</td><td>${s.tests}</td><td><b>${s.tests?s.radarAvg.toFixed(3):'—'}</b></td><td>${s.tests?s.baseAvg.toFixed(3):'—'}</td><td>${s.radar3}</td><td>${s.base3}</td></tr>`).join('');
 const enough=data.windows.some(s=>s.tests>0);
 box.innerHTML=`<div class="freq-grid"><div class="freq-card"><b>Melate válidos</b><p>${data.melateCount}</p></div><div class="freq-card"><b>Revancha + Revanchita válidos</b><p>${data.sourceCount}</p></div></div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Ventana</th><th>Pruebas</th><th>RADAR 5X prom.</th><th>Frecuencia Melate prom.</th><th>RADAR 3+</th><th>Base 3+</th></tr></thead><tbody>${rows}</tbody></table></div><p class="muted">Método: para cada Melate se toman exclusivamente los últimos N sorteos de Revancha/Revanchita y los últimos N Melate con fecha estrictamente anterior. Se eligen los seis números más frecuentes; los empates favorecen al número menor. No se utiliza R7. Las pruebas sin N antecedentes completos se excluyen.</p>${enough?'':'<p class="muted">Aún no hay suficientes resultados fechados para ejecutar estas ventanas. Importa los tres históricos con sus fechas.</p>'}<p class="muted">Esta evaluación es descriptiva y exploratoria. Una diferencia histórica no implica mayor probabilidad en próximos sorteos.</p>`;
}

function renderStrategyComparator(){
 const box=$('#strategyComparator');if(!box)return;
 const radar=tracked.filter(c=>c.recordType==='experiment'&&c.strategyFamily==='radar5x');
 if(!radar.length){
  box.innerHTML='<div class="compare-empty"><strong>Esperando pronósticos RADAR 5X</strong><small>Cuando ejecutes las cinco estrategias, aparecerán aquí. Se evaluarán al registrar el resultado posterior del mismo sorteo.</small></div>';return;
 }
 const groups=new Map();
 for(const c of radar){
  const name=String(c.strategy||'RADAR 5X').replace(/^RADAR 5X\s*·\s*/,'');
  const key=[c.draw||'Sin sorteo',c.mode||'Sin modalidad',name].join('|');
  if(!groups.has(key))groups.set(key,{draw:c.draw||'Sin sorteo',mode:c.mode||'Sin modalidad',name,total:0,evaluated:0,pending:0,exact:0,positional:[0,0,0,0,0,0],unordered:[0,0,0,0,0,0]});
  const g=groups.get(key);g.total++;
  if(!c.hit){g.pending++;continue}
  g.evaluated++;
  if(c.hit.exact)g.exact++;
  const p=Math.max(0,Math.min(5,Number(c.hit.matches)||0));
  const u=Math.max(0,Math.min(5,Number(c.hit.unorderedMatches)||0));
  g.positional[p]++;g.unordered[u]++;
 }
 const buckets=(arr)=>[2,3,4,5].map(n=>arr[n]).join('</td><td>');
 const rows=[...groups.values()].sort((a,b)=>a.draw.localeCompare(b.draw)||a.mode.localeCompare(b.mode)||a.name.localeCompare(b.name)).map(g=>`<tr><td><b>${escapeHtml(g.name)}</b><br><small>${escapeHtml(g.draw)} · ${escapeHtml(g.mode)}</small></td><td>${g.total}</td><td>${g.evaluated}</td><td>${g.exact}</td><td>${buckets(g.unordered)}</td><td>${g.pending}</td></tr>`).join('');
 const total=radar.length,evaluated=radar.filter(c=>!!c.hit).length,pending=total-evaluated,exact=radar.filter(c=>c.hit?.exact).length;
 box.innerHTML=`<div class="freq-grid"><div class="freq-card"><b>Pronósticos RADAR</b><p>${total}</p></div><div class="freq-card"><b>Evaluados</b><p>${evaluated}</p></div><div class="freq-card"><b>Pendientes</b><p>${pending}</p></div><div class="freq-card"><b>Exactos</b><p>${exact}</p></div></div><h3>Rendimiento por estrategia</h3><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;min-width:620px"><thead><tr><th style="text-align:left">Estrategia · sorteo</th><th>Total</th><th>Evaluados</th><th>Exactos</th><th>2 dígitos</th><th>3 dígitos</th><th>4 dígitos</th><th>5 dígitos</th><th>Pendientes</th></tr></thead><tbody>${rows}</tbody></table></div><p class="muted">Los aciertos sin orden cuentan coincidencias de dígitos respetando repeticiones. Los aciertos posicionales se conservan en el Centro de Aciertos. Una coincidencia parcial no es premio. Solo se evalúa contra el primer resultado posterior del mismo sorteo.</p>`;
}
function renderAll(){
 renderHistory();
 // RADAR 5X requiere backtesting sobre varios historiales. Se calcula al abrir
 // el Laboratorio, no durante cada importación, guardado o actualización del Centro.
 renderLatestResults();
 renderCombos();
 renderStrategyComparator();
 // El panel estadístico puede incluir backtesting y radar entre sorteos.
 // Solo recalcularlo cuando el usuario está viendo esa pestaña.
 if(active&&!$('#statsPane').hidden)updateStatsPanel();
}
$('#games').innerHTML=games.map(g=>`<article class="game-card" data-id="${g.id}"><span class="arrow">↗</span><div class="game-icon">${g.icon}</div><h3>${g.name}</h3><p>${g.desc}</p></article>`).join('');document.querySelectorAll('.game-card').forEach(c=>c.addEventListener('click',()=>openGame(c.dataset.id)));
function openGame(id){active=games.find(g=>g.id===id);$('#modalKicker').textContent='MÓDULO DE ANÁLISIS';$('#modalTitle').textContent=active.name;$('#modalDesc').textContent=active.id==='tris'?'Elige cualquiera de los cinco sorteos. Cada historial y estadística se calcula por separado.':active.desc;$('#trisDrawWrap').hidden=active.id!=='tris';$('#chispazoDrawWrap').hidden=active.id!=='chispazo';$('#trisDraw').innerHTML=trisDraws.map(m=>`<option>${m}</option>`).join('');$('#chispazoDraw').innerHTML=chispazoDraws.map(m=>`<option>${m}</option>`).join('');$('#mode').innerHTML=active.modes.map(m=>`<option>${m}</option>`).join('');const modeLabel=document.querySelector('label[for="mode"]');$('#mode').hidden=active.id==='zodiaco';if(modeLabel)modeLabel.hidden=active.id==='zodiaco';$('#generated').innerHTML='';$('#modal').hidden=false;showTab('generator');if(active.id==='zodiaco')renderZodiacEntryForm();else{$('#zodiacEntryPanel')?.remove()}updateStatsPanel()}
function showTab(tab){document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$('#generatorPane').hidden=tab!=='generator';$('#statsPane').hidden=tab!=='stats'}
function selectedDraw(){return active?.id==='tris'?$('#trisDraw').value:active?.id==='chispazo'?$('#chispazoDraw').value:''}

// Backtesting cronológico: cada resultado se compara con una predicción basada SOLO en resultados anteriores.

function trisWeightsFromHistory(history,windowSize=30){
 // Primero valida y después recorta: así una fila dañada no reduce la ventana útil.
 const sample=history.map(v=>String(v).replace(/\D/g,'')).filter(v=>v.length===5).slice(-windowSize);
 return Array.from({length:5},(_,pos)=>{
  const weights=Array(10).fill(1);
  sample.forEach((value,index)=>{const age=sample.length-1-index;weights[Number(value[pos])]+=Math.pow(.97,age)});
  return weights;
 });
}
function trisCandidatesFromHistory(history,count=1,digits=5,windowSize=30){
 const limit=Math.max(1,Math.min(100,Number(count)||1));
 const positions=trisWeightsFromHistory(history,windowSize).slice(5-digits);
 const ranked=positions.map(row=>row.map((weight,digit)=>({digit,weight}))
  .sort((a,b)=>b.weight-a.weight||a.digit-b.digit));
 const score=indices=>indices.reduce((total,index,pos)=>total+Math.log(Math.max(1e-9,ranked[pos][index].weight)),0);
 const start=Array(digits).fill(0),frontier=[{indices:start,score:score(start)}],seen=new Set([start.join(',')]),out=[];
 while(out.length<limit&&frontier.length){
  frontier.sort((a,b)=>b.score-a.score||a.indices.join(',').localeCompare(b.indices.join(',')));
  const current=frontier.shift();
  out.push(current.indices.map((rank,pos)=>String(ranked[pos][rank].digit)).join(''));
  for(let pos=0;pos<digits;pos++){
   if(current.indices[pos]>=9)continue;
   const next=current.indices.slice();next[pos]++;
   const key=next.join(',');
   if(seen.has(key))continue;
   seen.add(key);frontier.push({indices:next,score:score(next)});
  }
 }
 return [...new Set(out)];
}
function trisBestFromHistory(history,windowSize=30){
 return trisCandidatesFromHistory(history,1,5,windowSize)[0]||'00000';
}
function backtestTris(values){
 // Auditoría cronológica individual de las diez estrategias originales.
 // Cada objetivo se predice solo con los 30 resultados previos del mismo sorteo.
 const rows=values.map(v=>String(v).replace(/\\D/g,'')).filter(v=>v.length===5);
 if(rows.length<61)return `<div class="position-panel"><h3>Auditoría individual de estrategias TRIS</h3><p class="muted">Se necesitan al menos 61 resultados válidos; hay ${rows.length}.</p></div>`;
 const names=['E-FALTANTE','A-ATRASADO','C-CALIENTE','F-FRÍO','M-COMÚN','H1-EAC','H2-ACP','H3-ESCALERA','SNIPER ATRASADO','SNIPER POOL'];
 const stats=names.map(name=>({name,tested:0,exact:0,positional:0,unordered:0,ge2:0,ge3:0,ge4:0}));
 const random={tested:0,exact:0,positional:0,unordered:0,ge2:0,ge3:0,ge4:0};
 const windowStats=[7,15,30,60].map(windowSize=>({name:'VENTANA '+windowSize,tested:0,exact:0,positional:0,unordered:0,ge2:0,ge3:0,ge4:0,windowSize}));
 const countUnordered=(a,b)=>{
  const left=Array(10).fill(0);for(const d of a)left[Number(d)]++;
  let n=0;for(const d of b){const k=Number(d);if(left[k]>0){n++;left[k]--}}
  return n;
 };
 const compare=(stat,guess,actual)=>{
  let pos=0;for(let p=0;p<5;p++)if(guess[p]===actual[p])pos++;
  const un=countUnordered(guess,actual);
  stat.tested++;if(guess===actual)stat.exact++;
  stat.positional+=pos;stat.unordered+=un;
  if(pos>=2)stat.ge2++;if(pos>=3)stat.ge3++;if(pos>=4)stat.ge4++;
 };
 // Se empieza en 60 para conservar el mismo punto de inicio de la prueba anterior.
 for(let i=60;i<rows.length;i++){
  const history=rows.slice(Math.max(0,i-30),i),actual=rows[i];
  const matrix=Array.from({length:5},()=>Array(10).fill(0));
  const lastSeen=Array.from({length:5},()=>Array(10).fill(history.length+1));
  history.forEach((value,idx)=>value.split('').forEach((digit,pos)=>{
   matrix[pos][Number(digit)]+=Math.pow(.985,history.length-1-idx);
   lastSeen[pos][Number(digit)]=history.length-idx;
  }));
  const fns=[
   (p,d)=>1+lastSeen[p][d]*.20,
   (p,d)=>1+Math.min(lastSeen[p][d],35)*.28,
   (p,d)=>1+matrix[p][d]*.85,
   (p,d)=>1+1/(1+matrix[p][d])*8,
   (p,d)=>1+matrix[p][d]*.55+Math.min(lastSeen[p][d],15)*.05,
   (p,d)=>1+matrix[p][d]*.35+lastSeen[p][d]*.10,
   (p,d)=>1+matrix[p][d]*.25+(d===Number(String((p+selectedDraw().length)%10))?1.5:0),
   (p,d)=>1+matrix[p][d]*.25+((d+p)%3===0?2:0),
   (p,d)=>1+Math.min(lastSeen[p][d],25)*.18+1/(1+matrix[p][d])*4,
   (p,d)=>1+matrix[p][d]*.45+Math.min(lastSeen[p][d],20)*.08
  ];
  fns.forEach((fn,index)=>{
   // Elección determinista del dígito de mayor peso; empates al dígito menor.
   const guess=Array.from({length:5},(_,p)=>{
    let best=0,bestWeight=-Infinity;
    for(let d=0;d<10;d++){const w=fn(p,d);if(w>bestWeight){bestWeight=w;best=d}}
    return String(best);
   }).join('');
   compare(stats[index],guess,actual);
  });
  // Familia de ventanas: dos combinaciones por ventana, evaluadas en el mismo objetivo.
  windowStats.forEach(stat=>{
   const prior=rows.slice(Math.max(0,i-stat.windowSize),i);
   trisCandidatesFromHistory(prior,2,5,stat.windowSize).forEach(guess=>compare(stat,guess,actual));
  });
  // Referencia aleatoria reproducible: un boleto aleatorio por estrategia evaluada.
  // No se usa Math.random para que el resultado sea repetible entre cargas.
  let seed=(i+1)*1664525+1013904223;
  const randomGuess=Array.from({length:5},()=>{seed=(1664525*seed+1013904223)>>>0;return String(Math.floor(seed/4294967296*10))}).join('');
  compare(random,randomGuess,actual);
 }
 const rate=s=>s.tested?(s.exact/s.tested*100).toFixed(3)+'%':'—';
 const renderRows=list=>list.map(s=>`<tr><td>${s.name}</td><td>${s.tested}</td><td>${(s.positional/s.tested).toFixed(3)} / 5</td><td>${rate(s)}</td><td>${s.ge2}</td><td>${s.ge3}</td><td>${s.ge4}</td><td>${(s.unordered/s.tested).toFixed(3)} / 5</td></tr>`).join('');
 const body=renderRows(stats),windowBody=renderRows(windowStats);
 return `<div class="position-panel"><h3>Auditoría individual · 10 estrategias TRIS</h3><p class="muted">Evaluación cronológica: cada estrategia predice cada resultado usando únicamente los 30 resultados anteriores del mismo sorteo. Para hacer la comparación reproducible, cada estrategia elige el dígito de mayor puntuación por posición; los empates favorecen al dígito menor. Esto evalúa su señal de puntuación, no la variación aleatoria de la generación actual.</p><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Estrategia</th><th>Pruebas</th><th>Prom. posición</th><th>Directas</th><th>≥2 pos.</th><th>≥3 pos.</th><th>≥4 pos.</th><th>Prom. sin orden</th></tr></thead><tbody>${body}<tr><td><b>Referencia aleatoria reproducible</b></td><td>${random.tested}</td><td>${(random.positional/random.tested).toFixed(3)} / 5</td><td>${rate(random)}</td><td>${random.ge2}</td><td>${random.ge3}</td><td>${random.ge4}</td><td>${(random.unordered/random.tested).toFixed(3)} / 5</td></tr></tbody></table></div><h4>Familia B · Ventanas históricas (dos combinaciones por ventana)</h4><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Ventana</th><th>Pruebas</th><th>Prom. posición</th><th>Directas</th><th>≥2 pos.</th><th>≥3 pos.</th><th>≥4 pos.</th><th>Prom. sin orden</th></tr></thead><tbody>${windowBody}</tbody></table></div><p class="muted">Resultados evaluados: ${random.tested}. Las coincidencias parciales son métricas informativas, no premios. Una ventaja histórica pequeña puede deberse al azar y no garantiza resultados futuros. Las diez estrategias originales y las cuatro ventanas se mantienen como familias separadas. Esta auditoría no modifica el historial.</p></div>`;
}

function trisCrossBacktest(draw){
 const own=allEntriesFor('tris',draw).map((e,i)=>({value:String(e.value).replace(/\D/g,''),date:e.date?String(e.date).slice(0,10):'',order:i})).filter(e=>e.value.length===5);
 own.sort((a,b)=>a.date&&b.date?dateRank(a.date)-dateRank(b.date):a.date?1:b.date?-1:a.order-b.order);
 const other=trisDraws.filter(n=>n!==draw).flatMap(n=>allEntriesFor('tris',n).map((e,i)=>({value:String(e.value).replace(/\D/g,''),date:e.date?String(e.date).slice(0,10):'',order:i}))).filter(e=>e.value.length===5&&e.date);
 const result={individual:{hits:0,tests:0},combined:{hits:0,tests:0},usedCross:0};
 for(let i=7;i<own.length;i++){
  const target=own[i],history=own.slice(Math.max(0,i-50),i);
  const priorOther=target.date?other.filter(e=>e.date&&dateRank(e.date)<dateRank(target.date)): [];
  const matrix=Array.from({length:5},()=>Array(10).fill(1));
  const cross=Array.from({length:5},()=>Array(10).fill(0));
  history.forEach(e=>e.value.split('').forEach((d,p)=>matrix[p][Number(d)]++));
  priorOther.forEach(e=>e.value.split('').forEach((d,p)=>cross[p][Number(d)]++));
  const crossTotal=priorOther.length;
  for(let p=0;p<5;p++){
   let bestOwn=0,bestCombined=0,scoreOwn=-1,scoreCombined=-1;
   for(let d=0;d<10;d++){
    const ownScore=matrix[p][d];
    const combinedScore=ownScore*.8+(crossTotal?cross[p][d]*(history.length/Math.max(1,crossTotal))*.2:0);
    if(ownScore>scoreOwn){scoreOwn=ownScore;bestOwn=d}
    if(combinedScore>scoreCombined){scoreCombined=combinedScore;bestCombined=d}
   }
   if(String(bestOwn)===target.value[p])result.individual.hits++;
   if(String(bestCombined)===target.value[p])result.combined.hits++;
   result.individual.tests++;result.combined.tests++;
  }
  if(crossTotal)result.usedCross++;
 }
 return result;
}

function trisCrossRadar(){
 const names=trisDraws,windows=[7,15,30,50],byDraw={};
 names.forEach(name=>{
  byDraw[name]={};
  allEntriesFor('tris',name).forEach(e=>{
   const v=String(e.value).replace(/\D/g,'');
   if(v.length!==5||!e.date)return;
   const key=String(e.date).slice(0,10);
   (byDraw[name][key]||(byDraw[name][key]=[])).push(v);
  });
 });
 const pairs=[];
 for(let i=0;i<names.length;i++)for(let j=i+1;j<names.length;j++){
  const a=names[i],b=names[j];
  const dates=Object.keys(byDraw[a]).filter(d=>byDraw[b][d]).sort((x,y)=>dateRank(x)-dateRank(y));
  if(!dates.length)continue;
  const stats={};
  windows.forEach(n=>{
   const sample=dates.slice(-n);let shared=0,positional=0;
   sample.forEach(date=>{
    const av=byDraw[a][date].at(-1),bv=byDraw[b][date].at(-1);
    const aset=new Set(av.split('')),bset=new Set(bv.split(''));
    shared+=Array.from(aset).filter(d=>bset.has(d)).length;
    for(let p=0;p<5;p++)if(av[p]===bv[p])positional++;
   });
   stats[n]={count:sample.length,shared:sample.length?(shared/sample.length).toFixed(2):'—',positional:sample.length?(positional/sample.length).toFixed(2):'—'};
  });
  pairs.push({a,b,stats});
 }
 const bt=trisCrossBacktest(selectedDraw()),rate=x=>x.tests?(100*x.hits/x.tests).toFixed(1)+'%':'—';
 const compare=`<div class="position-panel"><h3>Prueba histórica: motor individual vs. combinado</h3><p class="muted">Sorteo seleccionado: ${escapeHtml(selectedDraw())}. La señal cruzada usa únicamente resultados de otros horarios con fecha estrictamente anterior al resultado evaluado. Se elige el dígito de mayor peso por posición; los empates favorecen el dígito menor.</p><table style="width:100%;border-collapse:collapse"><thead><tr><th>Motor</th><th>Aciertos posicionales</th><th>Evaluaciones</th><th>Tasa</th></tr></thead><tbody><tr><td>Individual</td><td>${bt.individual.hits}</td><td>${bt.individual.tests}</td><td>${rate(bt.individual)}</td></tr><tr><td>Combinado 80/20</td><td>${bt.combined.hits}</td><td>${bt.combined.tests}</td><td>${rate(bt.combined)}</td></tr></tbody></table><p class="muted">Evaluaciones con señal cruzada disponible: ${bt.usedCross}. Esta prueba mide aciertos de dígitos por posición, no premios ni probabilidades garantizadas.</p></div>`;
 if(!pairs.length)return compare+`<div class="position-panel"><h3>Radar de coincidencias entre horarios</h3><p class="muted">Aún no hay resultados fechados del mismo día en dos horarios distintos para comparar. Importa los resultados con fecha para activar este análisis.</p></div>`;
 pairs.sort((x,y)=>Number(y.stats[50].shared)-Number(x.stats[50].shared));
 return compare+`<div class="position-panel"><h3>Radar de coincidencias entre horarios</h3><p class="muted">Compara los resultados de dos horarios en fechas coincidentes. “Dígitos compartidos” cuenta dígitos distintos presentes en ambos resultados; “misma posición” cuenta coincidencias exactas en R1–R5. Se muestran ventanas de 7, 15, 30 y 50 fechas (o las disponibles si hay menos). Es un análisis histórico, no una predicción.</p><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Horarios</th>${windows.map(n=>`<th colspan="3">Últimas ${n}</th>`).join('')}</tr><tr><th></th>${windows.map(()=>'<th>Fechas</th><th>Dígitos<br>compartidos</th><th>Misma<br>posición</th>').join('')}</tr></thead><tbody>${pairs.map(p=>`<tr><td>${escapeHtml(p.a)} ↔ ${escapeHtml(p.b)}</td>${windows.map(n=>`<td>${p.stats[n].count}</td><td>${p.stats[n].shared}</td><td>${p.stats[n].positional}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
}

function updateStatsPanel(){if(!active)return;const draw=selectedDraw(),orderedEntries=allEntriesFor(active.id,draw).map((e,i)=>({...e,_order:i})).sort((a,b)=>{const da=dateRank(a.date),db=dateRank(b.date);return da&&db?da-db:da?1:db?-1:a._order-b._order}),vals=orderedEntries.map(e=>e.value);const freq={};if(active.id==='tris'||active.id==='zodiaco'){for(let i=0;i<=9;i++)freq[String(i)]=0}else{const max=active.id==='chispazo'?28:56;for(let i=1;i<=max;i++)freq[String(i)]=0}vals.forEach(v=>{if(active.id==='tris'||active.id==='zodiaco'){String(v).replace(/\D/g,'').split('').forEach(d=>freq[d]=(freq[d]||0)+1)}else String(v).split(/[ ·,;\s]+/).forEach(n=>{if(/^\d+$/.test(n)){const k=String(Number(n));if(k in freq)freq[k]++}})});const sorted=Object.entries(freq).sort((a,b)=>b[1]-a[1]||Number(a[0])-Number(b[0]));const hot=sorted.slice(0,5),cold=sorted.slice(-5).reverse();const label=['tris','chispazo'].includes(active.id)?`${active.name} · ${draw}`:active.name;const positionPanel=active.id==='tris'?(()=>{const clean=vals.map(v=>String(v).replace(/\D/g,'')).filter(v=>v.length===5);const rows=Array.from({length:5},(_,pos)=>{const counts=Array(10).fill(0),lastSeen=Array(10).fill(null);clean.forEach((v,idx)=>{const d=Number(v[pos]);counts[d]++;lastSeen[d]=clean.length-idx});const max=Math.max(1,...counts);return `<div class="position-row"><b>R${pos+1}</b>${counts.map((n,d)=>`<span title="Dígito ${d}: ${n} veces${lastSeen[d]===null?'; nunca apareció':`; última aparición hace ${lastSeen[d]-1} resultados`}" style="opacity:${0.55+0.45*n/max}"><strong>${d}</strong><small>${n}</small></span>`).join('')}</div>`}).join('');return `<div class="position-panel"><h3>Matriz posicional TRIS</h3><p class="muted">Frecuencia por dígito y posición. Al tocar una celda verás cuántos resultados han pasado desde su última aparición.</p>${rows}<h4>Matriz Fibonacci 5 × 5 (módulo 10)</h4><div class="position-row fibonacci-grid">${[1,1,2,3,5,8,3,1,4,5,9,4,3,7,0,7,7,4,1,5,6,1,7,8,5].map((n,i)=>`<span title="Fila ${Math.floor(i/5)+1}, columna ${i%5+1}"><strong>${n}</strong></span>`).join('')}</div><p class="muted">Referencia matemática construida con la sucesión de Fibonacci reducida módulo 10. Es una visualización exploratoria, no una regla oficial ni una señal predictiva.</p><p class="muted">La matriz describe el historial seleccionado; una ausencia no hace que un dígito sea más probable en el siguiente sorteo.</p></div>${trisCrossRadar()}`})():'';const melatePanel=['melate','revancha','revanchita'].includes(active.id)?(()=>{const draws=vals.map(v=>String(v).split(/[ ·,;\\s]+/).map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=56)).filter(a=>a.length===6);const odd=draws.reduce((s,a)=>s+a.filter(n=>n%2).length,0);const even=draws.reduce((s,a)=>s+a.filter(n=>n%2===0).length,0);const low=draws.reduce((s,a)=>s+a.filter(n=>n<=28).length,0);const high=draws.reduce((s,a)=>s+a.filter(n=>n>28).length,0);const sums=draws.map(a=>a.reduce((s,n)=>s+n,0));const avg=sums.length?(sums.reduce((a,b)=>a+b,0)/sums.length).toFixed(1):'—';const seen=new Set(draws.flat());const coverage=seen.size;const overlap=draws.length>1?draws.slice(1).reduce((sum,d,i)=>sum+d.filter(n=>draws[i].includes(n)).length,0)/(draws.length-1):0;return `<div class="position-panel"><h3>Perfil y cobertura · ${escapeHtml(active.name)}</h3><p class="muted">Análisis exclusivo del historial importado de este juego; no mezcla datos con Melate, Revancha ni Revanchita.</p><div class="freq-grid"><div class="freq-card"><b>Impares / pares</b><p>${odd} / ${even}</p></div><div class="freq-card"><b>1–28 / 29–56</b><p>${low} / ${high}</p></div><div class="freq-card"><b>Suma promedio de 6 números</b><p>${avg}</p></div><div class="freq-card"><b>Sorteos válidos analizados</b><p>${draws.length}</p></div><div class="freq-card"><b>Números distintos vistos</b><p>${coverage} / 56</p></div><div class="freq-card"><b>Repeticiones vs. sorteo anterior</b><p>${overlap.toFixed(2)} promedio</p></div></div><p class="muted">La cobertura cuenta cuántos números distintos aparecen en el historial. La repetición es un resumen descriptivo entre sorteos consecutivos, no una recomendación de apuesta.</p></div>`})():'';const zodiacPanel=active.id==='zodiaco'?(()=>{const rawValues=vals.map(v=>String(v||'').trim());const numbers=rawValues.map(v=>{const paired=zodiacResultParts(v);return paired?paired.number:(/^\d{4}$/.test(v)?v:null)}).filter(Boolean);const complete=rawValues.map(zodiacResultParts).filter(Boolean);const signs=rawValues.map(v=>{const paired=zodiacResultParts(v);if(paired)return paired.sign;return zodiac.find(sign=>norm(sign)===norm(v))||null}).filter(Boolean);const positions=Array.from({length:4},(_,p)=>{const counts=Array(10).fill(0);numbers.forEach(number=>counts[Number(number[p])]++);return `<div class="position-row"><b>R${p+1}</b>${counts.map((n,d)=>`<span title="Dígito ${d}: ${n} veces"><strong>${d}</strong><small>${n}</small></span>`).join('')}</div>`}).join('');const signCounts=zodiac.map(sign=>({sign,count:signs.filter(value=>value===sign).length})).sort((a,b)=>b.count-a.count);return `<div class="position-panel"><h3>Análisis ZODIACO · Número y signo</h3><p class="muted">Se analizan ${numbers.length} números de cuatro cifras; ${complete.length} tienen número y signo juntos. Los signos sin número se cuentan por separado.</p><h4>Frecuencia por posición</h4>${positions}<h4>Frecuencia por signo</h4><div class="freq-list">${signCounts.map(x=>`<span class="freq-chip"><b>${escapeHtml(x.sign)}</b><small>${x.count} veces</small></span>`).join('')}</div></div>`})():'';const backtestPanel=active.id==='tris'?backtestTris(vals):'';const integrityPanel=active.id==='tris'?(()=>{const audit=trisHistoryIntegrity(draw);return audit.duplicates||audit.conflicts?`<section class="position-panel"><h3>Integridad del historial</h3><p class="muted">Se detectaron ${audit.duplicates} duplicados y ${audit.conflicts} fechas con valores contradictorios. ${audit.resolved} conflicto(s) se resolvieron para el análisis usando registros con número/ID de sorteo. ${audit.unresolved} conflicto(s) siguen sin una referencia suficiente. El respaldo original no se modifica.</p></section>`:''})():'';$('#statsContent').innerHTML=`<p><strong>${vals.length}</strong> resultados analizados en ${escapeHtml(label)}.</p>${integrityPanel}${positionPanel}${zodiacPanel}${backtestPanel}${melatePanel}<div class="freq-grid"><div class="freq-card"><h3>🔥 Números calientes</h3><p class="muted">Los cinco dígitos/números más frecuentes del historial importado</p><div class="freq-list">${hot.map(([n,c])=>`<span class="freq-chip hot"><b>${escapeHtml(n)}</b><small>${c} veces</small></span>`).join('')}</div></div><div class="freq-card"><h3>❄️ Números fríos</h3><p class="muted">Los cinco menos frecuentes; incluye valores con cero apariciones</p><div class="freq-list">${cold.map(([n,c])=>`<span class="freq-chip cold"><b>${escapeHtml(n)}</b><small>${c} veces</small></span>`).join('')}</div></div></div><p class="muted">${vals.length?'Las frecuencias se calculan solo con el historial importado.':'Aún no hay resultados importados para este juego/sorteo; se muestran frecuencias en cero.'} Son estadísticas descriptivas, no predicciones ni garantía de premios.</p>`}
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>{showTab(b.dataset.tab);if(b.dataset.tab==='stats')updateStatsPanel()}));$('#trisDraw').addEventListener('change',updateStatsPanel);$('#chispazoDraw').addEventListener('change',updateStatsPanel);$('#mode').addEventListener('change',updateStatsPanel);$('#closeModal').onclick=()=>$('#modal').hidden=true;$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')$('#modal').hidden=true});
function randUnique(max,n){const s=new Set();while(s.size<n)s.add(1+Math.floor(Math.random()*max));return [...s].sort((a,b)=>a-b)}
function weightedPick(weights){const total=weights.reduce((a,b)=>a+b,0);if(!total)return Math.floor(Math.random()*weights.length);let r=Math.random()*total;for(let i=0;i<weights.length;i++){r-=weights[i];if(r<0)return i}return weights.length-1}
function trisHistoryForDraw(draw){
 // Orden cronológico ascendente y aislamiento estricto del sorteo seleccionado.
 return allEntriesFor('tris',draw).map((entry,index)=>({...entry,_order:index}))
  .sort((a,b)=>{const da=dateRank(a.date),db=dateRank(b.date);return da&&db?da-db:da?1:db?-1:a._order-b._order})
  .map(entry=>String(entry.value).replace(/\D/g,'')).filter(value=>value.length===5);
}
function trisPositionWeights(draw,digits){
 const own=trisHistoryForDraw(draw);
 return trisWeightsFromHistory(own,30).slice(5-digits);
}
function numberWeights(gameId,draw,max){const vals=allEntriesFor(gameId,draw).map(e=>String(e.value));const counts=Array(max).fill(1);vals.forEach(v=>v.split(/[ ·,;\s]+/).forEach(token=>{const n=Number(token);if(Number.isInteger(n)&&n>=1&&n<=max)counts[n-1]++}));return counts}
function generateOne(){
 const mode=$('#mode').value,draw=selectedDraw();
 if(active.id==='tris'){const d=mode==='3 cifras'?3:mode==='4 cifras'?4:5;if(mode==='Pares')return String(Math.floor(Math.random()*100)).padStart(2,'0');return trisCandidatesFromHistory(trisHistoryForDraw(draw),1,d,30)[0]||'0'.repeat(d)}
 if(active.id==='zodiaco'){const digits=zodiacDigitWeights().map(weights=>String(weightedPick(weights))).join('');const sign=zodiac[weightedPick(zodiacSignWeights())];return `${digits} | ${sign}`;}
 if(active.id==='chispazo'){const weights=numberWeights('chispazo',draw,28),chosen=new Set();while(chosen.size<5){const idx=weightedPick(weights);chosen.add(idx+1)}return [...chosen].sort((a,b)=>a-b).map(n=>String(n).padStart(2,'0')).join(' · ');
 }
 return '';
}
// Motor experimental de diez estrategias para TRIS: pondera frecuencia, recencia y ausencia por posición.
function trisStrategyRows(draw){
 // Las diez estrategias originales se restauran, pero usan SOLO el historial
 // cronológico del sorteo elegido. No se incorporan resultados de Mediodía
 // ni de ningún otro horario al generar estrategias para Clásico.
 const entries=trisHistoryForDraw(draw);
 const matrix=Array.from({length:5},()=>Array(10).fill(0));
 entries.forEach((value,idx)=>value.split('').forEach((digit,pos)=>{
  matrix[pos][Number(digit)]+=Math.pow(.985,entries.length-1-idx);
 }));
 const lastSeen=Array.from({length:5},()=>Array(10).fill(entries.length+1));
 entries.forEach((value,idx)=>value.split('').forEach((digit,pos)=>{
  lastSeen[pos][Number(digit)]=entries.length-idx;
 }));
 const strategies=[
  ['E-FALTANTE',(pos,digit)=>1+lastSeen[pos][digit]*.20],
  ['A-ATRASADO',(pos,digit)=>1+Math.min(lastSeen[pos][digit],35)*.28],
  ['C-CALIENTE',(pos,digit)=>1+matrix[pos][digit]*.85],
  ['F-FRÍO',(pos,digit)=>1+1/(1+matrix[pos][digit])*8],
  ['M-COMÚN',(pos,digit)=>1+matrix[pos][digit]*.55+Math.min(lastSeen[pos][digit],15)*.05],
  ['H1-EAC',(pos,digit)=>1+matrix[pos][digit]*.35+lastSeen[pos][digit]*.10],
  ['H2-ACP',(pos,digit)=>1+matrix[pos][digit]*.25+(digit===Number(String((pos+draw.length)%10))?1.5:0)],
  ['H3-ESCALERA',(pos,digit)=>1+matrix[pos][digit]*.25+((digit+pos)%3===0?2:0)],
  ['SNIPER ATRASADO',(pos,digit)=>1+Math.min(lastSeen[pos][digit],25)*.18+1/(1+matrix[pos][digit])*4],
  ['SNIPER POOL',(pos,digit)=>1+matrix[pos][digit]*.45+Math.min(lastSeen[pos][digit],20)*.08]
 ];
 const used=new Set(),rows=[];
 for(const [name,weightFn] of strategies){
  let value='';
  for(let pos=0;pos<5;pos++){
   const weights=Array.from({length:10},(_,digit)=>weightFn(pos,digit));
   value+=String(weightedPick(weights));
  }
  for(let attempt=0;used.has(value)&&attempt<20;attempt++){
   value=Array.from({length:5},(_,pos)=>String(weightedPick(Array.from({length:10},(_,digit)=>weightFn(pos,digit))))).join('');
  }
  used.add(value);
  rows.push({name,value});
 }
 return rows;
}

// Genera combinaciones de 6 números con cobertura y diversidad entre jugadas.
function generateMelateCoverage(gameId,count){
 const weights=numberWeights(gameId,'',56),chosenRows=[],used=new Set();
 const target=Math.max(1,Math.min(30,count));
 for(let k=0;k<target;k++){
  let best=null,bestScore=-Infinity;
  for(let attempt=0;attempt<80;attempt++){
   const set=new Set();
   while(set.size<6){const adjusted=weights.map((w,i)=>w*(used.has(i+1)?0.62:1));set.add(weightedPick(adjusted)+1)}
   const nums=[...set].sort((a,b)=>a-b);
   const overlap=chosenRows.length?Math.max(...chosenRows.map(row=>row.filter(n=>set.has(n)).length)):0;
   const sum=nums.reduce((a,b)=>a+b,0),odd=nums.filter(n=>n%2).length;
   const balancePenalty=Math.abs(odd-3)*1.8+Math.abs(sum-171)/55;
   const score=nums.reduce((a,n)=>a+Math.log(weights[n-1]),0)-overlap*2.4-balancePenalty;
   if(score>bestScore&&!chosenRows.some(row=>row.every((n,i)=>n===nums[i]))){best=nums;bestScore=score}
  }
  if(!best)break;
  chosenRows.push(best);best.forEach(n=>used.add(n));
 }
 return chosenRows;
}
$('#generateBtn').onclick=()=>{
 const n=Math.max(1,Math.min(100,Number($('#amount').value)||10)),draw=selectedDraw(),mode=$('#mode').value,gameLabel=active.name;
 const isCoverageGame=['melate','revancha','revanchita'].includes(active.id)&&mode!=='Adicional';
 // Evita generar primero n combinaciones aleatorias que luego serían descartadas
 // por el generador de cobertura de Melate/Revancha/Revanchita.
 let out=[],coveragePanel='';
 if(isCoverageGame){
  const rows=generateMelateCoverage(active.id,Math.min(n,30));
 out=rows.map(row=>row.map(v=>String(v).padStart(2,'0')).join(' · '));
  const unique=new Set(rows.flat());
  coveragePanel=`<section class="position-panel" style="grid-column:1/-1"><h3>Cobertura inteligente · ${escapeHtml(active.name)}</h3><p class="muted">${rows.length} jugadas · ${unique.size} números distintos cubiertos de 56. El algoritmo favorece diversidad entre jugadas y equilibrio descriptivo.</p><p class="muted">La cobertura no aumenta la probabilidad matemática de una combinación individual ni garantiza premios.</p></section>`;
 }else if(active.id==='tris'){
  if(mode==='Pares'){
   const unique=new Set();while(unique.size<n)unique.add(String(Math.floor(Math.random()*100)).padStart(2,'0'));
   out=[...unique];
  }else{
   const digits=mode==='3 cifras'?3:mode==='4 cifras'?4:5;
   out=trisCandidatesFromHistory(trisHistoryForDraw(draw),n,digits,30);
  }
 }else{
  out=Array.from({length:n},generateOne);
 }
 const now=new Date().toISOString();
 const previousTracked=tracked;
 tracked=tracked.slice();
 out.forEach(value=>tracked.push({id:`${now}-${Math.random().toString(36).slice(2,8)}`,gameId:active.id,gameLabel,draw,mode,value,createdAt:now,recordType:'generated'}));
 let classified='';
 if(active.id==='tris'&&mode==='5 cifras'){
  // Familia A: diez estrategias originales, conservadas sin cambios.
  const rows=trisStrategyRows(draw);
  rows.forEach((r,i)=>tracked.push({id:`${now}-original-${i}-${Math.random().toString(36).slice(2,6)}`,gameId:'tris',gameLabel:'TRIS',draw,mode:'5 cifras',value:r.value,createdAt:now,strategy:r.name,recordType:'experiment',strategyFamily:'original'}));
  // Familia B: dos combinaciones por ventana histórica (7, 15, 30 y 60).
  const windowRows=[7,15,30,60].flatMap(windowSize=>trisCandidatesFromHistory(trisHistoryForDraw(draw),2,5,windowSize).map((value,index)=>({name:`VENTANA ${windowSize} · COMBO ${index+1}`,value,windowSize})));
  windowRows.forEach((r,i)=>tracked.push({id:`${now}-window-${r.windowSize}-${i}-${Math.random().toString(36).slice(2,6)}`,gameId:'tris',gameLabel:'TRIS',draw,mode:'5 cifras',value:r.value,createdAt:now,strategy:r.name,recordType:'experiment',strategyFamily:'window',windowSize:r.windowSize}));
  const renderRows=(list,offset=0)=>list.map((r,i)=>`<tr><td>#${String(offset+i+1).padStart(2,'0')}</td><td>${escapeHtml(r.name)}</td>${r.value.split('').map(d=>`<td style="text-align:center;padding:6px">${d}</td>`).join('')}</tr>`).join('');
  classified=`<section class="position-panel" style="grid-column:1/-1"><h3>Familia A · 10 estrategias originales</h3><p class="muted">Se conservan las diez estrategias originales. Cada una usa exclusivamente el historial del sorteo seleccionado.</p><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>ID</th><th>Estrategia</th><th>R1</th><th>R2</th><th>R3</th><th>R4</th><th>R5</th></tr></thead><tbody>${renderRows(rows)}</tbody></table></div><h3>Familia B · Ventanas históricas</h3><p class="muted">Ocho combinaciones adicionales: dos por ventana de 7, 15, 30 y 60 resultados. Cada ventana usa únicamente el historial anterior del sorteo seleccionado.</p><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>ID</th><th>Estrategia</th><th>R1</th><th>R2</th><th>R3</th><th>R4</th><th>R5</th></tr></thead><tbody>${renderRows(windowRows,10)}</tbody></table></div><p class="muted">Las 18 combinaciones experimentales se guardan en Centro de Aciertos para comparar su rendimiento. El RADAR 5X permanece como análisis independiente.</p></section>`;
 }
 if(!persist()){
  tracked=previousTracked;
  $('#generated').innerHTML='<p class="muted">No se pudieron guardar las combinaciones. No se confirmó el guardado; descarga un respaldo y libera espacio antes de intentarlo de nuevo.</p>';
  return;
 }
 const comboCards=out.map((v,i)=>active.id==='chispazo'?`<div class="combo" style="display:flex;flex-direction:column;align-items:flex-start;gap:8px"><span style="font-size:12px;letter-spacing:1.2px;opacity:.72;font-weight:700">COMBINACIÓN ${String(i+1).padStart(2,'0')}</span><strong style="font-size:1.12em;letter-spacing:1px">${escapeHtml(v)}</strong></div>`:`<div class="combo">${String(i+1).padStart(2,'0')} · ${escapeHtml(v)}</div>`).join('');
 $('#generated').innerHTML=coveragePanel+classified+comboCards+'<p class="muted" style="grid-column:1/-1">Combinaciones guardadas automáticamente en Centro de Aciertos para seguimiento. No son predicciones.</p>';

};
function matchCombo(combo,result){
 if(combo.gameId==='zodiaco'){
  const a=zodiacResultParts(combo.value),b=zodiacResultParts(result);
  if(!a||!b)return {exact:false,matches:0,kind:'número y signo'};
  let positional=0;for(let i=0;i<4;i++)if(a.number[i]===b.number[i])positional++;
  const signMatch=a.sign===b.sign?1:0;
  return {exact:positional===4&&signMatch===1,matches:positional+signMatch,kind:'dígitos en misma posición + signo'};
 }
 if(combo.gameId==='tris'){
  const digits=combo.mode==='3 cifras'?3:combo.mode==='4 cifras'?4:combo.mode==='Pares'?2:5;
  const a=String(combo.value).replace(/\D/g,'').slice(-digits),b=String(result).replace(/\D/g,'').slice(-digits);
  let positional=0;for(let i=0;i<Math.min(a.length,b.length);i++)if(a[i]===b[i])positional++;
  // Comparación sin orden usando frecuencias: los dígitos repetidos cuentan solo
  // tantas veces como aparecen en ambos números, nunca como un conjunto simple.
  const remaining=Array(10).fill(0);
  for(const digit of a)remaining[Number(digit)]++;
  let unordered=0;for(const digit of b){const n=Number(digit);if(remaining[n]>0){unordered++;remaining[n]--}}
  return {exact:a.length===digits&&b.length===digits&&a===b,matches:positional,unorderedMatches:unordered,kind:'posiciones coincidentes'};
 }
 const a=String(combo.value).split(/[ ·,;\s]+/).filter(Boolean),b=String(result).split(/[ ·,;\s]+/).filter(Boolean);
 const au=[...new Set(a)],bu=[...new Set(b)],matches=au.filter(n=>bu.includes(n)).length;
 // En juegos de combinación, el orden no importa, pero los números duplicados nunca deben inflar los aciertos.
 const exact=a.length===b.length&&au.length===a.length&&bu.length===b.length&&matches===a.length;
 return {exact,matches,kind:'números coincidentes'}
}
const NUMERIQ_TIME_ZONE='America/Cancun';
function zonedDateParts(date){
 const parts=new Intl.DateTimeFormat('en-CA',{
  timeZone:NUMERIQ_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 }).formatToParts(date);
 return Object.fromEntries(parts.filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
}
function localDayKey(date){
 const p=zonedDateParts(date);
 return `${p.year}-${p.month}-${p.day}`;
}
function entryDayKey(value){
 const v=String(value||'').trim();
 let m=v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
 if(m)return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
 m=v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
 if(m)return `${m[3]}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`;
 return '';
}
function scheduledDrawMinute(gameId,draw){
 if(gameId==='tris'){
  const n=norm(draw);
  if(n.includes('mediodia'))return 13*60;
  if(n.includes('de las 3'))return 15*60;
  if(n==='extra')return 17*60;
  if(n.includes('de las 7'))return 19*60;
  if(n.includes('clasico'))return 21*60;
 }
 if(gameId==='zodiaco')return 21*60;
 return null;
}
function resultIsAfterCombo(combo,entry){
 const created=new Date(combo.createdAt);
 if(Number.isNaN(created.getTime()))return false;
 const createdDay=localDayKey(created),resultDay=entryDayKey(entry.date);
 if(!resultDay)return false;
 if(resultDay>createdDay)return true;
 if(resultDay<createdDay)return false;
 // En el mismo día solo se evalúa un resultado TRIS si su horario oficial
 // es posterior a la hora local en que se generó la jugada.
 const drawMinute=scheduledDrawMinute(combo.gameId,combo.draw||'');
 if(drawMinute===null)return false;
 const localParts=zonedDateParts(created);
 const createdMinute=Number(localParts.hour)*60+Number(localParts.minute);
 return drawMinute>createdMinute;
}
function updateTrackedHits(){
 // Indexar el historial una sola vez y buscar por día con búsqueda binaria.
 // Evita recorrer miles de resultados y crear Intl.DateTimeFormat por combinación.
 const entriesByKey=new Map();
 const keyFor=(gameId,draw)=>`${gameId}|${draw||''}`;
 for(const c of tracked){
  const key=keyFor(c.gameId,c.draw);
  if(entriesByKey.has(key))continue;
  const entries=allEntriesFor(c.gameId,c.draw||'')
   .filter(e=>e.date&&dateRank(e.date)>0)
   .map((e,index)=>({...e,_rank:dateRank(e.date),_day:entryDayKey(e.date),_index:index}))
   .filter(e=>e._day);
  entries.sort((a,b)=>a._day.localeCompare(b._day)||a._rank-b._rank||a._index-b._index);
  entriesByKey.set(key,entries);
 }
 const checkedAt=new Date().toISOString();
 const dayCache=new Map(),minuteCache=new Map();
 for(const c of tracked){
  const entries=entriesByKey.get(keyFor(c.gameId,c.draw));
  if(!entries?.length){delete c.hit;continue}
  const created=new Date(c.createdAt);
  if(Number.isNaN(created.getTime())){delete c.hit;continue}
  let createdDay=dayCache.get(c.createdAt),createdMinute=minuteCache.get(c.createdAt);
  if(!createdDay){
   const parts=zonedDateParts(created);
   createdDay=`${parts.year}-${parts.month}-${parts.day}`;
   createdMinute=Number(parts.hour)*60+Number(parts.minute);
   dayCache.set(c.createdAt,createdDay);minuteCache.set(c.createdAt,createdMinute);
  }
  // Primer resultado del mismo día o de un día posterior.
  let lo=0,hi=entries.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(entries[mid]._day<createdDay)lo=mid+1;else hi=mid}
  let next=null;
  if(lo<entries.length&&entries[lo]._day===createdDay){
   const drawMinute=scheduledDrawMinute(c.gameId,c.draw||'');
   if(drawMinute!==null&&drawMinute>createdMinute)next=entries[lo];
   else {while(lo<entries.length&&entries[lo]._day===createdDay)lo++;if(lo<entries.length)next=entries[lo]}
  }else if(lo<entries.length)next=entries[lo];
  if(next){
   const m=matchCombo(c,next.value);
   c.hit={...m,date:next.date,result:next.value,exact:m.exact,checkedAt};
  }else delete c.hit;
 }
}
$('#syncTrisBtn')?.addEventListener('click',syncOfficialTris);
$('#importGame').addEventListener('change',()=>{$('#importDrawWrap').hidden=!['tris','chispazo'].includes($('#importGame').value);$('#importDrawLabel').textContent=$('#importGame').value==='chispazo'?'Sorteo Chispazo del archivo':'Sorteo TRIS del archivo';$('#importDraw').innerHTML=($('#importGame').value==='chispazo'?chispazoDraws:trisDraws).map(m=>`<option>${m}</option>`).join('')});
$('#csvFile').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{const rows=parseCSV(await f.text());importRows(rows,f.name,$('#importGame').value,$('#importDraw').value)}catch(err){$('#importStatus').textContent=`No se pudo procesar el CSV: ${err.message}`}e.target.value=''});
$('#clearBtn').onclick=()=>{if(confirm('¿Borrar todos los registros históricos importados guardados en este dispositivo? Las combinaciones guardadas no se borrarán.')){const previousRecords=records;records=[];if(!persist(true)){records=previousRecords;$('#importStatus').textContent='No se pudo borrar el historial porque no fue posible guardar el cambio. Tus datos anteriores se conservaron.';return}$('#importStatus').textContent='Historial importado borrado.'}};
const backupBox=document.createElement('section');backupBox.className='position-panel';backupBox.style.margin='18px auto';backupBox.style.maxWidth='1100px';backupBox.innerHTML='<h3>Respaldo y protección de datos</h3><p class="muted">Descarga una copia de tus historiales y combinaciones antes de actualizar NUMERIQ AI. Restaurar combina los datos del respaldo con los actuales; no borra lo que ya tienes.</p><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button type="button" id="backupExportBtn">Descargar respaldo</button><button type="button" id="backupImportBtn">Elegir respaldo JSON</button><button type="button" id="storageProtectBtn">Proteger almacenamiento</button><button type="button" id="storageCheckBtn">Revisar espacio</button><label for="backupFile" style="display:block;width:100%;font-weight:600;margin-top:8px">O selecciona aquí tu archivo JSON:</label><input type="file" id="backupFile" accept=".json,application/json" style="display:block;max-width:100%;padding:8px;border:1px solid var(--border,#888);border-radius:8px"></div><p id="importStatus" class="muted" aria-live="polite">Aún no se ha seleccionado ningún respaldo.</p><p id="storageHealthStatus" class="muted" aria-live="polite">El almacenamiento del navegador puede tener límites; conserva una copia externa.</p>';
document.body.appendChild(backupBox);
$('#backupExportBtn').addEventListener('click',exportBackup);
$('#backupImportBtn').addEventListener('click',()=>$('#backupFile').click());
$('#storageProtectBtn').addEventListener('click',requestPersistentStorage);
$('#storageCheckBtn').addEventListener('click',checkStorageHealth);
checkStorageHealth();
$('#backupFile').addEventListener('change',async e=>{
 const file=e.target.files&&e.target.files[0],status=$('#importStatus');
 if(!file){if(status)status.textContent='No se seleccionó ningún archivo.';return}
 if(status)status.textContent=`Archivo seleccionado: ${file.name} (${(file.size/1024).toFixed(1)} KB). Validando respaldo…`;
 try{
  if(!/\.json$/i.test(file.name)&&file.type!=='application/json')throw Error('Selecciona el archivo de respaldo .json de NUMERIQ AI.');
  if(file.size>25*1024*1024)throw Error('El archivo supera 25 MB. No se modificó ningún dato.');
  await restoreBackup(file);
 }catch(err){
  if(status)status.textContent='No se pudo restaurar el respaldo: '+(err&&err.message?err.message:String(err));
 }finally{e.target.value=''}
});
// Navegación por apartados: muestra una sola vista para evitar pantallas saturadas.
(function initModuleNavigation(){
 const menu=$('#sideMenu'),toggle=$('#menuToggle'),close=$('#menuClose'),scrim=$('#menuScrim');
 if(!menu||!toggle||!scrim)return;
 function setMenu(open){menu.classList.toggle('open',open);menu.setAttribute('aria-hidden',String(!open));toggle.setAttribute('aria-expanded',String(open));scrim.hidden=!open;document.body.classList.toggle('menu-open',open)}
 function showPage(name){document.querySelectorAll('[data-page]').forEach(el=>el.classList.toggle('page-active',el.dataset.page===name));document.querySelectorAll('[data-go]').forEach(el=>el.classList.toggle('active',el.dataset.go===name));setMenu(false);window.scrollTo({top:0,behavior:'smooth'});if(name==='lab'){renderRadar5xLab();window.renderRadarMelate?.();}}
 toggle.addEventListener('click',()=>setMenu(!menu.classList.contains('open')));
 close?.addEventListener('click',()=>setMenu(false));scrim.addEventListener('click',()=>setMenu(false));
 document.querySelectorAll('[data-go]').forEach(btn=>btn.addEventListener('click',()=>showPage(btn.dataset.go)));
 document.addEventListener('keydown',e=>{if(e.key==='Escape')setMenu(false)});
 showPage('home');
})();

window.addEventListener('numeriq:combos-updated',()=>{try{const latest=JSON.parse(localStorage.getItem(comboKey)||'[]');if(Array.isArray(latest)){tracked=latest;renderCombos();renderStrategyComparator();}}catch(err){console.error('No se pudo mostrar el Centro de Aciertos:',err)}});
renderAll();window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;$('#installBtn').hidden=false});$('#installBtn').onclick=async()=>{if(deferredPrompt){deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null;$('#installBtn').hidden=true}};if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));