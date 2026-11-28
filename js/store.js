// Persistent state management + IndexedDB mirror + Turso Cloud Sync + JSON/CSV import-export
import {
  probeServerProxy,
  ensureTursoSchema,
  fetchAllFromTurso,
  upsertTransactionsToTurso,
  upsertSettingsToTurso
} from './turso.js';

const STORAGE_KEY = 'financapro_state_v1';
const IDB_NAME = 'FinancaProDB';
const IDB_STORE = 'state';

// Dual persistence helper: mirrors state into IndexedDB for long-term multi-year durability
function saveToIndexedDB(state) {
  if (typeof indexedDB === 'undefined') return;
  try {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(state, 'main');
      tx.oncomplete = () => db.close();
    };
  } catch (e) {
    // Fallback silently to localStorage
  }
}

function loadFromIndexedDB() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      };
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readonly');
        const getReq = tx.objectStore(IDB_STORE).get('main');
        getReq.onsuccess = () => {
          resolve(getReq.result || null);
          db.close();
        };
        getReq.onerror = () => {
          resolve(null);
          db.close();
        };
      };
    } catch (e) {
      resolve(null);
    }
  });
}

export function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(Number(value) || 0);
}

export function formatMonthLabel(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  const label = date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatShortMonth(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  const mon = date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return `${mon.charAt(0).toUpperCase() + mon.slice(1)}/${String(y).slice(2)}`;
}

export function getCurrentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey, delta) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function uid() {
  return 'tx_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

export function createSeedTransactions() {
  const cur = getCurrentMonthKey();
  const m1 = shiftMonthKey(cur, -3);
  const m2 = shiftMonthKey(cur, -2);
  const m3 = shiftMonthKey(cur, -1);
  const m0 = cur;

  const mk = (monthKey, day, type, description, category, amount, status, paymentMethod, recurring = false, notes = '') => ({
    id: uid(),
    type,
    date: `${monthKey}-${String(day).padStart(2, '0')}`,
    description,
    category,
    amount,
    status,
    paymentMethod,
    recurring,
    notes
  });

  return [
    // 3 months ago
    mk(m1, 5, 'income', 'Salário Mensal', 'salario', 5400, 'paid', 'Pix', true),
    mk(m1, 18, 'income', 'Projeto Freelance', 'freelance', 850, 'paid', 'Pix', false),
    mk(m1, 5, 'expense', 'Aluguel e Condomínio', 'moradia', 1850, 'paid', 'Pix', true),
    mk(m1, 7, 'expense', 'Supermercado do Mês', 'mercado', 720, 'paid', 'Cartão de Débito', true),
    mk(m1, 10, 'expense', 'Internet Fibra 500MB', 'internet', 119.9, 'paid', 'Boleto', true),
    mk(m1, 12, 'expense', 'Plano Celular Pós', 'celular', 69.9, 'paid', 'Cartão de Crédito', true),
    mk(m1, 15, 'expense', 'Fatura Cartão de Crédito', 'cartao_credito', 890, 'paid', 'Pix', true),
    mk(m1, 18, 'expense', 'Restaurantes e Delivery', 'alimentacao', 410, 'paid', 'Cartão de Crédito', false),
    mk(m1, 20, 'expense', 'Energia Elétrica', 'contas', 165, 'paid', 'Pix', true),
    mk(m1, 22, 'expense', 'Combustível e Uber', 'transporte', 290, 'paid', 'Cartão de Crédito', false),
    mk(m1, 25, 'expense', 'Barbeiro e Roupas', 'gastos_pessoais', 220, 'paid', 'Cartão de Débito', false),

    // 2 months ago
    mk(m2, 5, 'income', 'Salário Mensal', 'salario', 5400, 'paid', 'Pix', true),
    mk(m2, 14, 'income', 'Consultoria Extra', 'freelance', 1100, 'paid', 'Pix', false),
    mk(m2, 24, 'income', 'Dividendos & CDB', 'rendimentos', 135, 'paid', 'Transferência', true),
    mk(m2, 5, 'expense', 'Aluguel e Condomínio', 'moradia', 1850, 'paid', 'Pix', true),
    mk(m2, 8, 'expense', 'Compras Supermercado', 'mercado', 790, 'paid', 'Cartão de Débito', true),
    mk(m2, 10, 'expense', 'Internet Fibra 500MB', 'internet', 119.9, 'paid', 'Boleto', true),
    mk(m2, 12, 'expense', 'Plano Celular Pós', 'celular', 69.9, 'paid', 'Cartão de Crédito', true),
    mk(m2, 15, 'expense', 'Fatura Cartão de Crédito', 'cartao_credito', 1080, 'paid', 'Pix', true),
    mk(m2, 19, 'expense', 'iFood e Almoços', 'alimentacao', 520, 'paid', 'Cartão de Crédito', false),
    mk(m2, 20, 'expense', 'Energia Elétrica', 'contas', 182, 'paid', 'Pix', true),
    mk(m2, 23, 'expense', 'Farmácia e Saúde', 'saude', 195, 'paid', 'Pix', false),
    mk(m2, 26, 'expense', 'Gastos Pessoais', 'gastos_pessoais', 310, 'paid', 'Cartão de Crédito', false),
    mk(m2, 28, 'expense', 'Cinema e Streaming', 'lazer', 165, 'paid', 'Cartão de Crédito', true),

    // Last month
    mk(m3, 5, 'income', 'Salário Mensal', 'salario', 5500, 'paid', 'Pix', true),
    mk(m3, 12, 'income', 'Freelance UI/Web', 'freelance', 1200, 'paid', 'Pix', false),
    mk(m3, 25, 'income', 'Rendimentos CDB', 'rendimentos', 148, 'paid', 'Transferência', true),
    mk(m3, 5, 'expense', 'Aluguel e Condomínio', 'moradia', 1850, 'paid', 'Pix', true),
    mk(m3, 8, 'expense', 'Supermercado Mensal', 'mercado', 845, 'paid', 'Cartão de Débito', true),
    mk(m3, 10, 'expense', 'Internet Fibra 500MB', 'internet', 119.9, 'paid', 'Boleto', true),
    mk(m3, 12, 'expense', 'Plano Celular Pós', 'celular', 69.9, 'paid', 'Cartão de Crédito', true),
    mk(m3, 15, 'expense', 'Fatura Cartão de Crédito', 'cartao_credito', 1240, 'paid', 'Pix', true),
    mk(m3, 17, 'expense', 'Delivery e Restaurantes', 'alimentacao', 590, 'paid', 'Cartão de Crédito', false),
    mk(m3, 20, 'expense', 'Energia Elétrica', 'contas', 174, 'paid', 'Pix', true),
    mk(m3, 22, 'expense', 'Combustível', 'transporte', 310, 'paid', 'Cartão de Crédito', false),
    mk(m3, 24, 'expense', 'Cuidados Pessoais', 'gastos_pessoais', 285, 'paid', 'Cartão de Débito', false),
    mk(m3, 27, 'expense', 'Streaming e Lazer', 'lazer', 215, 'paid', 'Cartão de Crédito', true),

    // Current month
    mk(m0, 5, 'income', 'Salário Mensal', 'salario', 5500, 'paid', 'Pix', true),
    mk(m0, 12, 'income', 'Projeto Extra', 'freelance', 950, 'paid', 'Pix', false),
    mk(m0, 25, 'income', 'Rendimentos CDB', 'rendimentos', 156, 'pending', 'Transferência', true),
    mk(m0, 5, 'expense', 'Aluguel e Condomínio', 'moradia', 1850, 'paid', 'Pix', true),
    mk(m0, 7, 'expense', 'Supermercado Atacadão', 'mercado', 685.4, 'paid', 'Cartão de Débito', true),
    mk(m0, 10, 'expense', 'Internet Fibra 500MB', 'internet', 119.9, 'paid', 'Boleto', true),
    mk(m0, 12, 'expense', 'Plano Celular', 'celular', 69.9, 'paid', 'Cartão de Crédito', true),
    mk(m0, 15, 'expense', 'Fatura Cartão de Crédito', 'cartao_credito', 1180, 'pending', 'Pix', true),
    mk(m0, 16, 'expense', 'Almoços e Delivery', 'alimentacao', 445, 'paid', 'Cartão de Crédito', false),
    mk(m0, 18, 'expense', 'Energia Elétrica', 'contas', 168.3, 'pending', 'Pix', true),
    mk(m0, 20, 'expense', 'Combustível e App', 'transporte', 260, 'paid', 'Cartão de Crédito', false),
    mk(m0, 22, 'expense', 'Barbearia e Itens Pessoais', 'gastos_pessoais', 240, 'paid', 'Pix', false),
    mk(m0, 24, 'expense', 'Streaming e Cinema', 'lazer', 149.9, 'pending', 'Cartão de Crédito', true)
  ];
}

const DEFAULT_SETTINGS = {
  theme: 'dark',
  savingsGoalPct: 20,
  monthlyExpenseLimit: 4500,
  geminiApiKey: '',
  tursoUrl: '',
  tursoToken: '',
  appPin: '',
  lastSyncedAt: null,
  isSampleData: true
};

class FinanceStore {
  constructor() {
    this.listeners = new Set();
    this.syncListeners = new Set();
    this.syncStatus = { state: 'local', message: 'Apenas neste aparelho' };
    this.serverProxy = { available: false, configured: false, pinRequired: false };
    this.pushTimer = null;
    this.pollTimer = null;
    this.isSyncing = false;
    this.pendingSync = false;
    this.state = this.load();
    this.hydrateFromIDB();
  }

  onSyncStatus(fn) {
    this.syncListeners.add(fn);
    fn(this.syncStatus);
    return () => this.syncListeners.delete(fn);
  }

  setSyncStatus(state, message) {
    this.syncStatus = { state, message };
    this.syncListeners.forEach((fn) => fn(this.syncStatus));
  }

  async initCloudMode() {
    this.serverProxy = await probeServerProxy();
    return this.serverProxy;
  }

  getServerProxyInfo() {
    return this.serverProxy;
  }

  getTursoConfig() {
    if (this.serverProxy.configured) {
      return { mode: 'proxy', pin: this.state.settings.appPin || '' };
    }
    const s = this.state.settings;
    if (s.tursoUrl && s.tursoUrl.trim() && s.tursoToken && s.tursoToken.trim()) {
      return { mode: 'direct', dbUrl: s.tursoUrl, authToken: s.tursoToken };
    }
    return null;
  }

  isTursoConfigured() {
    return Boolean(this.getTursoConfig());
  }

  async hydrateFromIDB() {
    const hasLocal = Boolean(localStorage.getItem(STORAGE_KEY));
    if (hasLocal) return;
    const idbState = await loadFromIndexedDB();
    if (idbState && Array.isArray(idbState.transactions)) {
      this.state = {
        transactions: idbState.transactions,
        settings: { ...DEFAULT_SETTINGS, ...(idbState.settings || {}) }
      };
      this.notify({ skipPush: true });
    }
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const txs = Array.isArray(parsed.transactions)
          ? parsed.transactions.map((t) => ({
              ...t,
              updatedAt: t.updatedAt || Date.now(),
              deleted: Boolean(t.deleted)
            }))
          : [];
        return {
          transactions: txs,
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) }
        };
      }
    } catch (e) {
      console.warn('Failed to load stored state:', e);
    }
    const now = Date.now();
    const initial = {
      transactions: createSeedTransactions().map((t) => ({ ...t, updatedAt: now, deleted: false })),
      settings: { ...DEFAULT_SETTINGS }
    };
    this.save(initial);
    return initial;
  }

  save(nextState = this.state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      saveToIndexedDB(nextState);
    } catch (e) {
      console.warn('Failed to save state:', e);
    }
  }

  queueTursoPush() {
    if (!this.isTursoConfigured()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.setSyncStatus('offline', 'Offline • sincroniza ao reconectar');
      return;
    }
    if (this.isSyncing) {
      this.pendingSync = true;
      return;
    }
    clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => {
      this.syncWithTurso({ silent: true });
    }, 300);
  }

  startRealtimeSync(intervalMs = 8000) {
    this.stopRealtimeSync();
    if (!this.isTursoConfigured()) return;
    this.pollTimer = setInterval(() => {
      const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
      const online = typeof navigator === 'undefined' || navigator.onLine !== false;
      if (visible && online && this.isTursoConfigured() && !this.isSyncing) {
        this.syncWithTurso({ silent: true, background: true });
      }
    }, intervalMs);
  }

  stopRealtimeSync() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  _fingerprint(txs) {
    return txs
      .map((t) => `${t.id}:${t.updatedAt || 0}:${t.deleted ? 1 : 0}`)
      .sort()
      .join('|');
  }

  async syncWithTurso({ silent = false, background = false } = {}) {
    const config = this.getTursoConfig();
    if (!config) {
      this.setSyncStatus('local', 'Apenas neste aparelho');
      return { ok: false, reason: 'not_configured' };
    }
    if (config.mode === 'proxy' && this.serverProxy.pinRequired && !config.pin) {
      this.setSyncStatus('pin_required', 'Digite o PIN para sincronizar');
      return { ok: false, reason: 'pin_required' };
    }
    if (this.isSyncing) {
      this.pendingSync = true;
      return { ok: false, reason: 'busy' };
    }

    this.isSyncing = true;
    this.pendingSync = false;
    if (!background) {
      this.setSyncStatus('syncing', 'Sincronizando...');
    }

    try {
      await ensureTursoSchema(config);
      const remote = await fetchAllFromTurso(config);

      const beforeFp = this._fingerprint(this.state.transactions);
      const remoteMap = new Map(remote.transactions.map((t) => [t.id, t]));
      const localMap = new Map(this.state.transactions.map((t) => [t.id, t]));

      // If local only has sample data and remote already has real data, discard sample data
      const useRemoteOnly = this.state.settings.isSampleData && remote.transactions.length > 0;
      const merged = new Map();
      const toPush = [];

      if (useRemoteOnly) {
        for (const r of remote.transactions) merged.set(r.id, r);
        this.state.settings.isSampleData = false;
      } else {
        const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);
        for (const id of allIds) {
          const l = localMap.get(id);
          const r = remoteMap.get(id);
          if (l && !r) {
            merged.set(id, l);
            toPush.push(l);
          } else if (!l && r) {
            merged.set(id, r);
          } else if (l && r) {
            if ((l.updatedAt || 0) > (r.updatedAt || 0)) {
              merged.set(id, l);
              toPush.push(l);
            } else {
              merged.set(id, r);
            }
          }
        }
      }

      if (toPush.length > 0) {
        await upsertTransactionsToTurso(config, toPush);
      }

      let settingsChanged = false;
      if (remote.settingsMap?.savingsGoalPct && useRemoteOnly) {
        const nextGoal = Number(remote.settingsMap.savingsGoalPct.value) || 20;
        if (nextGoal !== this.state.settings.savingsGoalPct) {
          this.state.settings.savingsGoalPct = nextGoal;
          settingsChanged = true;
        }
      }
      if (remote.settingsMap?.monthlyExpenseLimit && useRemoteOnly) {
        const nextLimit = Number(remote.settingsMap.monthlyExpenseLimit.value) || 4500;
        if (nextLimit !== this.state.settings.monthlyExpenseLimit) {
          this.state.settings.monthlyExpenseLimit = nextLimit;
          settingsChanged = true;
        }
      }
      if (!background || toPush.length > 0) {
        await upsertSettingsToTurso(config, this.state.settings);
      }

      const nextList = Array.from(merged.values());
      const afterFp = this._fingerprint(nextList);
      const dataChanged = beforeFp !== afterFp || settingsChanged;

      this.state.transactions = nextList;
      this.state.settings.lastSyncedAt = new Date().toISOString();

      if (dataChanged) {
        this.notify({ skipPush: true });
      } else {
        this.save();
      }

      const timeStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const label = config.mode === 'proxy' ? `Ao vivo • Vercel + Turso (${timeStr})` : `Ao vivo • Turso (${timeStr})`;
      this.setSyncStatus('synced', label);
      return { ok: true, pushed: toPush.length, total: this.getTransactions().length, changed: dataChanged };
    } catch (err) {
      if (err.code === 'PIN_REQUIRED') {
        this.setSyncStatus('pin_required', 'PIN incorreto ou necessário');
        if (!silent) throw err;
        return { ok: false, reason: 'pin_required', error: err.message };
      }
      this.setSyncStatus('error', 'Erro ao sincronizar Turso');
      if (!silent) throw err;
      return { ok: false, error: err.message };
    } finally {
      this.isSyncing = false;
      if (this.pendingSync) {
        this.pendingSync = false;
        this.queueTursoPush();
      }
    }
  }

  getCumulativeBalance(upToMonthKey) {
    let total = 0;
    const months = new Set();
    for (const t of this.getTransactions()) {
      const mk = t.date.slice(0, 7);
      if (mk <= upToMonthKey) {
        months.add(mk);
        total += t.type === 'income' ? t.amount : -t.amount;
      }
    }
    return { total, monthsCount: months.size };
  }

  getPreviousMonthRecurring(targetMonthKey) {
    const prevKey = shiftMonthKey(targetMonthKey, -1);
    const prevRecurring = this.getMonthTransactions(prevKey).filter((t) => t.recurring);
    const currentTxs = this.getMonthTransactions(targetMonthKey);
    return prevRecurring.filter(
      (p) =>
        !currentTxs.some(
          (c) =>
            c.type === p.type &&
            c.category === p.category &&
            c.description.toLowerCase() === p.description.toLowerCase()
        )
    );
  }

  duplicateRecurringToMonth(targetMonthKey) {
    const toCopy = this.getPreviousMonthRecurring(targetMonthKey);
    if (!toCopy.length) return 0;
    const [yr, mo] = targetMonthKey.split('-').map(Number);
    const maxDay = new Date(yr, mo, 0).getDate();
    const now = Date.now();

    for (const item of toCopy) {
      const origDay = Math.min(maxDay, Number(item.date.slice(8, 10)) || 10);
      this.state.transactions.unshift({
        ...item,
        id: uid(),
        date: `${targetMonthKey}-${String(origDay).padStart(2, '0')}`,
        status: 'pending',
        updatedAt: now,
        deleted: false
      });
    }
    this.state.settings.isSampleData = false;
    this.notify();
    return toCopy.length;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify({ skipPush = false } = {}) {
    this.save();
    this.listeners.forEach((fn) => fn(this.state));
    if (!skipPush) this.queueTursoPush();
  }

  getTransactions() {
    return this.state.transactions.filter((t) => !t.deleted);
  }

  getMonthTransactions(monthKey) {
    return this.getTransactions()
      .filter((t) => t.date.startsWith(monthKey))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  getSettings() {
    return this.state.settings;
  }

  updateSettings(partial, { skipPush = false } = {}) {
    this.state.settings = { ...this.state.settings, ...partial };
    this.notify({ skipPush });
  }

  addTransaction(tx) {
    const record = {
      id: uid(),
      type: tx.type === 'income' ? 'income' : 'expense',
      date: tx.date || new Date().toISOString().slice(0, 10),
      description: String(tx.description || '').trim(),
      category: tx.category || (tx.type === 'income' ? 'outros_entrada' : 'outros'),
      amount: Math.max(0, Number(tx.amount) || 0),
      status: tx.status === 'pending' ? 'pending' : 'paid',
      paymentMethod: tx.paymentMethod || 'Pix',
      recurring: Boolean(tx.recurring),
      notes: String(tx.notes || '').trim(),
      updatedAt: Date.now(),
      deleted: false
    };
    this.state.transactions.unshift(record);
    this.state.settings.isSampleData = false;
    this.notify();
    return record;
  }

  updateTransaction(id, updates) {
    const idx = this.state.transactions.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    this.state.transactions[idx] = {
      ...this.state.transactions[idx],
      ...updates,
      amount: updates.amount !== undefined ? Math.max(0, Number(updates.amount) || 0) : this.state.transactions[idx].amount,
      updatedAt: Date.now()
    };
    this.notify();
    return this.state.transactions[idx];
  }

  toggleStatus(id) {
    const tx = this.state.transactions.find((t) => t.id === id && !t.deleted);
    if (!tx) return;
    tx.status = tx.status === 'paid' ? 'pending' : 'paid';
    tx.updatedAt = Date.now();
    this.notify();
  }

  deleteTransaction(id) {
    const tx = this.state.transactions.find((t) => t.id === id);
    if (!tx) return;
    if (this.isTursoConfigured()) {
      tx.deleted = true;
      tx.updatedAt = Date.now();
    } else {
      this.state.transactions = this.state.transactions.filter((t) => t.id !== id);
    }
    this.notify();
  }

  clearAllTransactions() {
    const now = Date.now();
    if (this.isTursoConfigured()) {
      this.state.transactions = this.state.transactions.map((t) => ({
        ...t,
        deleted: true,
        updatedAt: now
      }));
    } else {
      this.state.transactions = [];
    }
    this.state.settings.isSampleData = false;
    this.notify();
  }

  loadSampleData() {
    const now = Date.now();
    this.state.transactions = createSeedTransactions().map((t) => ({
      ...t,
      updatedAt: now,
      deleted: false
    }));
    this.state.settings.isSampleData = true;
    this.notify({ skipPush: true });
  }

  getMonthSummary(monthKey) {
    const list = this.getMonthTransactions(monthKey);
    let totalIncome = 0;
    let receivedIncome = 0;
    let totalExpense = 0;
    let paidExpense = 0;
    let pendingExpense = 0;
    const byCategory = {};

    for (const tx of list) {
      if (tx.type === 'income') {
        totalIncome += tx.amount;
        if (tx.status === 'paid') receivedIncome += tx.amount;
      } else {
        totalExpense += tx.amount;
        if (tx.status === 'paid') paidExpense += tx.amount;
        else pendingExpense += tx.amount;
        byCategory[tx.category] = (byCategory[tx.category] || 0) + tx.amount;
      }
    }

    const balance = totalIncome - totalExpense;
    const spentPct = totalIncome > 0 ? (totalExpense / totalIncome) * 100 : 0;
    const savingsPct = totalIncome > 0 ? Math.max(0, (balance / totalIncome) * 100) : 0;
    const paidPct = totalExpense > 0 ? (paidExpense / totalExpense) * 100 : 0;

    return {
      monthKey,
      count: list.length,
      totalIncome,
      receivedIncome,
      totalExpense,
      paidExpense,
      pendingExpense,
      balance,
      spentPct,
      savingsPct,
      paidPct,
      byCategory
    };
  }

  getMonthlyHistory(anchorMonthKey, monthsBack = 6) {
    const history = [];
    for (let i = monthsBack - 1; i >= 0; i--) {
      const mk = shiftMonthKey(anchorMonthKey, -i);
      history.push(this.getMonthSummary(mk));
    }
    return history;
  }

  exportJSON() {
    return JSON.stringify(
      {
        app: 'FinançaPro',
        exportedAt: new Date().toISOString(),
        transactions: this.getTransactions(),
        settings: {
          ...this.state.settings,
          geminiApiKey: '',
          tursoToken: '',
          appPin: '' // never export secret tokens/PIN in backup file
        }
      },
      null,
      2
    );
  }

  importJSON(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || !Array.isArray(parsed.transactions)) {
      throw new Error('Arquivo JSON inválido: lista de transações não encontrada.');
    }
    this.state.transactions = parsed.transactions.map((t) => ({
      id: t.id || uid(),
      type: t.type === 'income' ? 'income' : 'expense',
      date: t.date || new Date().toISOString().slice(0, 10),
      description: String(t.description || ''),
      category: t.category || 'outros',
      amount: Math.max(0, Number(t.amount) || 0),
      status: t.status === 'pending' ? 'pending' : 'paid',
      paymentMethod: t.paymentMethod || 'Pix',
      recurring: Boolean(t.recurring),
      notes: String(t.notes || '')
    }));
    if (parsed.settings) {
      this.state.settings = {
        ...this.state.settings,
        savingsGoalPct: parsed.settings.savingsGoalPct ?? this.state.settings.savingsGoalPct,
        monthlyExpenseLimit: parsed.settings.monthlyExpenseLimit ?? this.state.settings.monthlyExpenseLimit,
        isSampleData: false
      };
    }
    this.notify();
  }

  exportCSV(monthKey = null) {
    const list = monthKey ? this.getMonthTransactions(monthKey) : this.state.transactions;
    const header = ['Data', 'Tipo', 'Descrição', 'Categoria', 'Valor (R$)', 'Situação', 'Forma de Pagamento', 'Recorrente', 'Observações'];
    const rows = list.map((t) => [
      t.date.split('-').reverse().join('/'),
      t.type === 'income' ? 'Entrada' : 'Saída',
      `"${(t.description || '').replace(/"/g, '""')}"`,
      t.category,
      t.amount.toFixed(2).replace('.', ','),
      t.status === 'paid' ? (t.type === 'income' ? 'Recebido' : 'Pago') : (t.type === 'income' ? 'A Receber' : 'Pendente'),
      t.paymentMethod || '',
      t.recurring ? 'Sim' : 'Não',
      `"${(t.notes || '').replace(/"/g, '""')}"`
    ]);
    return '\uFEFF' + [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
  }
}

export const store = new FinanceStore();

