// ═══════════════════════════════════════════════
// Screener.in YoY Enhancer v3 — content.js
// ═══════════════════════════════════════════════

// Guard: only run once per page load
if (window.__yoyEnhancerLoaded) { throw new Error('YoY: already loaded'); }
window.__yoyEnhancerLoaded = true;

const YOY_CLASS = 'yoy-indicator';
const POPUP_ID  = 'yoy-chart-popup';
const PANEL_ID  = 'yoy-side-panel';

// ── metric lists ────────────────────────────────
const KEY_METRICS = [
  'sales','revenue','net sales','total revenue','turnover',
  'net profit','pat','profit after tax','profit / loss',
  'operating profit','ebitda','ebit','pbdt','pbt',
  'total expenses','expenses','total expenditure',
  'eps','earnings per share','diluted eps',
  'total assets','total liabilities',
  'borrowings','total debt','debt','long term borrowing',
  'cash','cash flow from operations','net cash',
  'equity',"shareholders' equity",'total equity','net worth',
  'dividend','tax','income tax','depreciation',
  'interest','finance costs','finance cost',
  'roce','roe','return on equity','return on capital',
  'current assets','current liabilities','book value',
  'inventory','receivables','payables','promoter holding',
];

const INVERSE_KEYS = [
  'liabilities','total liabilities','borrowings','debt','total debt',
  'long term borrowing','short term borrowing',
  'expenses','total expenses','expenditure','total expenditure',
  'finance costs','finance cost','interest',
  'tax','income tax','payables','creditors',
];

const METRIC_GROUPS = {
  'Profitability': ['sales','revenue','net sales','net profit','pat','profit after tax','operating profit','ebitda','ebit','pbdt','pbt','eps','earnings per share','diluted eps','dividend'],
  'Solvency':      ['borrowings','total debt','debt','long term borrowing','interest','finance costs','finance cost'],
  'Cash Flow':     ['cash flow from operations','net cash'],
  'Efficiency':    ['roce','roe','return on equity','return on capital','inventory','receivables','payables'],
  'Balance Sheet': ['total assets','total liabilities','equity',"shareholders' equity",'total equity','net worth','current assets','current liabilities','book value'],
};

const TIME_RE = /\b(20\d{2}|19\d{2}|FY\s*\d{2,4}|Mar|Jun|Sep|Dec|TTM|LTM|Q\d)\b/i;

// ── global state ─────────────────────────────────
let tableData  = [];
let heatmapOn  = true;  // on by default
let chartRd    = null; // currently displayed chart's row data

// ── utilities ────────────────────────────────────
const parseNum = s => {
  if (!s) return null;
  const c = s.replace(/,/g,'').replace(/[()]/g,'').trim();
  if (!c || c==='—' || c==='-' || c==='N/A') return null;
  const n = parseFloat(c);
  return isNaN(n) ? null : n;
};

const cellText = cell => {
  let t = '';
  for (const n of cell.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) t += n.textContent;
    else if (n.nodeType === Node.ELEMENT_NODE
          && !n.classList.contains(YOY_CLASS)
          && !n.classList.contains('yoy-streak')) t += n.textContent;
  }
  return t.trim();
};

