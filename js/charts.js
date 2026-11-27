// Zero-dependency HiDPI interactive Canvas Charts (100% offline-ready PWA)
import { formatCurrency, formatShortMonth } from './store.js';

function getThemeColors() {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  return {
    text: isLight ? '#0f172a' : '#f1f5f9',
    muted: isLight ? '#64748b' : '#94a3b8',
    grid: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(148, 163, 184, 0.12)',
    cardBg: isLight ? '#ffffff' : '#111827',
    income: '#10b981',
    incomeTop: '#34d399',
    expense: '#f43f5e',
    expenseTop: '#fb7185',
    balance: '#38bdf8',
    forecast: '#a78bfa',
    forecastBand: isLight ? 'rgba(139, 92, 246, 0.14)' : 'rgba(167, 139, 250, 0.18)',
    actualLine: '#06b6d4'
  };
}

function setupCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(260, Math.floor(rect.width));
  const h = Math.max(180, Math.floor(rect.height));
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function roundRectTop(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

function formatCompactAxis(val) {
  if (Math.abs(val) >= 1000) {
    return 'R$' + (val / 1000).toFixed(val % 1000 === 0 ? 0 : 1) + 'k';
  }
  return 'R$' + Math.round(val);
}

// -------------------------------------------------------------------------
// 1. MONTHLY CASHFLOW CHART (Grouped Bars: Entradas vs Saídas + Saldo Line)
// -------------------------------------------------------------------------
export function renderMonthlyFlowChart(canvas, tooltipEl, history) {
  if (!canvas || !history || history.length === 0) return;

  const draw = (hoverIdx = -1) => {
    const { ctx, w, h } = setupCanvas(canvas);
    const c = getThemeColors();
    const pad = { top: 24, right: 18, bottom: 34, left: 56 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    const maxVal = Math.max(
      500,
      ...history.map((m) => Math.max(m.totalIncome, m.totalExpense, Math.abs(m.balance)))
    );
    const niceMax = Math.ceil(maxVal / 500) * 500;
    const steps = 4;

    // Grid lines & Y axis
    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= steps; i++) {
      const val = (niceMax / steps) * i;
      const y = pad.top + plotH - (val / niceMax) * plotH;
      ctx.strokeStyle = c.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();

      ctx.fillStyle = c.muted;
      ctx.fillText(formatCompactAxis(val), pad.left - 8, y);
    }

    const groupW = plotW / history.length;
    const barW = Math.min(22, Math.max(8, groupW * 0.28));
    const gap = Math.min(6, barW * 0.25);

    const balancePts = [];

    history.forEach((m, i) => {
      const centerX = pad.left + groupW * i + groupW / 2;

      // Hover highlight column
      if (i === hoverIdx) {
        ctx.fillStyle = c.grid;
        ctx.fillRect(pad.left + groupW * i + 4, pad.top, groupW - 8, plotH);
      }

      // Income bar
      const incH = (m.totalIncome / niceMax) * plotH;
      const incX = centerX - barW - gap / 2;
      const incY = pad.top + plotH - incH;
      if (incH > 0) {
        const grad = ctx.createLinearGradient(0, incY, 0, pad.top + plotH);
        grad.addColorStop(0, c.incomeTop);
        grad.addColorStop(1, c.income);
        ctx.fillStyle = grad;
        roundRectTop(ctx, incX, incY, barW, incH, 5);
        ctx.fill();
      }

      // Expense bar
      const expH = (m.totalExpense / niceMax) * plotH;
      const expX = centerX + gap / 2;
      const expY = pad.top + plotH - expH;
      if (expH > 0) {
        const grad = ctx.createLinearGradient(0, expY, 0, pad.top + plotH);
        grad.addColorStop(0, c.expenseTop);
        grad.addColorStop(1, c.expense);
        ctx.fillStyle = grad;
        roundRectTop(ctx, expX, expY, barW, expH, 5);
        ctx.fill();
      }

      // Balance point (clamped >= 0 on same axis for visual clarity)
      const clampedBal = Math.max(0, m.balance);
      const balY = pad.top + plotH - (clampedBal / niceMax) * plotH;
      balancePts.push({ x: centerX, y: balY, val: m.balance });

      // X axis label
      ctx.fillStyle = i === hoverIdx ? c.text : c.muted;
      ctx.font = i === hoverIdx ? '600 11px Inter, system-ui, sans-serif' : '11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(formatShortMonth(m.monthKey), centerX, pad.top + plotH + 10);
    });

    // Balance trend line
    if (balancePts.length > 1) {
      ctx.strokeStyle = c.balance;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      balancePts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else {
          const prev = balancePts[idx - 1];
          const midX = (prev.x + pt.x) / 2;
          ctx.bezierCurveTo(midX, prev.y, midX, pt.y, pt.x, pt.y);
        }
      });
      ctx.stroke();

      balancePts.forEach((pt, idx) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, idx === hoverIdx ? 5.5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = pt.val >= 0 ? c.balance : c.expense;
        ctx.fill();
        ctx.strokeStyle = c.cardBg;
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    }
  };

  draw(-1);

  canvas.onmousemove = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const padLeft = 56;
    const plotW = rect.width - padLeft - 18;
    const idx = Math.floor(((x - padLeft) / plotW) * history.length);
    if (idx >= 0 && idx < history.length) {
      draw(idx);
      const m = history[idx];
      if (tooltipEl) {
        tooltipEl.innerHTML = `
          <div class="tt-title">${formatShortMonth(m.monthKey)}</div>
          <div class="tt-row"><span class="dot" style="background:#10b981"></span>Entradas: <strong>${formatCurrency(m.totalIncome)}</strong></div>
          <div class="tt-row"><span class="dot" style="background:#f43f5e"></span>Saídas: <strong>${formatCurrency(m.totalExpense)}</strong></div>
          <div class="tt-row"><span class="dot" style="background:#38bdf8"></span>Saldo: <strong style="color:${m.balance >= 0 ? '#10b981' : '#f43f5e'}">${formatCurrency(m.balance)}</strong></div>
        `;
        tooltipEl.style.opacity = '1';
        const leftPos = Math.min(rect.width - 175, Math.max(8, x + 12));
        tooltipEl.style.left = `${leftPos}px`;
        tooltipEl.style.top = `12px`;
      }
    } else {
      draw(-1);
      if (tooltipEl) tooltipEl.style.opacity = '0';
    }
  };

  canvas.onmouseleave = () => {
    draw(-1);
    if (tooltipEl) tooltipEl.style.opacity = '0';
  };
}

