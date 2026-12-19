// Netlify Function: consulta los resultados TRIS desde las etiquetas oficiales.
const SOURCE = 'https://www.loterianacional.gob.mx/Tris/Resultados';

function clean(value) {
  return String(value || '')
    .replace(/<script[\\s\\S]*?<\\/script>/gi, ' ')
    .replace(/<style[\\s\\S]*?<\\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/\\s+/g, ' ').trim();
}

function normalize(value) {
  return clean(value).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();
}

function drawFromLabel(label) {
  const value = normalize(label);
  if (/^medio dia$/.test(value)) return 'Mediodía';
  if (/^de las tres$/.test(value)) return 'De las 3';
  if (/^extra$/.test(value)) return 'Extra';
  if (/^de las siete$/.test(value)) return 'De las 7';
  if (/^clasico$/.test(value)) return 'Clásico';
  return '';
}

function parseRows(html) {
  const found = new Map();
  const pageDate = (clean(html).match(/Fecha\\s+(\\d{1,2}[/-]\\d{1,2}[/-]\\d{4})/i) || [])[1] || '';
  const rows = html.match(/<tr\\b[^>]*>[\\s\\S]*?<\\/tr>/gi) || [];

  for (const row of rows) {
    const cells = (row.match(/<t[dh]\\b[^>]*>[\\s\\S]*?<\\/t[dh]>/gi) || []).map(clean);
    if (cells.length < 3) continue;

    // El portal muestra el tipo de sorteo explícitamente en la tabla de resultados
    // del día. No inferimos el sorteo a partir del número de concurso.
    const drawIndex = cells.findIndex(cell => !!drawFromLabel(cell));
    if (drawIndex < 0) continue;

    const number = cells.find(cell => /^\\d{4,6}$/.test(cell));
    const value = cells.map(cell => cell.replace(/[\\s–—-]/g, '')).find(cell => /^\\d{5}$/.test(cell));
    if (!number || !value) continue;

    const date = cells.find(cell => /^\\d{1,2}[/-]\\d{1,2}[/-]\\d{4}$/.test(cell)) || pageDate;
    const multiplier = cells.find(cell => /^(si|sí|no)$/i.test(cell)) || '';
    const draw = drawFromLabel(cells[drawIndex]);

    const item = { gameId: 'tris', draw, drawNo: number, value, date, multiplier };
    const prior = found.get(number);
    if (prior && (prior.draw !== draw || prior.value !== value)) {
      throw new Error(`La fuente oficial devolvió datos contradictorios para el sorteo ${number}.`);
    }
    found.set(number, item);
  }

  return [...found.values()].sort((a, b) => Number(a.drawNo) - Number(b.drawNo));
}

exports.handler = async function () {
  try {
    const response = await fetch(SOURCE, {
      headers: {
        'User-Agent': 'NUMERIQ-AI/2.6 integration (official results sync)',
        'Accept': 'text/html'
      },
      redirect: 'follow'
    });

    if (!response.ok) throw new Error(`Lotería Nacional respondió ${response.status}`);

    const html = await response.text();
    const results = parseRows(html);
    if (!results.length) {
      throw new Error('No se encontraron filas con número, combinación y tipo de sorteo explícito. No se infirió ningún sorteo.');
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      },
      body: JSON.stringify({
        ok: true,
        source: SOURCE,
        updatedAt: new Date().toISOString(),
        results
      })
    };
  } catch (error) {
    return {
      statusCode: 502,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      },
      body: JSON.stringify({
        ok: false,
        error: error.message || 'No fue posible consultar la fuente oficial.'
      })
    };
  }
};
