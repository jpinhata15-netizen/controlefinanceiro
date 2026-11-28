// Main Application Controller (Startup UI + Custom SVG Icons + Month-to-Month Rollover)
import { iconSVG } from './icons.js';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  getCategoryById
} from './categories.js';
import {
  store,
  formatCurrency,
  formatMonthLabel,
  getCurrentMonthKey,
  shiftMonthKey
} from './store.js';
import {
  renderMonthlyFlowChart,
  renderCategoryDonutChart,
  renderForecastChart
} from './charts.js';
import {
  computeAIForecast,
  computeHealthAndTips,
  runFinancialAdvisor
} from './ai-engine.js';
import { initPWA, promptInstallApp } from './pwa.js';

let activeTab = 'dashboard';
let selectedMonth = getCurrentMonthKey();
let modalType = 'expense';
let modalCategory = 'mercado';
let modalPaymentMethod = 'Pix';
let toastTimer = null;

const $ = (id) => document.getElementById(id);

function hydrateStaticIcons() {
  document.querySelectorAll('[data-ico]').forEach((el) => {
    const name = el.dataset.ico;
    const size = el.classList.contains('bnav-fab') ? 24 : 18;
    el.innerHTML = iconSVG(name, size);
  });
}

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  $('btnThemeToggle').innerHTML = iconSVG(theme === 'light' ? 'moon' : 'sun', 17);
}