// -------------------------------------------------------------------------
// 2. CATEGORY DONUT CHART (Interactive slices + Center KPI)
// -------------------------------------------------------------------------
export function renderCategoryDonutChart(canvas, items, onSelectCategory) {
  if (!canvas) return;
  const total = items.reduce((s, it) => s + it.amount, 0);

  const draw = (hoverIdx = -1) => {
    const { ctx, w, h } = setupCanvas(canvas);
    const c = getThemeColors();
    const cx = w / 2;
    const cy = h / 2;
    const outerR = Math.min(w, h) / 2 - 14;
    const innerR = outerR * 0.64;

    if (total <= 0 || items.length === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2, true);
      ctx.fillStyle = c.grid;
      ctx.fill();

      ctx.fillStyle = c.muted;
      ctx.font = '500 13px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Sem despesas', cx, cy);
      return;
    }

    let startAngle = -Math.PI / 2;
    const gapAngle = items.length > 1 ? 0.025 : 0;

    items.forEach((item, i) => {
      const sliceAngle = (item.amount / total) * Math.PI * 2;
      const endAngle = startAngle + sliceAngle;
      const isHover = i === hoverIdx;
      const rOut = isHover ? outerR + 6 : outerR;

      ctx.beginPath();
      ctx.arc(cx, cy, rOut, startAngle + gapAngle / 2, endAngle - gapAngle / 2);
      ctx.arc(cx, cy, innerR, endAngle - gapAngle / 2, startAngle + gapAngle / 2, true);
      ctx.closePath();
      ctx.fillStyle = item.color;
      ctx.fill();

      item._start = startAngle;
      item._end = endAngle;
      startAngle = endAngle;
    });

    // Center text
    const active = hoverIdx >= 0 ? items[hoverIdx] : null;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = c.muted;
    ctx.font = '500 11px Inter, system-ui, sans-serif';
    ctx.fillText(active ? active.name : 'Total Gasto', cx, cy - 12);

    ctx.fillStyle = c.text;
    ctx.font = '700 16px Inter, system-ui, sans-serif';
    ctx.fillText(formatCurrency(active ? active.amount : total), cx, cy + 8);

    if (active) {
      ctx.fillStyle = active.color;
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      ctx.fillText(`${((active.amount / total) * 100).toFixed(1)}%`, cx, cy + 26);
    }
  };

  draw(-1);

  const getSliceAt = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    const dist = Math.hypot(x, y);
    const outerR = Math.min(rect.width, rect.height) / 2 - 8;
    const innerR = outerR * 0.6;
    if (dist < innerR || dist > outerR + 8) return -1;
    let angle = Math.atan2(y, x);
    if (angle < -Math.PI / 2) angle += Math.PI * 2;
    return items.findIndex((it) => angle >= it._start && angle <= it._end);
  };

  canvas.onmousemove = (e) => {
    const idx = getSliceAt(e);
    canvas.style.cursor = idx >= 0 ? 'pointer' : 'default';
    draw(idx);
  };

  canvas.onmouseleave = () => draw(-1);

  canvas.onclick = (e) => {
    const idx = getSliceAt(e);
    if (idx >= 0 && onSelectCategory) {
      onSelectCategory(items[idx].id);
    }
  };
}

