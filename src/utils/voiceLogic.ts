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
} from '../types/voice';

const ALLOWED_GEMINI_VOICES: ReadonlySet<string> = new Set([
  'Kore',
  'Zephyr',
  'Puck',
  'Charon',
  'Fenrir',
]);

const PACE_MAP: Record<PacePreset, string> = {
  pausado: 'calm, measured speaking pace with clear pauses between clauses',
  natural: 'natural conversational Argentine rhythm, smooth and unhurried',
  agil: 'energetic, crisp, and agile call-center pacing without rushing words',
};

const WARMTH_MAP: Record<WarmthPreset, string> = {
  formal: 'composed, respectful, institutional courtesy',
  equilibrada: 'balanced empathetic professionalism, attentive and reassuring',
  calida: 'warm, smiling, approachable Rioplatense friendliness',
};

const ENV_MAP: Record<AcousticEnv, string> = {
  estudio: 'clean close-mic studio headset clarity, zero room echo',
  telefonia_sip: 'clean call-center headset microphone tone optimized for VoIP telephony',
  oficina: 'soft natural acoustic presence like a quiet customer care booth',
};

const REGION_DIRECTIVE: Record<ArgentineRegion, string> = {
  'Buenos Aires (Rioplatense)':
    'Authentic female Argentine Rioplatense Spanish (Buenos Aires porteño accent, natural sheísmo/zheísmo on ll/y, warm voseo intonation)',
  Córdoba:
    'Authentic female Argentine Cordobés Spanish accent with characteristic melodic tonada and natural voseo',
  Rosario:
    'Authentic female Argentine Litoral/Rosarino Spanish accent, soft Rioplatense cadence and natural voseo',
  Mendoza:
    'Authentic female Argentine Cuyano (Mendoza) Spanish accent, clear articulation and gentle cadence',
  'Posadas (Misiones)':
    'Authentic female Argentine Misionero (Posadas, Misiones NEA) Spanish accent, soft melodic Litoral cadence with warm open vowels, gentle s-aspiration balance, natural voseo, and unhurried friendly inflection',
};

