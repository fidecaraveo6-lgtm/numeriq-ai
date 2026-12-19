// Resultados oficiales adicionales. Cada bloque se valida de forma independiente.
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
  const rows=html.match(/<tr\\b[^>]*>[\\s\\S]*?<\\/tr>/gi)||[];
  const out=[];
  for(const row of rows) {
    const cells=(row.match(/<t[dh]\\b[^>]*>[\\s\\S]*?<\\/t[dh]>/gi)||[]).map(textOf);
    if(cells.length<3) continue;
    const drawNo=cells.find(x=>/^\\d{4,6}$/.test(x));
    const value=cells.map(x=>x.match(/(?:^|\\s)(\\d{1,2}(?:\\s+\\d{1,2}){4})(?:\\s|$)/)?.[1]).find(Boolean);
    if(!drawNo||!value) continue;
    const nums=value.trim().split(/\\s+/).map(Number);
    if(nums.length!==5||nums.some(n=>!Number.isInteger(n)||n<1||n>28)||new Set(nums).size!==5) continue;
    const date=cells.map(dateValue).find(Boolean)||'';
    const joined=cells.join(' ').toLowerCase();
    const draw=/clasico/.test(joined)?'De las 9 de la noche':/de las tres|de las 3/.test(joined)?'De las 3 de la tarde':'';\n    if(!draw) continue;
    out.push({gameId:'chispazo',draw,drawNo,value:nums.map(n=>String(n).padStart(2,'0')).join(' · '),date});
  }
  const unique=new Map();
  for(const x of out) {
    const prior=unique.get(x.drawNo);
    if(prior&&(prior.value!==x.value||prior.draw!==x.draw)) throw new Error('Chispazo: sorteo duplicado con valores contradictorios.');
    unique.set(x.drawNo,x);
  }
  return [...unique.values()];
}
function parseMelate(html) {
  const source=textOf(html), out=[];
  for(const game of ['melate','revancha','revanchita']) {
    const label=game==='melate'?'Melate':game==='revancha'?'Revancha':'Revanchita';
    const start=source.toLowerCase().indexOf(label.toLowerCase());
    if(start<0) continue;
    const chunk=source.slice(start,start+1800);
    const no=(chunk.match(/Sorteo\\s*:?\\s*(\\d{3,6})/i)||[])[1];
    const date=dateValue((chunk.match(/Fecha\\s*:?\\s*(\\d{1,2}[/-]\\d{1,2}[/-]\\d{4})/i)||[])[1]);
    const match=chunk.match(/Combinaci[oó]n ganadora\\s*([0-5]?\\d(?:\\s+[0-5]?\\d){5})(?:\\s*[-–]\\s*([0-5]?\\d))?/i);
    if(!no||!match) continue;
    const nums=match[1].trim().split(/\\s+/).map(Number);
    if(nums.length!==6||nums.some(n=>!Number.isInteger(n)||n<1||n>56)||new Set(nums).size!==6) continue;
    out.push({gameId:game,draw:'',drawNo:no,value:nums.map(n=>String(n).padStart(2,'0')).join(' · '),additional:match[2]||'',date});
  }
  return out;
}
async function get(url) {
  const r=await fetch(url,{headers:{'User-Agent':'NUMERIQ-AI/2.6','Accept':'text/html'},redirect:'follow'});
  if(!r.ok) throw new Error('La fuente respondió '+r.status);
  return r.text();
}
exports.handler=async function() {
  const results=[],errors={};
  for(const [key,url] of Object.entries(SOURCES)) {
    try {
      const html=await get(url);
      const parsed=key==='chispazo'?parseChispazo(html):parseMelate(html);
      if(!parsed.length) throw new Error('La página oficial no devolvió filas que superen la validación; no se importó ningún dato.');
      results.push(...parsed);
    } catch(e) { errors[key]=e.message||'Error de lectura'; }
  }
  return {statusCode:200,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'},body:JSON.stringify({ok:true,source:SOURCES,updatedAt:new Date().toISOString(),results,errors})};
};