function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${tab}`);
  });
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  requestAnimationFrame(() => renderActiveCharts());
}

// -------------------------------------------------------------------------
// RENDERING
// -------------------------------------------------------------------------
function renderQuickCategoryChips() {
  const grid = $('quickCategoryGrid');
  grid.innerHTML = EXPENSE_CATEGORIES.map(
    (cat) => `
      <button class="quick-chip" data-quick-cat="${cat.id}" style="--chip-color:${cat.color}">
        <span class="chip-ico-wrap">${iconSVG(cat.icon, 16)}</span>
        <span>${cat.name}</span>
      </button>
    `
  ).join('');

  grid.querySelectorAll('[data-quick-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openModal({ type: 'expense', category: btn.dataset.quickCat });
    });
  });
}

function populateCategoryFilter() {
  const sel = $('txCatFilter');
  const current = sel.value;
  const allCats = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];
  sel.innerHTML =
    `<option value="all">Todas Categorias</option>` +
    allCats.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
  if ([...sel.options].some((o) => o.value === current)) {
    sel.value = current;
  }
}

function renderDashboard() {
  const summary = store.getMonthSummary(selectedMonth);
  const settings = store.getSettings();
  const forecast = computeAIForecast(store, selectedMonth);
  const cumulative = store.getCumulativeBalance(selectedMonth);
  const monthLabel = formatMonthLabel(selectedMonth);

  $('currentMonthLabel').textContent = monthLabel;
  $('heroMonthTitle').textContent = `Resumo de ${monthLabel}`;
  $('sampleBanner').classList.toggle('hidden', !settings.isSampleData);

  // Cumulative net worth across saved months
  const cumText = formatCurrency(cumulative.total);
  $('sidebarCumulative').textContent = cumText;
  $('sidebarCumulative').style.color = cumulative.total >= 0 ? 'var(--income)' : 'var(--expense)';
  $('sidebarMonthsSaved').textContent = `${cumulative.monthsCount} ${cumulative.monthsCount === 1 ? 'mês salvo' : 'meses salvos'}`;
  $('heroCumulativeVal').textContent = cumText;
  $('heroCumulativeVal').style.color = cumulative.total >= 0 ? 'var(--income)' : 'var(--expense)';

  // Recurring rollover banner for new/future months
  const copyableRecurring = store.getPreviousMonthRecurring(selectedMonth);
  const showRecurringBanner = copyableRecurring.length > 0;
  $('recurringBanner').classList.toggle('hidden', !showRecurringBanner);
  if (showRecurringBanner) {
    $('recurringBannerText').innerHTML = `Encontramos <strong>${copyableRecurring.length} ${copyableRecurring.length === 1 ? 'lançamento fixo' : 'lançamentos fixos'}</strong> do mês anterior ainda não lançados em ${monthLabel}.`;
  }

  // KPIs
  $('kpiIncome').textContent = formatCurrency(summary.totalIncome);
  $('kpiIncomeSub').textContent = `Recebido: ${formatCurrency(summary.receivedIncome)}`;

  $('kpiExpense').textContent = formatCurrency(summary.totalExpense);
  $('kpiSpentPctBadge').textContent = `${summary.spentPct.toFixed(0)}% da renda`;
  $('kpiExpenseSub').textContent = `Pendente: ${formatCurrency(summary.pendingExpense)}`;

  $('kpiBalance').textContent = formatCurrency(summary.balance);
  $('kpiBalance').style.color = summary.balance >= 0 ? 'var(--income)' : 'var(--expense)';
  $('kpiSavingsBadge').textContent = `${summary.savingsPct.toFixed(0)}% poupado`;
  $('kpiBalanceSub').textContent = `Meta de economia: ${settings.savingsGoalPct}%`;

  $('kpiAiForecast').textContent = formatCurrency(forecast.nextMonthForecast);
  const trendSign = forecast.trendPct > 0.5 ? '+' : '';
  $('kpiAiTrendBadge').textContent =
    Math.abs(forecast.trendPct) < 0.8
      ? 'Estável'
      : `${trendSign}${forecast.trendPct.toFixed(1)}%/mês`;

  renderTransactionsList();
}

function renderTransactionsList() {
  const txs = store.getMonthTransactions(selectedMonth);
  const query = ($('txSearch').value || '').trim().toLowerCase();
  const typeFilter = $('txTypeFilter').value;
  const catFilter = $('txCatFilter').value;

  const filtered = txs.filter((t) => {
    if (typeFilter === 'income' && t.type !== 'income') return false;
    if (typeFilter === 'expense' && t.type !== 'expense') return false;
    if (typeFilter === 'pending' && t.status !== 'pending') return false;
    if (catFilter !== 'all' && t.category !== catFilter) return false;
    if (query) {
      const cat = getCategoryById(t.category, t.type);
      const hay = `${t.description} ${cat.name} ${t.paymentMethod} ${t.notes}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  $('txCountLabel').textContent = `${filtered.length} ${filtered.length === 1 ? 'lançamento' : 'lançamentos'} em ${formatMonthLabel(selectedMonth)}`;

  const listEl = $('txList');
  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Nenhum lançamento encontrado neste mês. Clique em uma categoria acima ou em <strong>+ Entrada / - Despesa</strong> para registrar.</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((tx) => {
      const cat = getCategoryById(tx.category, tx.type);
      const dateStr = tx.date.split('-').reverse().join('/');
      const statusLabel =
        tx.status === 'paid'
          ? tx.type === 'income'
            ? 'Recebido'
            : 'Pago'
          : tx.type === 'income'
          ? 'A Receber'
          : 'Pendente';

      return `
        <div class="tx-item">
          <div class="tx-left">
            <div class="tx-icon" style="background:${cat.bg};color:${cat.color}">${iconSVG(cat.icon, 19)}</div>
            <div class="tx-info">
              <div class="tx-desc">${escapeHTML(tx.description)}</div>
              <div class="tx-meta">
                <span>${cat.name}</span>
                <span>•</span>
                <span>${dateStr}</span>
                <span>•</span>
                <span>${escapeHTML(tx.paymentMethod || 'Pix')}</span>
                ${tx.recurring ? `<span class="tx-recurring-tag">• ${iconSVG('repeat', 12)} Fixa</span>` : ''}
              </div>
            </div>
          </div>
          <div class="tx-right">
            <button class="status-btn ${tx.status}" data-toggle-status="${tx.id}" title="Clique para alternar Pago/Pendente">
              ${statusLabel}
            </button>
            <div class="tx-amount ${tx.type}">
              ${tx.type === 'income' ? '+' : '-'} ${formatCurrency(tx.amount)}
            </div>
            <div class="tx-actions">
              <button class="tx-act-btn" data-edit-tx="${tx.id}" title="Editar">${iconSVG('edit', 15)}</button>
              <button class="tx-act-btn" data-del-tx="${tx.id}" title="Excluir">${iconSVG('trash', 15)}</button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-toggle-status]').forEach((b) => {
    b.addEventListener('click', () => {
      store.toggleStatus(b.dataset.toggleStatus);
      showToast('Status atualizado!');
    });
  });

  listEl.querySelectorAll('[data-edit-tx]').forEach((b) => {
    b.addEventListener('click', () => {
      const tx = store.getTransactions().find((t) => t.id === b.dataset.editTx);
      if (tx) openModal({ editTx: tx });
    });
  });

  listEl.querySelectorAll('[data-del-tx]').forEach((b) => {
    b.addEventListener('click', () => {
      if (confirm('Excluir este lançamento?')) {
        store.deleteTransaction(b.dataset.delTx);
        showToast('Lançamento excluído.');
      }
    });
  });
}

function renderAnalytics() {
  const summary = store.getMonthSummary(selectedMonth);
  const forecast = computeAIForecast(store, selectedMonth);
  const health = computeHealthAndTips(store, selectedMonth, forecast);

  const deg = Math.round((health.score / 100) * 360);
  $('healthScoreRing').style.background = `conic-gradient(${health.scoreColor} ${deg}deg, var(--bg-soft) ${deg}deg)`;
  $('healthScoreNum').textContent = health.score;
  $('healthScoreNum').style.color = health.scoreColor;
  $('healthScoreLabel').textContent = health.scoreLabel;

  $('potentialMonthlySave').textContent = `${formatCurrency(health.totalPotentialMonthly)} / mês`;
  $('potentialYearlySave').textContent = `${formatCurrency(health.totalPotentialYearly)} / ano`;
  $('paidRateText').textContent = `${summary.paidPct.toFixed(0)}% das despesas pagas`;

  const items = Object.entries(summary.byCategory)
    .map(([id, amount]) => ({ ...getCategoryById(id, 'expense'), amount }))
    .sort((a, b) => b.amount - a.amount);

  const bdEl = $('categoryBreakdownList');
  if (items.length === 0) {
    bdEl.innerHTML = `<div class="empty-state">Nenhuma despesa registrada em ${formatMonthLabel(selectedMonth)}.</div>`;
  } else {
    bdEl.innerHTML = items
      .map((item) => {
        const pctOfExp = summary.totalExpense > 0 ? (item.amount / summary.totalExpense) * 100 : 0;
        const pctOfInc = summary.totalIncome > 0 ? (item.amount / summary.totalIncome) * 100 : 0;
        const overIdeal = summary.totalIncome > 0 && item.id !== 'investimentos' && pctOfInc > item.idealPct + 3;
        return `
          <div class="bd-row">
            <div class="bd-top">
              <div class="bd-name">
                <span class="bd-ico" style="background:${item.bg};color:${item.color}">${iconSVG(item.icon, 14)}</span>
                <span>${item.name}</span>
                ${overIdeal ? `<span class="kpi-badge expense">Acima do ideal (${item.idealPct}%)</span>` : ''}
              </div>
              <div>
                <strong>${formatCurrency(item.amount)}</strong>
                <span class="muted"> (${pctOfExp.toFixed(1)}%)</span>
              </div>
            </div>
            <div class="bd-bar-bg">
              <div class="bd-bar-fill" style="width:${Math.min(100, pctOfExp)}%;background:${item.color}"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  $('savingsTipsGrid').innerHTML = health.tips
    .map(
      (tip) => `
      <article class="tip-card ${tip.severity}">
        <div class="tip-head">
          <span class="tip-cat">${iconSVG(tip.icon, 15)} ${escapeHTML(tip.category)}</span>
          ${tip.monthlySave > 0 ? `<span class="tip-save-pill">Economize ~${formatCurrency(tip.monthlySave)}/mês</span>` : ''}
        </div>
        <div class="tip-title">${escapeHTML(tip.title)}</div>
        <div class="tip-detail">${escapeHTML(tip.detail)}</div>
      </article>
    `
    )
    .join('');
}

function renderForecast() {
  const forecast = computeAIForecast(store, selectedMonth);

  $('fcCurrentProjected').textContent = formatCurrency(forecast.currentMonthProjected);
  $('fcNextMonth').textContent = formatCurrency(forecast.nextMonthForecast);
  const f1 = forecast.futureMonths[0];
  $('fcNextRange').textContent = f1 ? `Faixa: ${formatCurrency(f1.lower)} – ${formatCurrency(f1.upper)}` : '';

  const sign = forecast.trendPct > 0.5 ? '+' : '';
  $('fcTrendBadge').textContent = `${sign}${forecast.trendPct.toFixed(1)}%/mês`;

  $('fcProjectedBalance').textContent = formatCurrency(forecast.projectedBalanceNext);
  $('fcProjectedBalance').style.color = forecast.projectedBalanceNext >= 0 ? 'var(--income)' : 'var(--expense)';

  $('fcConfidence').textContent = `${forecast.confidenceScore}%`;
  $('fcHistoryBadge').textContent = `${forecast.historyCount} ${forecast.historyCount === 1 ? 'mês' : 'meses'}`;

  const fcList = $('categoryForecastList');
  if (forecast.categoryForecasts.length === 0) {
    fcList.innerHTML = `<div class="empty-state">Adicione despesas para ativar a previsão por categoria.</div>`;
  } else {
    fcList.innerHTML = forecast.categoryForecasts
      .map((c) => {
        const badge =
          c.deltaPct > 12
            ? `<span class="kpi-badge expense">+${c.deltaPct.toFixed(0)}%</span>`
            : c.deltaPct < -10
            ? `<span class="kpi-badge income">${c.deltaPct.toFixed(0)}%</span>`
            : `<span class="kpi-badge neutral">Na média</span>`;
        return `
          <div class="fc-cat-card">
            <div class="fc-cat-top">
              <span class="fc-cat-name">
                <span class="bd-ico" style="background:${c.bg};color:${c.color}">${iconSVG(c.icon, 14)}</span>
                ${c.name}
              </span>
              ${badge}
            </div>
            <div class="fc-cat-nums">
              <span>Atual: <strong>${formatCurrency(c.currentAmt)}</strong></span>
              <span>Média: <strong>${formatCurrency(c.histAvg)}</strong></span>
            </div>
            <div class="fc-cat-nums">
              <span>Previsão Próx. Mês:</span>
              <strong style="color:var(--ai)">${formatCurrency(c.predictedNext)}</strong>
            </div>
          </div>
        `;
      })
      .join('');
  }

  updateSimulator();
}

function updateSimulator() {
  const cutPct = Number($('simCutRange').value) || 15;
  $('simCutPctLabel').textContent = `${cutPct}%`;

  const summary = store.getMonthSummary(selectedMonth);
  const variableCats = ['cartao_credito', 'alimentacao', 'gastos_pessoais', 'lazer', 'mercado', 'transporte', 'outros'];
  const variableBase = variableCats.reduce((s, id) => s + (summary.byCategory[id] || 0), 0);
  const base = variableBase > 0 ? variableBase : summary.totalExpense * 0.5;

  const monthlySave = (base * cutPct) / 100;
  const yearlySave = monthlySave * 12;
  const r = 0.0085;
  const invested12m = monthlySave * (((1 + r) ** 12 - 1) / r);

  $('simMonthlyOut').textContent = formatCurrency(monthlySave);
  $('simYearlyOut').textContent = formatCurrency(yearlySave);
  $('simCdiOut').textContent = formatCurrency(invested12m);
}

function renderSettings() {
  const s = store.getSettings();
  $('setSavingsGoal').value = s.savingsGoalPct;
  $('setExpenseLimit').value = s.monthlyExpenseLimit;
  $('setGeminiKey').value = s.geminiApiKey || '';
  $('setTursoUrl').value = s.tursoUrl || '';
  $('setTursoToken').value = s.tursoToken || '';

  const proxy = store.getServerProxyInfo();
  const usingVercel = proxy.configured;
  $('vercelProxyBox').classList.toggle('hidden', !usingVercel);
  $('tursoForm').classList.toggle('hidden', usingVercel);
  $('btnOpenPinModal').classList.toggle('hidden', !(usingVercel && proxy.pinRequired));

  const connectedDirect = !usingVercel && store.isTursoConfigured();
  $('btnSyncNowTurso').classList.toggle('hidden', !connectedDirect);
  $('btnDisconnectTurso').classList.toggle('hidden', !connectedDirect);
}

function openPinModal() {
  $('inputAppPin').value = store.getSettings().appPin || '';
  $('pinModal').classList.remove('hidden');
  setTimeout(() => $('inputAppPin').focus(), 40);
}

function closePinModal() {
  $('pinModal').classList.add('hidden');
}

function renderSyncStatus(status) {
  const dot = $('topSyncDot');
  const txt = $('topSyncText');
  const badge = $('tursoBadge');

  dot.className = 'sync-dot ' + (status.state === 'pin_required' ? 'offline' : status.state || '');
  if (status.state === 'synced') {
    txt.textContent = 'Turso OK';
    badge.className = 'kpi-badge income';
    badge.textContent = status.message;
  } else if (status.state === 'syncing') {
    txt.textContent = 'Sincronizando...';
    badge.className = 'kpi-badge ai';
    badge.textContent = 'Sincronizando...';
  } else if (status.state === 'pin_required') {
    txt.textContent = 'Digitar PIN';
    badge.className = 'kpi-badge expense';
    badge.textContent = 'PIN necessário';
  } else if (status.state === 'error') {
    txt.textContent = 'Erro Sync';
    badge.className = 'kpi-badge expense';
    badge.textContent = status.message;
  } else if (status.state === 'offline') {
    txt.textContent = 'Offline';
    badge.className = 'kpi-badge neutral';
    badge.textContent = status.message;
  } else {
    txt.textContent = 'Local';
    badge.className = 'kpi-badge neutral';
    badge.textContent = 'Desconectado';
  }
}

function renderActiveCharts() {
  if (activeTab === 'dashboard') {
    const history = store.getMonthlyHistory(selectedMonth, 6);
    renderMonthlyFlowChart($('monthlyFlowCanvas'), $('monthlyFlowTooltip'), history);
  } else if (activeTab === 'analytics') {
    const summary = store.getMonthSummary(selectedMonth);
    const items = Object.entries(summary.byCategory)
      .map(([id, amount]) => ({ ...getCategoryById(id, 'expense'), amount }))
      .sort((a, b) => b.amount - a.amount);
    renderCategoryDonutChart($('categoryDonutCanvas'), items, (catId) => {
      $('txCatFilter').value = catId;
      $('txTypeFilter').value = 'expense';
      switchTab('dashboard');
      renderTransactionsList();
      showToast(`Filtrando por ${getCategoryById(catId, 'expense').name}`);
    });
  } else if (activeTab === 'forecast') {
    const forecast = computeAIForecast(store, selectedMonth);
    renderForecastChart($('forecastCanvas'), $('forecastTooltip'), forecast.chartSeries);
  }
}

function renderAll() {
  renderDashboard();
  renderAnalytics();
  renderForecast();
  renderSettings();
  requestAnimationFrame(() => renderActiveCharts());
}

// -------------------------------------------------------------------------
// MODAL: ADD / EDIT TRANSACTION
// -------------------------------------------------------------------------
function renderModalPickers() {
  const list = modalType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  if (!list.some((c) => c.id === modalCategory)) {
    modalCategory = list[0].id;
  }

  const activeCat = list.find((c) => c.id === modalCategory);
  $('txDescription').placeholder = activeCat?.placeholder || 'Descrição do lançamento';
  $('txDescLabel').textContent =
    modalCategory === 'outros' || modalCategory === 'outros_entrada'
      ? 'Descrição personalizada (Outros)'
      : 'Descrição';

  $('modalCategoryPicker').innerHTML = list
    .map(
      (c) => `
      <button type="button" class="cat-opt ${c.id === modalCategory ? 'selected' : ''}" data-pick-cat="${c.id}" style="--cat-color:${c.color}">
        <span class="cat-opt-ico">${iconSVG(c.icon, 15)}</span>
        <span>${c.name}</span>
      </button>
    `
    )
    .join('');

  $('modalCategoryPicker').querySelectorAll('[data-pick-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      modalCategory = btn.dataset.pickCat;
      renderModalPickers();
    });
  });

  $('paymentMethodPicker').innerHTML = PAYMENT_METHODS.map(
    (pm) => `
      <button type="button" class="pill-opt ${pm === modalPaymentMethod ? 'selected' : ''}" data-pick-pm="${pm}">
        ${pm}
      </button>
    `
  ).join('');

  $('paymentMethodPicker').querySelectorAll('[data-pick-pm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      modalPaymentMethod = btn.dataset.pickPm;
      renderModalPickers();
    });
  });

  document.querySelectorAll('.type-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.type === modalType);
  });
}

