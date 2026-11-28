// Vercel Serverless Proxy for Google Gemini (keeps GEMINI_API_KEY strictly on server)
import crypto from 'node:crypto';

const MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const requiredPin = (process.env.APP_ACCESS_PIN || '').trim();
  const configured = Boolean(apiKey);

  if (req.method === 'GET') {
    return res.status(200).json({ configured });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!configured) {
    return res.status(503).json({
      configured: false,
      error: 'Variável GEMINI_API_KEY não encontrada na Vercel (salve em Environment Variables e faça Redeploy).'
    });
  }

  if (requiredPin) {
    const providedPin = String(req.headers['x-app-pin'] || '').trim();
    if (!providedPin || !safeCompare(providedPin, requiredPin)) {
      return res.status(401).json({ error: 'PIN de acesso incorreto ou ausente.' });
    }
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const prompt = String(body?.prompt || '').trim();
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt obrigatório.' });
    }

    let lastError = 'Falha ao consultar Gemini.';
    let lastStatus = 502;

    for (const model of MODELS) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const upstream = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.5, maxOutputTokens: 500 }
        })
      });

      if (upstream.ok) {
        const data = await upstream.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (text) {
          return res.status(200).json({ text, model, source: 'gemini-server' });
        }
      } else {
        lastStatus = upstream.status;
        const errJson = await upstream.json().catch(() => null);
        lastError = errJson?.error?.message || `HTTP ${upstream.status}`;
        // Don't retry other models if the API key itself is invalid (400/401/403)
        if ([400, 401, 403].includes(upstream.status) && !/model/i.test(lastError)) {
          break;
        }
      }
    }

    return res.status(lastStatus).json({ error: `Gemini: ${lastError}` });
  } catch (err) {
    return res.status(502).json({ error: `Erro ao consultar Gemini: ${err.message}` });
  }
}
