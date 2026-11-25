import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createServer as createViteServer } from 'vite';
import {
  adaptScriptToRioplatense,
  analyzeCloneVoiceProfile,
  mapGeminiError,
  synthesizeDialogueSpeech,
  synthesizeSingleSpeech,
} from './src/server/geminiClient.ts';
import {
  addClonedVoice,
  findVoiceById,
  getClipFilePath,
  getSampleFilePath,
  listAllVoices,
  listClips,
  removeClip,
  removeClonedVoice,
  saveClipAudio,
  saveReferenceSample,
} from './src/server/store.ts';
import {
  buildStyleDirective,
  estimateWavDurationSec,
  isValidGeminiVoice,
  sanitizeId,
  validateCloneProfileInput,
  validateDialogueInput,
  validateSingleTtsInput,
} from './src/utils/voiceLogic.ts';
import type {
  AcousticEnv,
  ArgentineRegion,
  CallCenterDepartment,
  DialogueLine,
  GeminiVoiceName,
  PacePreset,
  ProsodyOverrides,
  VoiceProfile,
  WarmthPreset,
} from './src/types/voice.ts';

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
]);

function normalizeOverrides(raw: unknown): ProsodyOverrides {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const pace: PacePreset =
    obj.pace === 'pausado' || obj.pace === 'agil' ? obj.pace : 'natural';
  const warmth: WarmthPreset =
    obj.warmth === 'formal' || obj.warmth === 'calida' ? obj.warmth : 'equilibrada';
  const environment: AcousticEnv =
    obj.environment === 'telefonia_sip' || obj.environment === 'oficina'
      ? obj.environment
      : 'estudio';
  const customDirection =
    typeof obj.customDirection === 'string' ? obj.customDirection.slice(0, 300) : '';
  return { pace, warmth, environment, customDirection };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      modelTts: 'gemini-3.8-flash-tts',
      modelText: 'gemini-4-hydrogen',
    });
  });

  app.get('/api/voices', (_req, res) => {
    res.json({ voices: listAllVoices() });
  });

  app.post('/api/voices/clone', async (req, res) => {
    try {
      const body = req.body as {
        name?: unknown;
        department?: unknown;
        region?: unknown;
        baseVoice?: unknown;
        styleDescription?: unknown;
        sampleBase64?: unknown;
        sampleMimeType?: unknown;
      };

      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
      const department = (
        typeof body.department === 'string' ? body.department.trim() : 'Atención al Cliente'
      ) as CallCenterDepartment;
      const region = (
        typeof body.region === 'string' ? body.region.trim() : 'Buenos Aires (Rioplatense)'
      ) as ArgentineRegion;
      const styleDescription =
        typeof body.styleDescription === 'string' ? body.styleDescription.trim().slice(0, 600) : '';
      const preferredBase =
        typeof body.baseVoice === 'string' && isValidGeminiVoice(body.baseVoice)
          ? body.baseVoice
          : undefined;

      const sampleBase64 = typeof body.sampleBase64 === 'string' ? body.sampleBase64 : undefined;
      const sampleMimeType =
        typeof body.sampleMimeType === 'string' ? body.sampleMimeType.split(';')[0].trim() : undefined;

      const validation = validateCloneProfileInput({
        name,
        department,
        styleDescription,
        hasAudioSample: Boolean(sampleBase64),
      });

      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }

      if (sampleBase64) {
        if (sampleBase64.length > 10_500_000) {
          return res.status(400).json({
            error: 'La muestra de audio supera el límite permitido (8 MB).',
          });
        }
        if (!sampleMimeType || !ALLOWED_AUDIO_MIMES.has(sampleMimeType.toLowerCase())) {
          return res.status(400).json({
            error: 'Formato de audio no compatible. Usá WAV, MP3, WebM, OGG o M4A.',
          });
        }
      }

      const analysis = await analyzeCloneVoiceProfile({
        name,
        department,
        region,
        preferredBaseVoice: preferredBase,
        styleDescription,
        audioBase64: sampleBase64,
        audioMimeType: sampleMimeType,
      });

      const sampleAudioUrl =
        sampleBase64 && sampleMimeType
          ? saveReferenceSample(sampleBase64, sampleMimeType)
          : undefined;

      const newVoice: VoiceProfile = {
        id: `clone-${sanitizeId(name.toLowerCase().replace(/\s+/g, '-').slice(0, 24))}-${crypto.randomUUID().slice(0, 6)}`,
        name,
        roleTitle: `Perfil Clonado de Prueba — ${department}`,
        department,
        region,
        category: 'cloned_test',
        baseVoice: preferredBase ?? analysis.recommendedBaseVoice,
        stylePrompt: analysis.stylePrompt,
        traits: analysis.traits,
        sampleTranscript: analysis.transcript || undefined,
        sampleAudioUrl,
        createdAt: new Date().toISOString(),
      };

      addClonedVoice(newVoice);
      return res.status(201).json({ voice: newVoice });
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.error('[POST /api/voices/clone]', err);
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.delete('/api/voices/:id', (req, res) => {
    const deleted = removeClonedVoice(req.params.id);
    if (!deleted) {
      return res.status(404).json({
        error: 'No se encontró la voz clonada o pertenece al catálogo base protegido.',
      });
    }
    return res.json({ ok: true });
  });

  app.post('/api/scripts/adapt', async (req, res) => {
    try {
      const body = req.body as {
        text?: unknown;
        department?: unknown;
        includeMarkers?: unknown;
      };
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!text || text.length > 4000) {
        return res.status(400).json({
          error: 'Ingresá un guion de entre 1 y 4.000 caracteres para adaptar a español argentino.',
        });
      }
      const department = (
        typeof body.department === 'string' ? body.department : 'Atención al Cliente'
      ) as CallCenterDepartment;
      const includeMarkers = Boolean(body.includeMarkers);

      const adaptedText = await adaptScriptToRioplatense({
        text,
        department,
        includeMarkers,
      });
      return res.json({ adaptedText, model: 'gemini-4-hydrogen' });
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.error('[POST /api/scripts/adapt]', err);
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/tts/single', async (req, res) => {
    try {
      const body = req.body as {
        voiceId?: unknown;
        text?: unknown;
        title?: unknown;
        overrides?: unknown;
      };
      const voiceId = typeof body.voiceId === 'string' ? body.voiceId : '';
      const text = typeof body.text === 'string' ? body.text : '';
      const title =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 80)
          : 'Prueba de Locución';

      const validation = validateSingleTtsInput(text, voiceId);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }

      const voice = findVoiceById(voiceId);
      if (!voice) {
        return res.status(404).json({ error: 'No se encontró el perfil de voz seleccionado.' });
      }

      const overrides = normalizeOverrides(body.overrides);
      const style = buildStyleDirective(voice, overrides);

      const { wavBuffer, latencyMs } = await synthesizeSingleSpeech({
        text: text.trim(),
        style,
        voiceName: voice.baseVoice,
      });

      const durationSec = estimateWavDurationSec(wavBuffer.byteLength);
      const clip = saveClipAudio(wavBuffer, {
        mode: 'single',
        voiceId: voice.id,
        voiceName: voice.name,
        title,
        textPreview: text.trim().slice(0, 140),
        durationSec,
        latencyMs,
        model: 'gemini-3.8-flash-tts',
      });

      return res.json({ clip, styleDirective: style });
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.error('[POST /api/tts/single]', err);
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/tts/dialogue', async (req, res) => {
    try {
      const body = req.body as {
        voiceId?: unknown;
        clientVoiceName?: unknown;
        title?: unknown;
        lines?: unknown;
        overrides?: unknown;
      };

      const voiceId = typeof body.voiceId === 'string' ? body.voiceId : '';
      const rawLines = Array.isArray(body.lines) ? body.lines : [];
      const lines: DialogueLine[] = rawLines
        .filter((item): item is { speaker?: unknown; text?: unknown } => typeof item === 'object' && item !== null)
        .map((item) => ({
          speaker: item.speaker === 'Cliente' ? 'Cliente' : 'Agente',
          text: typeof item.text === 'string' ? item.text : '',
        }));

      const validation = validateDialogueInput(lines, voiceId);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }

      const voice = findVoiceById(voiceId);
      if (!voice) {
        return res.status(404).json({ error: 'No se encontró la voz argentina seleccionada.' });
      }

      const clientVoiceName: GeminiVoiceName =
        typeof body.clientVoiceName === 'string' && isValidGeminiVoice(body.clientVoiceName)
          ? body.clientVoiceName
          : 'Puck';

      const overrides = normalizeOverrides(body.overrides);
      const agentStyle = buildStyleDirective(voice, overrides);
      const title =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 80)
          : 'Simulación de Llamada Dual';

      const { wavBuffer, latencyMs } = await synthesizeDialogueSpeech({
        lines,
        agentStyle,
        agentVoiceName: voice.baseVoice,
        clientVoiceName,
      });

      const durationSec = estimateWavDurationSec(wavBuffer.byteLength);
      const firstLine = lines.find((l) => l.text.trim())?.text.trim() ?? '';
      const clip = saveClipAudio(wavBuffer, {
        mode: 'dialogue',
        voiceId: voice.id,
        voiceName: `${voice.name} + Cliente (${clientVoiceName})`,
        title,
        textPreview: firstLine.slice(0, 140),
        durationSec,
        latencyMs,
        model: 'gemini-3.8-flash-tts',
      });

      return res.json({ clip, styleDirective: agentStyle });
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.error('[POST /api/tts/dialogue]', err);
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/qa/batch', async (req, res) => {
    try {
      const body = req.body as {
        voiceId?: unknown;
        phrases?: unknown;
        overrides?: unknown;
      };
      const voiceId = typeof body.voiceId === 'string' ? body.voiceId : '';
      const voice = findVoiceById(voiceId);
      if (!voice) {
        return res.status(404).json({ error: 'Seleccioná un perfil de voz válido.' });
      }

      const rawPhrases = Array.isArray(body.phrases) ? body.phrases.slice(0, 4) : [];
      if (rawPhrases.length === 0) {
        return res.status(400).json({ error: 'Incluí al menos una frase para ejecutar la suite QA.' });
      }

      const overrides = normalizeOverrides(body.overrides);
      const style = buildStyleDirective(voice, overrides);

      const results = [];
      for (const item of rawPhrases) {
        const obj = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : {};
        const id = typeof obj.id === 'string' ? obj.id : crypto.randomUUID();
        const label = typeof obj.label === 'string' ? obj.label : 'Frase QA';
        const text = typeof obj.text === 'string' ? obj.text.trim() : '';

        if (!text) {
          results.push({ id, label, text, status: 'error', error: 'Frase vacía.' });
          continue;
        }

        try {
          const { wavBuffer, latencyMs } = await synthesizeSingleSpeech({
            text,
            style,
            voiceName: voice.baseVoice,
          });
          const durationSec = estimateWavDurationSec(wavBuffer.byteLength);
          const clip = saveClipAudio(wavBuffer, {
            mode: 'qa_batch',
            voiceId: voice.id,
            voiceName: voice.name,
            title: `QA · ${label}`,
            textPreview: text.slice(0, 140),
            durationSec,
            latencyMs,
            model: 'gemini-3.8-flash-tts',
          });
          results.push({
            id,
            label,
            text,
            status: 'ok',
            audioUrl: clip.audioUrl,
            durationSec,
            latencyMs,
          });
        } catch (phraseErr) {
          const mapped = mapGeminiError(phraseErr);
          results.push({
            id,
            label,
            text,
            status: 'error',
            error: mapped.message,
          });
        }
      }

      return res.json({ results });
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.error('[POST /api/qa/batch]', err);
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.get('/api/clips', (_req, res) => {
    res.json({ clips: listClips() });
  });

  app.get('/api/clips/:filename', (req, res) => {
    const filePath = getClipFilePath(req.params.filename);
    if (!filePath) {
      return res.status(404).json({ error: 'Clip de audio no encontrado.' });
    }
    res.setHeader('Content-Type', 'audio/wav');
    return res.sendFile(filePath);
  });

  app.delete('/api/clips/:id', (req, res) => {
    const deleted = removeClip(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Clip no encontrado.' });
    }
    return res.json({ ok: true });
  });

  app.get('/api/samples/:filename', (req, res) => {
    const filePath = getSampleFilePath(req.params.filename);
    if (!filePath) {
      return res.status(404).json({ error: 'Muestra de voz no encontrada.' });
    }
    return res.sendFile(filePath);
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VozSur Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