function openModal({ type = 'expense', category = null, editTx = null } = {}) {
  const form = $('txForm');
  form.reset();

  if (editTx) {
    $('modalTitle').textContent = 'Editar Lançamento';
    $('txId').value = editTx.id;
    modalType = editTx.type;
    modalCategory = editTx.category;
    modalPaymentMethod = editTx.paymentMethod || 'Pix';
    $('txAmount').value = editTx.amount;
    $('txDate').value = editTx.date;
    $('txDescription').value = editTx.description;
    $('txStatus').value = editTx.status;
    $('txRecurring').checked = Boolean(editTx.recurring);
    $('txNotes').value = editTx.notes || '';
  } else {
    $('modalTitle').textContent = type === 'income' ? 'Nova Entrada' : 'Nova Despesa';
    $('txId').value = '';
    modalType = type;
    modalCategory = category || (type === 'income' ? 'salario' : 'mercado');
    modalPaymentMethod = 'Pix';
    const today = new Date().toISOString().slice(0, 10);
    $('txDate').value = today.startsWith(selectedMonth) ? today : `${selectedMonth}-10`;
    $('txStatus').value = 'paid';
    $('txRecurring').checked = ['internet', 'celular', 'moradia', 'salario'].includes(modalCategory);
  }

  renderModalPickers();
  $('txModal').classList.remove('hidden');
  setTimeout(() => $('txAmount').focus(), 40);
}

