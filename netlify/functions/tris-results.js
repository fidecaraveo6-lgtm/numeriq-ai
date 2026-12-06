
// Netlify Function: consulta los resultados TRIS.
const SOURCE = 'https://www.loterianacional.gob.mx/Tris/Resultados';
const ORDER = ['Mediodía', 'De las 3', 'Extra', 'De las 7', 'Clásico'];
const ANCHOR_DRAW = 36968;

function clean(value) {
  return String(value || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ').trim();
}

function drawForNumber(number) {
  const offset = ((Number(number) - ANCHOR_DRAW) % 5 + 5) % 5;
  return ORDER[offset];
}

function parseRows(html) {
  const found = new Map();
  const rows = html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];

  for (const row of rows) {
    const cells = (row.match(/<t[dh]\b[^>]*>[\s\S]*?<\/t[dh]>/gi) || []).map(clean);
    if (cells.length < 3) continue;

    const drawIndex = cells.findIndex(v => /^\d{4,6}$/.test(v));
    const number = drawIndex >= 0 ? cells[drawIndex] : '';
    if (!number || Number(number) < 30000) continue;

    const value = cells.slice(drawIndex + 1)
      .map(v => v.replace(/[\s–—-]/g, ''))
      .find(v => /^\d{5}$/.test(v));

    if (!value) continue;

    const date = cells.find(v => /^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(v)) || '';
    const draw = drawForNumber(number);
    const multiplier = cells.find(v => /^(si|sí|no)$/i.test(v)) || '';

    found.set(number, {
      gameId: 'tris',
      draw,
      drawNo: number,
      value,
      date,
      multiplier
    });
  }

  return [...found.values()]
    .sort((a, b) => Number(a.drawNo) - Number(b.drawNo))
    .slice(-20);
}

exports.handler = async function () {
  const sources = [
    'https://www.loterianacional.gob.mx/Tris/Resultados',
    'https://loterianacional.gob.mx/Tris/Resultados'
  ];
  const failures = [];

  for (const source of sources) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      let response;
      try {
        response = await fetch(source, {
          method: 'GET',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'es-MX,es;q=0.9,en;q=0.7',
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache',
            'Referer': 'https://www.loterianacional.gob.mx/'
          },
          redirect: 'follow',
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeout);
      }

      if (!response.ok) {
        failures.push(`${source}: HTTP ${response.status}`);
        continue;
      }

      const html = await response.text();
      const results = parseRows(html);
      if (!results.length) {
        failures.push(`${source}: la página respondió, pero su formato no permitió leer resultados`);
        continue;
      }

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store'
        },
        body: JSON.stringify({
          ok: true,
          source,
          updatedAt: new Date().toISOString(),
          results
        })
      };
    } catch (error) {
      failures.push(`${source}: ${error.name === 'AbortError' ? 'tiempo de espera agotado' : (error.message || 'error de conexión')}`);
    }
  }

  return {
    statusCode: 502,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    },
    body: JSON.stringify({
      ok: false,
      error: `Lotería Nacional no permitió completar la consulta desde ninguna dirección oficial. ${failures.join(' | ')}. El historial guardado no se modificó.`
    })
  };
};;
