// Resultados oficiales adicionales. Cada juego se valida de forma independiente.
const SOURCES = {
  chispazo: 'https://www.loterianacional.gob.mx/Chispazo/Resultados',
  melate: 'https://www.loterianacional.gob.mx/Melate/Resultados'
};
function textOf(html) {
  return String(html || '')
    .replace(/<script[\\s\\S]*?<\\/script>/gi,' ')
    .replace(/<style[\\s\\S]*?<\\/style>/gi,' ')
    .replace(/<[^>]+>/g,' ')
    .replace(/&nbsp;|&#160;/gi,' ')
    .replace(/&amp;/gi,'&').replace(/&quot;/gi,'"')
    .replace(/&#39;|&apos;/gi,"'")
    .replace(/\\s+/g,' ').trim();
}
function dateValue(s) {
  const m=String(s||'').match(/(\\d{1,2})[/-](\\d{1,2})[/-](\\d{4})/);
  return m ? m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0') : '';
}
function parseChispazo(html) {
  // La página oficial sí publica sorteo, fecha y combinación, pero sus filas
  // históricas no identifican de forma inequívoca el horario de cada sorteo.
  // No deducir "3 de la tarde" o "9 de la noche" por orden/paridad del folio.
  const rows=html.match(/<tr\\b[^>]*>[\\s\\S]*?<\\/tr>/gi)||[];
  const out=[];
  for(const row of rows) {
    const cells=(row.match(/<t[dh]\\b[^>]*>[\\s\\S]*?<\\/t[dh]>/gi)||[]).map(textOf);
    if(cells.length<3) continue;
    const joined=cells.join(' ').toLowerCase();
    const draw=/9\\s*(de la noche|pm)|de las nueve/.test(joined)?'De las 9 de la noche':
      /3\\s*(de la tarde|pm)|de las tres/.test(joined)?'De las 3 de la tarde':'';
    if(!draw) continue;
    const drawNo=cells.find(x=>/^\\d{4,6}$/.test(x));
    const value=cells.map(x=>x.match(/(?:^|\\s)(\\d{1,2}(?:\\s+\\d{1,2}){4})(?:\\s|$)/)?.[1]).find(Boolean);
    if(!drawNo||!value) continue;
    const nums=value.trim().split(/\\s+/).map(Number);
    if(nums.length!==5||nums.some(n=>!Number.isInteger(n)||n<1||n>28)||new Set(nums).size!==5) continue;
    const date=cells.map(dateValue).find(Boolean)||'';
    if(!date) continue;
    out.push({gameId:'chispazo',draw,drawNo,value:nums.map(n=>String(n).padStart(2,'0')).join(' · '),date});
  }
  const unique=new Map();
  for(const x of out) {
    const key=x.draw+'|'+x.drawNo, prior=unique.get(key);
    if(prior&&(prior.value!==x.value||prior.date!==x.date)) throw new Error('Chispazo: sorteo duplicado con valores contradictorios.');
    unique.set(key,x);
  }
  if(!unique.size) throw new Error('Chispazo: la fuente oficial muestra resultados, pero no etiqueta el horario por fila. Se omitió la importación para no mezclar los sorteos de las 3 y las 9.');
  return [...unique.values()];
}
function headingSections(html) {
  const re=/<h([1-6])\\b[^>]*>([\\s\\S]*?)<\\/h\\1>/gi, heads=[];
  let m;
  while((m=re.exec(html))) heads.push({level:Number(m[1]),label:textOf(m[2]).toLowerCase(),start:m.index,end:re.lastIndex});
  return heads.map((h,i)=>({label:h.label,html:html.slice(h.end,heads.slice(i+1).find(n=>n.level<=h.level)?.start||html.length)}));
}
function parseMelate(html) {
  const out=[], sections=headingSections(html);
  const targets=[['melate','melate'],['revancha','revancha'],['revanchita','revanchita']];
  for(const [label,gameId] of targets) {
    // Buscar el encabezado de sección exacto; no usar la primera aparición del
    // nombre en el menú de navegación, porque no contiene el resultado.
    const section=sections.find(s=>s.label.replace(/[^a-z]/g,'')===label);
    if(!section) continue;
    const chunk=textOf(section.html);
    const no=(chunk.match(/Sorteo\\s*:?[ \\n]*(\\d{3,6})/i)||[])[1];
    const date=dateValue((chunk.match(/Fecha\\s*:?[ \\n]*(\\d{1,2}[/-]\\d{1,2}[/-]\\d{4})/i)||[])[1]);
    const match=chunk.match(/Combinaci[oó]n ganadora\\s*((?:0?[1-9]|[1-5]\\d)(?:\\s+(?:0?[1-9]|[1-5]\\d)){5})(?:\\s*[-–]\\s*((?:0?[1-9]|[1-5]\\d)))?/i);
    if(!no||!date||!match) continue;
    const nums=match[1].trim().split(/\\s+/).map(Number);
    if(nums.length!==6||nums.some(n=>!Number.isInteger(n)||n<1||n>56)||new Set(nums).size!==6) continue;
    const additional=match[2]?Number(match[2]):'';
    if(additional!==''&&(!Number.isInteger(additional)||additional<1||additional>56)) continue;
    out.push({gameId,draw:'',drawNo:String(no),value:nums.map(n=>String(n).padStart(2,'0')).join(' · '),additional:String(additional),date});
  }
  if(!out.length) throw new Error('Melate: no se localizaron secciones oficiales completas (sorteo, fecha y combinación); no se importaron datos.');
  return out;
}
async function get(url) {
  const r=await fetch(url,{headers:{'User-Agent':'NUMERIQ-AI/2.7','Accept':'text/html'},redirect:'follow'});
  if(!r.ok) throw new Error('La fuente respondió '+r.status);
  return r.text();
}
exports.handler=async function() {
  const results=[],errors={};
  for(const [key,url] of Object.entries(SOURCES)) {
    try {
      const html=await get(url);
      const parsed=key==='chispazo'?parseChispazo(html):parseMelate(html);
      results.push(...parsed);
    } catch(e) { errors[key]=e.message||'Error de lectura'; }
  }
  return {statusCode:200,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'},body:JSON.stringify({ok:true,source:SOURCES,updatedAt:new Date().toISOString(),results,errors})};
};