function closeModal() {
  $('txModal').classList.add('hidden');
}

// -------------------------------------------------------------------------
// HELPERS & EVENTS
// -------------------------------------------------------------------------
function escapeHTML(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function bindEvents() {
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.goto));
  });

  $('btnPrevMonth').addEventListener('click', () => {
    selectedMonth = shiftMonthKey(selectedMonth, -1);
    renderAll();
  });
  $('btnNextMonth').addEventListener('click', () => {
    selectedMonth = shiftMonthKey(selectedMonth, 1);
    renderAll();
  });

  $('btnCopyRecurring').addEventListener('click', () => {
    const count = store.duplicateRecurringToMonth(selectedMonth);
    if (count > 0) {
      showToast(`${count} contas fixas repetidas para ${formatMonthLabel(selectedMonth)}!`);
    }
  });

  $('btnQuickIncome').addEventListener('click', () => openModal({ type: 'income' }));
  $('btnAddIncomeChip').addEventListener('click', () => openModal({ type: 'income' }));
  $('btnQuickExpense').addEventListener('click', () => openModal({ type: 'expense' }));
  $('btnMobileFab').addEventListener('click', () => openModal({ type: 'expense' }));

  $('btnThemeToggle').addEventListener('click', () => {
    const next = store.getSettings().theme === 'dark' ? 'light' : 'dark';
    store.updateSettings({ theme: next });
    applyTheme(next);
    renderActiveCharts();
  });

  $('txSearch').addEventListener('input', renderTransactionsList);
  $('txTypeFilter').addEventListener('change', renderTransactionsList);
  $('txCatFilter').addEventListener('change', renderTransactionsList);

  $('btnCloseModal').addEventListener('click', closeModal);
  $('btnCancelModal').addEventListener('click', closeModal);
  $('txModal').addEventListener('click', (e) => {
    if (e.target === $('txModal')) closeModal();
  });

  document.querySelectorAll('.type-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      modalType = btn.dataset.type;
      $('modalTitle').textContent = $('txId').value
        ? 'Editar Lançamento'
        : modalType === 'income'
        ? 'Nova Entrada'
        : 'Nova Despesa';
      renderModalPickers();
    });
  });

  $('txForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = $('txId').value;
    const payload = {
      type: modalType,
      category: modalCategory,
      amount: parseFloat($('txAmount').value),
      date: $('txDate').value,
      description: $('txDescription').value.trim(),
      paymentMethod: modalPaymentMethod,
      status: $('txStatus').value,
      recurring: $('txRecurring').checked,
      notes: $('txNotes').value.trim()
    };

    if (!payload.amount || payload.amount <= 0) {
      showToast('Informe um valor maior que zero.');
      return;
    }

    if (id) {
      store.updateTransaction(id, payload);
      showToast('Lançamento atualizado!');
    } else {
      store.addTransaction(payload);
      const txMonth = payload.date.slice(0, 7);
      if (txMonth) selectedMonth = txMonth;
      showToast(modalType === 'income' ? 'Entrada registrada!' : 'Despesa registrada!');
    }
    closeModal();
  });

  $('simCutRange').addEventListener('input', updateSimulator);

  $('btnRunGemini').addEventListener('click', async () => {
    const settings = store.getSettings();
    const out = $('geminiOutput');
    const btn = $('btnRunGemini');
    btn.disabled = true;
    btn.textContent = 'Analisando...';
    out.textContent = 'Analisando suas entradas, despesas e tendências do mês...';
    try {
      const summary = store.getMonthSummary(selectedMonth);
      const forecast = computeAIForecast(store, selectedMonth);
      const health = computeHealthAndTips(store, selectedMonth, forecast);
      const result = await runFinancialAdvisor({
        apiKey: settings.geminiApiKey,
        appPin: settings.appPin,
        summary,
        forecast,
        health,
        monthLabel: formatMonthLabel(selectedMonth)
      });
      const formattedText = escapeHTML(result.text)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/^\s*[\*\-]\s+/gm, '• ');
      const noteHtml = result.note
        ? `<div class="muted" style="font-size:11.5px;margin-top:10px;border-top:1px solid var(--border);padding-top:8px">Info Gemini: ${escapeHTML(result.note)}</div>`
        : '';
      out.innerHTML = `<div style="margin-bottom:8px"><span class="kpi-badge ai">${escapeHTML(result.source)}</span></div><div>${formattedText}</div>${noteHtml}`;
    } catch (err) {
      out.innerHTML = `<span style="color:var(--expense)">Erro: ${escapeHTML(err.message)}</span>`;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Gerar Análise IA';
    }
  });

  // Turso Cloud Sync Controls
  const triggerManualSync = async () => {
    try {
      const res = await store.syncWithTurso();
      if (res.ok) showToast(`Turso sincronizado! (${res.total} lançamentos)`);
      else if (res.reason === 'pin_required') openPinModal();
    } catch (err) {
      if (err.code === 'PIN_REQUIRED') {
        openPinModal();
        showToast('PIN incorreto. Tente novamente.');
      } else {
        showToast(`Erro Turso: ${err.message}`);
      }
    }
  };

  $('btnTopSync').addEventListener('click', async () => {
    if (!store.isTursoConfigured()) {
      switchTab('settings');
      showToast('Configure o Turso na Vercel ou cole URL e Token aqui.');
      return;
    }
    await triggerManualSync();
  });

  $('btnVercelSyncNow').addEventListener('click', triggerManualSync);
  $('btnOpenPinModal').addEventListener('click', openPinModal);
  $('btnClosePinModal').addEventListener('click', closePinModal);
  $('btnCancelPin').addEventListener('click', closePinModal);
  $('pinModal').addEventListener('click', (e) => {
    if (e.target === $('pinModal')) closePinModal();
  });

  $('pinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = $('inputAppPin').value.trim();
    if (!pin) return;
    store.updateSettings({ appPin: pin }, { skipPush: true });
    try {
      const res = await store.syncWithTurso();
      if (res.ok) {
        closePinModal();
        store.startRealtimeSync(8000);
        showToast(`Desbloqueado e sincronizado ao vivo! (${res.total} lançamentos)`);
      }
    } catch (err) {
      if (err.code === 'PIN_REQUIRED') {
        showToast('PIN incorreto. Verifique a variável APP_ACCESS_PIN na Vercel.');
      } else {
        showToast(`Erro ao sincronizar: ${err.message}`);
      }
    }
  });

  $('tursoForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = $('setTursoUrl').value.trim();
    const token = $('setTursoToken').value.trim();
    if (!url || !token) {
      showToast('Preencha a URL do banco e o Auth Token do Turso.');
      return;
    }
    const btn = $('btnConnectTurso');
    btn.disabled = true;
    store.updateSettings({ tursoUrl: url, tursoToken: token }, { skipPush: true });
    try {
      const res = await store.syncWithTurso();
      if (res.ok) {
        store.startRealtimeSync(8000);
        showToast(`Conectado ao Turso! ${res.total} lançamentos sincronizados.`);
      }
    } catch (err) {
      showToast(`Falha ao conectar no Turso: ${err.message}`);
    } finally {
      btn.disabled = false;
    }
  });

  $('btnSyncNowTurso').addEventListener('click', async () => {
    try {
      const res = await store.syncWithTurso();
      if (res.ok) showToast(`Sincronizado! (${res.total} lançamentos)`);
    } catch (err) {
      showToast(`Erro ao sincronizar: ${err.message}`);
    }
  });

  $('btnDisconnectTurso').addEventListener('click', () => {
    if (confirm('Desconectar o Turso neste aparelho? Seus dados locais continuam salvos aqui.')) {
      store.stopRealtimeSync();
      store.updateSettings({ tursoUrl: '', tursoToken: '', lastSyncedAt: null }, { skipPush: true });
      store.setSyncStatus('local', 'Apenas neste aparelho');
      showToast('Turso desconectado neste aparelho.');
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && store.isTursoConfigured() && navigator.onLine) {
      store.syncWithTurso({ silent: true, background: true });
    }
  });

  window.addEventListener('focus', () => {
    if (store.isTursoConfigured() && navigator.onLine) {
      store.syncWithTurso({ silent: true, background: true });
    }
  });

  $('settingsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    store.updateSettings({
      savingsGoalPct: Number($('setSavingsGoal').value) || 20,
      monthlyExpenseLimit: Number($('setExpenseLimit').value) || 4500,
      geminiApiKey: $('setGeminiKey').value.trim()
    });
    showToast('Configurações salvas!');
  });

  $('btnClearSample').addEventListener('click', () => {
    if (confirm('Limpar os dados de exemplo para começar com suas finanças reais?')) {
      store.clearAllTransactions();
      showToast('Tudo limpo! Pode lançar suas entradas e saídas.');
    }
  });

  $('btnLoadSample').addEventListener('click', () => {
    if (confirm('Substituir os lançamentos atuais pelos dados de exemplo?')) {
      store.loadSampleData();
      selectedMonth = getCurrentMonthKey();
      showToast('Dados de exemplo carregados!');
    }
  });

  $('btnClearAll').addEventListener('click', () => {
    if (confirm('Tem certeza que deseja apagar TODOS os lançamentos? Faça um backup JSON antes se quiser guardar.')) {
      store.clearAllTransactions();
      showToast('Todos os lançamentos foram apagados.');
    }
  });

  $('btnExportCSV').addEventListener('click', () => {
    const csv = store.exportCSV();
    downloadFile(`FinancaPro_${selectedMonth}.csv`, csv, 'text/csv;charset=utf-8;');
    showToast('Planilha CSV exportada!');
  });

  $('btnExportJSON').addEventListener('click', () => {
    const json = store.exportJSON();
    downloadFile(`FinancaPro_Backup_${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json');
    showToast('Backup JSON baixado!');
  });

  $('inputImportJSON').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      store.importJSON(text);
      showToast('Backup restaurado com sucesso!');
    } catch (err) {
      showToast(`Erro ao importar: ${err.message}`);
    }
    e.target.value = '';
  });

  const handleInstall = async () => {
    const res = await promptInstallApp();
    if (res.outcome === 'accepted') showToast('FinançaPro instalado!');
  };
  $('btnInstallDesktop').addEventListener('click', handleInstall);
  $('btnInstallSettings').addEventListener('click', handleInstall);

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderActiveCharts(), 120);
  });

  const params = new URLSearchParams(location.search);
  if (params.get('tab')) switchTab(params.get('tab'));
  if (params.get('action') === 'new-expense') openModal({ type: 'expense' });
  if (params.get('action') === 'new-income') openModal({ type: 'income' });
}

// -------------------------------------------------------------------------
// INIT
// -------------------------------------------------------------------------
async function init() {
  hydrateStaticIcons();
  applyTheme(store.getSettings().theme);
  renderQuickCategoryChips();
  populateCategoryFilter();
  bindEvents();
  store.subscribe(() => renderAll());
  store.onSyncStatus((st) => renderSyncStatus(st));
  renderAll();

  const proxy = await store.initCloudMode();
  renderSettings();

  if (store.isTursoConfigured() && navigator.onLine) {
    if (proxy.configured && proxy.pinRequired && !store.getSettings().appPin) {
      store.setSyncStatus('pin_required', 'Digite o PIN para sincronizar');
      openPinModal();
    } else {
      await store.syncWithTurso({ silent: true });
      store.startRealtimeSync(8000);
    }
  }

  initPWA({
    onInstallAvailable: (avail) => {
      $('btnInstallDesktop').classList.toggle('hidden', !avail);
      $('btnInstallSettings').classList.toggle('hidden', !avail);
    },
    onInstalled: () => showToast('App instalado na tela inicial!'),
    onConnectionChange: (online) => {
      const dot = document.querySelector('#connectionPill .status-dot');
      if (dot) dot.classList.toggle('offline', !online);
      $('connectionText').textContent = online ? 'Online • Dados locais seguros' : 'Offline • Modo local ativo';
      if (online && store.isTursoConfigured()) {
        store.syncWithTurso({ silent: true });
      }
    }
  });
}

init();
