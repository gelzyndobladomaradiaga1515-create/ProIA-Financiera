import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

let cachedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Falta configurar GEMINI_API_KEY en el servidor.');
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

function safeParseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return fallback;
  }
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY')) {
    return {
      status: 500,
      message: 'Falta la llave de Gemini en la configuración del servidor (Settings > Secrets).',
    };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'La llave de API no es válida o no tiene permisos. Revísala en Settings > Secrets.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Se alcanzó el límite temporal de consultas. Intenta de nuevo en unos segundos.',
    };
  }
  return {
    status: 500,
    message: 'No se pudo completar la consulta con la IA en este momento. Intenta de nuevo.',
  };
}

const app = express();
app.use(express.json({ limit: '25mb' }));

interface EntryContext {
  date: string;
  description: string;
  type: 'Ingreso' | 'Compra' | 'Gasto Hormiga';
  amount: number;
}

interface SummaryContext {
  ingresos: number;
  compras: number;
  gastosHormiga: number;
  gananciaReal: number;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post('/api/parse-entries', async (req: Request, res: Response) => {
  try {
    const { text, today } = req.body as { text?: string; today?: string };
    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      res.status(400).json({ error: 'Escribe lo que vendiste o gastaste para registrarlo.' });
      return;
    }

    const referenceDate =
      typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
        ? today
        : new Date().toISOString().slice(0, 10);

    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Fecha de hoy: ${referenceDate}. Texto del dueño de la pulpería/microempresa: "${text.trim()}"`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: [
          'Eres un ayudante práctico de caja diaria para pulperías y microempresas en Honduras (moneda: Lempiras, L).',
          'Tu trabajo es leer una oración o lista cotidiana y convertirla en uno o varios movimientos ordenados para la hoja de cálculo.',
          'Clasifica cada movimiento exactamente en uno de estos tres tipos:',
          '- "Ingreso": dinero que entra por ventas del día, cobro de fiados, venta de recargas, servicios o cualquier entrada de dinero.',
          '- "Compra": compra de mercadería o insumos para el negocio/pulpería (refrescos, pan, granos, huevos, lácteos, inventario, pago a proveedor, bolsas de empaque).',
          '- "Gasto Hormiga": gastos pequeños, salidas rápidas de caja o consumo propio (café, fresco personal, galletas, pasajes sueltos, recarga personal, hielo suelto, propinas, antojos).',
          `Si no mencionan fecha, usa "${referenceDate}". Si dicen "ayer", resta 1 día a "${referenceDate}". Formato obligatorio YYYY-MM-DD.`,
          'La descripción debe ser corta, clara y natural en español (ej. "Venta del día", "Café", "Compra de pan y leche").',
          'El monto debe ser siempre un número positivo mayor a 0.',
        ].join('\n'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            entries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING, description: 'Fecha en formato YYYY-MM-DD' },
                  description: { type: Type.STRING, description: 'Descripción corta y clara en español' },
                  type: {
                    type: Type.STRING,
                    enum: ['Ingreso', 'Compra', 'Gasto Hormiga'],
                    description: 'Tipo de movimiento',
                  },
                  amount: { type: Type.NUMBER, description: 'Monto positivo en Lempiras' },
                },
                required: ['date', 'description', 'type', 'amount'],
              },
            },
          },
          required: ['entries'],
        },
      },
    });

    const parsed = safeParseJson<{ entries?: EntryContext[] }>(response.text, { entries: [] });
    const validEntries = (parsed.entries ?? [])
      .filter(
        (item) =>
          item &&
          typeof item.description === 'string' &&
          item.description.trim().length > 0 &&
          typeof item.amount === 'number' &&
          Number.isFinite(item.amount) &&
          item.amount > 0 &&
          (item.type === 'Ingreso' || item.type === 'Compra' || item.type === 'Gasto Hormiga'),
      )
      .map((item) => ({
        date: /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : referenceDate,
        description: item.description.trim().slice(0, 500),
        type: item.type,
        amount: Math.round(item.amount * 100) / 100,
      }));

    if (validEntries.length === 0) {
      res.status(422).json({
        error:
          'No encontré montos claros en ese mensaje. Prueba algo como: "Vendí 1,200 y gasté 80 en café".',
      });
      return;
    }

    res.json({ entries: validEntries });
  } catch (err) {
    console.error('Error in /api/parse-entries:', err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/parse-receipt', async (req: Request, res: Response) => {
  try {
    const { imageBase64, mimeType, today } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      today?: string;
    };

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Sube una imagen válida de tu factura o recibo.' });
      return;
    }

    const allowedMime =
      typeof mimeType === 'string' && mimeType.startsWith('image/')
        ? mimeType
        : 'image/jpeg';

    const referenceDate =
      typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
        ? today
        : new Date().toISOString().slice(0, 10);

    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: allowedMime,
              data: imageBase64,
            },
          },
          {
            text: `Fecha de referencia: ${referenceDate}. Lee esta foto de factura, recibo o ticket y extrae los movimientos principales para la pulpería/microempresa en Lempiras (L).`,
          },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: [
          'Eres un ayudante que lee fotos de facturas, tickets o recibos de Honduras para una pulpería o microempresa.',
          'Extrae la fecha (si no se lee clara, usa la fecha de referencia YYYY-MM-DD), una descripción clara de lo comprado o cobrado (ej. "Factura distribuidora refrescos", "Recibo de café y pan"), el tipo ("Compra" si es mercadería/insumos del negocio, "Gasto Hormiga" si es café/snack/gasto menor personal, o "Ingreso" si es recibo de cobro/venta emitida) y el monto total en Lempiras.',
          'Devuelve normalmente 1 movimiento con el total del recibo (o varios solo si el recibo claramente separa mercadería de negocio y gasto personal).',
        ].join('\n'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            entries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING, description: 'Fecha YYYY-MM-DD' },
                  description: { type: Type.STRING, description: 'Descripción corta del recibo' },
                  type: {
                    type: Type.STRING,
                    enum: ['Ingreso', 'Compra', 'Gasto Hormiga'],
                  },
                  amount: { type: Type.NUMBER, description: 'Monto total positivo en Lempiras' },
                },
                required: ['date', 'description', 'type', 'amount'],
              },
            },
          },
          required: ['entries'],
        },
      },
    });

    const parsed = safeParseJson<{ entries?: EntryContext[] }>(response.text, { entries: [] });
    const validEntries = (parsed.entries ?? [])
      .filter(
        (item) =>
          item &&
          typeof item.description === 'string' &&
          item.description.trim().length > 0 &&
          typeof item.amount === 'number' &&
          Number.isFinite(item.amount) &&
          item.amount > 0 &&
          (item.type === 'Ingreso' || item.type === 'Compra' || item.type === 'Gasto Hormiga'),
      )
      .map((item) => ({
        date: /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : referenceDate,
        description: item.description.trim().slice(0, 500),
        type: item.type,
        amount: Math.round(item.amount * 100) / 100,
      }));

    if (validEntries.length === 0) {
      res.status(422).json({
        error: 'No logré leer un monto claro en esa foto. Intenta con una foto más nítida.',
      });
      return;
    }

    res.json({ entries: validEntries });
  } catch (err) {
    console.error('Error in /api/parse-receipt:', err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/insights', async (req: Request, res: Response) => {
  try {
    const { summary, entries } = req.body as {
      summary?: SummaryContext;
      entries?: EntryContext[];
    };

    if (!summary || !Array.isArray(entries)) {
      res.status(400).json({ error: 'Faltan los datos del negocio para analizar.' });
      return;
    }

    const compactEntries = entries.slice(0, 150).map((e) => ({
      d: e.date,
      desc: e.description,
      t: e.type,
      m: e.amount,
    }));

    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: JSON.stringify({
        summary,
        totalMovementsCount: entries.length,
        movements: compactEntries,
      }),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: [
          'Eres un asesor cercano para dueños de pulperías y microempresas en Honduras.',
          'Habla en español sencillo, directo y cálido. PROHIBIDO usar palabras contables difíciles (nada de EBITDA, flujo de caja descontado, pasivos, activos circulantes, amortización, débito o crédito).',
          'Analiza los montos reales en Lempiras (L) recibidos en el JSON y da consejos prácticos y aterrizados.',
          'Incluye un titular claro, un resumen breve de cómo va el negocio hoy, y exactamente 4 ideas concretas con su impacto estimado o beneficio.',
        ].join('\n'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING, description: 'Titular corto sobre el estado del negocio' },
            summaryText: {
              type: Type.STRING,
              description: 'Explicación de 2 frases simples de cómo está el dinero del negocio',
            },
            ideas: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  category: { type: Type.STRING, enum: ['Ahorro', 'Ventas', 'Control'] },
                  title: { type: Type.STRING, description: 'Título de la idea práctica' },
                  detail: { type: Type.STRING, description: 'Pasos sencillos para aplicarla hoy' },
                  impact: { type: Type.STRING, description: 'Beneficio concreto en Lempiras o tiempo' },
                },
                required: ['category', 'title', 'detail', 'impact'],
              },
            },
          },
          required: ['headline', 'summaryText', 'ideas'],
        },
      },
    });

    const data = safeParseJson(response.text, {
      headline: 'Resumen de tu negocio',
      summaryText: 'Revisa tus movimientos recientes para seguir mejorando tu ganancia.',
      ideas: [],
    });
    res.json(data);
  } catch (err) {
    console.error('Error in /api/insights:', err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

function buildCompactChatContext(
  summary: SummaryContext,
  entries: EntryContext[],
): string {
  const recentLines = entries
    .slice(0, 60)
    .map((m) => `${m.date}|${m.description}|${m.type}|L${m.amount.toFixed(2)}`)
    .join('\n');

  return [
    `Caja actual (${entries.length} movimientos en total):`,
    `- Ingresos: L ${summary.ingresos.toFixed(2)}`,
    `- Compras de mercadería: L ${summary.compras.toFixed(2)}`,
    `- Gastos Hormiga / Fugas: L ${summary.gastosHormiga.toFixed(2)}`,
    `- Ganancia Real: L ${summary.gananciaReal.toFixed(2)}`,
    recentLines ? `Movimientos recientes (fecha|detalle|tipo|monto):\n${recentLines}` : 'Sin movimientos aún.',
  ].join('\n');
}

app.post('/api/chat-stream', async (req: Request, res: Response) => {
  const { message, history, context } = req.body as {
    message?: string;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
    context?: {
      summary?: SummaryContext;
      recentEntries?: EntryContext[];
    };
  };

  if (!message || typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'Escribe una pregunta para ayudarte.' });
    return;
  }

  const safeHistory = Array.isArray(history)
    ? history
        .slice(-12)
        .filter(
          (m) =>
            m &&
            (m.role === 'user' || m.role === 'model') &&
            typeof m.text === 'string' &&
            m.text.trim().length > 0,
        )
        .map((m) => ({
          role: m.role,
          parts: [{ text: m.text }],
        }))
    : [];

  const summary = context?.summary ?? {
    ingresos: 0,
    compras: 0,
    gastosHormiga: 0,
    gananciaReal: 0,
  };
  const recent = Array.isArray(context?.recentEntries) ? context.recentEntries : [];

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  try {
    const ai = getAiClient();
    const stream = await ai.models.generateContentStream({
      model: 'gemini-4-hydrogen',
      contents: [
        ...safeHistory,
        {
          role: 'user',
          parts: [{ text: message.trim() }],
        },
      ],
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: [
          'Eres el asistente rápido de ProIA Financiera para dueños de pulperías y microempresas.',
          'Responde SIEMPRE en español sencillo, amable y directo (2 a 4 líneas claras o lista corta), sin términos contables complicados.',
          'La moneda es el Lempira (L).',
          buildCompactChatContext(summary, recent),
          'Si preguntan cómo registrar movimientos, recuérdales que pueden escribirlo en lenguaje natural arriba (ej. "Vendí L1,200 y gasté L80 en café"), subir un CSV/Excel o tomar foto a una factura.',
        ].join('\n'),
      },
    });

    for await (const chunk of stream) {
      if (res.writableEnded) break;
      const text = chunk.text;
      if (text) {
        res.write(`data: ${JSON.stringify({ chunk: text })}\n\n`);
      }
    }

    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    }
  } catch (err) {
    console.error('Error in /api/chat-stream:', err);
    const formatted = formatGeminiError(err);
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
      res.end();
    }
  }
});

app.post('/api/chat', async (req: Request, res: Response) => {
  try {
    const { message, history, context } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'model'; text: string }>;
      context?: {
        summary?: SummaryContext;
        recentEntries?: EntryContext[];
      };
    };

    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Escribe una pregunta para ayudarte.' });
      return;
    }

    const safeHistory = Array.isArray(history)
      ? history
          .slice(-12)
          .filter(
            (m) =>
              m &&
              (m.role === 'user' || m.role === 'model') &&
              typeof m.text === 'string' &&
              m.text.trim().length > 0,
          )
          .map((m) => ({
            role: m.role,
            parts: [{ text: m.text }],
          }))
      : [];

    const summary = context?.summary ?? {
      ingresos: 0,
      compras: 0,
      gastosHormiga: 0,
      gananciaReal: 0,
    };
    const recent = Array.isArray(context?.recentEntries) ? context.recentEntries : [];

    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        ...safeHistory,
        {
          role: 'user',
          parts: [{ text: message.trim() }],
        },
      ],
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: [
          'Eres el asistente rápido de ProIA Financiera para dueños de pulperías y microempresas.',
          'Responde SIEMPRE en español sencillo, amable y directo (2 a 4 líneas claras o lista corta), sin términos contables complicados.',
          'La moneda es el Lempira (L).',
          buildCompactChatContext(summary, recent),
        ].join('\n'),
      },
    });

    res.json({ reply: response.text ?? 'No pude generar una respuesta. Intenta preguntarme de otra forma.' });
  } catch (err) {
    console.error('Error in /api/chat:', err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ProIA Financiera running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
