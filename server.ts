import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const OFFICIAL_RTVE_URL =
  'https://resultados-elecciones.rtve.es/datos/congreso/2026/11/resultados/2026-resultados.json';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function extractJsonObject(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('La respuesta del modelo no contenía un JSON válido.');
  }
}

async function fetchOfficialRtveEscrutinio() {
  const res = await fetch(OFFICIAL_RTVE_URL, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0 (compatible; Pactometro29N/1.0)',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} al consultar RTVE Oficial`);
  }

  const data = (await res.json()) as {
    resultados?: {
      lastModifiedTime?: string;
      anyo?: number;
      escrutado?: number;
      participacion?: number;
      escanos_total?: number;
      partidos?: Array<{
        siglas?: string;
        siglas_n?: string;
        id_partido_n?: string;
        escanos?: number;
        votos?: number;
        porcentaje?: number;
      }>;
    };
  };

  const r = data?.resultados;
  if (!r || !Array.isArray(r.partidos)) {
    throw new Error('Estructura inesperada en el JSON oficial de RTVE.');
  }

  return {
    escrutado: typeof r.escrutado === 'number' ? r.escrutado : 0,
    participacion: typeof r.participacion === 'number' ? r.participacion : null,
    lastModifiedTime: r.lastModifiedTime ?? new Date().toISOString(),
    partidos: r.partidos,
    fuente: 'RTVE / Ministerio del Interior (Oficial 29N)',
    fuentes: [
      {
        title: 'RTVE · Resultados Oficiales Elecciones Generales 29N (Congreso)',
        uri: 'https://resultados-elecciones.rtve.es/generales/2026/congreso/',
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

async function fetchGeminiFallback() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      'No se pudo conectar con la fuente oficial y falta GEMINI_API_KEY en Settings > Secrets.'
    );
  }

  const prompt = `Consulta el estado actual del escrutinio oficial de las Elecciones Generales 29N de 2026 al Congreso de los Diputados en España usando Google Search.

Devuelve ÚNICAMENTE un objeto JSON válido (sin texto adicional ni bloques markdown) con esta estructura exacta:
{
  "escrutado": 0.0,
  "escanos": {
    "PP": 0,
    "PSOE": 0,
    "Vox": 0,
    "Frente Amplio": 0,
    "ERC": 0,
    "Junts": 0,
    "EH Bildu": 0,
    "PNV": 0,
    "BNG": 0,
    "Adelante Andalucía": 0,
    "C. Canaria": 0
  }
}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini devolvió una respuesta vacía al consultar el escrutinio.');
  }

  const parsed = extractJsonObject(text);
  const groundingChunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const fuentes = groundingChunks
    .map((chunk) => ({
      title: chunk.web?.title ?? '',
      uri: chunk.web?.uri ?? '',
    }))
    .filter((item) => Boolean(item.uri));

  return {
    ...parsed,
    fuente: 'Gemini + Google Search (Respaldo)',
    fuentes,
    updatedAt: new Date().toISOString(),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.post('/api/escrutinio', async (_req, res) => {
    try {
      const officialData = await fetchOfficialRtveEscrutinio();
      return res.json(officialData);
    } catch (officialErr) {
      console.warn('Error consultando RTVE oficial, intentando respaldo Gemini:', officialErr);
      try {
        const fallbackData = await fetchGeminiFallback();
        return res.json(fallbackData);
      } catch (fallbackErr: unknown) {
        const message =
          fallbackErr instanceof Error
            ? fallbackErr.message
            : 'Error desconocido al consultar el escrutinio.';
        return res.status(502).json({
          error: `No se pudo obtener el escrutinio oficial: ${message}`,
        });
      }
    }
  });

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
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
