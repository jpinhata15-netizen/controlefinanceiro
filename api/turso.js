// Vercel Serverless Proxy for Turso (keeps TURSO_AUTH_TOKEN & TURSO_DATABASE_URL strictly on server)
import crypto from 'node:crypto';

function normalizeTursoUrl(rawUrl) {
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

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const dbUrl = process.env.TURSO_DATABASE_URL || '';
  const authToken = process.env.TURSO_AUTH_TOKEN || '';
  const requiredPin = (process.env.APP_ACCESS_PIN || '').trim();
  const configured = Boolean(dbUrl && authToken);

  // Health / capability check (never exposes secrets)
  if (req.method === 'GET') {
    return res.status(200).json({
      configured,
      pinRequired: Boolean(requiredPin)
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!configured) {
    return res.status(503).json({
      error: 'Variáveis TURSO_DATABASE_URL e TURSO_AUTH_TOKEN não configuradas na Vercel.'
    });
  }

  // Optional PIN protection so only the owner can access the API
  if (requiredPin) {
    const providedPin = String(req.headers['x-app-pin'] || '').trim();
    if (!providedPin || !safeCompare(providedPin, requiredPin)) {
      return res.status(401).json({ error: 'PIN de acesso incorreto ou ausente.', pinRequired: true });
    }
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!body || !Array.isArray(body.requests)) {
      return res.status(400).json({ error: 'Payload inválido: campo requests obrigatório.' });
    }

    const endpoint = normalizeTursoUrl(dbUrl);
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ requests: body.requests })
    });

    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.send(text);
  } catch (err) {
    return res.status(502).json({ error: `Erro ao conectar no Turso: ${err.message}` });
  }
}

