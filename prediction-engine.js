/* NUMERIQ AI — Motor predictivo experimental aislado.
 * Solo sustituye funciones de generación estadística; no modifica datos, vistas,
 * navegación, Pirámide ni los módulos Radar 5X.
 * Ningún modelo puede garantizar resultados en sorteos aleatorios.
 */
(function () {
  'use strict';
  const VERSION = '2.5.2-engine.1';
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const cleanRows = (history, digits) => (Array.isArray(history) ? history : [])
    .map(v => String(v == null ? '' : v).replace(/\\D/g, ''))
    .filter(v => v.length === digits);

  function buildTrisModel(history, digits, windowSize) {
    const rows = cleanRows(history, 5).slice(-clamp(Number(windowSize) || 60, 10, 240));
    const start = 5 - digits;
    const positionCounts = Array.from({ length: digits }, () => Array(10).fill(1.5));
    const transitionCounts = Array.from({ length: Math.max(0, digits - 1) }, () =>
      Array.from({ length: 10 }, () => Array(10).fill(0.8)));
    const pairCounts = Array.from({ length: Math.max(0, digits - 1) }, () =>
      Array.from({ length: 10 }, () => Array(10).fill(0.35)));
    const pairTotals = Array.from({ length: Math.max(0, digits - 1) }, () => 0);
    rows.forEach((row, index) => {
      const age = rows.length - 1 - index;
      const recency = Math.pow(0.975, age);
      for (let p = 0; p < digits; p++) {
        const d = Number(row[start + p]);
        positionCounts[p][d] += recency;
        if (p > 0) {
          const prev = Number(row[start + p - 1]);
          transitionCounts[p - 1][prev][d] += recency;
          pairCounts[p - 1][prev][d] += 1;
          pairTotals[p - 1] += 1;
        }
      }
    });
    const positionProb = positionCounts.map(counts => {
      const total = counts.reduce((a, b) => a + b, 0);
      return counts.map(v => v / total);
    });
    const transitions = transitionCounts.map((matrix, p) => matrix.map((row, prev) => {
      const total = row.reduce((a, b) => a + b, 0);
      return row.map((v, d) => {
        const conditional = v / total;
        const independent = positionProb[p + 1][d];
        // Shrink noisy conditional estimates toward the positional baseline.
        const support = total / (total + 12);
        return support * conditional + (1 - support) * independent;
      });
    }));
    return { rows, positionProb, transitions, pairCounts, pairTotals };
  }

  function rankTris(history, digits, windowSize) {
    const model = buildTrisModel(history, digits, windowSize);
    const beamWidth = 600;
    let beam = [{ value: '', score: 0 }];
    for (let p = 0; p < digits; p++) {
      const expanded = [];
      for (const item of beam) {
        for (let d = 0; d < 10; d++) {
          const base = Math.log(model.positionProb[p][d]);
          const transition = p === 0 ? 0 : Math.log(model.transitions[p - 1][Number(item.value[p - 1])][d]);
          // Positional evidence dominates; transition evidence is deliberately regularized.
          const score = item.score + base + (p === 0 ? 0 : 0.28 * transition);
          expanded.push({ value: item.value + d, score });
        }
      }
      expanded.sort((a, b) => b.score - a.score || a.value.localeCompare(b.value));
      beam = expanded.slice(0, beamWidth);
    }
    return beam;
  }

  function trisCandidatesFromHistory(history, count, digits, windowSize) {
    const d = clamp(Number(digits) || 5, 1, 5);
    const limit = clamp(Number(count) || 1, 1, 100);
    const ranked = rankTris(history, d, windowSize || 60);
    return ranked.slice(0, limit).map(x => x.value);
  }

  function numberWeights(gameId, draw, max) {
    const entries = typeof window.allEntriesFor === 'function'
      ? window.allEntriesFor(gameId, draw) : [];
    const valid = entries.map((entry, index) => {
      const date = entry && entry.date ? String(entry.date).slice(0, 10) : '';
      const value = String(entry && entry.value != null ? entry.value : '');
      return { date, value, index };
    }).sort((a, b) => {
      if (a.date && b.date && typeof window.dateRank === 'function') return window.dateRank(a.date) - window.dateRank(b.date);
      return a.index - b.index;
    });
    const counts = Array(max).fill(1);
    const recent = Array(max).fill(0);
    const tail = valid.slice(-60);
    valid.forEach(row => {
      row.value.split(/[ ·,;\\s]+/).forEach(token => {
        const n = Number(token);
        if (Number.isInteger(n) && n >= 1 && n <= max) counts[n - 1] += 1;
      });
    });
    tail.forEach((row, i) => {
      const decay = Math.pow(0.965, tail.length - 1 - i);
      row.value.split(/[ ·,;\\s]+/).forEach(token => {
        const n = Number(token);
        if (Number.isInteger(n) && n >= 1 && n <= max) recent[n - 1] += decay;
      });
    });
    const longTotal = counts.reduce((a, b) => a + b, 0);
    const recentTotal = recent.reduce((a, b) => a + b, 0);
    return counts.map((value, i) => {
      const longRate = value / longTotal;
      const recentRate = recentTotal ? (recent[i] + 0.5) / (recentTotal + max * 0.5) : 1 / max;
      // Keep a strong uniform prior so small historical fluctuations do not dominate.
      return 0.55 + max * (0.25 * longRate + 0.20 * recentRate);
    });
  }

  window.trisCandidatesFromHistory = trisCandidatesFromHistory;
  window.trisBestFromHistory = function (history, windowSize) {
    return trisCandidatesFromHistory(history, 1, 5, windowSize || 60)[0] || '00000';
  };
  window.numberWeights = numberWeights;
  window.NUMERIQ_PREDICTION_ENGINE_VERSION = VERSION;
  window.dispatchEvent(new CustomEvent('numeriq:prediction-engine-ready', { detail: { version: VERSION } }));
})();