export function isValidGeminiVoice(value: string): value is GeminiVoiceName {
  return ALLOWED_GEMINI_VOICES.has(value);
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function buildStyleDirective(
  voice: Pick<VoiceProfile, 'stylePrompt' | 'region' | 'department'>,
  overrides: ProsodyOverrides
): string {
  const regionNote = REGION_DIRECTIVE[voice.region] ?? REGION_DIRECTIVE['Buenos Aires (Rioplatense)'];
  const parts = [
    regionNote,
    `Role: ${voice.department} specialist`,
    voice.stylePrompt.trim(),
    PACE_MAP[overrides.pace],
    WARMTH_MAP[overrides.warmth],
    ENV_MAP[overrides.environment],
  ];

  if (overrides.customDirection && overrides.customDirection.trim().length > 0) {
    parts.push(overrides.customDirection.trim());
  }

  return (
    parts
      .map((p) => p.trim().replace(/\.+$/, ''))
      .filter(Boolean)
      .join('. ') + '.'
  );
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateSingleTtsInput(text: string, voiceId: string): ValidationResult {
  const trimmed = text.trim();
  if (!voiceId.trim()) {
    return { valid: false, error: 'Seleccioná una voz de agente antes de generar el audio.' };
  }
  if (!trimmed) {
    return { valid: false, error: 'Escribí un guion o texto para convertir a voz.' };
  }
  if (trimmed.length > 4000) {
    return {
      valid: false,
      error: 'El guion supera el límite de 4.000 caracteres por clip.',
    };
  }
  return { valid: true };
}

export function validateDialogueInput(lines: DialogueLine[], voiceId: string): ValidationResult {
  if (!voiceId.trim()) {
    return { valid: false, error: 'Seleccioná una voz argentina para el agente.' };
  }
  const activeLines = lines.filter((l) => l.text.trim().length > 0);
  if (activeLines.length < 2) {
    return {
      valid: false,
      error: 'Agregá al menos dos intervenciones con texto para simular la llamada.',
    };
  }
  const hasAgent = activeLines.some((l) => l.speaker === 'Agente');
  const hasClient = activeLines.some((l) => l.speaker === 'Cliente');
  if (!hasAgent || !hasClient) {
    return {
      valid: false,
      error: 'La simulación dual requiere al menos una línea de Agente y una de Cliente.',
    };
  }
  const totalLen = activeLines.reduce((sum, l) => sum + l.text.trim().length, 0);
  if (totalLen > 5000) {
    return {
      valid: false,
      error: 'El diálogo completo supera los 5.000 caracteres permitidos.',
    };
  }
  return { valid: true };
}

export function validateCloneProfileInput(input: {
  name: string;
  department: CallCenterDepartment | string;
  styleDescription: string;
  hasAudioSample: boolean;
}): ValidationResult {
  if (!input.name.trim() || input.name.trim().length < 2) {
    return {
      valid: false,
      error: 'Ingresá un nombre identificatorio de al menos 2 caracteres para la voz clonada.',
    };
  }
  if (!input.department.trim()) {
    return { valid: false, error: 'Seleccioná el área de call center.' };
  }
  if (!input.hasAudioSample && input.styleDescription.trim().length < 10) {
    return {
      valid: false,
      error:
        'Subí o grabá una muestra de audio, o describí el timbre y estilo de la voz (mínimo 10 caracteres).',
    };
  }
  return { valid: true };
}

/**
 * Gemini 3.8 TTS unary generateContent returns 24kHz, 16-bit mono PCM inside a 44-byte WAV RIFF container.
 * 24,000 samples/sec * 2 bytes/sample = 48,000 bytes/sec.
 */
export function estimateWavDurationSec(byteLength: number): number {
  if (byteLength <= 44) return 0;
  const pcmBytes = byteLength - 44;
  return Math.round((pcmBytes / 48000) * 10) / 10;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0.0 s';
  return `${seconds.toFixed(1)} s`;
}

export function buildCurlSnippet(params: {
  origin: string;
  voiceId: string;
  text: string;
  pace: PacePreset;
  warmth: WarmthPreset;
  environment: AcousticEnv;
}): string {
  const safeOrigin = params.origin || 'http://localhost:3000';
  const escapedText = params.text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ');
  return `curl -X POST "${safeOrigin}/api/tts/single" \\
  -H "Content-Type: application/json" \\
  -d '{
    "voiceId": "${params.voiceId}",
    "text": "${escapedText.slice(0, 180)}",
    "overrides": {
      "pace": "${params.pace}",
      "warmth": "${params.warmth}",
      "environment": "${params.environment}"
    }
  }'`;
}

export function buildNodeSnippet(params: {
  origin: string;
  voiceId: string;
  text: string;
  pace: PacePreset;
  warmth: WarmthPreset;
  environment: AcousticEnv;
}): string {
  const safeOrigin = params.origin || 'http://localhost:3000';
  const safeText = JSON.stringify(params.text.slice(0, 180));
  return `const response = await fetch("${safeOrigin}/api/tts/single", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    voiceId: "${params.voiceId}",
    text: ${safeText},
    overrides: {
      pace: "${params.pace}",
      warmth: "${warmthOrDefault(params.warmth)}",
      environment: "${params.environment}"
    }
  })
});

const { audioUrl, durationSec, latencyMs } = await response.json();
console.log("Audio listo:", audioUrl, durationSec, latencyMs);`;
}

function warmthOrDefault(w: WarmthPreset): WarmthPreset {
  return w || 'equilibrada';
}

export interface ExportedVoiceConfig {
  schemaVersion: '1.0';
  exportedAt: string;
  endpoint: string;
  voice: {
    id: string;
    name: string;
    roleTitle: string;
    department: CallCenterDepartment;
    region: ArgentineRegion;
    category: VoiceProfile['category'];
    baseVoice: GeminiVoiceName;
    stylePrompt: string;
    traits: string[];
  };
  script: {
    text: string;
    characterCount: number;
  };
  prosody: {
    pace: PacePreset;
    warmth: WarmthPreset;
    environment: AcousticEnv;
    customDirection: string;
  };
  resolvedStyleDirective: string;
  requestPayload: {
    voiceId: string;
    text: string;
    overrides: ProsodyOverrides;
  };
}

export function buildExportConfigPayload(params: {
  voice: VoiceProfile;
  scriptText: string;
  overrides: ProsodyOverrides;
  endpointOrigin?: string;
  exportedAt?: string;
}): ExportedVoiceConfig {
  const cleanOrigin = (params.endpointOrigin || 'http://localhost:3000').replace(/\/+$/, '');
  const cleanScript = params.scriptText.trim();
  const normalizedOverrides = {
    pace: params.overrides.pace,
    warmth: warmthOrDefault(params.overrides.warmth),
    environment: params.overrides.environment,
    customDirection: params.overrides.customDirection?.trim() ?? '',
  };

  return {
    schemaVersion: '1.0',
    exportedAt: params.exportedAt ?? new Date().toISOString(),
    endpoint: `${cleanOrigin}/api/tts/single`,
    voice: {
      id: params.voice.id,
      name: params.voice.name,
      roleTitle: params.voice.roleTitle,
      department: params.voice.department,
      region: params.voice.region,
      category: params.voice.category,
      baseVoice: params.voice.baseVoice,
      stylePrompt: params.voice.stylePrompt,
      traits: [...params.voice.traits],
    },
    script: {
      text: cleanScript,
      characterCount: cleanScript.length,
    },
    prosody: normalizedOverrides,
    resolvedStyleDirective: buildStyleDirective(params.voice, normalizedOverrides),
    requestPayload: {
      voiceId: params.voice.id,
      text: cleanScript,
      overrides: normalizedOverrides,
    },
  };
}

export function buildExportConfigFilename(voiceId: string, exportedAt?: string): string {
  const safeVoiceId = sanitizeId(voiceId) || 'voice';
  const datePart = (exportedAt || new Date().toISOString()).slice(0, 10).replace(/[^0-9-]/g, '');
  return `vozsur-config-${safeVoiceId}-${datePart}.json`;
}
