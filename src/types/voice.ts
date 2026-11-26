export type GeminiVoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export type TtsEngine = 'gemini' | 'elevenlabs';

export type ElevenLabsModelId =
  | 'eleven_multilingual_v2'
  | 'eleven_flash_v2_5'
  | 'eleven_turbo_v2_5';

export type VoiceIntentionId =
  | 'atencion_empatica'
  | 'cobranza_firme'
  | 'venta_consultiva'
  | 'soporte_guiado'
  | 'ivr_institucional'
  | 'urgencia_resolutiva';

export type VoiceCategory = 'base_ar' | 'cloned_test';

export type CallCenterDepartment =
  | 'Atención al Cliente'
  | 'Cobranzas'
  | 'Ventas Consultivas'
  | 'Mesa de Ayuda Técnica'
  | 'Retención y Fidelización';

export type ArgentineRegion =
  | 'Buenos Aires (Rioplatense)'
  | 'Córdoba'
  | 'Rosario'
  | 'Mendoza'
  | 'Posadas (Misiones)';

export type PacePreset = 'pausado' | 'natural' | 'agil';
export type WarmthPreset = 'formal' | 'equilibrada' | 'calida';
export type AcousticEnv = 'estudio' | 'telefonia_sip' | 'oficina';

export interface VoiceProfile {
  id: string;
  name: string;
  roleTitle: string;
  department: CallCenterDepartment;
  region: ArgentineRegion;
  category: VoiceCategory;
  baseVoice: GeminiVoiceName;
  avatarUrl?: string;
  stylePrompt: string;
  traits: string[];
  sampleTranscript?: string;
  sampleAudioUrl?: string;
  createdAt: string;
}

export interface ElevenLabsVoiceSettings {
  stability: number;
  similarityBoost: number;
  style: number;
  useSpeakerBoost: boolean;
}

export interface ElevenLabsVoicePreset {
  slot: 1 | 2 | 3;
  label: string;
  voiceId: string;
  modelId: ElevenLabsModelId;
  notes: string;
  updatedAt: string;
}

export interface ElevenLabsAccountVoice {
  voiceId: string;
  name: string;
  category: string;
  accent?: string;
  language?: string;
  previewUrl?: string;
}

export interface VoiceIntentionOption {
  id: VoiceIntentionId;
  label: string;
  badge: string;
  description: string;
  promptFragment: string;
  recommendedPace: PacePreset;
  recommendedWarmth: WarmthPreset;
  elevenLabsDefaults: ElevenLabsVoiceSettings;
}

export interface PromptConfiguratorState {
  needPreset: string;
  goal: string;
  audienceProfile: string;
  speechRules: string[];
  extraNotes: string;
  customPrompt: string;
}

export interface ProsodyOverrides {
  pace: PacePreset;
  warmth: WarmthPreset;
  environment: AcousticEnv;
  customDirection?: string;
  intentionId?: VoiceIntentionId;
  configuredPrompt?: string;
}

export interface CallScriptTemplate {
  id: string;
  title: string;
  department: CallCenterDepartment;
  mode: 'single' | 'dialogue';
  text: string;
  dialogueLines?: DialogueLine[];
}

export interface DialogueLine {
  speaker: 'Agente' | 'Cliente';
  text: string;
}

export interface GeneratedClip {
  id: string;
  mode: 'single' | 'dialogue' | 'qa_batch';
  engine?: TtsEngine;
  audioFormat?: 'wav' | 'mp3';
  voiceId: string;
  voiceName: string;
  title: string;
  textPreview: string;
  audioUrl: string;
  durationSec: number;
  latencyMs: number;
  model: string;
  createdAt: string;
}

export interface BatchQaItemResult {
  id: string;
  label: string;
  text: string;
  status: 'ok' | 'error';
  audioUrl?: string;
  durationSec?: number;
  latencyMs?: number;
  error?: string;
}