// -------------------------------------------------------------------------
// 3. AI FORECAST CHART (Actual + Predicted Line + Confidence Band)
// -------------------------------------------------------------------------
export function renderForecastChart(canvas, tooltipEl, series) {
  if (!canvas || !series || series.length === 0) return;

  const draw = (hoverIdx = -1) => {
    const { ctx, w, h } = setupCanvas(canvas);
    const c = getThemeColors();
    const pad = { top: 24, right: 20, bottom: 34, left: 58 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    const maxVal = Math.max(
      500,
      ...series.map((s) => Math.max(s.value || 0, s.upper || 0))
    );
    const niceMax = Math.ceil(maxVal / 500) * 500;
    const steps = 4;

    // Grid
    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= steps; i++) {
      const val = (niceMax / steps) * i;
      const y = pad.top + plotH - (val / niceMax) * plotH;
      ctx.strokeStyle = c.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();

      ctx.fillStyle = c.muted;
      ctx.fillText(formatCompactAxis(val), pad.left - 8, y);
    }

    const stepX = series.length > 1 ? plotW / (series.length - 1) : plotW;
    const pts = series.map((s, i) => ({
      ...s,
      x: pad.left + i * stepX,
      y: pad.top + plotH - ((s.value || 0) / niceMax) * plotH,
      yUpper: pad.top + plotH - ((s.upper || s.value || 0) / niceMax) * plotH,
      yLower: pad.top + plotH - ((s.lower || s.value || 0) / niceMax) * plotH
    }));

    // Confidence band for forecast points
    const forecastPts = pts.filter((p) => p.isForecast);
    const lastActual = [...pts].reverse().find((p) => !p.isForecast);
    if (forecastPts.length > 0 && lastActual) {
      const bandPts = [lastActual, ...forecastPts];
      ctx.beginPath();
      bandPts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.yUpper);
      });
      for (let i = bandPts.length - 1; i >= 0; i--) {
        const p = bandPts[i];
        ctx.lineTo(p.x, i === 0 ? p.y : p.yLower);
      }
      ctx.closePath();
      ctx.fillStyle = c.forecastBand;
      ctx.fill();
    }

    // Actual line + area
    const actualPts = pts.filter((p) => !p.isForecast);
    if (actualPts.length > 0) {
      ctx.beginPath();
      actualPts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = c.actualLine;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Area under actual
      ctx.lineTo(actualPts[actualPts.length - 1].x, pad.top + plotH);
      ctx.lineTo(actualPts[0].x, pad.top + plotH);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
      grad.addColorStop(0, 'rgba(6, 182, 212, 0.25)');
      grad.addColorStop(1, 'rgba(6, 182, 212, 0.0)');
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // Forecast dashed line
    if (forecastPts.length > 0 && lastActual) {
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(lastActual.x, lastActual.y);
      forecastPts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.strokeStyle = c.forecast;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    // Hover vertical guide
    if (hoverIdx >= 0 && hoverIdx < pts.length) {
      ctx.strokeStyle = c.muted;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(pts[hoverIdx].x, pad.top);
      ctx.lineTo(pts[hoverIdx].x, pad.top + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Dots & X labels
    pts.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, i === hoverIdx ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = p.isForecast ? c.forecast : c.actualLine;
      ctx.fill();
      ctx.strokeStyle = c.cardBg;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = i === hoverIdx ? c.text : c.muted;
      ctx.font = i === hoverIdx ? '600 11px Inter, system-ui, sans-serif' : '11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(p.label, p.x, pad.top + plotH + 10);
    });
  };

  draw(-1);

  canvas.onmousemove = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const padLeft = 58;
    const plotW = rect.width - padLeft - 20;
    const stepX = series.length > 1 ? plotW / (series.length - 1) : plotW;
    const idx = Math.round((x - padLeft) / stepX);
    if (idx >= 0 && idx < series.length) {
      draw(idx);
      const pt = series[idx];
      if (tooltipEl) {
        tooltipEl.innerHTML = `
          <div class="tt-title">${pt.label} ${pt.isForecast ? '• Previsão IA' : '• Realizado'}</div>
          <div class="tt-row">Valor: <strong>${formatCurrency(pt.value)}</strong></div>
          ${pt.isForecast ? `<div class="tt-row" style="font-size:11px;opacity:.85">Faixa: ${formatCurrency(pt.lower)} – ${formatCurrency(pt.upper)}</div>` : ''}
        `;
        tooltipEl.style.opacity = '1';
        const leftPos = Math.min(rect.width - 190, Math.max(8, x + 12));
        tooltipEl.style.left = `${leftPos}px`;
        tooltipEl.style.top = `12px`;
      }
    } else {
      draw(-1);
      if (tooltipEl) tooltipEl.style.opacity = '0';
    }
  };

  canvas.onmouseleave = () => {
    draw(-1);
    if (tooltipEl) tooltipEl.style.opacity = '0';
  };
}