const fmtN = v => {
  if (v === null) return '—';
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v/1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${(v/1e3).toFixed(1)}K`;
  return v.toFixed(1);
};

// ── detection ────────────────────────────────────
const hasTimeCols = tbl => {
  let n = 0;
  tbl.querySelectorAll('thead th, thead td').forEach(h => { if (TIME_RE.test(h.textContent)) n++; });
  return n >= 2;
};

const isKeyMetric = row => {
  const c = row.querySelector('td,th');
  if (!c) return false;
  const l = c.textContent.toLowerCase().trim();
  return KEY_METRICS.some(m => l.includes(m));
};

const isInverse = label => {
  const l = label.toLowerCase().trim();
  return INVERSE_KEYS.some(m => l.includes(m));
};

const yearLabels = tbl =>
  Array.from(tbl.querySelectorAll('thead th, thead td')).map(h => h.textContent.trim());

const getMetricGroup = label => {
  const l = label.toLowerCase().trim();
  for (const [group, kws] of Object.entries(METRIC_GROUPS)) {
    if (kws.some(k => l.includes(k))) return group;
  }
  return 'Other';
};

// ── YoY computation ───────────────────────────────
const computeYoY = (cur, prev, inv) => {
  if (prev === 0) return { text:'New', cls:'yoy-muted', emoji:'' };
  if (prev < 0 && cur > 0) return inv
    ? { text:'Reversal',   cls:'yoy-neg',    emoji:'🔴' }
    : { text:'Turnaround', cls:'yoy-turn',   emoji:'🟢' };
  if (prev > 0 && cur < 0) return inv
    ? { text:'Turnaround', cls:'yoy-turn',   emoji:'🟢' }
    : { text:'Reversal',   cls:'yoy-neg',    emoji:'🔴' };
  const pct = ((cur - prev) / Math.abs(prev)) * 100;
  const txt  = `${pct>0?'+':''}${pct.toFixed(1)}%`;
  if (!inv) {
    if (pct > 15)  return { text:txt, cls:'yoy-hi-pos', emoji:'🟢' };
    if (pct > 0)   return { text:txt, cls:'yoy-pos',    emoji:'' };
    if (pct < -15) return { text:txt, cls:'yoy-hi-neg', emoji:'🔴' };
    if (pct < 0)   return { text:txt, cls:'yoy-neg',    emoji:'🔴' };
  } else {
    if (pct > 15)  return { text:txt, cls:'yoy-hi-neg', emoji:'🔴' };
    if (pct > 0)   return { text:txt, cls:'yoy-neg',    emoji:'🔴' };
    if (pct < -15) return { text:txt, cls:'yoy-hi-pos', emoji:'🟢' };
    if (pct < 0)   return { text:txt, cls:'yoy-pos',    emoji:'' };
  }
  return { text:txt, cls:'yoy-muted', emoji:'' };
};

// ── streak computation ────────────────────────────
const computeStreak = (values, inv) => {
  const valid = values.filter(v => v !== null);
  if (valid.length < 2) return null;
  let streak = 0;
  for (let i = valid.length - 1; i > 0; i--) {
    const improving = inv ? valid[i] < valid[i-1] : valid[i] > valid[i-1];
    if (improving) streak++;
    else break;
  }
  return streak >= 2 ? { count: streak, dir: inv ? '↓' : '↑' } : null;
};

// ── heatmap ──────────────────────────────────────
const applyHeatmap = row => {
  const cells = [...row.querySelectorAll('td')];
  if (cells.length < 3) return;
  const nums = cells.slice(1).map(c => parseNum(cellText(c)));
  const valid = nums.filter(v => v !== null);
  if (valid.length < 2) return;
  const mn = Math.min(...valid), mx = Math.max(...valid), rng = mx - mn || 1;
  const inv = isInverse(cells[0].textContent);
  cells.slice(1).forEach((cell, i) => {
    const v = nums[i];
    if (v === null) { cell.style.backgroundColor = ''; return; }
    const t = (v - mn) / rng;
    const good = inv ? 1 - t : t;
    const intensity = Math.abs(good - 0.5) * 2;
    if (good > 0.6)      cell.style.backgroundColor = `rgba(46,125,50,${0.07 + intensity * 0.2})`;
    else if (good < 0.4) cell.style.backgroundColor = `rgba(198,40,40,${0.07 + intensity * 0.2})`;
    else                 cell.style.backgroundColor = '';
  });
};

const clearHeatmap = row => {
  [...row.querySelectorAll('td')].slice(1).forEach(c => { c.style.backgroundColor = ''; });
};

const toggleHeatmap = () => {
  heatmapOn = !heatmapOn;
  document.querySelectorAll('table.data-table tbody tr, table.ranges-table tbody tr').forEach(row => {
    if (!isKeyMetric(row)) return;
    heatmapOn ? applyHeatmap(row) : clearHeatmap(row);
  });
  const btn = document.getElementById('yoy-heatmap-btn');
  if (btn) btn.classList.toggle('active', heatmapOn);
};

// ── row processing ───────────────────────────────
const processRow = row => {
  const cells = [...row.querySelectorAll('td')];
  if (cells.length < 3) return;
  const inv = isInverse(cells[0].textContent);

  // Streak badge on label cell
  if (!cells[0].querySelector('.yoy-streak')) {
    const values = cells.slice(1).map(c => parseNum(cellText(c)));
    const sk = computeStreak(values, inv);
    if (sk) {
      const badge = document.createElement('span');
      badge.className = `yoy-streak ${sk.dir === '↑' ? 'yoy-streak-pos' : 'yoy-streak-neg'}`;
      badge.textContent = `${sk.dir}${sk.count}y`;
      badge.title = `${sk.count} consecutive years of improvement`;
      cells[0].appendChild(badge);
    }
  }

  for (let i = 2; i < cells.length; i++) {
    const cur = cells[i], prv = cells[i-1];
    if (cur.querySelector(`.${YOY_CLASS}`)) continue;
    const cv = parseNum(cellText(cur)), pv = parseNum(cellText(prv));
    if (cv === null || pv === null) continue;
    const {text, cls, emoji} = computeYoY(cv, pv, inv);
    const sp = document.createElement('span');
    sp.className = `${YOY_CLASS} ${cls}`;
    sp.title = inv ? 'YoY (lower is better)' : 'YoY vs previous year';
    sp.innerHTML = `${emoji ? `<span class="yoy-em">${emoji}</span>` : ''}(${text})`;
    cur.appendChild(sp);
  }

  if (heatmapOn) applyHeatmap(row);
};

// ── data extraction ───────────────────────────────
const extractRow = (row, yrs) => {
  const cells = [...row.querySelectorAll('td')];
  if (cells.length < 2) return null;
  const label = cells[0].textContent.trim()
    .replace(/[↑↓]\d+y/g, '').replace(/\s+/g,' ').trim();
  return {
    label,
    years:  yrs.slice(1),
    values: cells.slice(1).map(c => parseNum(cellText(c))),
    inv:    isInverse(cells[0].textContent),
    group:  getMetricGroup(cells[0].textContent),
  };
};

// ── score card ───────────────────────────────────
const computeScore = () => {
  if (!tableData.length) return null;
  let score = 0, max = 0;
  const find = (...keys) => tableData.find(d => keys.some(k => d.label.toLowerCase().includes(k)));

  const cagr = d => {
    if (!d) return null;
    const v = d.values.filter(x => x !== null);
    if (v.length < 3 || v[0] <= 0) return null;
    return (Math.pow(v[v.length-1] / v[0], 1 / (v.length-1)) - 1) * 100;
  };

  const isGrowing = d => {
    if (!d) return null;
    const v = d.values.filter(x => x !== null);
    if (v.length < 2) return null;
    return v[v.length-1] > v[0] * 1.05;
  };

  // Revenue growth (0-2)
  const rev = find('sales', 'revenue', 'net sales', 'turnover');
  if (rev) {
    max += 2;
    const c = cagr(rev);
    score += c !== null ? (c > 15 ? 2 : c > 5 ? 1 : 0) : 0;
  }

  // Profit growth (0-2)
  const prof = find('net profit', 'pat', 'profit after tax');
  if (prof) {
    max += 2;
    score += isGrowing(prof) ? 2 : 0;
  }

  // Debt trend (0-2)
  const debt = find('borrowings', 'total debt');
  if (debt) {
    max += 2;
    const v = debt.values.filter(x => x !== null);
    if (v.length >= 3) {
      const ratio = v[v.length-1] / (Math.abs(v[0]) || 1);
      score += ratio < 0.95 ? 2 : ratio < 1.1 ? 1 : 0;
    }
  }

  // Cash flow quality (0-2) — OCF vs Net Profit
  const ocf  = find('cash flow from operations', 'net cash from operations');
  if (ocf && prof) {
    max += 2;
    const minLen = Math.min(ocf.values.length, prof.values.length);
    let good = 0, total = 0;
    for (let i = 0; i < minLen; i++) {
      const o = ocf.values[i], n = prof.values[i];
      if (o === null || n === null || n <= 0) continue;
      total++;
      if (o > n * 0.7) good++;
    }
    score += total > 0 ? (good / total >= 0.6 ? 2 : good / total >= 0.4 ? 1 : 0) : 0;
  }

  // Return ratio quality (0-2)
  const ret = find('roce', 'roe', 'return on');
  if (ret) {
    max += 2;
    const v = ret.values.filter(x => x !== null);
    if (v.length) score += v[v.length-1] > 20 ? 2 : v[v.length-1] > 12 ? 1 : 0;
  }

  if (max === 0) return null;
  const pct   = score / max;
  const label = pct >= 0.75 ? 'Strong' : pct >= 0.45 ? 'Moderate' : 'Weak';
  const col   = pct >= 0.75 ? '#4ade80' : pct >= 0.45 ? '#fbbf24' : '#f87171';
  return { score, max, pct, label, col };
};

// ── red flags ─────────────────────────────────────
const computeRedFlags = () => {
  const flags = [];
  const find = (...keys) => tableData.find(d => keys.some(k => d.label.toLowerCase().includes(k)));

  // Earnings quality — OCF vs Net Profit
  const ocf  = find('cash flow from operations', 'net cash from operations');
  const prof = find('net profit', 'pat', 'profit after tax');
  if (ocf && prof) {
    const minLen = Math.min(ocf.values.length, prof.values.length);
    let poor = 0, total = 0;
    for (let i = 0; i < minLen; i++) {
      const o = ocf.values[i], n = prof.values[i];
      if (o === null || n === null || n <= 0) continue;
      total++;
      if (o < n * 0.7) poor++;
    }
    if (total > 0 && poor / total >= 0.5)
      flags.push(`OCF < Net Profit in ${poor}/${total} yrs — accrual risk`);
  }

  // Debt growing faster than revenue
  const debt = find('borrowings', 'total debt');
  const rev  = find('sales', 'revenue', 'net sales', 'turnover');
  if (debt && rev) {
    const dv = debt.values.filter(x => x !== null);
    const rv = rev.values.filter(x => x !== null);
    if (dv.length >= 3 && rv.length >= 3 && dv[0] > 0 && rv[0] > 0) {
      const dG = dv[dv.length-1] / dv[0];
      const rG = rv[rv.length-1] / rv[0];
      if (dG > 1.5 && dG > rG * 1.3) flags.push('Debt growing faster than revenue');
    }
  }

  // Negative operating cash flow streak
  if (ocf) {
    const recent = ocf.values.filter(x => x !== null).slice(-3);
    if (recent.length >= 2 && recent.every(v => v < 0))
      flags.push('Negative operating cash flow — cash burn');
  }

  return flags;
};

// ── main processor ───────────────────────────────
const processTables = () => {
  tableData = [];
  document.querySelectorAll('table.data-table, table.ranges-table').forEach(tbl => {
    if (!hasTimeCols(tbl)) return;
    const yrs = yearLabels(tbl);
    tbl.querySelectorAll('tbody tr').forEach(row => {
      if (!isKeyMetric(row)) return;
      processRow(row);
      const rd = extractRow(row, yrs);
      if (rd) tableData.push(rd);
    });
  });
  updatePanel();
};

// ═══════════════════════════════════════════════
// CHART — dual-axis with crosshair
// ═══════════════════════════════════════════════
let hideTimer = null; // kept for backward-compat; unused after popup removal

const drawChart = (canvas, rd) => {
  const { years, values, label, inv } = rd;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const P = { t:38, r:64, b:46, l:66 };
  const cW = W-P.l-P.r, cH = H-P.t-P.b;

  ctx.clearRect(0,0,W,H);
  ctx.fillStyle = '#0d1117'; ctx.fillRect(0,0,W,H);

  const pairs = years.map((y,i) => ({y, v:values[i]})).filter(p => p.v !== null);
  if (pairs.length < 2) {
    ctx.fillStyle='#888'; ctx.font='13px system-ui'; ctx.textAlign='center';
    ctx.fillText('Not enough data', W/2, H/2); return;
  }

  const yoys = pairs.map((p,i) =>
    i===0 || pairs[i-1].v===0 ? null : ((p.v-pairs[i-1].v)/Math.abs(pairs[i-1].v))*100
  );

  const vals = pairs.map(p => p.v);
  const minV = Math.min(...vals), maxV = Math.max(...vals);
  const vR = maxV-minV || Math.abs(maxV)||1;
  const pad = vR*0.12;

  const toX  = i => P.l + (i/(pairs.length-1))*cW;
  const toYL = v => P.t + cH - ((v-(minV-pad))/(vR+2*pad))*cH;

  const yoyValid = yoys.filter(v => v!==null);
  const maxY = yoyValid.length ? Math.max(...yoyValid.map(Math.abs), 5) : 30;
  const toYR = pct => P.t + cH/2 - (pct/maxY)*(cH/2);

  // Build year→pairsIndex map for crosshair
  const yearToPairsIdx = {};
  pairs.forEach((p,i) => { yearToPairsIdx[p.y] = i; });
  canvas._meta = { pairs, P, cW, cH, toX, toYL, yoys, toYR, W, H, yearToPairsIdx, origYears: years };

  // Grid
  for (let i=0; i<=4; i++) {
    const y = P.t+(i/4)*cH, v = (maxV+pad)-(i/4)*(vR+2*pad);
    ctx.strokeStyle='rgba(255,255,255,0.06)'; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(P.l,y); ctx.lineTo(W-P.r,y); ctx.stroke();
    ctx.fillStyle='rgba(180,200,255,0.5)'; ctx.font='10px system-ui'; ctx.textAlign='right';
    ctx.fillText(fmtN(v), P.l-6, y+3.5);
  }

  // Zero line (YoY axis)
  const z = toYR(0);
  ctx.setLineDash([4,4]); ctx.strokeStyle='rgba(255,255,255,0.18)'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(P.l,z); ctx.lineTo(W-P.r,z); ctx.stroke();
  ctx.setLineDash([]);

  // YoY bars
  const bW = Math.max(6, Math.min(20, cW/pairs.length*0.45));
  const posC = inv ? 'rgba(239,83,80,0.65)' : 'rgba(102,187,106,0.65)';
  const negC = inv ? 'rgba(102,187,106,0.65)' : 'rgba(239,83,80,0.65)';
  yoys.forEach((pct,i) => {
    if (pct===null) return;
    const x=toX(i), y1=toYR(pct);
    ctx.fillStyle = pct>=0 ? posC : negC;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x-bW/2,Math.min(z,y1),bW,Math.max(2,Math.abs(y1-z)),2)
                  : ctx.rect(x-bW/2,Math.min(z,y1),bW,Math.max(2,Math.abs(y1-z)));
    ctx.fill();
  });

  // Gradient area fill
  const gr = ctx.createLinearGradient(0,P.t,0,P.t+cH);
  gr.addColorStop(0,'rgba(100,181,246,0.28)'); gr.addColorStop(1,'rgba(100,181,246,0)');
  ctx.beginPath();
  pairs.forEach((p,i) => i===0 ? ctx.moveTo(toX(i),toYL(p.v)) : ctx.lineTo(toX(i),toYL(p.v)));
  ctx.lineTo(toX(pairs.length-1),P.t+cH); ctx.lineTo(toX(0),P.t+cH);
  ctx.closePath(); ctx.fillStyle=gr; ctx.fill();

  // Value line
  ctx.beginPath(); ctx.strokeStyle='#64b5f6'; ctx.lineWidth=2.5; ctx.lineJoin='round';
  pairs.forEach((p,i) => i===0 ? ctx.moveTo(toX(i),toYL(p.v)) : ctx.lineTo(toX(i),toYL(p.v)));
  ctx.stroke();

  // Dots
  pairs.forEach((p,i) => {
    ctx.beginPath(); ctx.arc(toX(i),toYL(p.v),4,0,Math.PI*2);
    ctx.fillStyle='#64b5f6'; ctx.fill();
    ctx.strokeStyle='#fff'; ctx.lineWidth=1.5; ctx.stroke();
  });

  // X labels
  ctx.fillStyle='rgba(255,255,255,0.5)'; ctx.font='10px system-ui'; ctx.textAlign='center';
  pairs.forEach((p,i) => {
    if (pairs.length>8 && i%2!==0) return;
    ctx.fillText(p.y.replace(/Mar |Jun |Sep |Dec /,'').trim(), toX(i), H-P.b+16);
  });

  // Right-axis labels (YoY%)
  ctx.font='9px system-ui'; ctx.textAlign='left';
  [-maxY,-maxY/2,0,maxY/2,maxY].forEach(pct => {
    const y=toYR(pct);
    if (y<P.t-4||y>P.t+cH+4) return;
    ctx.fillStyle = pct>=0 ? (inv?'rgba(239,83,80,0.7)':'rgba(102,187,106,0.7)')
                           : (inv?'rgba(102,187,106,0.7)':'rgba(239,83,80,0.7)');
    ctx.fillText(`${pct>0?'+':''}${pct.toFixed(0)}%`, W-P.r+5, y+3);
  });

  // Title
  ctx.fillStyle='#cdd5e0'; ctx.font='bold 12.5px system-ui'; ctx.textAlign='left';
  ctx.fillText(label + (inv?' ↓ better':' ↑ better'), P.l, 24);

  // Legend
  ctx.fillStyle='#64b5f6'; ctx.fillRect(W-P.r-66,12,16,3);
  ctx.fillStyle='rgba(255,255,255,0.5)'; ctx.font='9.5px system-ui'; ctx.textAlign='left';
  ctx.fillText('Value', W-P.r-46, 16);
  ctx.fillStyle = inv?'rgba(239,83,80,0.65)':'rgba(102,187,106,0.65)';
  ctx.fillRect(W-P.r-66,20,10,10);
  ctx.fillStyle='rgba(255,255,255,0.5)';
  ctx.fillText('YoY%', W-P.r-52, 30);
};

// Draw crosshair overlay for a given data-column index (0 = first data col)
const drawCrosshair = (canvas, colIdx) => {
  if (!chartRd || !canvas._meta) return;
  const year = chartRd.years[colIdx]; // rd.years is yrs.slice(1), so index matches
  const meta = canvas._meta;
  const pIdx = meta.yearToPairsIdx[year];
  if (pIdx === undefined) return;

  const { pairs, P, toX, toYL, yoys, W, H } = meta;
  const cH = H-P.t-P.b;
  const p  = pairs[pIdx];
  const px = toX(pIdx), py = toYL(p.v);

  // Redraw clean, then overlay
  drawChart(canvas, chartRd);
  const ctx = canvas.getContext('2d');

  // Vertical hair
  ctx.setLineDash([3,3]);
  ctx.strokeStyle='rgba(255,255,255,0.35)'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(px,P.t); ctx.lineTo(px,P.t+cH); ctx.stroke();
  ctx.setLineDash([]);

  // Enlarged dot
  ctx.beginPath(); ctx.arc(px,py,6,0,Math.PI*2);
  ctx.fillStyle='#64b5f6'; ctx.fill();
  ctx.strokeStyle='#fff'; ctx.lineWidth=2; ctx.stroke();

  // Tooltip
  const yoy   = yoys[pIdx];
  const lines  = [
    { text: p.y,              col: '#93c5fd' },
    { text: `Val: ${fmtN(p.v)}`, col: '#e2e8f0' },
    yoy !== null ? {
      text: `YoY: ${yoy>0?'+':''}${yoy.toFixed(1)}%`,
      col:  yoy>=0
        ? (chartRd.inv ? '#f87171' : '#4ade80')
        : (chartRd.inv ? '#4ade80' : '#f87171'),
    } : null,
  ].filter(Boolean);

  const tW=112, lineH=15, tH=lines.length*lineH+12;
  let tx=px+12, ty=py-tH/2;
  if (tx+tW > W-P.r) tx = px-tW-12;
  if (ty < P.t) ty = P.t+2;
  if (ty+tH > P.t+cH) ty = P.t+cH-tH-2;

  ctx.fillStyle='rgba(10,18,36,0.92)';
  if (ctx.roundRect) ctx.roundRect(tx,ty,tW,tH,7); else ctx.rect(tx,ty,tW,tH);
  ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,0.12)'; ctx.lineWidth=1; ctx.stroke();

  ctx.font='10.5px system-ui'; ctx.textAlign='left';
  lines.forEach((l,li) => {
    ctx.fillStyle = l.col;
    ctx.fillText(l.text, tx+8, ty+13+li*lineH);
  });
};

// No floating popup — charts shown inside the side panel.
const hidePopup = () => { chartRd = null; };

// Show a metric's chart inside the panel chart area
const showPanelChart = rd => {
  const wrap = document.getElementById('yoy-chart-area');
  if (!wrap) return;
  chartRd = rd;
  wrap.classList.remove('hidden');
  const title = wrap.querySelector('.yoy-chart-title');
  if (title) title.textContent = rd.label;
  const canvas = wrap.querySelector('canvas');
  if (canvas) {
    canvas.width  = wrap.clientWidth  || 290;
    canvas.height = 180;
    drawChart(canvas, rd);
  }
};

const attachHover = () => {
  document.querySelectorAll('table.data-table, table.ranges-table').forEach(tbl => {
    if (!hasTimeCols(tbl)) return;
    const yrs = yearLabels(tbl);
    tbl.querySelectorAll('tbody tr').forEach(row => {
      if (!isKeyMetric(row) || row.dataset.yoyHover) return;
      row.dataset.yoyHover = '1';
      // Click row → show chart in side panel
      row.addEventListener('click', () => {
        const rd = extractRow(row, yrs);
        if (!rd) return;
        if (!panelOpen) openPanel();
        showPanelChart(rd);
      });
      // Subtle hover highlight (CSS handles colour)
      row.classList.add('yoy-clickable');
    });
  });
};

// ═══════════════════════════════════════════════
// SIDE PANEL
// ═══════════════════════════════════════════════
let panel = null, toggleBtn = null, panelOpen = false;

const trend = (values, inv) => {
  const v = values.filter(x => x!==null);
  if (v.length < 2) return { dir:'→', col:'#9e9e9e', cagr:null };
  const f=v[0], l=v[v.length-1], n=v.length-1;
  const cagr = f>0 ? (Math.pow(l/f,1/n)-1)*100 : null;
  const growing = l > f*1.05;
  if (growing)             return { dir:'↑', col: inv?'#f87171':'#4ade80', cagr };
  if (l < f*0.95)          return { dir:'↓', col: inv?'#4ade80':'#f87171', cagr };
  return { dir:'→', col:'#fbbf24', cagr };
};

const sparkSVG = (values, inv) => {
  const v = values.filter(x => x!==null);
  if (v.length < 2) return '';
  const W=80, H=24, mn=Math.min(...v), mx=Math.max(...v), r=mx-mn||1;
  const pts = v.map((x,i)=>`${i/(v.length-1)*W},${H-((x-mn)/r)*(H-2)+1}`).join(' ');
  const growing = v[v.length-1] >= v[0];
  const col = (growing !== inv) ? '#4ade80' : '#f87171';
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" overflow="visible">
    <polyline points="${pts}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
  </svg>`;
};

