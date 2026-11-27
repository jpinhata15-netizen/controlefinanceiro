// Turso (libSQL) HTTP v2 Pipeline Client — supports both Vercel Server Proxy (/api/turso) and Direct URL+Token

export function normalizeTursoUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('libsql://')) {
    return 'https://' + trimmed.slice('libsql://'.length) + '/v2/pipeline';
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed.endsWith('/v2/pipeline') ? trimmed : trimmed + '/v2/pipeline';
  }
  return 'https://' + trimmed + '/v2/pipeline';
}

function encodeArg(val) {
  if (val === null || val === undefined) return { type: 'null' };
  if (typeof val === 'boolean') return { type: 'integer', value: val ? '1' : '0' };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { type: 'integer', value: String(val) };
    return { type: 'float', value: val };
  }
  return { type: 'text', value: String(val) };
}

function decodeCell(cell) {
  if (!cell || cell.type === 'null') return null;
  if (cell.type === 'integer') return Number(cell.value);
  if (cell.type === 'float') return Number(cell.value);
  return cell.value;
}

// Detect if running on Vercel with /api/turso configured via Environment Variables
export async function probeServerProxy() {
  try {
    const res = await fetch('./api/turso', { method: 'GET', cache: 'no-store' });
    if (!res.ok) return { available: false, configured: false, pinRequired: false };
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return { available: false, configured: false, pinRequired: false };
    const data = await res.json();
    return {
      available: true,
      configured: Boolean(data.configured),
      pinRequired: Boolean(data.pinRequired)
    };
  } catch {
    return { available: false, configured: false, pinRequired: false };
  }
}

// config = { mode: 'proxy', pin } OR { mode: 'direct', dbUrl, authToken }
export async function tursoPipeline(config, statements) {
  const requests = statements.map((s) => ({
    type: 'execute',
    stmt: {
      sql: s.sql,
      args: (s.args || []).map(encodeArg)
    }
  }));
  requests.push({ type: 'close' });

  let endpoint;
  const headers = { 'Content-Type': 'application/json' };

  if (config?.mode === 'proxy') {
    endpoint = './api/turso';
    if (config.pin) headers['X-App-Pin'] = String(config.pin).trim();
  } else {
    endpoint = normalizeTursoUrl(config?.dbUrl);
    const token = String(config?.authToken || '').trim();
    if (!endpoint || !token) {
      throw new Error('Configure a URL e o Auth Token do Turso.');
    }
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ requests })
  });

  if (res.status === 401) {
    const err = new Error('PIN de acesso incorreto ou necessário.');
    err.code = 'PIN_REQUIRED';
    throw err;
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Turso HTTP ${res.status}: ${errText.slice(0, 140) || res.statusText}`);
  }

  const data = await res.json();
  const results = [];

  for (const item of data.results || []) {
    if (item.type === 'error') {
      throw new Error(item.error?.message || 'Erro ao executar SQL no Turso.');
    }
    if (item.response?.type === 'execute') {
      const execRes = item.response.result;
      const cols = (execRes.cols || []).map((c) => c.name);
      const rows = (execRes.rows || []).map((row) => {
        const obj = {};
        cols.forEach((col, i) => {
          obj[col] = decodeCell(row[i]);
        });
        return obj;
      });
      results.push({ cols, rows, affectedRows: execRes.affected_row_count || 0 });
    }
  }

  return results;
}

export async function ensureTursoSchema(config) {
  await tursoPipeline(config, [
    {
      sql: `CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        date TEXT NOT NULL,
        description TEXT NOT NULL,
        category TEXT NOT NULL,
        amount REAL NOT NULL,
        status TEXT NOT NULL,
        payment_method TEXT DEFAULT 'Pix',
        recurring INTEGER DEFAULT 0,
        notes TEXT DEFAULT '',
        updated_at INTEGER NOT NULL,
        deleted INTEGER DEFAULT 0
      )`
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`
    }
  ]);
}

export async function fetchAllFromTurso(config) {
  const [txRes, setRes] = await tursoPipeline(config, [
    { sql: 'SELECT id, type, date, description, category, amount, status, payment_method, recurring, notes, updated_at, deleted FROM transactions' },
    { sql: 'SELECT key, value, updated_at FROM app_settings' }
  ]);

  const transactions = (txRes?.rows || []).map((r) => ({
    id: r.id,
    type: r.type === 'income' ? 'income' : 'expense',
    date: r.date,
    description: r.description || '',
    category: r.category || 'outros',
    amount: Number(r.amount) || 0,
    status: r.status === 'pending' ? 'pending' : 'paid',
    paymentMethod: r.payment_method || 'Pix',
    recurring: Boolean(r.recurring),
    notes: r.notes || '',
    updatedAt: Number(r.updated_at) || 0,
    deleted: Boolean(r.deleted)
  }));

  const settingsMap = {};
  for (const r of setRes?.rows || []) {
    try {
      settingsMap[r.key] = { value: JSON.parse(r.value), updatedAt: Number(r.updated_at) || 0 };
    } catch {
      settingsMap[r.key] = { value: r.value, updatedAt: Number(r.updated_at) || 0 };
    }
  }

  return { transactions, settingsMap };
}

export async function upsertTransactionsToTurso(config, txList) {
  if (!txList || txList.length === 0) return;

  const chunkSize = 40;
  for (let i = 0; i < txList.length; i += chunkSize) {
    const chunk = txList.slice(i, i + chunkSize);
    const stmts = chunk.map((t) => ({
      sql: `INSERT INTO transactions (id, type, date, description, category, amount, status, payment_method, recurring, notes, updated_at, deleted)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              type = excluded.type,
              date = excluded.date,
              description = excluded.description,
              category = excluded.category,
              amount = excluded.amount,
              status = excluded.status,
              payment_method = excluded.payment_method,
              recurring = excluded.recurring,
              notes = excluded.notes,
              updated_at = excluded.updated_at,
              deleted = excluded.deleted
            WHERE excluded.updated_at >= transactions.updated_at`,
      args: [
        t.id,
        t.type,
        t.date,
        t.description || '',
        t.category || 'outros',
        Number(t.amount) || 0,
        t.status || 'paid',
        t.paymentMethod || 'Pix',
        t.recurring ? 1 : 0,
        t.notes || '',
        Number(t.updatedAt) || Date.now(),
        t.deleted ? 1 : 0
      ]
    }));
    await tursoPipeline(config, stmts);
  }
}

export async function upsertSettingsToTurso(config, settings) {
  const now = Date.now();
  const syncable = {
    savingsGoalPct: settings.savingsGoalPct,
    monthlyExpenseLimit: settings.monthlyExpenseLimit
  };
  const stmts = Object.entries(syncable).map(([key, val]) => ({
    sql: `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    args: [key, JSON.stringify(val), now]
  }));
  await tursoPipeline(config, stmts);
}
