// Intelligent Spending Forecaster (Local Statistical ML + Optional Gemini AI) & Personalized Savings Advisor

import { EXPENSE_CATEGORIES, getCategoryById } from './categories.js';
import { formatCurrency, formatShortMonth, shiftMonthKey, getCurrentMonthKey } from './store.js';

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function stdDev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  const variance = arr.reduce((sum, v) => sum + (v - m) ** 2, 0) / arr.length;
  return Math.sqrt(variance);
}

// Simple Ordinary Least Squares slope for trend detection
function linearTrend(values) {
  const n = values.length;
  if (n < 2) return { slope: 0, intercept: values[0] || 0 };
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

export function computeAIForecast(store, anchorMonthKey) {
  const history = store.getMonthlyHistory(anchorMonthKey, 6);
  const nonZeroMonths = history.filter((m) => m.totalExpense > 0);
  const currentSummary = history[history.length - 1];
  const currentTxs = store.getMonthTransactions(anchorMonthKey).filter((t) => t.type === 'expense');

  // 1. Current month projection (separating recurring/fixed vs variable pace)
  const isRealCurrentMonth = anchorMonthKey === getCurrentMonthKey();
  const now = new Date();
  const [yr, mo] = anchorMonthKey.split('-').map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const dayOfMonth = isRealCurrentMonth ? Math.max(1, now.getDate()) : daysInMonth;
  const monthProgress = dayOfMonth / daysInMonth;

  const fixedSpent = currentTxs.filter((t) => t.recurring).reduce((s, t) => s + t.amount, 0);
  const variableSpent = currentTxs.filter((t) => !t.recurring).reduce((s, t) => s + t.amount, 0);

  let currentMonthProjected = currentSummary.totalExpense;
  if (isRealCurrentMonth && monthProgress < 0.92 && variableSpent > 0) {
    // Project remaining variable spending conservatively (damped run-rate)
    const dampedProgress = Math.max(0.25, monthProgress);
    const projectedVariable = variableSpent / dampedProgress;
    currentMonthProjected = fixedSpent + variableSpent * 0.35 + projectedVariable * 0.65;
  }

  // 2. Historical baseline & trend
  const expenseValues = nonZeroMonths.map((m) => m.totalExpense);
  const incomeValues = nonZeroMonths.filter((m) => m.totalIncome > 0).map((m) => m.totalIncome);

  const avgExpense = mean(expenseValues);
  const avgIncome = mean(incomeValues);
  const sdExpense = stdDev(expenseValues);

  // Weighted moving average (more weight to recent months)
  let wSum = 0, wTotal = 0;
  expenseValues.forEach((v, idx) => {
    const w = idx + 1;
    wSum += v * w;
    wTotal += w;
  });
  const weightedAvg = wTotal > 0 ? wSum / wTotal : currentMonthProjected;

  const { slope } = linearTrend(expenseValues);
  // Damp extreme slopes so forecasts remain realistic
  const dampedSlope = Math.max(-avgExpense * 0.08, Math.min(avgExpense * 0.08, slope * 0.55));
  const trendPct = avgExpense > 0 ? (dampedSlope / avgExpense) * 100 : 0;

  // 3. Project next 3 months with confidence intervals
  const baseForNext = weightedAvg > 0 ? weightedAvg : currentMonthProjected;
  const uncertaintyBase = Math.max(baseForNext * 0.07, sdExpense * 0.85);

  const futureMonths = [1, 2, 3].map((step) => {
    const mk = shiftMonthKey(anchorMonthKey, step);
    const predicted = Math.max(0, baseForNext + dampedSlope * step);
    const margin = uncertaintyBase * Math.sqrt(step);
    return {
      monthKey: mk,
      label: formatShortMonth(mk),
      value: Math.round(predicted),
      lower: Math.max(0, Math.round(predicted - margin)),
      upper: Math.round(predicted + margin),
      isForecast: true
    };
  });

  // Chart series: last 4 actual months + next 3 predicted months
  const chartSeries = [
    ...history.slice(-4).map((m) => ({
      monthKey: m.monthKey,
      label: formatShortMonth(m.monthKey),
      value: Math.round(m.totalExpense),
      isForecast: false
    })),
    ...futureMonths
  ];

  // 4. Category-level forecast & anomaly detection
  const pastMonths = history.slice(0, -1).filter((m) => m.totalExpense > 0);
  const categoryForecasts = EXPENSE_CATEGORIES.map((cat) => {
    const currentAmt = currentSummary.byCategory[cat.id] || 0;
    const pastAmts = pastMonths.map((m) => m.byCategory[cat.id] || 0);
    const histAvg = pastAmts.length > 0 ? mean(pastAmts) : currentAmt;
    const predictedNext = pastAmts.length > 0 ? histAvg * 0.55 + currentAmt * 0.45 : currentAmt;
    const deltaPct = histAvg > 0 ? ((currentAmt - histAvg) / histAvg) * 100 : 0;
    return {
      ...cat,
      currentAmt,
      histAvg,
      predictedNext,
      deltaPct
    };
  })
    .filter((c) => c.currentAmt > 0 || c.histAvg > 0)
    .sort((a, b) => b.predictedNext - a.predictedNext);

  // Confidence score (higher when more months of history exist and lower variance)
  const cv = avgExpense > 0 ? sdExpense / avgExpense : 0.3;
  const confidenceScore = Math.round(
    Math.min(95, Math.max(58, 62 + nonZeroMonths.length * 6 - cv * 35))
  );

  const nextMonthForecast = futureMonths[0]?.value || 0;
  const projectedBalanceNext = (avgIncome || currentSummary.totalIncome) - nextMonthForecast;

  return {
    currentMonthProjected: Math.round(currentMonthProjected),
    nextMonthForecast,
    threeMonthTotal: futureMonths.reduce((s, f) => s + f.value, 0),
    projectedBalanceNext: Math.round(projectedBalanceNext),
    avgExpense: Math.round(avgExpense),
    avgIncome: Math.round(avgIncome),
    trendPct,
    confidenceScore,
    chartSeries,
    futureMonths,
    categoryForecasts,
    historyCount: nonZeroMonths.length
  };
}

export function computeHealthAndTips(store, monthKey, forecast) {
  const summary = store.getMonthSummary(monthKey);
  const settings = store.getSettings();
  const income = summary.totalIncome;
  const expense = summary.totalExpense;
  const tips = [];

  // Financial Health Score (0 - 100)
  let score = 70;
  if (income > 0) {
    const savingsRate = ((income - expense) / income) * 100;
    if (savingsRate >= settings.savingsGoalPct) score += 20;
    else if (savingsRate >= 10) score += 8;
    else if (savingsRate >= 0) score -= 5;
    else score -= 28;
  } else if (expense > 0) {
    score -= 20;
  }

  if (summary.pendingExpense > expense * 0.4 && expense > 0) score -= 8;
  if (forecast && forecast.trendPct > 6) score -= 8;
  if (forecast && forecast.trendPct < -2) score += 6;
  score = Math.max(15, Math.min(100, Math.round(score)));

  let scoreLabel = 'Saudável';
  let scoreColor = '#10b981';
  if (score < 50) {
    scoreLabel = 'Atenção Crítica';
    scoreColor = '#f43f5e';
  } else if (score < 72) {
    scoreLabel = 'Pode Melhorar';
    scoreColor = '#f59e0b';
  }

  // Tip 1: Category overspending vs ideal %
  if (income > 0) {
    const catEntries = Object.entries(summary.byCategory)
      .map(([id, amt]) => ({ cat: getCategoryById(id, 'expense'), amt, pct: (amt / income) * 100 }))
      .sort((a, b) => b.amt - a.amt);

    for (const item of catEntries) {
      if (item.cat.id === 'investimentos') continue;
      if (item.pct > item.cat.idealPct + 3 && tips.length < 3) {
        const targetAmt = (item.cat.idealPct / 100) * income;
        const potentialSave = Math.max(30, Math.round((item.amt - targetAmt) * 0.6));
        tips.push({
          severity: item.pct > item.cat.idealPct + 10 ? 'high' : 'medium',
          icon: item.cat.icon,
          category: item.cat.name,
          title: `${item.cat.name} está consumindo ${item.pct.toFixed(1)}% da sua renda`,
          detail: getCategorySpecificAdvice(item.cat.id, item.amt, potentialSave),
          monthlySave: potentialSave,
          yearlySave: potentialSave * 12
        });
      }
    }
  }

  // Tip 2: Telecom combo (Internet + Celular)
  const telecomTotal = (summary.byCategory.internet || 0) + (summary.byCategory.celular || 0);
  if (telecomTotal > 180) {
    const save = Math.round(telecomTotal * 0.22);
    tips.push({
      severity: 'low',
      icon: 'wifi',
      category: 'Internet & Celular',
      title: `Internet + Celular somam ${formatCurrency(telecomTotal)}/mês`,
      detail: `Renegociar seu plano de fibra ou migrar para um combo controle/pré-pago pode reduzir cerca de 20% sem perder qualidade.`,
      monthlySave: save,
      yearlySave: save * 12
    });
  }

  // Tip 3: Credit card alert
  const cardAmt = summary.byCategory.cartao_credito || 0;
  if (income > 0 && cardAmt / income > 0.18 && !tips.some((t) => t.category === 'Cartão de Crédito')) {
    const save = Math.round(cardAmt * 0.15);
    tips.push({
      severity: 'high',
      icon: 'creditCard',
      category: 'Cartão de Crédito',
      title: `Fatura do cartão em ${formatCurrency(cardAmt)} (${((cardAmt / income) * 100).toFixed(0)}% da renda)`,
      detail: `Defina um teto semanal no app do cartão e revise compras parceladas ou assinaturas recorrentes escondidas na fatura.`,
      monthlySave: save,
      yearlySave: save * 12
    });
  }

  // Tip 4: Upward AI trend alert
  if (forecast && forecast.trendPct > 4) {
    const save = Math.round(forecast.nextMonthForecast * 0.08);
    tips.push({
      severity: 'medium',
      icon: 'ai',
      category: 'Tendência IA',
      title: `Seus gastos estão subindo +${forecast.trendPct.toFixed(1)}% ao mês`,
      detail: `Mantendo esse ritmo, o próximo mês deve fechar em ${formatCurrency(forecast.nextMonthForecast)}. Travar gastos variáveis em 8% reverte a curva.`,
      monthlySave: save,
      yearlySave: save * 12
    });
  }

  // Tip 5: Pending bills reminder
  if (summary.pendingExpense > 0) {
    tips.push({
      severity: 'low',
      icon: 'clock',
      category: 'Contas Pendentes',
      title: `Você tem ${formatCurrency(summary.pendingExpense)} em contas pendentes`,
      detail: `Quite antes do vencimento para evitar multas de 2% + juros de atraso. Clique no status de cada lançamento para marcar como pago.`,
      monthlySave: Math.round(summary.pendingExpense * 0.03),
      yearlySave: Math.round(summary.pendingExpense * 0.03 * 12)
    });
  }

  // Fallback positive tip when finances are super healthy
  if (tips.length === 0) {
    const reserve = Math.max(150, Math.round(Math.max(0, summary.balance) * 0.5));
    tips.push({
      severity: 'good',
      icon: 'shieldCheck',
      category: 'Excelente Controle',
      title: 'Suas finanças estão equilibradas neste mês!',
      detail: `Direcione parte do seu saldo livre (${formatCurrency(reserve)}) para uma reserva com liquidez diária rendendo 100% do CDI.`,
      monthlySave: reserve,
      yearlySave: reserve * 12
    });
  }

  const totalPotentialMonthly = tips.reduce((s, t) => s + (t.monthlySave || 0), 0);

  return {
    score,
    scoreLabel,
    scoreColor,
    tips,
    totalPotentialMonthly,
    totalPotentialYearly: totalPotentialMonthly * 12
  };
}

function getCategorySpecificAdvice(catId, amount, save) {
  const map = {
    alimentacao: `Substituir 2 pedidos de delivery por semana por refeições planejadas pode gerar ~${formatCurrency(save)}/mês de economia imediata.`,
    mercado: `Usar lista fechada, comparar atacarejos e evitar ir ao mercado com fome reduz desperdícios em até 15% (${formatCurrency(save)}/mês).`,
    cartao_credito: `Evite parcelamentos longos que comprometem meses futuros e concentre gastos variáveis no débito/Pix para sentir o impacto real.`,
    gastos_pessoais: `Aplique a regra das 48 horas antes de compras por impulso — isso costuma cortar cerca de ${formatCurrency(save)}/mês sem perda real de bem-estar.`,
    lazer: `Audite assinaturas de streaming/apps que você usa pouco e alterne serviços mês a mês para economizar ${formatCurrency(save)}/mês.`,
    transporte: `Agrupar trajetos, monitorar apps de combustível e calibrar pneus semanalmente ajuda a poupar cerca de ${formatCurrency(save)}/mês.`,
    moradia: `Moradia tem peso alto no orçamento; avalie renegociar reajustes ou reduzir custos acessórios ligados à casa.`,
    contas: `Ajustar temperatura do chuveiro, tirar aparelhos de stand-by e usar LED pode reduzir a conta em até 15%.`
  };
  return (
    map[catId] ||
    `Reduzir essa categoria gradualmente libera aproximadamente ${formatCurrency(save)}/mês (${formatCurrency(save * 12)}/ano) para suas metas.`
  );
}

// Build the prompt shared by server proxy (/api/gemini) and direct Gemini call
function buildAdvisorPrompt(summary, forecast, monthLabel) {
  const topCats = Object.entries(summary.byCategory)
    .sort((a, b) => b[1] - a[1])
    .map(([id, val]) => `${getCategoryById(id, 'expense').name}: ${formatCurrency(val)}`)
    .join(', ');

  return `Você é um consultor financeiro pessoal brasileiro objetivo e prático.
Analise os dados do mês de ${monthLabel}:
- Entradas totais: ${formatCurrency(summary.totalIncome)}
- Saídas totais: ${formatCurrency(summary.totalExpense)}
- Saldo atual: ${formatCurrency(summary.balance)}
- Contas pendentes: ${formatCurrency(summary.pendingExpense)}
- Gastos por categoria: ${topCats || 'Nenhum gasto registrado'}
- Previsão estatística do próximo mês: ${formatCurrency(forecast.nextMonthForecast)} (tendência: ${forecast.trendPct.toFixed(1)}%/mês)

Responda em português do Brasil, de forma concisa (máximo 180 palavras), com:
1. Diagnóstico rápido da saúde financeira.
2. Previsão comentada de riscos para os próximos 30 dias.
3. 3 ações práticas e numeradas para economizar dinheiro já nesta semana.`;
}

// Always-available smart offline/local AI report (never fails, zero API key required)
export function generateSmartLocalReport(summary, forecast, health, monthLabel) {
  const topCats = Object.entries(summary.byCategory)
    .map(([id, val]) => ({ name: getCategoryById(id, 'expense').name, val }))
    .sort((a, b) => b.val - a.val)
    .slice(0, 3);

  const savingsRate = summary.totalIncome > 0 ? ((summary.balance / summary.totalIncome) * 100).toFixed(1) : '0.0';
  const trendText =
    forecast.trendPct > 1
      ? `alta de +${forecast.trendPct.toFixed(1)}%/mês`
      : forecast.trendPct < -1
      ? `queda de ${forecast.trendPct.toFixed(1)}%/mês`
      : 'estabilidade';

  const topStr =
    topCats.length > 0
      ? topCats.map((c, i) => `${i + 1}) ${c.name} (${formatCurrency(c.val)})`).join(' • ')
      : 'Nenhuma despesa registrada neste mês ainda.';

  const actions = health.tips
    .slice(0, 3)
    .map((t, i) => `${i + 1}. ${t.title}: ${t.detail}`)
    .join('\n');

  return `1. Diagnóstico de ${monthLabel} (Score ${health.score}/100 — ${health.scoreLabel})
Entradas de ${formatCurrency(summary.totalIncome)} contra saídas de ${formatCurrency(summary.totalExpense)}, deixando saldo de ${formatCurrency(summary.balance)} (${savingsRate}% da renda). Maiores pesos: ${topStr}

2. Previsão & Riscos para os próximos 30 dias
Tendência atual de ${trendText}, com projeção de ${formatCurrency(forecast.nextMonthForecast)} para o próximo mês (confiança de ${forecast.confidenceScore}%).${summary.pendingExpense > 0 ? ` Atenção: você ainda possui ${formatCurrency(summary.pendingExpense)} em contas pendentes neste mês.` : ' Todas as contas lançadas neste mês estão quitadas.'}

3. Plano de Ação (Economia estimada: ~${formatCurrency(health.totalPotentialMonthly)}/mês)
${actions}`;
}

// Smart runner: tries Vercel /api/gemini -> user's local Gemini key -> instant local AI report
export async function runFinancialAdvisor({ apiKey, appPin, summary, forecast, health, monthLabel }) {
  const prompt = buildAdvisorPrompt(summary, forecast, monthLabel);

  // 1. Try Vercel Server Proxy (/api/gemini) first (keeps GEMINI_API_KEY hidden on server)
  let serverNote = '';
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (appPin) headers['X-App-Pin'] = String(appPin).trim();
    const res = await fetch('/api/gemini', {
      method: 'POST',
      headers,
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(18000) : undefined,
      body: JSON.stringify({ prompt })
    });
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json().catch(() => null) : null;
    if (res.ok && data?.text) {
      return { text: data.text, source: `Google Gemini (${data.model || 'Vercel'})` };
    }
    if (data?.error) serverNote = data.error;
  } catch {
    // Running locally — continue to next fallback
  }

  // 2. Try user's local Gemini API key if provided in Settings
  if (apiKey && apiKey.trim()) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.5, maxOutputTokens: 500 }
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Erro na API Gemini (${res.status}): ${errText.slice(0, 140)}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text) return { text, source: 'Google Gemini' };
  }

  // 3. Instant Smart Local AI Report (works 100% offline, zero key required)
  return {
    text: generateSmartLocalReport(summary, forecast, health, monthLabel),
    source: 'Motor IA Local',
    note: serverNote
  };
}