// ── export CSV ────────────────────────────────────
const exportCSV = () => {
  if (!tableData.length) return;
  const allYears = [...new Set(tableData.flatMap(d => d.years))];
  const header = ['Metric', 'Group', ...allYears].join(',');
  const rows = tableData.map(d => {
    const ym = {};
    d.years.forEach((y,i) => { ym[y] = d.values[i] ?? ''; });
    return [`"${d.label}"`, `"${d.group}"`, ...allYears.map(y => ym[y] ?? '')].join(',');
  });
  const csv  = [header, ...rows].join('\n');
  const blob = new Blob([csv], { type:'text/csv' });
  const a    = document.createElement('a');
  const co   = document.querySelector('h1')?.textContent?.trim() || 'company';
  a.href     = URL.createObjectURL(blob);
  a.download = `${co.replace(/[^a-z0-9]/gi,'_')}_financials.csv`;
  a.click();
};

// ── panel render ──────────────────────────────────
const updatePanel = () => {
  if (!panel) return;
  const body = panel.querySelector('.yoy-panel-body');
  if (!body) return;

  if (!tableData.length) {
    body.innerHTML = '<div class="yoy-empty">Navigate to a company page to see trends.</div>';
    return;
  }

  const sc    = computeScore();
  const flags = computeRedFlags();
  let html    = '';

  // Score card
  if (sc) {
    const dots = Array.from({length: sc.max}, (_,i) =>
      `<span class="sc-dot${i < sc.score ? ' sc-on' : ''}" style="${i < sc.score ? `background:${sc.col}` : ''}"></span>`
    ).join('');
    html += `<div class="yoy-scorecard">
      <div class="sc-row">
        <span class="sc-verdict" style="color:${sc.col}">${sc.label}</span>
        <span class="sc-tally">${sc.score}/${sc.max}</span>
      </div>
      <div class="sc-dots">${dots}</div>
    </div>`;
  }

  // Red flags
  if (flags.length) {
    html += `<div class="yoy-flags">
      ${flags.map(f=>`<div class="yoy-flag"><span class="flag-ico">⚠</span>${f}</div>`).join('')}
    </div>`;
  }

  // Deduplicate
  const seen   = new Set();
  const unique = tableData.filter(d => {
    const k = d.label.toLowerCase();
    if (seen.has(k)) return false; seen.add(k); return true;
  });

  // Group and render
  const grouped = {};
  unique.forEach(d => {
    if (!grouped[d.group]) grouped[d.group] = [];
    grouped[d.group].push(d);
  });

  const ORDER = ['Profitability','Cash Flow','Solvency','Efficiency','Balance Sheet','Other'];
  ORDER.forEach(grp => {
    const items = grouped[grp];
    if (!items?.length) return;
    html += `<div class="yoy-group" data-g="${grp}">
      <div class="yoy-ghdr">
        <span class="yoy-gname">${grp}</span>
        <span class="yoy-gtog">▾</span>
      </div>
      <div class="yoy-gbody">
        ${items.map(d => {
          const tr   = trend(d.values, d.inv);
          const last = [...d.values].reverse().find(v => v!==null);
          return `<div class="yoy-row">
            <div class="yoy-row-top">
              <span class="yoy-dir" style="color:${tr.col}">${tr.dir}</span>
              <span class="yoy-lbl">${d.label}</span>
              ${d.inv ? '<span class="yoy-inv-tag">cost</span>' : ''}
            </div>
            <div class="yoy-row-bot">
              ${last!=null ? `<span class="yoy-last">${Number(last).toLocaleString()}</span>` : ''}
              ${tr.cagr!=null ? `<span class="yoy-cagr" style="color:${tr.col}">${tr.cagr>0?'+':''}${tr.cagr.toFixed(1)}% CAGR</span>` : ''}
              <span class="yoy-spark">${sparkSVG(d.values,d.inv)}</span>
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>`;
  });

  body.innerHTML = html;

  // Collapsible group headers
  body.querySelectorAll('.yoy-ghdr').forEach(hdr => {
    hdr.addEventListener('click', () => {
      const gbody = hdr.nextElementSibling;
      const tog   = hdr.querySelector('.yoy-gtog');
      const open  = gbody.style.display !== 'none';
      gbody.style.display = open ? 'none' : '';
      tog.textContent     = open ? '▸' : '▾';
    });
  });
};

// ═══════════════════════════════════════════════
// AI ANALYSIS + CHAT
// ═══════════════════════════════════════════════
let aiMessages = [];

const buildPrompt = () => {
  const co = document.querySelector('h1')?.textContent?.trim()
          || document.title.replace(/[|–-].*$/,'').trim();
  if (!tableData.length) return null;

  // Deduplicate by label
  const seen = new Set();
  const unique = tableData.filter(d => {
    const k = d.label.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });

  const rows = unique.map(d => {
    const tr     = trend(d.values, d.inv);
    const series = d.years.map((y,i) => `${y}:${d.values[i]??'-'}`).join(', ');
    return `- ${d.label}${d.inv?' [cost/liability]':''}: ${series}${tr.cagr!=null?` | CAGR ${tr.cagr.toFixed(1)}%`:''}`;
  }).join('\n');

  return `You are a senior fundamental stock analyst. \
Analyze the following financial data for ${co} (₹ Crores unless stated otherwise).

${rows}

Respond in this exact structure — be concise and cite actual numbers:

1. **Financial Health**
Summarise overall financial strength in 2-3 sentences using the data above.

2. **Key Strengths**
- [strength with supporting number]
- [strength with supporting number]
- [strength with supporting number]

3. **Weaknesses / Red Flags**
- [weakness with supporting number]
- [weakness with supporting number]
- [weakness with supporting number]

4. **Growth Trajectory**
1-2 sentences on revenue, profit, and cash-flow trends.

5. **Buy / Hold / Avoid Verdict**
State clearly: BUY, HOLD, or AVOID — and give a one-sentence reason grounded in the fundamentals above. Consider valuation context if visible.

No generic advice. Numbers only justify your claims.`;
};

const mdToHtml = t => {
  // Highlight BUY / HOLD / AVOID verdict badges
  const withVerdict = t
    .replace(/\b(BUY)\b/g,'<span class="ai-verdict ai-buy">BUY</span>')
    .replace(/\b(HOLD)\b/g,'<span class="ai-verdict ai-hold">HOLD</span>')
    .replace(/\b(AVOID)\b/g,'<span class="ai-verdict ai-avoid">AVOID</span>');

  return withVerdict
    .replace(/^(\d+)\.\s+\*\*(.*?)\*\*/gm,'<div class="ai-h">$2</div>')
    .replace(/^(\d+)\.\s+(.+)$/gm,'<div class="ai-h">$2</div>')
    .replace(/^[-•*]\s+(.+)$/gm,'<div class="ai-b">$1</div>')
    .replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>')
    .replace(/\n\n+/g,'<br>');
};

const callAI = (resultEl, append=false) => {
  const analyzeBtn = document.getElementById('yoy-analyze');
  const chatBtn    = document.getElementById('yoy-chat-send');

  chrome.storage.sync.get('yoy_openai_key', async ({yoy_openai_key}) => {
    const key = yoy_openai_key || '';
    if (!key) {
      document.getElementById('yoy-key-form')?.classList.remove('hidden');
      resultEl.innerHTML = '<span class="ai-err">Enter your OpenAI API key above then click Analyze.</span>';
      return;
    }

    // Disable buttons during fetch
    if (analyzeBtn) analyzeBtn.disabled = true;
    if (chatBtn)    chatBtn.disabled    = true;

    if (append) {
      resultEl.innerHTML += '<div class="ai-loading"><span class="ai-spin">⏳</span> Thinking…</div>';
    } else {
      resultEl.innerHTML = '<div class="ai-loading"><span class="ai-spin">⏳</span> Analyzing…</div>';
    }
    resultEl.scrollTop = resultEl.scrollHeight;

    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type':'application/json', 'Authorization':`Bearer ${key}` },
        body: JSON.stringify({ model:'gpt-4o-mini', messages:aiMessages, temperature:0.3, max_tokens:900 }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || `API error ${res.status}`);
      }

      const data = await res.json();
      const text = data.choices?.[0]?.message?.content?.trim() || 'No response.';
      aiMessages.push({ role:'assistant', content:text });

      if (append) {
        resultEl.querySelector('.ai-loading')?.remove();
        const userQ = aiMessages[aiMessages.length-2]?.content || '';
        resultEl.innerHTML += `<div class="ai-followup">
          <div class="ai-q">${userQ}</div>
          <div class="ai-content">${mdToHtml(text)}</div>
        </div>`;
      } else {
        resultEl.innerHTML = `<div class="ai-content">${mdToHtml(text)}</div>`;
      }
      document.getElementById('yoy-chat-row')?.classList.remove('hidden');
      resultEl.scrollTop = resultEl.scrollHeight;
    } catch(e) {
      resultEl.querySelector('.ai-loading')?.remove();
      resultEl.innerHTML += `<div class="ai-err">❌ ${e.message}</div>`;
    } finally {
      if (analyzeBtn) analyzeBtn.disabled = false;
      if (chatBtn)    chatBtn.disabled    = false;
    }
  });
};

const runAnalysis = () => {
  const resultEl = document.getElementById('yoy-ai-result');
  const prompt   = buildPrompt();
  if (!prompt) { resultEl.innerHTML='<span class="ai-err">No financial data found.</span>'; return; }
  aiMessages = [{ role:'user', content:prompt }];
  callAI(resultEl, false);
};

const sendFollowUp = () => {
  const input = document.getElementById('yoy-chat-input');
  const q     = input?.value?.trim();
  if (!q || !aiMessages.length) return;
  input.value = '';
  aiMessages.push({ role:'user', content:q });
  callAI(document.getElementById('yoy-ai-result'), true);
};

// ── show API key setup banner ─────────────────────
const showKeySetup = () => {
  const form = document.getElementById('yoy-key-form');
  if (form) form.classList.remove('hidden');
  const result = document.getElementById('yoy-ai-result');
  if (result) result.innerHTML = `
    <div class="ai-setup-banner">
      <div class="ai-setup-icon">🔑</div>
      <div class="ai-setup-title">API Key Required</div>
      <div class="ai-setup-sub">Enter your OpenAI API key above to enable AI-powered fundamental analysis with Buy / Hold / Avoid verdicts.</div>
      <a class="ai-setup-link" href="https://platform.openai.com/api-keys" target="_blank">Get a free API key →</a>
    </div>`;
};

// ── panel creation ───────────────────────────────
const createPanel = () => {
  panel = document.createElement('div');
  panel.id = PANEL_ID;
  panel.innerHTML = `
    <div class="yoy-panel-hdr">
      <span class="yoy-panel-title">📊 Screener Insights</span>
      <div class="yoy-hdr-actions">
        <button class="yoy-tool-btn" id="yoy-heatmap-btn" title="Toggle cell heatmap (H)">⬛ Heat</button>
        <button class="yoy-tool-btn" id="yoy-export-btn"  title="Export data as CSV">↓ CSV</button>
        <button class="yoy-close"    id="yoy-close">✕</button>
      </div>
    </div>

    <div class="yoy-panel-body"></div>

    <div id="yoy-chart-area" class="yoy-chart-area hidden">
      <div class="yoy-chart-hdr">
        <span class="yoy-chart-title">Chart</span>
        <button class="yoy-chart-close" id="yoy-chart-close">✕</button>
      </div>
      <canvas id="yoy-inline-canvas"></canvas>
    </div>

    <div class="yoy-ai-wrap">
      <div class="yoy-ai-hdr">
        <span>🤖 AI Analysis</span>
        <div class="yoy-ai-btns">
          <button class="yoy-key-btn" id="yoy-key-toggle" title="OpenAI API key">🔑</button>
          <button class="yoy-analyze-btn" id="yoy-analyze">Analyze</button>
        </div>
      </div>
      <div id="yoy-key-form" class="yoy-key-form hidden">
        <p>OpenAI key (<a href="https://platform.openai.com/api-keys" target="_blank">get key →</a>):</p>
        <div class="yoy-key-row">
          <input type="password" id="yoy-key-input" placeholder="sk-…">
          <button id="yoy-key-save">Save &amp; Analyze</button>
        </div>
      </div>
      <div id="yoy-ai-result" class="yoy-ai-result">
        <span class="ai-ph">Click <strong>Analyze</strong> for AI insights — strengths, weaknesses &amp; a Buy/Hold/Avoid verdict.</span>
      </div>
      <div id="yoy-chat-row" class="yoy-chat-row hidden">
        <input type="text" id="yoy-chat-input" placeholder="Ask a follow-up…">
        <button id="yoy-chat-send">→</button>
      </div>
    </div>
  `;
  document.body.appendChild(panel);

  document.getElementById('yoy-close').onclick       = closePanel;
  document.getElementById('yoy-analyze').onclick     = runAnalysis;
  document.getElementById('yoy-heatmap-btn').onclick = toggleHeatmap;
  document.getElementById('yoy-heatmap-btn').classList.toggle('active', heatmapOn);
  document.getElementById('yoy-export-btn').onclick  = exportCSV;
  document.getElementById('yoy-chart-close').onclick = () =>
    document.getElementById('yoy-chart-area').classList.add('hidden');

  document.getElementById('yoy-key-toggle').onclick = () => {
    document.getElementById('yoy-key-form').classList.toggle('hidden');
  };

  document.getElementById('yoy-key-save').onclick = () => {
    const k = document.getElementById('yoy-key-input').value.trim();
    if (!k) return;
    chrome.storage.sync.set({ yoy_openai_key: k }, () => {
      document.getElementById('yoy-key-form').classList.add('hidden');
      // Auto-run analysis after saving key
      runAnalysis();
    });
  };

  document.getElementById('yoy-chat-send').onclick = sendFollowUp;
  document.getElementById('yoy-chat-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') sendFollowUp();
  });
};

const PANEL_W = 340; // px — keep in sync with CSS

const openPanel = () => {
  panelOpen = true;
  panel.classList.add('yoy-open');
  toggleBtn.textContent = '✕';
  // Push page content left so nothing is obscured
  document.documentElement.style.setProperty('--yoy-panel-w', `${PANEL_W}px`);
  document.documentElement.classList.add('yoy-split');
  // Check for API key and auto-show setup if missing
  chrome.storage.sync.get('yoy_openai_key', ({yoy_openai_key}) => {
    if (!yoy_openai_key) showKeySetup();
  });
};

const closePanel = () => {
  panelOpen = false;
  panel.classList.remove('yoy-open');
  toggleBtn.textContent = '📊';
  document.documentElement.classList.remove('yoy-split');
};

const createToggle = () => {
  toggleBtn          = document.createElement('button');
  toggleBtn.id       = 'yoy-toggle';
  toggleBtn.textContent = '📊';
  toggleBtn.title    = 'Financial Trends — press T';
  toggleBtn.onclick  = () => panelOpen ? closePanel() : openPanel();
  document.body.appendChild(toggleBtn);
};

// ── keyboard shortcuts ────────────────────────────
document.addEventListener('keydown', e => {
  if (['INPUT','TEXTAREA'].includes(e.target.tagName)) return;
  if (e.key==='t'||e.key==='T') panelOpen ? closePanel() : openPanel();
  if (e.key==='a'||e.key==='A') { if (!panelOpen) openPanel(); runAnalysis(); }
  if (e.key==='h'||e.key==='H') toggleHeatmap();
  if (e.key==='Escape') closePanel();
});

// ═══════════════════════════════════════════════
// INIT & MUTATION OBSERVER
// ═══════════════════════════════════════════════
const init = () => {
  if (!document.getElementById(PANEL_ID))  createPanel();
  if (!document.getElementById('yoy-toggle')) createToggle();
  processTables();
  attachHover();
};

init();

let dbt = null;
new MutationObserver(mutations => {
  // Ignore mutations that only affect our own injected elements
  const external = mutations.some(m =>
    ![...m.addedNodes, ...m.removedNodes].every(n =>
      n.nodeType !== Node.ELEMENT_NODE ||
      (n.id && (n.id.startsWith('yoy-') || n.id === POPUP_ID)) ||
      (n.className && typeof n.className === 'string' && n.className.includes('yoy-'))
    )
  );
  if (!external) return;
  clearTimeout(dbt);
  dbt = setTimeout(() => { processTables(); attachHover(); }, 400);
}).observe(document.body, { childList:true, subtree:true });
